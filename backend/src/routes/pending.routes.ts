import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { round2 } from '@pos/shared';
import { generateSequenceNumber } from '../lib/sequence.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAudit } from '../lib/audit.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const pendingRouter = Router();

pendingRouter.get('/', authenticate, requirePermission('pending', 'read'), async (req, res, next) => {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;

    const list = await prisma.outstandingTransaction.findMany({
      where: {
        ...(type ? { type: type as any } : {}),
        ...(status ? { status: status as any } : {}),
      },
      include: { payments: { orderBy: { paidAt: 'desc' } } },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      take: 300,
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    res.json(
      list.map((o) => ({
        ...o,
        originalAmount: Number(o.originalAmount),
        amountPaid: Number(o.amountPaid),
        remainingAmount: Number(o.remainingAmount),
        isOverdue: Boolean(o.dueDate && o.status !== 'SETTLED' && new Date(o.dueDate) < today),
        payments: o.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
      }))
    );
  } catch (err) {
    next(err);
  }
});

const createPendingSchema = z.object({
  type: z.enum([
    'CUSTOMER_RECEIVABLE',
    'SUPPLIER_PAYABLE',
    'EMPLOYEE_WAGE_PAYABLE',
    'OTHER_RECEIVABLE',
    'OTHER_PAYABLE',
  ]),
  personName: z.string().min(1).max(120),
  mobile: z.string().max(20).optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  originalAmount: z.number().positive(),
  dueDate: z.string().optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
});

pendingRouter.post('/', authenticate, requirePermission('pending', 'create'), async (req, res, next) => {
  try {
    const data = createPendingSchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const referenceNumber = await generateSequenceNumber(tx, 'outstanding', 'OUT');
      return tx.outstandingTransaction.create({
        data: {
          referenceNumber,
          type: data.type,
          personName: data.personName,
          mobile: data.mobile ?? null,
          customerId: data.customerId ?? null,
          supplierId: data.supplierId ?? null,
          originalAmount: data.originalAmount,
          amountPaid: 0,
          remainingAmount: data.originalAmount,
          dueDate: data.dueDate ? new Date(`${data.dueDate.slice(0, 10)}T00:00:00.000Z`) : null,
          status: 'OPEN',
          remarks: data.remarks ?? null,
        },
      });
    });
    res.status(201).json({
      ...created,
      originalAmount: Number(created.originalAmount),
      remainingAmount: Number(created.remainingAmount),
    });
  } catch (err) {
    next(err);
  }
});

const paySchema = z.object({
  amount: z.number().positive(),
  method: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
  reference: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

pendingRouter.post('/:id/payments', authenticate, requirePermission('pending', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = paySchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const out = await tx.outstandingTransaction.findUniqueOrThrow({ where: { id } });
      const rem = Number(out.remainingAmount);
      if (data.amount > rem) {
        throw new AppError(`Payment (${data.amount}) exceeds remaining balance (${rem})`, 400);
      }

      const op = await tx.outstandingPayment.create({
        data: {
          outstandingId: id,
          amount: data.amount,
          method: data.method,
          reference: data.reference ?? null,
          notes: data.notes ?? null,
        },
      });

      const isReceivable =
        out.type === 'CUSTOMER_RECEIVABLE' || out.type === 'OTHER_RECEIVABLE';
      await recordLedgerEntry(tx, {
        idempotencyKey: `outstanding-${op.id}`,
        paymentMode: data.method,
        direction: isReceivable ? 'CREDIT' : 'DEBIT',
        category: isReceivable ? 'BILL_COLLECTION' : 'SUPPLIER_PAYMENT',
        amount: data.amount,
        referenceNumber: data.reference ?? out.referenceNumber,
        partyName: out.personName,
        description: `Pending settlement (${out.referenceNumber}) - ${out.personName}`,
        enteredById: req.user!.id,
        allowNegativeOverride: true,
      });

      const newPaid = round2(Number(out.amountPaid) + data.amount);
      const newRem = round2(Number(out.originalAmount) - newPaid);
      const status = newRem <= 0 ? 'SETTLED' : 'PARTIAL';

      const resOut = await tx.outstandingTransaction.update({
        where: { id },
        data: { amountPaid: newPaid, remainingAmount: newRem, status },
        include: { payments: { orderBy: { paidAt: 'desc' } } },
      });

      await recordAudit(
        {
          userId: req.user!.id,
          action: 'RECORD_OUTSTANDING_PAYMENT',
          entity: 'OutstandingTransaction',
          entityId: id,
          newData: data,
        },
        tx
      );

      return resOut;
    });

    res.json({
      ...updated,
      originalAmount: Number(updated.originalAmount),
      amountPaid: Number(updated.amountPaid),
      remainingAmount: Number(updated.remainingAmount),
    });
  } catch (err) {
    next(err);
  }
});
