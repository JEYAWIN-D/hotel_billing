import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { paymentMethodEnum, round2 } from '@pos/shared';
import { formatDateStamp, getBusinessDateOnly } from '../lib/sequence.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const cashBankRouter = Router();

const shiftEnum = z.enum(['MORNING', 'AFTERNOON', 'NIGHT', 'FULL_DAY']);

function requireRole(roles: string[]) {
  return (req: any, res: any, next: any) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: `Forbidden: requires ${roles.join(' or ')} role` });
      return;
    }
    next();
  };
}

// 1. Financial Accounts & Payment Modes
cashBankRouter.get('/accounts', authenticate, requirePermission('cash_bank', 'read'), async (_req, res, next) => {
  try {
    const accounts = await prisma.financialAccount.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
    res.json(accounts.map((a) => ({ ...a, currentBalance: Number(a.currentBalance) })));
  } catch (err) {
    next(err);
  }
});

cashBankRouter.post(
  '/accounts',
  authenticate,
  requireRole(['SUPER_ADMIN', 'ADMIN', 'OWNER']),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          code: z.string().min(2).max(40),
          name: z.string().min(2).max(100),
          paymentMode: paymentMethodEnum,
          accountNumber: z.string().max(60).optional().nullable(),
          allowNegative: z.boolean().optional(),
        })
        .parse(req.body);

      const created = await prisma.financialAccount.create({ data });
      await prisma.financialAuditLog.create({
        data: {
          userId: req.user!.id,
          action: 'CREATE_FINANCIAL_ACCOUNT',
          entity: 'FinancialAccount',
          entityId: created.id,
          details: data as any,
        },
      });
      res.status(201).json({ ...created, currentBalance: Number(created.currentBalance) });
    } catch (err) {
      next(err);
    }
  }
);

// 2. Opening Balance Management
cashBankRouter.get('/opening-balances', authenticate, requirePermission('cash_bank', 'read'), async (req, res, next) => {
  try {
    const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
    const businessDate = dateStr ? getBusinessDateOnly(new Date(dateStr)) : getBusinessDateOnly();
    const shift = typeof req.query.shift === 'string' ? req.query.shift : 'FULL_DAY';

    const rows = await prisma.dailyOpeningBalance.findMany({
      where: { businessDate, shift: shift as any },
      include: { account: { select: { id: true, name: true, code: true, paymentMode: true } } },
      orderBy: { account: { code: 'asc' } },
    });

    res.json(rows.map((r) => ({ ...r, openingAmount: Number(r.openingAmount) })));
  } catch (err) {
    next(err);
  }
});

cashBankRouter.post(
  '/opening-balances',
  authenticate,
  requireRole(['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER']),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          businessDate: z.string(),
          shift: shiftEnum.default('FULL_DAY'),
          accountId: z.string().uuid(),
          openingAmount: z.number().min(0),
          remarks: z.string().max(300).optional().nullable(),
        })
        .parse(req.body);

      const businessDate = getBusinessDateOnly(new Date(data.businessDate));
      const account = await prisma.financialAccount.findUniqueOrThrow({ where: { id: data.accountId } });

      const existing = await prisma.dailyOpeningBalance.findUnique({
        where: {
          businessDate_shift_accountId: {
            businessDate,
            shift: data.shift,
            accountId: data.accountId,
          },
        },
      });
      if (existing) {
        throw new AppError('Opening balance already exists for this account, date, and shift.', 409);
      }

      const created = await prisma.$transaction(async (tx) => {
        const row = await tx.dailyOpeningBalance.create({
          data: {
            businessDate,
            shift: data.shift,
            accountId: account.id,
            paymentMode: account.paymentMode,
            openingAmount: data.openingAmount,
            isInitialSetup: true,
            enteredById: req.user!.id,
            remarks: data.remarks ?? null,
          },
          include: { account: true },
        });
        await tx.financialAccount.update({
          where: { id: account.id },
          data: { currentBalance: data.openingAmount },
        });
        await tx.financialAuditLog.create({
          data: {
            userId: req.user!.id,
            action: 'SET_INITIAL_OPENING_BALANCE',
            entity: 'DailyOpeningBalance',
            entityId: row.id,
            reason: data.remarks ?? 'Initial opening balance setup',
            details: { accountId: account.id, openingAmount: data.openingAmount, shift: data.shift },
          },
        });
        return row;
      });

      res.status(201).json({ ...created, openingAmount: Number(created.openingAmount) });
    } catch (err) {
      next(err);
    }
  }
);

