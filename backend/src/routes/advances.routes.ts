import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { advanceSchema, round2 } from '@pos/shared';
import { generateSequenceNumber } from '../lib/sequence.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const advancesRouter = Router();

advancesRouter.get('/', authenticate, requirePermission('advances', 'read'), async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;

    const advances = await prisma.advance.findMany({
      where: {
        ...(category ? { category: category as any } : {}),
        ...(status ? { status: status as any } : {}),
      },
      include: {
        employee: { select: { name: true } },
        customer: { select: { name: true } },
        supplier: { select: { name: true } },
        adjustments: true,
      },
      orderBy: { date: 'desc' },
      take: 300,
    });

    res.json(
      advances.map((a) => ({
        ...a,
        amount: Number(a.amount),
        adjustedAmount: Number(a.adjustedAmount),
        remainingAmount: Number(a.remainingAmount),
      }))
    );
  } catch (err) {
    next(err);
  }
});

advancesRouter.post('/', authenticate, requirePermission('advances', 'create'), async (req, res, next) => {
  try {
    const data = advanceSchema.parse(req.body);
    const direction = data.category === 'CUSTOMER_ADVANCE' ? 'RECEIVED' : 'GIVEN';

    const created = await prisma.$transaction(async (tx) => {
      const advanceNumber = await generateSequenceNumber(tx, 'advance', 'ADV');
      const adv = await tx.advance.create({
        data: {
          advanceNumber,
          personName: data.personName,
          mobile: data.mobile ?? null,
          category: data.category,
          direction,
          amount: data.amount,
          adjustedAmount: 0,
          remainingAmount: data.amount,
          date: new Date(`${data.date.slice(0, 10)}T00:00:00.000Z`),
          paymentMethod: data.paymentMethod,
          employeeId: data.employeeId ?? null,
          customerId: data.customerId ?? null,
          supplierId: data.supplierId ?? null,
          orderId: data.orderId ?? null,
          remarks: data.remarks ?? null,
        },
      });
      await recordLedgerEntry(tx, {
        idempotencyKey: `advance-${adv.id}`,
        businessDate: adv.date,
        paymentMode: adv.paymentMethod,
        direction: direction === 'RECEIVED' ? 'CREDIT' : 'DEBIT',
        category: data.category === 'CUSTOMER_ADVANCE' ? 'CUSTOMER_ADVANCE' : 'STAFF_ADVANCE',
        amount: data.amount,
        referenceNumber: advanceNumber,
        partyName: data.personName,
        description: `${data.category} (${direction}) - ${data.personName}`,
        enteredById: req.user!.id,
        allowNegativeOverride: true,
      });
      return adv;
    });

    res.status(201).json({
      ...created,
      amount: Number(created.amount),
      remainingAmount: Number(created.remainingAmount),
    });
  } catch (err) {
    next(err);
  }
});

const adjustSchema = z.object({
  amount: z.number().positive(),
  reference: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  refund: z.boolean().optional(),
});

advancesRouter.post('/:id/adjust', authenticate, requirePermission('advances', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = adjustSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const adv = await tx.advance.findUniqueOrThrow({ where: { id } });
      const rem = Number(adv.remainingAmount);
      if (data.amount > rem) {
        throw new AppError(`Adjustment exceeds remaining advance (${rem})`, 400);
      }

      await tx.advanceAdjustment.create({
        data: {
          advanceId: id,
          amount: data.amount,
          reference: data.reference ?? null,
          notes: data.notes ?? (data.refund ? 'Refunded' : 'Adjusted'),
        },
      });

      const newAdj = round2(Number(adv.adjustedAmount) + data.amount);
      const newRem = round2(Number(adv.amount) - newAdj);
      const status = data.refund && newRem <= 0 ? 'REFUNDED' : newRem <= 0 ? 'FULLY_ADJUSTED' : 'PARTIALLY_ADJUSTED';

      return tx.advance.update({
        where: { id },
        data: {
          adjustedAmount: newAdj,
          remainingAmount: newRem,
          status,
        },
        include: { adjustments: true },
      });
    });

    res.json({
      ...updated,
      amount: Number(updated.amount),
      adjustedAmount: Number(updated.adjustedAmount),
      remainingAmount: Number(updated.remainingAmount),
    });
  } catch (err) {
    next(err);
  }
});
