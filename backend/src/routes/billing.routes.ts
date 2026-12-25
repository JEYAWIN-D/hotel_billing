import { Router } from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  calculateBillTotals,
  cancelBillSchema,
  createBillSchema,
  paymentMethodEnum,
  round2,
} from '@pos/shared';
import {
  generateDailyTokenNumber,
  generateSequenceNumber,
  generateUniqueBillNumber,
  getBusinessDateOnly,
} from '../lib/sequence.js';
import { recordAudit } from '../lib/audit.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const billingRouter = Router();

function serializeBill(bill: any) {
  return {
    ...bill,
    subtotal: Number(bill.subtotal),
    packagingTotal: Number(bill.packagingTotal ?? 0),
    discountValue: Number(bill.discountValue),
    discountAmount: Number(bill.discountAmount),
    itemDiscountTotal: Number(bill.itemDiscountTotal ?? 0),
    additionalCharges: Number(bill.additionalCharges),
    gstRatePercent: Number(bill.gstRatePercent),
    taxableAmount: Number(bill.taxableAmount ?? 0),
    taxAmount: Number(bill.taxAmount),
    cgstAmount: Number(bill.cgstAmount ?? 0),
    sgstAmount: Number(bill.sgstAmount ?? 0),
    igstAmount: Number(bill.igstAmount ?? 0),
    roundOff: Number(bill.roundOff),
    finalAmount: Number(bill.finalAmount),
    paidAmount: Number(bill.paidAmount),
    balanceAmount: Number(bill.balanceAmount),
    tipAmount: Number(bill.tipAmount ?? 0),
    excessAmount: Number(bill.excessAmount ?? 0),
    cashReceived: Number(bill.cashReceived ?? 0),
    changeReturned: Number(bill.changeReturned ?? 0),
    items: (bill.items ?? []).map((it: any) => ({
      ...it,
      quantity: Number(it.quantity),
      unitPrice: Number(it.unitPrice),
      discountAmount: Number(it.discountAmount ?? 0),
      totalPrice: Number(it.totalPrice),
    })),
    payments: (bill.payments ?? []).map((p: any) => ({
      ...p,
      amount: Number(p.amount),
    })),
    billPayments: (bill.billPayments ?? []).map((p: any) => ({
      ...p,
      amount: Number(p.amount),
    })),
    packagingItems: (bill.packagingItems ?? []).map((pk: any) => ({
      ...pk,
      quantity: Number(pk.quantity),
      unitPrice: Number(pk.unitPrice),
      totalPrice: Number(pk.totalPrice),
    })),
  };
}

const execFileAsync = promisify(execFile);

function formatPlainTextReceipt(bill: any, settings: any): string {
  const cur = settings?.currencySymbol || 'Rs.';
  const lines: string[] = [];
  lines.push((settings?.restaurantName || 'RESTAURANT').toUpperCase());
  if (settings?.address) lines.push(settings.address);
  if (settings?.mobile) lines.push(`Ph No: ${settings.mobile}`);
  if (bill.gstEnabled && settings?.gstNumber) lines.push(`GSTIN: ${settings.gstNumber}`);
  lines.push('------------------------------------------');
  lines.push(`Bill No: ${bill.billNumber}`);
  lines.push(`Date: ${new Date(bill.createdAt).toLocaleString()}`);
  lines.push(`Type: ${bill.orderType || 'DINE_IN'}${bill.tableNumber ? ` | Table: ${bill.tableNumber}` : ''}${bill.token ? ` | ${bill.token.displayToken}` : ''}`);
  if (bill.customerName || bill.customerMobile) {
    lines.push(`Customer: ${bill.customerName || 'Walk-in'} ${bill.customerMobile ? `(${bill.customerMobile})` : ''}`);
  }
  lines.push('------------------------------------------');
  lines.push('Sl  Item               Qty   Price   Total');
  lines.push('------------------------------------------');
  (bill.items ?? []).forEach((it: any, idx: number) => {
    const sl = String(idx + 1).padEnd(3);
    const name = String(it.itemName).slice(0, 17).padEnd(18);
    const qty = String(Number(it.quantity)).padStart(3);
    const price = Number(it.unitPrice).toFixed(0).padStart(7);
    const tot = Number(it.totalPrice).toFixed(2).padStart(8);
    lines.push(`${sl}${name}${qty}${price}${tot}`);
  });
  (bill.packagingItems ?? []).forEach((pk: any, idx: number) => {
    const sl = `P${idx + 1}`.padEnd(3);
    const name = String(pk.packagingName).slice(0, 17).padEnd(18);
    const qty = String(Number(pk.quantity)).padStart(3);
    const price = (pk.isFree ? '0' : Number(pk.unitPrice).toFixed(0)).padStart(7);
    const tot = (pk.isFree ? 'FREE' : Number(pk.totalPrice).toFixed(2)).padStart(8);
    lines.push(`${sl}${name}${qty}${price}${tot}`);
  });
  lines.push('------------------------------------------');
  lines.push(`Food Subtotal:        ${cur}${Number(bill.subtotal).toFixed(2)}`);
  if (Number(bill.packagingTotal) > 0) lines.push(`Packaging Charges:    ${cur}${Number(bill.packagingTotal).toFixed(2)}`);
  if (Number(bill.discountAmount) > 0) lines.push(`Discount:            -${cur}${Number(bill.discountAmount).toFixed(2)}`);
  if (Number(bill.additionalCharges) > 0) lines.push(`Additional Charges:   ${cur}${Number(bill.additionalCharges).toFixed(2)}`);
  if (bill.gstEnabled && Number(bill.taxAmount) > 0) {
    lines.push(`CGST:                 ${cur}${Number(bill.cgstAmount ?? 0).toFixed(2)}`);
    lines.push(`SGST:                 ${cur}${Number(bill.sgstAmount ?? 0).toFixed(2)}`);
  }
  if (Number(bill.roundOff) !== 0) lines.push(`Round-Off:            ${Number(bill.roundOff).toFixed(2)}`);
  lines.push(`GRAND TOTAL:          ${cur}${Number(bill.finalAmount).toFixed(2)}`);
  lines.push('------------------------------------------');
  for (const p of bill.billPayments ?? []) {
    lines.push(`Paid (${p.method}): ${cur}${Number(p.amount).toFixed(2)}`);
  }
  if (Number(bill.changeReturned) > 0) lines.push(`Change Returned:      ${cur}${Number(bill.changeReturned).toFixed(2)}`);
  if (Number(bill.balanceAmount) > 0) lines.push(`Balance Due:          ${cur}${Number(bill.balanceAmount).toFixed(2)}`);
  lines.push('------------------------------------------');
  lines.push('Acknowledgement: Received with thanks.');
  lines.push('Terms & Conditions:');
  lines.push('1. Check items & balance before leaving.');
  lines.push('2. Food once prepared cannot be returned.');
  lines.push('------------------------------------------');
  lines.push(settings?.receiptFooter || 'Thank you! Visit again.');
  return lines.join('\r\n');
}

