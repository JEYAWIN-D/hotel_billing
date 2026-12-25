import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { expenseSchema } from '@pos/shared';
import { generateSequenceNumber } from '../lib/sequence.js';
import { recordAudit } from '../lib/audit.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const expensesRouter = Router();

expensesRouter.get('/', authenticate, requirePermission('expenses', 'read'), async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined;
    const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const expenses = await prisma.expense.findMany({
      where: {
        deletedAt: null,
        ...(category ? { category: category as any } : {}),
        ...(from || to
          ? {
              expenseDate: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { description: { contains: search, mode: 'insensitive' } },
                { paidTo: { contains: search, mode: 'insensitive' } },
                { expenseNumber: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { enteredBy: { select: { fullName: true } } },
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      take: 300,
    });

    res.json(expenses.map((e) => ({ ...e, amount: Number(e.amount) })));
  } catch (err) {
    next(err);
  }
});

expensesRouter.post('/', authenticate, requirePermission('expenses', 'create'), async (req, res, next) => {
  try {
    const data = expenseSchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const expenseNumber = await generateSequenceNumber(tx, 'expense', 'EXP');
      const exp = await tx.expense.create({
        data: {
          expenseNumber,
          category: data.category,
          description: data.description,
          amount: data.amount,
          paymentMethod: data.paymentMethod,
          expenseDate: new Date(`${data.expenseDate.slice(0, 10)}T00:00:00.000Z`),
          paidTo: data.paidTo ?? null,
          notes: data.notes ?? null,
          receiptUrl: data.receiptUrl ?? null,
          enteredById: req.user!.id,
        },
      });
      await recordLedgerEntry(tx, {
        idempotencyKey: `expense-${exp.id}`,
        businessDate: exp.expenseDate,
        paymentMode: exp.paymentMethod,
        direction: 'DEBIT',
        category: data.category,
        amount: data.amount,
        referenceNumber: exp.expenseNumber,
        partyName: data.paidTo ?? null,
        description: `Expense ${exp.expenseNumber}: ${data.description}`,
        enteredById: req.user!.id,
        allowNegativeOverride: true,
      });

      await recordAudit(
        {
          userId: req.user!.id,
          action: 'CREATE_EXPENSE',
          entity: 'Expense',
          entityId: exp.id,
          newData: { expenseNumber, amount: data.amount, category: data.category },
        },
        tx
      );
      return exp;
    });
    res.status(201).json({ ...created, amount: Number(created.amount) });
  } catch (err) {
    next(err);
  }
});

expensesRouter.put('/:id', authenticate, requirePermission('expenses', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = expenseSchema.partial().parse(req.body);
    const updated = await prisma.expense.update({
      where: { id },
      data: {
        ...data,
        ...(data.expenseDate ? { expenseDate: new Date(`${data.expenseDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
      },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'UPDATE_EXPENSE',
      entity: 'Expense',
      entityId: id,
      newData: data,
    });
    res.json({ ...updated, amount: Number(updated.amount) });
  } catch (err) {
    next(err);
  }
});

expensesRouter.delete('/:id', authenticate, requirePermission('expenses', 'delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.expense.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'DELETE_EXPENSE',
      entity: 'Expense',
      entityId: id,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