cashBankRouter.post(
  '/opening-balances/carry-forward',
  authenticate,
  requirePermission('cash_bank', 'create'),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          businessDate: z.string(),
          shift: shiftEnum.default('FULL_DAY'),
        })
        .parse(req.body);

      const businessDate = getBusinessDateOnly(new Date(data.businessDate));
      const accounts = await prisma.financialAccount.findMany({ where: { isActive: true } });

      const createdRows = await prisma.$transaction(async (tx) => {
        const results = [];
        for (const acc of accounts) {
          const exists = await tx.dailyOpeningBalance.findUnique({
            where: {
              businessDate_shift_accountId: {
                businessDate,
                shift: data.shift,
                accountId: acc.id,
              },
            },
          });
          if (exists) {
            results.push(exists);
            continue;
          }

          // Carry forward from most recent VERIFIED closing balance before this date/shift
          const lastClosing = await tx.dailyClosingBalance.findFirst({
            where: {
              accountId: acc.id,
              shiftClosing: { status: 'VERIFIED' },
              businessDate: { lte: businessDate },
            },
            orderBy: [{ businessDate: 'desc' }, { createdAt: 'desc' }],
          });

          const carryAmt = lastClosing ? Number(lastClosing.actualClosing) : Number(acc.currentBalance);
          const row = await tx.dailyOpeningBalance.create({
            data: {
              businessDate,
              shift: data.shift,
              accountId: acc.id,
              paymentMode: acc.paymentMode,
              openingAmount: carryAmt,
              carriedForwardFromId: lastClosing?.id ?? null,
              isInitialSetup: !lastClosing,
              enteredById: req.user!.id,
              remarks: lastClosing ? 'Carried forward from approved closing' : 'Initial balance carry-forward',
            },
          });
          results.push(row);
        }
        return results;
      });

      res.status(201).json(createdRows.map((r) => ({ ...r, openingAmount: Number(r.openingAmount) })));
    } catch (err) {
      next(err);
    }
  }
);

