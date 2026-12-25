import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { round2, supplierSchema } from '@pos/shared';
import { generateSequenceNumber } from '../lib/sequence.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const suppliersRouter = Router();

suppliersRouter.get('/', authenticate, requirePermission('suppliers', 'read'), async (_req, res, next) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      include: {
        purchases: { orderBy: { purchaseDate: 'desc' } },
        payments: { orderBy: { paymentDate: 'desc' } },
      },
      orderBy: { name: 'asc' },
    });

    res.json(
      suppliers.map((s) => {
        const totalPayable = round2(s.purchases.reduce((sum, p) => sum + Number(p.totalAmount), 0));
        const totalPaidFromPurchases = round2(s.purchases.reduce((sum, p) => sum + Number(p.paidAmount), 0));
        const totalDirectPayments = round2(s.payments.reduce((sum, p) => sum + Number(p.amount), 0));
        const amountPaid = round2(totalPaidFromPurchases + totalDirectPayments);
        const remainingBalance = round2(Math.max(0, totalPayable - amountPaid));
        return {
          ...s,
          totalPayable,
          amountPaid,
          remainingBalance,
        };
      })
    );
  } catch (err) {
    next(err);
  }
});

suppliersRouter.post('/', authenticate, requirePermission('suppliers', 'create'), async (req, res, next) => {
  try {
    const data = supplierSchema.parse(req.body);
    const created = await prisma.supplier.create({ data });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

const purchaseSchema = z.object({
  invoiceRef: z.string().optional().nullable(),
  description: z.string().min(1),
  totalAmount: z.number().positive(),
  paidAmount: z.number().min(0).default(0),
  purchaseDate: z.string(),
  notes: z.string().optional().nullable(),
});

suppliersRouter.post('/:id/purchases', authenticate, requirePermission('suppliers', 'create'), async (req, res, next) => {
  try {
    const supplierId = String(req.params.id);
    const data = purchaseSchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.findUniqueOrThrow({ where: { id: supplierId } });
      const purchase = await tx.supplierPurchase.create({
        data: {
          supplierId,
          invoiceRef: data.invoiceRef ?? null,
          description: data.description,
          totalAmount: data.totalAmount,
          paidAmount: data.paidAmount,
          purchaseDate: new Date(`${data.purchaseDate.slice(0, 10)}T00:00:00.000Z`),
          notes: data.notes ?? null,
        },
      });
      const rem = round2(data.totalAmount - data.paidAmount);
      if (rem > 0) {
        const ref = await generateSequenceNumber(tx, 'outstanding', 'OUT');
        await tx.outstandingTransaction.create({
          data: {
            referenceNumber: ref,
            type: 'SUPPLIER_PAYABLE',
            personName: supplier.name,
            mobile: supplier.mobile,
            supplierId,
            originalAmount: data.totalAmount,
            amountPaid: data.paidAmount,
            remainingAmount: rem,
            status: data.paidAmount > 0 ? 'PARTIAL' : 'OPEN',
            remarks: `Supplier purchase: ${data.description}`,
          },
        });
      }
      return purchase;
    });
    res.status(201).json({ ...created, totalAmount: Number(created.totalAmount), paidAmount: Number(created.paidAmount) });
  } catch (err) {
    next(err);
  }
});

const supPaymentSchema = z.object({
  amount: z.number().positive(),
  method: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
  reference: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

suppliersRouter.post('/:id/payments', authenticate, requirePermission('suppliers', 'update'), async (req, res, next) => {
  try {
    const supplierId = String(req.params.id);
    const data = supPaymentSchema.parse(req.body);
    const payment = await prisma.$transaction(async (tx) => {
      const sup = await tx.supplier.findUniqueOrThrow({ where: { id: supplierId } });
      const sp = await tx.supplierPayment.create({
        data: {
          supplierId,
          amount: data.amount,
          method: data.method,
          reference: data.reference ?? null,
          notes: data.notes ?? null,
        },
      });
      await recordLedgerEntry(tx, {
        idempotencyKey: `suppay-${sp.id}`,
        paymentMode: data.method,
        direction: 'DEBIT',
        category: 'SUPPLIER_PAYMENT',
        amount: data.amount,
        referenceNumber: data.reference ?? null,
        partyName: sup.name,
        description: `Supplier payment to ${sup.name}`,
        enteredById: req.user!.id,
        allowNegativeOverride: true,
      });
      return sp;
    });
    res.status(201).json({ ...payment, amount: Number(payment.amount) });
  } catch (err) {
    next(err);
  }
});