billingRouter.post('/:id/direct-print', authenticate, requirePermission('billing', 'print'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const isReprint = Boolean(req.body?.isReprint);
    const [bill, settings] = await Promise.all([
      prisma.bill.findUniqueOrThrow({
        where: { id },
        include: { items: true, packagingItems: true, billPayments: true, token: true },
      }),
      prisma.businessSetting.findUnique({ where: { id: 'default' } }),
    ]);

    const paperSize = settings?.paperSize || 'THERMAL_80';

    // 1. If a local Print Bridge URL is configured & enabled, send there silently
    if (settings?.silentPrintEnabled && settings.printBridgeUrl) {
      try {
        const resp = await fetch(settings.printBridgeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            printerName: settings.printerName,
            paperSize,
            billNumber: bill.billNumber,
            text: formatPlainTextReceipt(bill, settings),
          }),
        });
        if (!resp.ok) throw new Error(`Bridge HTTP ${resp.status}`);
        await prisma.printJob.create({
          data: {
            billId: bill.id,
            documentType: 'CUSTOMER_BILL',
            paperSize,
            printerName: settings.printerName,
            status: 'SUCCESS',
            isReprint,
            printedById: req.user!.id,
          },
        });
        res.json({ printed: true, printerName: settings.printerName, mode: 'LOCAL_BRIDGE' });
        return;
      } catch (err: any) {
        await prisma.printJob.create({
          data: {
            billId: bill.id,
            documentType: 'CUSTOMER_BILL',
            paperSize,
            printerName: settings.printerName,
            status: 'FAILED',
            errorMessage: err?.message || 'Print bridge unreachable',
            isReprint,
            printedById: req.user!.id,
          },
        });
        res.json({
          printed: false,
          reason: `Print bridge unreachable (${err?.message || 'error'}). Bill saved — use Reprint when ready.`,
        });
        return;
      }
    }

    // 2. Check Windows physical printers via Get-Printer (exclude virtual PDF/XPS/Fax)
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile',
        '-Command',
        'Get-Printer | Select-Object Name, PrinterStatus | ConvertTo-Json -Compress',
      ]).catch(() => ({ stdout: '' }));

      const parsed = stdout.trim() ? JSON.parse(stdout) : [];
      const physical = (Array.isArray(parsed) ? parsed : [parsed]).filter(
        (p: any) =>
          p?.Name &&
          !/Microsoft Print to PDF|Microsoft XPS Document Writer|Fax|OneNote/i.test(p.Name)
      );

      const configuredMatch = physical.find(
        (p: any) => settings?.printerName && p.Name.toLowerCase() === settings.printerName.toLowerCase()
      );
      const targetPrinter = configuredMatch || physical[0];

      if (!targetPrinter) {
        await prisma.printJob.create({
          data: {
            billId: bill.id,
            documentType: 'CUSTOMER_BILL',
            paperSize,
            printerName: settings?.printerName || 'None',
            status: 'FAILED',
            errorMessage: 'No physical printer connected',
            isReprint,
            printedById: req.user!.id,
          },
        });
        res.json({
          printed: false,
          reason: 'No physical printer connected. Bill saved safely — connect printer and press Reprint (Ctrl+P).',
        });
        return;
      }

      const tmpFile = path.join(os.tmpdir(), `bill-${bill.billNumber}.txt`);
      await fs.writeFile(tmpFile, formatPlainTextReceipt(bill, settings), 'utf8');
      await execFileAsync('powershell', [
        '-NoProfile',
        '-Command',
        `Get-Content -Raw -Path '${tmpFile.replace(/'/g, "''")}' | Out-Printer -Name '${String(targetPrinter.Name).replace(/'/g, "''")}'`,
      ]);
      await fs.unlink(tmpFile).catch(() => {});

      await prisma.printJob.create({
        data: {
          billId: bill.id,
          documentType: 'CUSTOMER_BILL',
          paperSize,
          printerName: targetPrinter.Name,
          status: 'SUCCESS',
          isReprint,
          printedById: req.user!.id,
        },
      });

      res.json({ printed: true, printerName: targetPrinter.Name, mode: 'WINDOWS_SPOOLER' });
      return;
    }

    res.json({
      printed: false,
      reason: 'No direct printer configured. Bill saved safely.',
    });
  } catch (err) {
    next(err);
  }
});