// 3. Daily Transaction Register & Manual Entry
cashBankRouter.get('/transactions', authenticate, requirePermission('cash_bank', 'read'), async (req, res, next) => {
  try {
    const from = typeof req.query.from === 'string' ? getBusinessDateOnly(new Date(req.query.from)) : undefined;
    const to = typeof req.query.to === 'string' ? getBusinessDateOnly(new Date(req.query.to)) : undefined;
    const paymentMode = typeof req.query.paymentMode === 'string' ? req.query.paymentMode : undefined;
    const shift = typeof req.query.shift === 'string' ? req.query.shift : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const txns = await prisma.financialTransaction.findMany({
      where: {
        ...(from || to
          ? { businessDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
          : {}),
        ...(paymentMode ? { paymentMode: paymentMode as any } : {}),
        ...(shift ? { shift: shift as any } : {}),
        ...(search
          ? {
              OR: [
                { transactionNumber: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { billNumber: { contains: search, mode: 'insensitive' } },
                { partyName: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { account: { select: { name: true, code: true } } },
      orderBy: [{ createdAt: 'desc' }],
      take: 300,
    });

    res.json(txns.map((t) => ({ ...t, amount: Number(t.amount) })));
  } catch (err) {
    next(err);
  }
});

cashBankRouter.post('/transactions', authenticate, requirePermission('cash_bank', 'create'), async (req, res, next) => {
  try {
    const data = z
      .object({
        idempotencyKey: z.string().min(8).max(100).optional(),
        businessDate: z.string().optional(),
        shift: shiftEnum.default('FULL_DAY'),
        accountId: z.string().uuid().optional().nullable(),
        paymentMode: paymentMethodEnum,
        direction: z.enum(['CREDIT', 'DEBIT']),
        category: z.string().min(2).max(60),
        amount: z.number().positive(),
        referenceNumber: z.string().max(120).optional().nullable(),
        partyName: z.string().max(120).optional().nullable(),
        description: z.string().min(2).max(500),
      })
      .parse(req.body);

    const created = await prisma.$transaction(async (tx) => {
      return recordLedgerEntry(tx, {
        ...data,
        businessDate: data.businessDate ? getBusinessDateOnly(new Date(data.businessDate)) : getBusinessDateOnly(),
        enteredById: req.user!.id,
      });
    });

    res.status(201).json(created ? { ...created, amount: Number(created.amount) } : null);
  } catch (err) {
    next(err);
  }
});

// 4. Internal Account Transfers (Cash <-> Bank <-> UPI)
cashBankRouter.get('/transfers', authenticate, requirePermission('cash_bank', 'read'), async (_req, res, next) => {
  try {
    const transfers = await prisma.accountTransfer.findMany({
      include: {
        fromAccount: { select: { name: true, paymentMode: true } },
        toAccount: { select: { name: true, paymentMode: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(transfers.map((t) => ({ ...t, amount: Number(t.amount) })));
  } catch (err) {
    next(err);
  }
});

cashBankRouter.post('/transfers', authenticate, requirePermission('cash_bank', 'create'), async (req, res, next) => {
  try {
    const data = z
      .object({
        idempotencyKey: z.string().min(8).max(100).optional(),
        businessDate: z.string().optional(),
        shift: shiftEnum.default('FULL_DAY'),
        fromAccountId: z.string().uuid(),
        toAccountId: z.string().uuid(),
        amount: z.number().positive(),
        referenceNumber: z.string().max(120).optional().nullable(),
        remarks: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);

    if (data.fromAccountId === data.toAccountId) {
      throw new AppError('Source and destination accounts must be different.', 400);
    }

    if (data.idempotencyKey) {
      const existing = await prisma.accountTransfer.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
      if (existing) {
        res.status(200).json({ ...existing, amount: Number(existing.amount) });
        return;
      }
    }

    const businessDate = data.businessDate ? getBusinessDateOnly(new Date(data.businessDate)) : getBusinessDateOnly();

    const transfer = await prisma.$transaction(async (tx) => {
      const fromAcc = await tx.financialAccount.findUniqueOrThrow({ where: { id: data.fromAccountId } });
      const toAcc = await tx.financialAccount.findUniqueOrThrow({ where: { id: data.toAccountId } });

      const stamp = formatDateStamp();
      const pattern = `TRF-${stamp}-`;
      const last = await tx.accountTransfer.findFirst({
        where: { transferNumber: { startsWith: pattern } },
        orderBy: { transferNumber: 'desc' },
      });
      const seq = last ? (parseInt(last.transferNumber.split('-').pop() ?? '0', 10) || 0) + 1 : 1;
      const transferNumber = `${pattern}${String(seq).padStart(4, '0')}`;

      const trf = await tx.accountTransfer.create({
        data: {
          transferNumber,
          idempotencyKey: data.idempotencyKey ?? null,
          businessDate,
          shift: data.shift,
          fromAccountId: fromAcc.id,
          toAccountId: toAcc.id,
          amount: data.amount,
          referenceNumber: data.referenceNumber ?? null,
          remarks: data.remarks ?? null,
          enteredById: req.user!.id,
        },
      });

      await recordLedgerEntry(tx, {
        idempotencyKey: `${trf.id}-out`,
        businessDate,
        shift: data.shift,
        accountId: fromAcc.id,
        paymentMode: fromAcc.paymentMode,
        direction: 'DEBIT',
        category: 'TRANSFER_OUT',
        amount: data.amount,
        referenceNumber: transferNumber,
        description: `Transfer to ${toAcc.name} (${transferNumber})`,
        enteredById: req.user!.id,
      });

      await recordLedgerEntry(tx, {
        idempotencyKey: `${trf.id}-in`,
        businessDate,
        shift: data.shift,
        accountId: toAcc.id,
        paymentMode: toAcc.paymentMode,
        direction: 'CREDIT',
        category: 'TRANSFER_IN',
        amount: data.amount,
        referenceNumber: transferNumber,
        description: `Transfer from ${fromAcc.name} (${transferNumber})`,
        enteredById: req.user!.id,
      });

      await tx.financialAuditLog.create({
        data: {
          userId: req.user!.id,
          action: 'INTERNAL_ACCOUNT_TRANSFER',
          entity: 'AccountTransfer',
          entityId: trf.id,
          details: { transferNumber, from: fromAcc.name, to: toAcc.name, amount: data.amount },
        },
      });

      return trf;
    });

    res.status(201).json({ ...transfer, amount: Number(transfer.amount) });
  } catch (err) {
    next(err);
  }
});

// 5. Daily Reconciliation Dashboard & Per-Account Summary
cashBankRouter.get('/reconciliation', authenticate, requirePermission('cash_bank', 'read'), async (req, res, next) => {
  try {
    const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
    const businessDate = dateStr ? getBusinessDateOnly(new Date(dateStr)) : getBusinessDateOnly();
    const shift = (typeof req.query.shift === 'string' ? req.query.shift : 'FULL_DAY') as any;

    const [accounts, openings, txns, shiftClosing, completedBills] = await Promise.all([
      prisma.financialAccount.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
      prisma.dailyOpeningBalance.findMany({ where: { businessDate, shift } }),
      prisma.financialTransaction.findMany({
        where: { businessDate, ...(shift === 'FULL_DAY' ? {} : { shift }), status: 'CONFIRMED' },
      }),
      prisma.shiftClosing.findUnique({
        where: { businessDate_shift: { businessDate, shift } },
        include: { closingBalances: true, denominations: true },
      }),
      prisma.bill.findMany({
        where: { businessDate, status: 'COMPLETED' },
        select: { finalAmount: true },
      }),
    ]);

    const openingMap = new Map(openings.map((o) => [o.accountId, Number(o.openingAmount)]));
    const closingMap = new Map((shiftClosing?.closingBalances ?? []).map((c) => [c.accountId, c]));

    const rows = accounts.map((acc) => {
      const opening = openingMap.get(acc.id) ?? 0;
      const accTxns = txns.filter((t) => t.accountId === acc.id);
      const received = round2(
        accTxns.filter((t) => t.direction === 'CREDIT').reduce((s, t) => s + Number(t.amount), 0)
      );
      const paid = round2(
        accTxns.filter((t) => t.direction === 'DEBIT').reduce((s, t) => s + Number(t.amount), 0)
      );
      const expectedClosing = round2(opening + received - paid);
      const savedClosing = closingMap.get(acc.id);
      const actualClosing = savedClosing ? Number(savedClosing.actualClosing) : expectedClosing;
      const difference = round2(actualClosing - expectedClosing);

      return {
        accountId: acc.id,
        code: acc.code,
        name: acc.name,
        paymentMode: acc.paymentMode,
        opening,
        received,
        paid,
        expectedClosing,
        actualClosing,
        difference,
        isLocked: Boolean(savedClosing?.isLocked),
      };
    });

    const todaySales = round2(completedBills.reduce((s, b) => s + Number(b.finalAmount), 0));
    const totalOpening = round2(rows.reduce((s, r) => s + r.opening, 0));
    const totalExpected = round2(rows.reduce((s, r) => s + r.expectedClosing, 0));
    const totalActual = round2(rows.reduce((s, r) => s + r.actualClosing, 0));
    const totalDifference = round2(totalActual - totalExpected);

    const cashRow = rows.find((r) => r.paymentMode === 'CASH');
    const upiRow = rows.find((r) => r.paymentMode === 'UPI');
    const bankRow = rows.find((r) => r.paymentMode === 'BANK_TRANSFER');

    const totalExpenses = round2(
      txns
        .filter((t) => t.direction === 'DEBIT' && !['TRANSFER_OUT', 'REVERSAL'].includes(t.category))
        .reduce((s, t) => s + Number(t.amount), 0)
    );
    const totalPayments = round2(txns.filter((t) => t.direction === 'DEBIT').reduce((s, t) => s + Number(t.amount), 0));

    res.json({
      businessDate,
      shift,
      shiftStatus: shiftClosing?.status ?? 'OPEN',
      shiftClosingId: shiftClosing?.id ?? null,
      cards: {
        totalOpening,
        todaySales,
        totalCashReceived: cashRow?.received ?? 0,
        totalUpiReceived: upiRow?.received ?? 0,
        totalBankReceived: bankRow?.received ?? 0,
        totalExpenses,
        totalPayments,
        expectedClosing: totalExpected,
        actualClosing: totalActual,
        cashShortageExcess: cashRow?.difference ?? 0,
        totalDifference,
      },
      reconciliation: rows,
      denominations: shiftClosing?.denominations ?? [],
    });
  } catch (err) {
    next(err);
  }
});

// 6. Shift Closing & Cash Denomination Counting
cashBankRouter.post('/closing/submit', authenticate, requirePermission('cash_bank', 'create'), async (req, res, next) => {
  try {
    const data = z
      .object({
        businessDate: z.string(),
        shift: shiftEnum.default('FULL_DAY'),
        denominations: z
          .array(
            z.object({
              denomination: z.number().int().positive(),
              label: z.string(),
              quantity: z.number().int().min(0),
            })
          )
          .default([]),
        actualsByAccount: z.record(z.string(), z.number().min(0)).default({}),
        remarks: z.string().max(500).optional().nullable(),
      })
      .parse(req.body);

    const businessDate = getBusinessDateOnly(new Date(data.businessDate));

    const existingShift = await prisma.shiftClosing.findUnique({
      where: { businessDate_shift: { businessDate, shift: data.shift } },
    });
    if (existingShift && existingShift.status === 'VERIFIED') {
      throw new AppError('This shift closing is already verified and locked.', 409);
    }

    const denomTotal = round2(
      data.denominations.reduce((s, d) => s + d.denomination * d.quantity, 0)
    );

    const [accounts, openings, txns] = await Promise.all([
      prisma.financialAccount.findMany({ where: { isActive: true } }),
      prisma.dailyOpeningBalance.findMany({ where: { businessDate, shift: data.shift } }),
      prisma.financialTransaction.findMany({
        where: { businessDate, ...(data.shift === 'FULL_DAY' ? {} : { shift: data.shift }), status: 'CONFIRMED' },
      }),
    ]);

    const openingMap = new Map(openings.map((o) => [o.accountId, Number(o.openingAmount)]));

    const saved = await prisma.$transaction(async (tx) => {
      if (existingShift) {
        await tx.shiftClosing.delete({ where: { id: existingShift.id } });
      }

      let totalOpening = 0;
      let totalCredits = 0;
      let totalDebits = 0;
      let totalExpected = 0;
      let totalActual = 0;

      const closingRows = accounts.map((acc) => {
        const opening = openingMap.get(acc.id) ?? 0;
        const accTxns = txns.filter((t) => t.accountId === acc.id);
        const credits = round2(accTxns.filter((t) => t.direction === 'CREDIT').reduce((s, t) => s + Number(t.amount), 0));
        const debits = round2(accTxns.filter((t) => t.direction === 'DEBIT').reduce((s, t) => s + Number(t.amount), 0));
        const expected = round2(opening + credits - debits);

        let actual = expected;
        if (acc.paymentMode === 'CASH' && data.denominations.length > 0) {
          actual = denomTotal;
        } else if (data.actualsByAccount[acc.id] !== undefined) {
          actual = round2(data.actualsByAccount[acc.id]);
        }

        const diff = round2(actual - expected);
        const excess = diff > 0 ? diff : 0;
        const shortage = diff < 0 ? Math.abs(diff) : 0;

        totalOpening = round2(totalOpening + opening);
        totalCredits = round2(totalCredits + credits);
        totalDebits = round2(totalDebits + debits);
        totalExpected = round2(totalExpected + expected);
        totalActual = round2(totalActual + actual);

        return {
          businessDate,
          shift: data.shift,
          accountId: acc.id,
          paymentMode: acc.paymentMode,
          openingBalance: opening,
          totalCredits: credits,
          totalDebits: debits,
          expectedClosing: expected,
          actualClosing: actual,
          excessAmount: excess,
          shortageAmount: shortage,
          difference: diff,
          isLocked: false,
          remarks: data.remarks ?? null,
        };
      });

      const shiftClosing = await tx.shiftClosing.create({
        data: {
          businessDate,
          shift: data.shift,
          cashierId: req.user!.id,
          status: 'SUBMITTED',
          totalOpening,
          totalCredits,
          totalDebits,
          totalExpected,
          totalActual,
          totalDifference: round2(totalActual - totalExpected),
          remarks: data.remarks ?? null,
          closingBalances: { create: closingRows },
          denominations: {
            create: data.denominations.map((d) => ({
              denomination: d.denomination,
              label: d.label,
              quantity: d.quantity,
              totalAmount: round2(d.denomination * d.quantity),
            })),
          },
        },
        include: { closingBalances: true, denominations: true },
      });

      await tx.financialAuditLog.create({
        data: {
          userId: req.user!.id,
          action: 'SUBMIT_SHIFT_CLOSING',
          entity: 'ShiftClosing',
          entityId: shiftClosing.id,
          reason: data.remarks ?? null,
          details: { totalExpected, totalActual, totalDifference: shiftClosing.totalDifference },
        },
      });

      return shiftClosing;
    });

    res.status(201).json(saved);
  } catch (err) {
    next(err);
  }
});

cashBankRouter.post(
  '/closing/:id/verify',
  authenticate,
  requireRole(['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER']),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const updated = await prisma.$transaction(async (tx) => {
        const sc = await tx.shiftClosing.update({
          where: { id },
          data: { status: 'VERIFIED', verifiedById: req.user!.id, verifiedAt: new Date() },
        });
        await tx.dailyClosingBalance.updateMany({
          where: { shiftClosingId: id },
          data: { isLocked: true },
        });
        await tx.financialAuditLog.create({
          data: {
            userId: req.user!.id,
            action: 'VERIFY_SHIFT_CLOSING',
            entity: 'ShiftClosing',
            entityId: id,
          },
        });
        return sc;
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

cashBankRouter.post(
  '/closing/:id/reopen',
  authenticate,
  requireRole(['SUPER_ADMIN', 'ADMIN', 'OWNER']),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const { reason } = z.object({ reason: z.string().min(3).max(300) }).parse(req.body);
      const updated = await prisma.$transaction(async (tx) => {
        const sc = await tx.shiftClosing.update({
          where: { id },
          data: { status: 'REOPENED', reopenReason: reason },
        });
        await tx.dailyClosingBalance.updateMany({
          where: { shiftClosingId: id },
          data: { isLocked: false },
        });
        await tx.financialAuditLog.create({
          data: {
            userId: req.user!.id,
            action: 'REOPEN_SHIFT_CLOSING',
            entity: 'ShiftClosing',
            entityId: id,
            reason,
          },
        });
        return sc;
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// 7. Authorized Financial Adjustments
cashBankRouter.post(
  '/adjustments',
  authenticate,
  requireRole(['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER']),
  async (req, res, next) => {
    try {
      const data = z
        .object({
          accountId: z.string().uuid(),
          businessDate: z.string(),
          shift: shiftEnum.default('FULL_DAY'),
          amount: z.number().positive(),
          direction: z.enum(['CREDIT', 'DEBIT']),
          reason: z.string().min(3).max(300),
        })
        .parse(req.body);

      const businessDate = getBusinessDateOnly(new Date(data.businessDate));
      const acc = await prisma.financialAccount.findUniqueOrThrow({ where: { id: data.accountId } });

      const adj = await prisma.$transaction(async (tx) => {
        const row = await tx.financialAdjustment.create({
          data: {
            accountId: acc.id,
            businessDate,
            shift: data.shift,
            amount: data.amount,
            direction: data.direction,
            reason: data.reason,
            enteredById: req.user!.id,
            approvedById: req.user!.id,
          },
        });

        await recordLedgerEntry(tx, {
          idempotencyKey: `adj-${row.id}`,
          businessDate,
          shift: data.shift,
          accountId: acc.id,
          paymentMode: acc.paymentMode,
          direction: data.direction,
          category: 'ADJUSTMENT',
          amount: data.amount,
          description: `Authorized Adjustment: ${data.reason}`,
          enteredById: req.user!.id,
          approvedById: req.user!.id,
          allowNegativeOverride: true,
        });

        await tx.financialAuditLog.create({
          data: {
            userId: req.user!.id,
            action: 'FINANCIAL_ADJUSTMENT',
            entity: 'FinancialAdjustment',
            entityId: row.id,
            reason: data.reason,
            details: data as any,
          },
        });

        return row;
      });

      res.status(201).json({ ...adj, amount: Number(adj.amount) });
    } catch (err) {
      next(err);
    }
  }
);

// 8. Cash & Bank Reports
cashBankRouter.get('/reports', authenticate, requirePermission('cash_bank', 'read'), async (req, res, next) => {
  try {
    const from = typeof req.query.from === 'string'
      ? getBusinessDateOnly(new Date(req.query.from))
      : new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), 1));
    const to = typeof req.query.to === 'string'
      ? getBusinessDateOnly(new Date(req.query.to))
      : getBusinessDateOnly();

    const [txns, closings, transfers] = await Promise.all([
      prisma.financialTransaction.findMany({
        where: { businessDate: { gte: from, lte: to }, status: 'CONFIRMED' },
        include: { account: { select: { name: true, paymentMode: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.shiftClosing.findMany({
        where: { businessDate: { gte: from, lte: to } },
        include: { closingBalances: { include: { account: { select: { name: true } } } } },
        orderBy: [{ businessDate: 'desc' }],
      }),
      prisma.accountTransfer.findMany({
        where: { businessDate: { gte: from, lte: to } },
        include: {
          fromAccount: { select: { name: true } },
          toAccount: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const summaryByMode: Record<string, { credits: number; debits: number }> = {};
    for (const t of txns) {
      const m = t.paymentMode;
      if (!summaryByMode[m]) summaryByMode[m] = { credits: 0, debits: 0 };
      if (t.direction === 'CREDIT') summaryByMode[m].credits = round2(summaryByMode[m].credits + Number(t.amount));
      else summaryByMode[m].debits = round2(summaryByMode[m].debits + Number(t.amount));
    }

    res.json({
      period: { from, to },
      summaryByMode,
      cashBook: txns.filter((t) => t.paymentMode === 'CASH').map((t) => ({ ...t, amount: Number(t.amount) })),
      bankBook: txns.filter((t) => t.paymentMode === 'BANK_TRANSFER').map((t) => ({ ...t, amount: Number(t.amount) })),
      upiBook: txns
        .filter((t) => ['UPI', 'GPAY', 'PHONEPE', 'PAYTM'].includes(t.paymentMode))
        .map((t) => ({ ...t, amount: Number(t.amount) })),
      closings: closings.map((c) => ({
        ...c,
        totalOpening: Number(c.totalOpening),
        totalCredits: Number(c.totalCredits),
        totalDebits: Number(c.totalDebits),
        totalExpected: Number(c.totalExpected),
        totalActual: Number(c.totalActual),
        totalDifference: Number(c.totalDifference),
      })),
      transfers: transfers.map((t) => ({ ...t, amount: Number(t.amount) })),
    });
  } catch (err) {
    next(err);
  }
});
