import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { customerSchema } from '@pos/shared';

export const customersRouter = Router();

customersRouter.get('/', authenticate, requirePermission('customers', 'read'), async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const customers = await prisma.customer.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { mobile: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: {
        bills: {
          where: { status: 'COMPLETED' },
          select: { id: true, finalAmount: true, balanceAmount: true, createdAt: true },
        },
        outstandingTransactions: {
          where: { status: { not: 'SETTLED' } },
          select: { remainingAmount: true },
        },
      },
      orderBy: { name: 'asc' },
      take: 200,
    });

    res.json(
      customers.map((c) => {
        const totalPurchaseValue = c.bills.reduce((s, b) => s + Number(b.finalAmount), 0);
        const pendingBalance = c.outstandingTransactions.reduce((s, o) => s + Number(o.remainingAmount), 0);
        return {
          id: c.id,
          name: c.name,
          mobile: c.mobile,
          address: c.address,
          customerType: c.customerType,
          notes: c.notes,
          previousOrdersCount: c.bills.length,
          totalPurchaseValue,
          pendingBalance,
          createdAt: c.createdAt,
        };
      })
    );
  } catch (err) {
    next(err);
  }
});

customersRouter.get('/:id', authenticate, requirePermission('customers', 'read'), async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUniqueOrThrow({
      where: { id: String(req.params.id) },
      include: {
        bills: { orderBy: { createdAt: 'desc' }, take: 50 },
        orders: { orderBy: { deliveryDate: 'desc' }, take: 50 },
        advances: { orderBy: { date: 'desc' } },
        outstandingTransactions: { include: { payments: true } },
      },
    });
    res.json(customer);
  } catch (err) {
    next(err);
  }
});

customersRouter.post('/', authenticate, requirePermission('customers', 'create'), async (req, res, next) => {
  try {
    const data = customerSchema.parse(req.body);
    const created = await prisma.customer.create({
      data: {
        name: data.name,
        mobile: data.mobile,
        address: data.address ?? null,
        customerType: data.customerType ?? 'REGULAR',
        notes: data.notes ?? null,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

customersRouter.put('/:id', authenticate, requirePermission('customers', 'update'), async (req, res, next) => {
  try {
    const data = customerSchema.partial().parse(req.body);
    const updated = await prisma.customer.update({
      where: { id: String(req.params.id) },
      data,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});