billingRouter.get('/', authenticate, requirePermission('billing', 'read'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const dateFrom = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined;
    const dateTo = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined;

    const bills = await prisma.bill.findMany({
      where: {
        ...(status ? { status: status as any } : {}),
        ...(dateFrom || dateTo
          ? {
              businessDate: {
                ...(dateFrom ? { gte: dateFrom } : {}),
                ...(dateTo ? { lte: dateTo } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { billNumber: { contains: search, mode: 'insensitive' } },
                { customerName: { contains: search, mode: 'insensitive' } },
                { customerMobile: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        items: true,
        packagingItems: true,
        payments: true,
        token: true,
        createdBy: { select: { id: true, fullName: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    res.json(bills.map(serializeBill));
  } catch (err) {
    next(err);
  }
});

billingRouter.get('/held', authenticate, requirePermission('billing', 'read'), async (_req, res, next) => {
  try {
    const held = await prisma.bill.findMany({
      where: { status: 'HELD' },
      include: { items: true },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(held.map(serializeBill));
  } catch (err) {
    next(err);
  }
});

billingRouter.get('/:id', authenticate, requirePermission('billing', 'read'), async (req, res, next) => {
  try {
    const bill = await prisma.bill.findUniqueOrThrow({
      where: { id: String(req.params.id) },
      include: {
        items: true,
        packagingItems: true,
        payments: true,
        billPayments: true,
        cashSettlements: true,
        discounts: true,
        tips: true,
        excessPayments: true,
        refunds: true,
        token: true,
        printJobs: { orderBy: { createdAt: 'desc' } },
        createdBy: { select: { id: true, fullName: true } },
      },
    });
    res.json(serializeBill(bill));
  } catch (err) {
    next(err);
  }
});

/**
 * Creates a COMPLETED or HELD bill in a single serializable-safe transaction.
 * Supports idempotencyKey so repeated clicks or network retries never create duplicate bills.
 */
billingRouter.post('/', authenticate, requirePermission('billing', 'create'), async (req, res, next) => {
  try {
    const input = createBillSchema.parse(req.body);

    if (input.idempotencyKey) {
      const existing = await prisma.bill.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { items: true, payments: true, token: true },
      });
      if (existing) {
        res.status(200).json(serializeBill(existing));
        return;
      }
    }

    const settings = await prisma.businessSetting.findUnique({ where: { id: 'default' } });
    const billPrefix = settings?.billPrefix ?? 'BILL';
    const tokenPrefix = settings?.tokenPrefix ?? 'TKN';
    const businessDate = getBusinessDateOnly();

    const result = await prisma.$transaction(async (tx) => {
      const itemIds = input.items.map((i) => i.itemId);
      const dbItems = await tx.item.findMany({
        where: { id: { in: itemIds }, deletedAt: null },
      });
      const itemMap = new Map(dbItems.map((i) => [i.id, i]));

      const canOverridePrice =
        req.user!.role === 'SUPER_ADMIN' ||
        req.user!.role === 'ADMIN' ||
        req.user!.role === 'MANAGER' ||
        Boolean(req.user!.permissions['items']?.canUpdate);

      const resolvedItems = input.items.map((line) => {
        const dbItem = itemMap.get(line.itemId);
        if (!dbItem) {
          throw new AppError(`Item not found: ${line.itemId}`, 400);
        }
        const unitPrice =
          line.unitPrice !== undefined && canOverridePrice
            ? line.unitPrice
            : Number(dbItem.sellingPrice);
        const addonsTotal = round2((line.addons ?? []).reduce((s, a) => s + a.price, 0));
        const lineDiscount = round2(line.discountAmount ?? 0);
        const totalPrice = round2(Math.max(0, line.quantity * (unitPrice + addonsTotal) - lineDiscount));
        return {
          itemId: dbItem.id,
          itemName: dbItem.name,
          quantity: line.quantity,
          unitPrice,
          addonsTotal,
          addonsJson: line.addons && line.addons.length > 0 ? (line.addons as any) : undefined,
          discountAmount: lineDiscount,
          gstApplicable: dbItem.gstApplicable,
          gstRatePercent: Number(dbItem.gstRatePercent),
          totalPrice,
          remarks: line.remarks ?? null,
        };
      });

      const gstEnabled = input.gstEnabled ?? false;
      const gstRatePercent = gstEnabled ? (input.gstRatePercent ?? Number(settings?.gstRatePercent ?? 5)) : 0;
      const roundingMode = input.roundingMode ?? settings?.roundingMode ?? 'NEAREST';

      // Resolve & deduplicate packaging items (preserve historical price snapshot)
      const pkgInputMap = new Map<string, { quantity: number; isFree?: boolean; isAutoSuggested?: boolean; unitPrice?: number }>();
      for (const pk of input.packagingItems ?? []) {
        const existing = pkgInputMap.get(pk.packagingItemId);
        if (!existing) {
          pkgInputMap.set(pk.packagingItemId, {
            quantity: pk.quantity,
            isFree: pk.isFree,
            isAutoSuggested: pk.isAutoSuggested,
            unitPrice: pk.unitPrice,
          });
        } else {
          existing.quantity = round2(existing.quantity + pk.quantity);
        }
      }

      const pkgIds = Array.from(pkgInputMap.keys());
      const dbPkgItems = pkgIds.length > 0
        ? await tx.packagingItem.findMany({ where: { id: { in: pkgIds }, isEnabled: true } })
        : [];
      const dbPkgMap = new Map(dbPkgItems.map((p) => [p.id, p]));

      const resolvedPackaging = Array.from(pkgInputMap.entries())
        .map(([pkgId, meta]) => {
          const dbPkg = dbPkgMap.get(pkgId);
          if (!dbPkg) return null;
          const isFree = Boolean(meta.isFree || dbPkg.pricingMethod === 'FREE');
          const unitPrice = isFree ? 0 : meta.unitPrice !== undefined ? meta.unitPrice : Number(dbPkg.pricePerUnit);
          const totalPrice = isFree ? 0 : round2(meta.quantity * unitPrice);
          return {
            packagingItemId: dbPkg.id,
            packagingName: dbPkg.name,
            unitPrice,
            quantity: meta.quantity,
            totalPrice,
            isFree,
            isAutoSuggested: Boolean(meta.isAutoSuggested),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const totals = calculateBillTotals({
        items: resolvedItems,
        packagingItems: resolvedPackaging,
        discountType: input.discountType ?? 'NONE',
        discountValue: input.discountValue ?? 0,
        additionalCharges: input.additionalCharges ?? 0,
        gstEnabled,
        gstRatePercent,
        isInterstate: input.isInterstate ?? false,
        roundingMode,
        autoRoundOff:
          input.manualRoundOff !== undefined
            ? false
            : (input.autoRoundOff ?? settings?.autoRoundOff ?? true),
        manualRoundOff: input.manualRoundOff,
      });

      // Enforce cashier discount limit unless manager authorized
      const totalDiscount = round2(totals.discountAmount + totals.itemDiscountTotal);
      if ((req.user!.role === 'CASHIER' || req.user!.role === 'PARCEL') && totalDiscount > 0) {
        const maxPct = Number(settings?.maxCashierDiscountPct ?? 15);
        const maxAmt = Number(settings?.maxCashierDiscountAmt ?? 200);
        const actualPct = totals.subtotal > 0 ? (totalDiscount / totals.subtotal) * 100 : 0;
        if ((actualPct > maxPct || totalDiscount > maxAmt) && !input.managerAuthorizedBy) {
          throw new AppError(
            `Discount exceeds cashier limit (${maxPct}% / ${maxAmt}). Manager authorization required.`,
            403
          );
        }
      }

      const status = input.status ?? 'COMPLETED';
      const splitPayments =
        status === 'COMPLETED' && input.payments && input.payments.length > 0
          ? input.payments.filter((p) => p.amount > 0)
          : null;

      // Only CONFIRMED payments excluding CREDIT_PENDING count as received cash/digital collection
      const paidAmount =
        status === 'HELD'
          ? 0
          : splitPayments
          ? round2(
              splitPayments
                .filter((p) => p.method !== 'CREDIT_PENDING' && p.verificationStatus !== 'FAILED')
                .reduce((s, p) => s + p.amount, 0)
            )
          : input.paymentMethod === 'CREDIT_PENDING'
          ? 0
          : round2(input.paidAmount !== undefined ? input.paidAmount : totals.finalAmount);

      const balanceAmount = round2(Math.max(0, totals.finalAmount - paidAmount));
      const paymentStatus =
        paidAmount >= totals.finalAmount
          ? 'PAID'
          : paidAmount > 0
          ? 'PARTIAL'
          : 'PENDING';

      const cashPaymentEntry = splitPayments?.find((p) => p.method === 'CASH');
      const cashDue = cashPaymentEntry
        ? cashPaymentEntry.amount
        : !splitPayments && (input.paymentMethod ?? settings?.defaultPaymentMethod ?? 'CASH') === 'CASH'
        ? paidAmount
        : 0;
      const cashReceived = round2(input.cashReceived ?? cashDue);
      const changeReturned =
        input.changeHandling === 'RETURNED' || !input.changeHandling
          ? round2(Math.max(0, cashReceived - cashDue))
          : 0;
      const tipAmount = round2(input.tipAmount ?? 0);
      const excessAmount = round2(input.excessAmount ?? 0);

      const billNumber = await generateUniqueBillNumber(tx, billPrefix);

      const bill = await tx.bill.create({
        data: {
          billNumber,
          idempotencyKey: input.idempotencyKey ?? null,
          businessDate,
          customerId: input.customerId ?? null,
          customerName: input.customerName ?? null,
          customerMobile: input.customerMobile ?? null,
          status,
          orderType: input.orderType ?? 'DINE_IN',
          tableNumber: input.tableNumber ?? null,
          paymentStatus,
          subtotal: totals.subtotal,
          packagingTotal: totals.packagingTotal,
          discountType: input.discountType ?? 'NONE',
          discountValue: input.discountValue ?? 0,
          discountAmount: totals.discountAmount,
          itemDiscountTotal: totals.itemDiscountTotal,
          discountReason: input.discountReason ?? null,
          additionalCharges: totals.additionalCharges,
          gstEnabled,
          gstRatePercent,
          isInterstate: input.isInterstate ?? false,
          taxableAmount: totals.taxableAmount,
          taxAmount: totals.taxAmount,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          roundingMode,
          roundOff: totals.roundOff,
          finalAmount: totals.finalAmount,
          paidAmount,
          balanceAmount,
          tipAmount,
          excessAmount,
          cashReceived,
          changeReturned,
          notes: input.notes ?? null,
          createdById: req.user!.id,
          items: {
            create: resolvedItems.map((ri) => ({
              itemId: ri.itemId,
              itemName: ri.itemName,
              quantity: ri.quantity,
              unitPrice: ri.unitPrice,
              discountAmount: ri.discountAmount,
              gstRatePercent: gstEnabled && ri.gstApplicable ? ri.gstRatePercent : 0,
              taxAmount: gstEnabled && ri.gstApplicable ? round2((ri.totalPrice * ri.gstRatePercent) / 100) : 0,
              addonsJson: ri.addonsJson,
              totalPrice: ri.totalPrice,
              remarks: ri.remarks,
            })),
          },
          ...(resolvedPackaging.length > 0
            ? { packagingItems: { create: resolvedPackaging } }
            : {}),
        },
        include: { items: true, packagingItems: true },
      });

      if (status === 'COMPLETED' && resolvedPackaging.length > 0) {
        for (const pk of resolvedPackaging) {
          await tx.packagingTransaction.create({
            data: {
              billId: bill.id,
              packagingItemId: pk.packagingItemId,
              quantity: pk.quantity,
              revenue: pk.totalPrice,
              isFree: pk.isFree,
            },
          });

          const dbPkg = dbPkgMap.get(pk.packagingItemId);
          if (dbPkg && dbPkg.availableQuantity !== null) {
            const deduct = Math.ceil(pk.quantity);
            const newBal = Math.max(0, dbPkg.availableQuantity - deduct);
            await tx.packagingItem.update({
              where: { id: dbPkg.id },
              data: { availableQuantity: newBal },
            });
            await tx.packagingStock.create({
              data: {
                packagingItemId: dbPkg.id,
                changeQty: -deduct,
                balanceAfter: newBal,
                reason: `Bill ${bill.billNumber}`,
              },
            });
          }
        }
      }

      if (status === 'COMPLETED') {
        const paymentRows = splitPayments
          ? splitPayments
          : paidAmount > 0 || input.paymentMethod === 'CREDIT_PENDING'
          ? [
              {
                method: input.paymentMethod ?? (settings?.defaultPaymentMethod ?? 'CASH'),
                amount: input.paymentMethod === 'CREDIT_PENDING' ? totals.finalAmount : paidAmount,
                referenceNumber: input.paymentReference ?? null,
                provider: null,
                verificationStatus: 'CONFIRMED' as const,
                notes: null,
              },
            ]
          : [];

        for (let pIdx = 0; pIdx < paymentRows.length; pIdx++) {
          const p = paymentRows[pIdx];
          const bp = await tx.billPayment.create({
            data: {
              billId: bill.id,
              method: p.method,
              amount: p.amount,
              provider: p.provider ?? null,
              referenceNumber: p.referenceNumber ?? null,
              verificationStatus: p.verificationStatus ?? 'CONFIRMED',
              notes: p.notes ?? null,
              createdById: req.user!.id,
            },
          });
          if (p.method !== 'CREDIT_PENDING' && p.verificationStatus !== 'FAILED') {
            await tx.payment.create({
              data: {
                billId: bill.id,
                amount: p.amount,
                method: p.method,
                reference: p.referenceNumber ?? null,
                createdById: req.user!.id,
              },
            });
            await recordLedgerEntry(tx, {
              idempotencyKey: `bill-${bill.id}-bp-${bp.id}`,
              businessDate,
              paymentMode: p.method,
              direction: 'CREDIT',
              category: 'RESTAURANT_SALE',
              amount: p.amount,
              referenceNumber: p.referenceNumber ?? null,
              billId: bill.id,
              billNumber: bill.billNumber,
              partyName: input.customerName ?? 'Walk-in',
              description: `Bill ${bill.billNumber} (${p.method})`,
              enteredById: req.user!.id,
            });
          }
        }

        if (cashReceived > 0 || cashDue > 0) {
          await tx.cashSettlement.create({
            data: {
              billId: bill.id,
              cashDue,
              cashReceived,
              changeAmount: round2(Math.max(0, cashReceived - cashDue)),
              changeHandling: input.changeHandling ?? 'RETURNED',
              settledById: req.user!.id,
            },
          });
        }

        if (totals.discountAmount > 0) {
          await tx.discountRecord.create({
            data: {
              billId: bill.id,
              scope: 'BILL',
              discountType: input.discountType ?? 'FIXED',
              value: input.discountValue ?? totals.discountAmount,
              amount: totals.discountAmount,
              reason: input.discountReason ?? null,
              authorizedById: input.managerAuthorizedBy ?? null,
              createdById: req.user!.id,
            },
          });
        }

        if (totals.roundOff !== 0) {
          await tx.roundOffTransaction.create({
            data: {
              billId: bill.id,
              roundingMode,
              originalAmount: totals.beforeRoundOff,
              roundedAmount: totals.finalAmount,
              roundOffAmount: totals.roundOff,
            },
          });
        }

        if (tipAmount > 0) {
          await tx.tip.create({
            data: {
              billId: bill.id,
              amount: tipAmount,
              method: 'CASH',
              notes: 'Customer voluntary tip from change',
            },
          });
        }

        if (excessAmount > 0) {
          await tx.excessPayment.create({
            data: {
              billId: bill.id,
              amount: excessAmount,
              status: 'UNALLOCATED',
              notes: 'Unallocated excess payment from customer',
            },
          });
        }

        await tx.paymentAuditLog.create({
          data: {
            billId: bill.id,
            action: 'BILL_PAYMENT_RECORDED',
            details: {
              finalAmount: totals.finalAmount,
              paidAmount,
              balanceAmount,
              tipAmount,
              excessAmount,
              payments: paymentRows,
            } as any,
            userId: req.user!.id,
          },
        });
      }

      // If partial/pending payment on completed bill, track in OutstandingTransaction
      if (status === 'COMPLETED' && balanceAmount > 0) {
        const ref = await generateSequenceNumber(tx, 'outstanding', 'OUT');
        await tx.outstandingTransaction.create({
          data: {
            referenceNumber: ref,
            type: 'CUSTOMER_RECEIVABLE',
            personName: input.customerName || 'Walk-in Customer',
            mobile: input.customerMobile ?? null,
            customerId: input.customerId ?? null,
            originalAmount: totals.finalAmount,
            amountPaid: paidAmount,
            remainingAmount: balanceAmount,
            status: paidAmount > 0 ? 'PARTIAL' : 'OPEN',
            remarks: `Balance from Bill ${bill.billNumber}`,
          },
        });
      }

      let token = null;
      const shouldCreateToken =
        status === 'COMPLETED' && (input.generateToken ?? settings?.tokenEnabled ?? true);

      if (shouldCreateToken) {
        const { tokenNumber, displayToken } = await generateDailyTokenNumber(tx, businessDate, tokenPrefix);
        const itemsSummary = resolvedItems.map((i) => `${i.itemName} x${i.quantity}`).join(', ');
        token = await tx.token.create({
          data: {
            tokenNumber,
            displayToken,
            businessDate,
            billId: bill.id,
            customerName: input.customerName ?? null,
            itemsSummary,
            status: 'PENDING',
          },
        });
      }

      await recordAudit(
        {
          userId: req.user!.id,
          action: status === 'HELD' ? 'HOLD_BILL' : 'CREATE_BILL',
          entity: 'Bill',
          entityId: bill.id,
          newData: { billNumber: bill.billNumber, finalAmount: totals.finalAmount, status },
        },
        tx
      );

      const full = await tx.bill.findUniqueOrThrow({
        where: { id: bill.id },
        include: { items: true, packagingItems: true, payments: true, billPayments: true, token: true },
      });

      return full;
    });

    res.status(201).json(serializeBill(result));
  } catch (err) {
    next(err);
  }
});

billingRouter.post('/:id/resume', authenticate, requirePermission('billing', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const bill = await prisma.bill.findUniqueOrThrow({
      where: { id },
      include: { items: true },
    });
    if (bill.status !== 'HELD') {
      throw new AppError('Only held bills can be resumed', 400);
    }
    res.json(serializeBill(bill));
  } catch (err) {
    next(err);
  }
});

billingRouter.delete('/:id/held', authenticate, requirePermission('billing', 'delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const bill = await prisma.bill.findUniqueOrThrow({ where: { id } });
    if (bill.status !== 'HELD') {
      throw new AppError('Only held bills can be discarded; completed bills must be cancelled with reason', 400);
    }
    await prisma.bill.delete({ where: { id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

billingRouter.post('/:id/cancel', authenticate, requirePermission('billing', 'approve'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { reason } = cancelBillSchema.parse(req.body);
    const existing = await prisma.bill.findUniqueOrThrow({
      where: { id },
      include: { token: true },
    });

    if (existing.status === 'CANCELLED') {
      throw new AppError('Bill is already cancelled', 400);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const b = await tx.bill.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelReason: reason,
          cancelledAt: new Date(),
          cancelledById: req.user!.id,
        },
        include: { items: true, payments: true, token: true },
      });

      const existingPayments = await tx.billPayment.findMany({
        where: { billId: id, verificationStatus: 'CONFIRMED' },
      });
      for (const ep of existingPayments) {
        if (ep.method !== 'CREDIT_PENDING' && Number(ep.amount) > 0) {
          await recordLedgerEntry(tx, {
            idempotencyKey: `cancel-${id}-bp-${ep.id}`,
            businessDate: existing.businessDate,
            paymentMode: ep.method,
            direction: 'DEBIT',
            category: 'REVERSAL',
            amount: Number(ep.amount),
            billId: id,
            billNumber: existing.billNumber,
            partyName: existing.customerName ?? 'Walk-in',
            description: `Reversal for cancelled bill ${existing.billNumber}: ${reason}`,
            enteredById: req.user!.id,
            allowNegativeOverride: true,
          });
        }
      }

      if (existing.token) {
        await tx.token.update({
          where: { id: existing.token.id },
          data: { status: 'CANCELLED' },
        });
      }

      await recordAudit(
        {
          userId: req.user!.id,
          action: 'CANCEL_BILL',
          entity: 'Bill',
          entityId: id,
          reason,
          oldData: { status: existing.status },
          newData: { status: 'CANCELLED' },
        },
        tx
      );

      return b;
    });

    res.json(serializeBill(updated));
  } catch (err) {
    next(err);
  }
});

const addPaymentSchema = z.object({
  amount: z.number().positive(),
  method: paymentMethodEnum,
  reference: z.string().max(120).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

billingRouter.post('/:id/payments', authenticate, requirePermission('billing', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = addPaymentSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUniqueOrThrow({ where: { id } });
      if (bill.status === 'CANCELLED') {
        throw new AppError('Cannot record payment on a cancelled bill', 400);
      }

      await tx.payment.create({
        data: {
          billId: bill.id,
          amount: data.amount,
          method: data.method,
          reference: data.reference ?? null,
          notes: data.notes ?? null,
          createdById: req.user!.id,
        },
      });

      const newPaid = round2(Number(bill.paidAmount) + data.amount);
      const finalAmt = Number(bill.finalAmount);
      const newBalance = round2(Math.max(0, finalAmt - newPaid));
      const newPayStatus = newPaid >= finalAmt ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'PENDING';

      const b = await tx.bill.update({
        where: { id },
        data: {
          paidAmount: newPaid,
          balanceAmount: newBalance,
          paymentStatus: newPayStatus,
          status: 'COMPLETED',
        },
        include: { items: true, payments: true, token: true },
      });

      await recordAudit(
        {
          userId: req.user!.id,
          action: 'ADD_BILL_PAYMENT',
          entity: 'Bill',
          entityId: id,
          newData: data,
        },
        tx
      );

      return b;
    });

    res.json(serializeBill(updated));
  } catch (err) {
    next(err);
  }
});

const printLogSchema = z.object({
  documentType: z.string().default('CUSTOMER_BILL'),
  paperSize: z.enum(['THERMAL_58', 'THERMAL_80', 'A4', 'A5']).default('THERMAL_80'),
  printerName: z.string().optional(),
  status: z.enum(['QUEUED', 'SENT', 'SUCCESS', 'FAILED']),
  errorMessage: z.string().optional().nullable(),
  isReprint: z.boolean().optional(),
});

billingRouter.post('/:id/print-jobs', authenticate, requirePermission('billing', 'print'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = printLogSchema.parse(req.body);
    const job = await prisma.printJob.create({
      data: {
        billId: id,
        documentType: data.documentType,
        paperSize: data.paperSize,
        printerName: data.printerName ?? null,
        status: data.status,
        errorMessage: data.errorMessage ?? null,
        isReprint: data.isReprint ?? false,
        printedById: req.user!.id,
      },
    });
    res.status(201).json(job);
  } catch (err) {
    next(err);
  }
});

billingRouter.get('/print-jobs/history', authenticate, requirePermission('billing', 'read'), async (_req, res, next) => {
  try {
    const jobs = await prisma.printJob.findMany({
      include: {
        bill: { select: { billNumber: true, finalAmount: true } },
        printedBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(jobs);
  } catch (err) {
    next(err);
  }
});

// Post-confirmation auditable payment adjustment (never silently overwrites original)
const adjustPaymentSchema = z.object({
  billPaymentId: z.string().uuid(),
  newAmount: z.number().min(0),
  newMethod: paymentMethodEnum,
  reason: z.string().min(3).max(500),
});

billingRouter.post('/:id/adjust-payment', authenticate, requirePermission('billing', 'approve'), async (req, res, next) => {
  try {
    const billId = String(req.params.id);
    const data = adjustPaymentSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const bp = await tx.billPayment.findUniqueOrThrow({ where: { id: data.billPaymentId } });
      if (bp.billId !== billId) throw new AppError('Payment does not belong to this bill', 400);

      const adj = await tx.paymentAdjustment.create({
        data: {
          billPaymentId: bp.id,
          previousAmount: bp.amount,
          adjustedAmount: data.newAmount,
          previousMethod: bp.method,
          newMethod: data.newMethod,
          reason: data.reason,
          adjustedById: req.user!.id,
        },
      });

      const delta = round2(data.newAmount - Number(bp.amount));
      if (delta !== 0) {
        await tx.billPayment.create({
          data: {
            billId,
            method: data.newMethod,
            amount: delta,
            isAdjustment: true,
            notes: `Adjustment: ${data.reason}`,
            createdById: req.user!.id,
          },
        });
      }

      const bill = await tx.bill.findUniqueOrThrow({ where: { id: billId } });
      const newPaid = round2(Math.max(0, Number(bill.paidAmount) + delta));
      const finalAmt = Number(bill.finalAmount);
      const newBalance = round2(Math.max(0, finalAmt - newPaid));
      await tx.bill.update({
        where: { id: billId },
        data: {
          paidAmount: newPaid,
          balanceAmount: newBalance,
          paymentStatus: newPaid >= finalAmt ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'PENDING',
        },
      });

      await tx.paymentAuditLog.create({
        data: {
          billId,
          action: 'PAYMENT_ADJUSTED',
          details: data as any,
          userId: req.user!.id,
        },
      });

      return adj;
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// Verify or mark a digital payment as FAILED
billingRouter.patch('/:id/payments/:paymentId/verify', authenticate, requirePermission('billing', 'update'), async (req, res, next) => {
  try {
    const billId = String(req.params.id);
    const paymentId = String(req.params.paymentId);
    const { verificationStatus } = z
      .object({ verificationStatus: z.enum(['CONFIRMED', 'FAILED', 'PENDING']) })
      .parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const bp = await tx.billPayment.update({
        where: { id: paymentId },
        data: { verificationStatus },
      });

      const allPayments = await tx.billPayment.findMany({ where: { billId } });
      const confirmedPaid = round2(
        allPayments
          .filter((p) => p.method !== 'CREDIT_PENDING' && p.verificationStatus === 'CONFIRMED')
          .reduce((s, p) => s + Number(p.amount), 0)
      );
      const bill = await tx.bill.findUniqueOrThrow({ where: { id: billId } });
      const finalAmt = Number(bill.finalAmount);
      const newBalance = round2(Math.max(0, finalAmt - confirmedPaid));

      await tx.bill.update({
        where: { id: billId },
        data: {
          paidAmount: confirmedPaid,
          balanceAmount: newBalance,
          paymentStatus: confirmedPaid >= finalAmt ? 'PAID' : confirmedPaid > 0 ? 'PARTIAL' : 'PENDING',
        },
      });

      await tx.paymentAuditLog.create({
        data: {
          billId,
          action: `PAYMENT_${verificationStatus}`,
          details: { paymentId, verificationStatus },
          userId: req.user!.id,
        },
      });

      return bp;
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// Refund endpoint
const refundSchema = z.object({
  amount: z.number().positive(),
  method: paymentMethodEnum,
  reason: z.string().min(3).max(500),
  billPaymentId: z.string().uuid().optional().nullable(),
});

billingRouter.post('/:id/refund', authenticate, requirePermission('billing', 'approve'), async (req, res, next) => {
  try {
    const billId = String(req.params.id);
    const data = refundSchema.parse(req.body);

    const refund = await prisma.$transaction(async (tx) => {
      const bill = await tx.bill.findUniqueOrThrow({ where: { id: billId } });
      if (data.amount > Number(bill.paidAmount)) {
        throw new AppError('Refund amount cannot exceed paid amount', 400);
      }

      const ref = await tx.paymentRefund.create({
        data: {
          billId,
          billPaymentId: data.billPaymentId ?? null,
          amount: data.amount,
          method: data.method,
          reason: data.reason,
          refundedById: req.user!.id,
        },
      });

      await recordLedgerEntry(tx, {
        idempotencyKey: `refund-${ref.id}`,
        paymentMode: data.method,
        direction: 'DEBIT',
        category: 'CUSTOMER_REFUND',
        amount: data.amount,
        billId,
        billNumber: bill.billNumber,
        partyName: bill.customerName ?? 'Walk-in',
        description: `Refund for ${bill.billNumber}: ${data.reason}`,
        enteredById: req.user!.id,
        allowNegativeOverride: true,
      });

      const newPaid = round2(Math.max(0, Number(bill.paidAmount) - data.amount));
      const finalAmt = Number(bill.finalAmount);
      await tx.bill.update({
        where: { id: billId },
        data: {
          paidAmount: newPaid,
          balanceAmount: round2(Math.max(0, finalAmt - newPaid)),
          paymentStatus: newPaid >= finalAmt ? 'PAID' : newPaid > 0 ? 'PARTIAL' : 'PENDING',
        },
      });

      await tx.paymentAuditLog.create({
        data: {
          billId,
          action: 'PAYMENT_REFUNDED',
          details: data as any,
          userId: req.user!.id,
        },
      });

      return ref;
    });

    res.status(201).json(refund);
  } catch (err) {
    next(err);
  }
});
