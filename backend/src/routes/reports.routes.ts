import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { round2 } from '@pos/shared';

export const reportsRouter = Router();

function resolveDateRange(range: string, fromStr?: string, toStr?: string): { start: Date; end: Date } {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0));
  const todayEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999));

  if (range === 'yesterday') {
    const yStart = new Date(todayStart);
    yStart.setUTCDate(yStart.getUTCDate() - 1);
    const yEnd = new Date(todayEnd);
    yEnd.setUTCDate(yEnd.getUTCDate() - 1);
    return { start: yStart, end: yEnd };
  }
  if (range === 'week') {
    const wStart = new Date(todayStart);
    wStart.setUTCDate(wStart.getUTCDate() - 6);
    return { start: wStart, end: todayEnd };
  }
  if (range === 'month') {
    const mStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1, 0, 0, 0));
    return { start: mStart, end: todayEnd };
  }
  if (range === 'custom' && fromStr && toStr) {
    return {
      start: new Date(`${fromStr.slice(0, 10)}T00:00:00.000Z`),
      end: new Date(`${toStr.slice(0, 10)}T23:59:59.999Z`),
    };
  }
  return { start: todayStart, end: todayEnd };
}

reportsRouter.get('/dashboard', authenticate, async (req, res, next) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : 'today';
    const { start, end } = resolveDateRange(
      range,
      typeof req.query.from === 'string' ? req.query.from : undefined,
      typeof req.query.to === 'string' ? req.query.to : undefined
    );

    const dateOnlyStart = new Date(`${start.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const dateOnlyEnd = new Date(`${end.toISOString().slice(0, 10)}T00:00:00.000Z`);

    const [
      completedBills,
      cancelledCount,
      payments,
      expenses,
      wages,
      advances,
      outstandingReceivables,
      emergencyOrdersCount,
      upcomingScheduledCount,
    ] = await Promise.all([
      prisma.bill.findMany({
        where: { status: 'COMPLETED', businessDate: { gte: dateOnlyStart, lte: dateOnlyEnd } },
        select: { finalAmount: true, paidAmount: true, balanceAmount: true, businessDate: true },
      }),
      prisma.bill.count({
        where: { status: 'CANCELLED', businessDate: { gte: dateOnlyStart, lte: dateOnlyEnd } },
      }),
      prisma.payment.findMany({
        where: { paidAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
        select: { amount: true, method: true },
      }),
      prisma.expense.findMany({
        where: { deletedAt: null, expenseDate: { gte: dateOnlyStart, lte: dateOnlyEnd } },
        select: { amount: true, category: true },
      }),
      prisma.wagePayment.findMany({
        where: { paymentDate: { gte: start, lte: end } },
        select: { amountPaid: true },
      }),
      prisma.advance.findMany({
        where: { date: { gte: dateOnlyStart, lte: dateOnlyEnd } },
        select: { amount: true, direction: true },
      }),
      prisma.outstandingTransaction.findMany({
        where: {
          type: { in: ['CUSTOMER_RECEIVABLE', 'OTHER_RECEIVABLE'] },
          status: { not: 'SETTLED' },
        },
        select: { remainingAmount: true },
      }),
      prisma.order.count({
        where: {
          priority: 'EMERGENCY',
          status: { in: ['CONFIRMED', 'PREPARING', 'READY', 'DISPATCHED'] },
        },
      }),
      prisma.order.count({
        where: {
          deliveryDate: { gte: dateOnlyStart },
          status: { in: ['CONFIRMED', 'PREPARING', 'READY'] },
        },
      }),
    ]);

    const totalSales = round2(completedBills.reduce((s, b) => s + Number(b.finalAmount), 0));
    const totalBills = completedBills.length;

    let cashCollections = 0;
    let upiCollections = 0;
    let cardCollections = 0;
    let otherCollections = 0;

    for (const p of payments) {
      const amt = Number(p.amount);
      if (p.method === 'CASH') cashCollections += amt;
      else if (p.method === 'UPI' || p.method === 'GPAY' || p.method === 'PHONEPE' || p.method === 'PAYTM') {
        upiCollections += amt;
      } else if (p.method === 'CARD') cardCollections += amt;
      else if (p.method !== 'CREDIT_PENDING') otherCollections += amt;
    }

    const totalExpenses = round2(expenses.reduce((s, e) => s + Number(e.amount), 0));
    const employeeWages = round2(wages.reduce((s, w) => s + Number(w.amountPaid), 0));
    const advancesGiven = round2(
      advances.filter((a) => a.direction === 'GIVEN').reduce((s, a) => s + Number(a.amount), 0)
    );
    const advancesReceived = round2(
      advances.filter((a) => a.direction === 'RECEIVED').reduce((s, a) => s + Number(a.amount), 0)
    );
    const pendingPaymentAmount = round2(
      outstandingReceivables.reduce((s, r) => s + Number(r.remainingAmount), 0)
    );

    const grossCollections = round2(cashCollections + upiCollections + cardCollections + otherCollections);
    const netCollection = round2(grossCollections + advancesReceived - totalExpenses - employeeWages - advancesGiven);

    // Build daily trend series for chart
    const dailyMap = new Map<string, { date: string; sales: number; expenses: number }>();
    for (const b of completedBills) {
      const key = b.businessDate.toISOString().slice(0, 10);
      const cur = dailyMap.get(key) ?? { date: key, sales: 0, expenses: 0 };
      cur.sales = round2(cur.sales + Number(b.finalAmount));
      dailyMap.set(key, cur);
    }

    const expenseByCatMap = new Map<string, number>();
    for (const e of expenses) {
      expenseByCatMap.set(e.category, round2((expenseByCatMap.get(e.category) ?? 0) + Number(e.amount)));
    }

    res.json({
      kpis: {
        totalSales,
        totalBills,
        cashCollections: round2(cashCollections),
        upiCollections: round2(upiCollections),
        cardCollections: round2(cardCollections),
        otherCollections: round2(otherCollections),
        pendingPaymentAmount,
        totalExpenses,
        employeeWages,
        advancesGiven,
        advancesReceived,
        netCollection,
        cancelledBills: cancelledCount,
        emergencyOrders: emergencyOrdersCount,
        upcomingScheduledOrders: upcomingScheduledCount,
      },
      charts: {
        dailySales: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
        paymentBreakdown: [
          { name: 'Cash', value: round2(cashCollections) },
          { name: 'UPI', value: round2(upiCollections) },
          { name: 'Card', value: round2(cardCollections) },
          { name: 'Other', value: round2(otherCollections) },
        ],
        expenseByCategory: Array.from(expenseByCatMap.entries()).map(([category, amount]) => ({
          category,
          amount,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

// Section J: Detailed Payment, Cash Settlement, Discount, Round-off, Tip & Reconciliation Reports
reportsRouter.get('/payments', authenticate, requirePermission('reports', 'read'), async (req, res, next) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : 'today';
    const { start, end } = resolveDateRange(
      range,
      typeof req.query.from === 'string' ? req.query.from : undefined,
      typeof req.query.to === 'string' ? req.query.to : undefined
    );

    const [
      billPayments,
      cashSettlements,
      discounts,
      roundOffs,
      tips,
      excessPayments,
      refunds,
      settings,
      splitBills,
    ] = await Promise.all([
      prisma.billPayment.findMany({
        where: {
          transactionDate: { gte: start, lte: end },
          bill: { status: 'COMPLETED' },
        },
        include: { bill: { select: { billNumber: true, finalAmount: true } } },
        orderBy: { transactionDate: 'desc' },
      }),
      prisma.cashSettlement.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.discountRecord.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.roundOffTransaction.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.tip.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.excessPayment.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.paymentRefund.findMany({
        where: { createdAt: { gte: start, lte: end } },
      }),
      prisma.businessSetting.findUnique({ where: { id: 'default' } }),
      prisma.bill.findMany({
        where: {
          status: 'COMPLETED',
          createdAt: { gte: start, lte: end },
        },
        include: { billPayments: true },
      }),
    ]);

    const methodTotals: Record<string, number> = {
      CASH: 0,
      GPAY: 0,
      UPI: 0,
      PHONEPE: 0,
      PAYTM: 0,
      CARD: 0,
      BANK_TRANSFER: 0,
      CREDIT_PENDING: 0,
      OTHER: 0,
    };

    for (const bp of billPayments) {
      if (bp.verificationStatus === 'FAILED' || bp.verificationStatus === 'REVERSED') continue;
      methodTotals[bp.method] = round2((methodTotals[bp.method] ?? 0) + Number(bp.amount));
    }

    const totalCashReceived = round2(cashSettlements.reduce((s, c) => s + Number(c.cashReceived), 0));
    const totalCashReturned = round2(
      cashSettlements
        .filter((c) => c.changeHandling === 'RETURNED')
        .reduce((s, c) => s + Number(c.changeAmount), 0)
    );
    const openingCashBalance = Number(settings?.openingCashBalance ?? 0);
    const closingCashBalance = round2(openingCashBalance + methodTotals.CASH);

    const splitPaymentBills = splitBills
      .filter((b) => b.billPayments.length > 1)
      .map((b) => ({
        billNumber: b.billNumber,
        finalAmount: Number(b.finalAmount),
        payments: b.billPayments.map((p) => ({ method: p.method, amount: Number(p.amount) })),
      }));

    res.json({
      period: { start, end },
      methodTotals,
      reconciliation: Object.entries(methodTotals).map(([method, amount]) => ({ method, amount })),
      splitTransactions: {
        count: splitPaymentBills.length,
        bills: splitPaymentBills,
      },
      cashDrawer: {
        openingBalance: openingCashBalance,
        cashReceived: totalCashReceived,
        cashReturned: totalCashReturned,
        netCashCollection: methodTotals.CASH,
        closingBalance: closingCashBalance,
      },
      discountsGiven: round2(discounts.reduce((s, d) => s + Number(d.amount), 0)),
      roundOffAdjustments: round2(roundOffs.reduce((s, r) => s + Number(r.roundOffAmount), 0)),
      tipsAndDonations: round2(tips.reduce((s, t) => s + Number(t.amount), 0)),
      excessPaymentsTotal: round2(excessPayments.reduce((s, e) => s + Number(e.amount), 0)),
      refundsTotal: round2(refunds.reduce((s, r) => s + Number(r.amount), 0)),
    });
  } catch (err) {
    next(err);
  }
});

reportsRouter.get('/analytics', authenticate, requirePermission('reports', 'read'), async (req, res, next) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : 'month';
    const { start, end } = resolveDateRange(
      range,
      typeof req.query.from === 'string' ? req.query.from : undefined,
      typeof req.query.to === 'string' ? req.query.to : undefined
    );
    const dateOnlyStart = new Date(`${start.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const dateOnlyEnd = new Date(`${end.toISOString().slice(0, 10)}T00:00:00.000Z`);

    const [bills, billItems, expenses, wages, orders, advances, outstanding] = await Promise.all([
      prisma.bill.findMany({
        where: { businessDate: { gte: dateOnlyStart, lte: dateOnlyEnd } },
        include: { payments: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.billItem.findMany({
        where: { bill: { status: 'COMPLETED', businessDate: { gte: dateOnlyStart, lte: dateOnlyEnd } } },
        include: { item: { include: { category: true } } },
      }),
      prisma.expense.findMany({
        where: { deletedAt: null, expenseDate: { gte: dateOnlyStart, lte: dateOnlyEnd } },
      }),
      prisma.wagePayment.findMany({
        where: { paymentDate: { gte: start, lte: end } },
        include: { employee: { select: { name: true, designation: true } } },
      }),
      prisma.order.findMany({
        where: { deliveryDate: { gte: dateOnlyStart, lte: dateOnlyEnd } },
      }),
      prisma.advance.findMany({
        where: { date: { gte: dateOnlyStart, lte: dateOnlyEnd } },
      }),
      prisma.outstandingTransaction.findMany({
        where: { status: { not: 'SETTLED' } },
      }),
    ]);

    const completedBills = bills.filter((b) => b.status === 'COMPLETED');
    const cancelledBills = bills.filter((b) => b.status === 'CANCELLED');

    // Item-wise & category-wise aggregation
    const itemStats = new Map<string, { itemName: string; category: string; quantity: number; revenue: number }>();
    const catStats = new Map<string, { category: string; quantity: number; revenue: number }>();

    for (const bi of billItems) {
      const catName = bi.item?.category?.name ?? 'Uncategorized';
      const curItem = itemStats.get(bi.itemName) ?? {
        itemName: bi.itemName,
        category: catName,
        quantity: 0,
        revenue: 0,
      };
      curItem.quantity = round2(curItem.quantity + Number(bi.quantity));
      curItem.revenue = round2(curItem.revenue + Number(bi.totalPrice));
      itemStats.set(bi.itemName, curItem);

      const curCat = catStats.get(catName) ?? { category: catName, quantity: 0, revenue: 0 };
      curCat.quantity = round2(curCat.quantity + Number(bi.quantity));
      curCat.revenue = round2(curCat.revenue + Number(bi.totalPrice));
      catStats.set(catName, curCat);
    }

    const totalRevenue = round2(completedBills.reduce((s, b) => s + Number(b.finalAmount), 0));
    const totalDiscount = round2(completedBills.reduce((s, b) => s + Number(b.discountAmount), 0));
    const totalTax = round2(completedBills.reduce((s, b) => s + Number(b.taxAmount), 0));
    const grossCollection = round2(completedBills.reduce((s, b) => s + Number(b.paidAmount), 0));
    const totalExpenses = round2(expenses.reduce((s, e) => s + Number(e.amount), 0));
    // Wage expense is grossWage + additionalPayments - deductions (advance recovery is not a new expense)
    const wageExpenses = round2(
      wages.reduce((s, w) => s + Number(w.grossWage) + Number(w.additionalPayments) - Number(w.deductions), 0)
    );
    const totalWagePaidOut = round2(wages.reduce((s, w) => s + Number(w.amountPaid), 0));

    const pendingReceivables = round2(
      outstanding
        .filter((o) => o.type === 'CUSTOMER_RECEIVABLE' || o.type === 'OTHER_RECEIVABLE')
        .reduce((s, o) => s + Number(o.remainingAmount), 0)
    );
    const outstandingPayables = round2(
      outstanding
        .filter((o) => o.type === 'SUPPLIER_PAYABLE' || o.type === 'EMPLOYEE_WAGE_PAYABLE' || o.type === 'OTHER_PAYABLE')
        .reduce((s, o) => s + Number(o.remainingAmount), 0)
    );

    const advancesReceived = round2(
      advances.filter((a) => a.direction === 'RECEIVED').reduce((s, a) => s + Number(a.amount), 0)
    );
    const advancesGiven = round2(
      advances.filter((a) => a.direction === 'GIVEN').reduce((s, a) => s + Number(a.amount), 0)
    );

    // Accurate financial separation:
    // Operating profit = Revenue (excluding tax) - Operating Expenses - Wage Expenses
    // Net Cash Movement = Gross Collection + Advances Received - Expenses Paid - Wages Paid Out - Advances Given
    const revenueExclTax = round2(totalRevenue - totalTax);
    const estimatedOperatingProfit = round2(revenueExclTax - totalExpenses - wageExpenses);
    const netCashMovement = round2(grossCollection + advancesReceived - totalExpenses - totalWagePaidOut - advancesGiven);

    const sortedItems = Array.from(itemStats.values()).sort((a, b) => b.revenue - a.revenue);
    const dosaSales = sortedItems.filter((i) => i.category.toLowerCase().includes('dosa'));
    const beverageSales = sortedItems.filter((i) => i.category.toLowerCase().includes('beverage'));

    const hourlyMap = new Map<number, { hour: number; bills: number; revenue: number }>();
    for (const b of completedBills) {
      const hr = new Date(b.createdAt).getHours();
      const row = hourlyMap.get(hr) ?? { hour: hr, bills: 0, revenue: 0 };
      row.bills += 1;
      row.revenue = round2(row.revenue + Number(b.finalAmount));
      hourlyMap.set(hr, row);
    }

    res.json({
      period: { start, end },
      billing: {
        completedCount: completedBills.length,
        cancelledCount: cancelledBills.length,
        totalRevenue,
        totalDiscount,
        totalTax,
        grossCollection,
        itemWise: sortedItems,
        bestSelling: sortedItems.slice(0, 10),
        lowSelling: [...sortedItems].reverse().slice(0, 10),
        dosaSales,
        beverageSales,
        hourlySales: Array.from(hourlyMap.values()).sort((a, b) => a.hour - b.hour),
        categoryWise: Array.from(catStats.values()).sort((a, b) => b.revenue - a.revenue),
        bills: bills.slice(0, 100).map((b) => ({
          id: b.id,
          billNumber: b.billNumber,
          businessDate: b.businessDate,
          customerName: b.customerName,
          status: b.status,
          finalAmount: Number(b.finalAmount),
          paidAmount: Number(b.paidAmount),
          discountAmount: Number(b.discountAmount),
          taxAmount: Number(b.taxAmount),
        })),
      },
      orders: {
        total: orders.length,
        emergency: orders.filter((o) => o.priority === 'EMERGENCY').length,
        scheduled: orders.filter((o) => o.priority === 'PRE_PLANNED').length,
        completed: orders.filter((o) => o.status === 'COMPLETED').length,
        cancelled: orders.filter((o) => o.status === 'CANCELLED').length,
        advanceCollection: round2(orders.reduce((s, o) => s + Number(o.advancePaid), 0)),
        remainingBalance: round2(orders.reduce((s, o) => s + Number(o.balanceAmount), 0)),
      },
      expenses: {
        totalExpenses,
        count: expenses.length,
      },
      wages: {
        wageExpenses,
        totalWagePaidOut,
        count: wages.length,
      },
      advances: {
        advancesReceived,
        advancesGiven,
        unadjustedCount: advances.filter((a) => a.status !== 'FULLY_ADJUSTED' && a.status !== 'REFUNDED').length,
      },
      pending: {
        pendingReceivables,
        outstandingPayables,
        openItems: outstanding.length,
      },
      performance: {
        totalRevenue,
        revenueExclTax,
        totalExpenses,
        wageExpenses,
        grossCollection,
        pendingReceivables,
        outstandingPayables,
        netCashMovement,
        estimatedOperatingProfit,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Section J: Detailed Payment, Cash Settlement, Discount, Round-off, Tip & Reconciliation Reports
reportsRouter.get('/payments', authenticate, requirePermission('reports', 'read'), async (req, res, next) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : 'today';
    const { start, end } = resolveDateRange(
      range,
      typeof req.query.from === 'string' ? req.query.from : undefined,
      typeof req.query.to === 'string' ? req.query.to : undefined
    );

    const [
      billPayments,
      cashSettlements,
      discounts,
      roundOffs,
      tips,
      excessPayments,
      refunds,
      settings,
      splitBills,
    ] = await Promise.all([
      prisma.billPayment.findMany({
        where: {
          transactionDate: { gte: start, lte: end },
          bill: { status: 'COMPLETED' },
        },
        include: { bill: { select: { billNumber: true, finalAmount: true } } },
        orderBy: { transactionDate: 'desc' },
      }),
      prisma.cashSettlement.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.discountRecord.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.roundOffTransaction.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.tip.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.excessPayment.findMany({
        where: { createdAt: { gte: start, lte: end }, bill: { status: 'COMPLETED' } },
      }),
      prisma.paymentRefund.findMany({
        where: { createdAt: { gte: start, lte: end } },
      }),
      prisma.businessSetting.findUnique({ where: { id: 'default' } }),
      prisma.bill.findMany({
        where: {
          status: 'COMPLETED',
          createdAt: { gte: start, lte: end },
        },
        include: { billPayments: true },
      }),
    ]);

    const methodTotals: Record<string, number> = {
      CASH: 0,
      GPAY: 0,
      UPI: 0,
      PHONEPE: 0,
      PAYTM: 0,
      CARD: 0,
      BANK_TRANSFER: 0,
      CREDIT_PENDING: 0,
      OTHER: 0,
    };

    for (const bp of billPayments) {
      if (bp.verificationStatus === 'FAILED' || bp.verificationStatus === 'REVERSED') continue;
      methodTotals[bp.method] = round2((methodTotals[bp.method] ?? 0) + Number(bp.amount));
    }

    const totalCashReceived = round2(cashSettlements.reduce((s, c) => s + Number(c.cashReceived), 0));
    const totalCashReturned = round2(
      cashSettlements
        .filter((c) => c.changeHandling === 'RETURNED')
        .reduce((s, c) => s + Number(c.changeAmount), 0)
    );
    const openingCashBalance = Number(settings?.openingCashBalance ?? 0);
    const closingCashBalance = round2(openingCashBalance + methodTotals.CASH);

    const splitPaymentBills = splitBills
      .filter((b) => b.billPayments.length > 1)
      .map((b) => ({
        billNumber: b.billNumber,
        finalAmount: Number(b.finalAmount),
        payments: b.billPayments.map((p) => ({ method: p.method, amount: Number(p.amount) })),
      }));

    res.json({
      period: { start, end },
      methodTotals,
      reconciliation: Object.entries(methodTotals).map(([method, amount]) => ({ method, amount })),
      splitTransactions: {
        count: splitPaymentBills.length,
        bills: splitPaymentBills,
      },
      cashDrawer: {
        openingBalance: openingCashBalance,
        cashReceived: totalCashReceived,
        cashReturned: totalCashReturned,
        netCashCollection: methodTotals.CASH,
        closingBalance: closingCashBalance,
      },
      discountsGiven: round2(discounts.reduce((s, d) => s + Number(d.amount), 0)),
      roundOffAdjustments: round2(roundOffs.reduce((s, r) => s + Number(r.roundOffAmount), 0)),
      tipsAndDonations: round2(tips.reduce((s, t) => s + Number(t.amount), 0)),
      excessPaymentsTotal: round2(excessPayments.reduce((s, e) => s + Number(e.amount), 0)),
      refundsTotal: round2(refunds.reduce((s, r) => s + Number(r.amount), 0)),
    });
  } catch (err) {
    next(err);
  }
});
