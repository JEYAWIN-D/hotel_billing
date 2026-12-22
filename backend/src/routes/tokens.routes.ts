import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { getBusinessDateOnly } from '../lib/sequence.js';

export const tokensRouter = Router();

tokensRouter.get('/', authenticate, requirePermission('tokens', 'read'), async (req, res, next) => {
  try {
    const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
    const businessDate = dateStr ? getBusinessDateOnly(new Date(dateStr)) : getBusinessDateOnly();
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const tokens = await prisma.token.findMany({
      where: {
        ...(req.query.allDates === 'true' ? {} : { businessDate }),
        ...(status ? { status: status as any } : {}),
        ...(search
          ? {
              OR: [
                { displayToken: { contains: search, mode: 'insensitive' } },
                { customerName: { contains: search, mode: 'insensitive' } },
                { bill: { billNumber: { contains: search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        bill: {
          select: {
            id: true,
            billNumber: true,
            finalAmount: true,
            createdAt: true,
            items: true,
          },
        },
      },
      orderBy: { tokenNumber: 'desc' },
      take: 200,
    });

    res.json(tokens);
  } catch (err) {
    next(err);
  }
});

const statusSchema = z.object({
  status: z.enum(['PENDING', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED']),
});

tokensRouter.patch('/:id/status', authenticate, requirePermission('tokens', 'update'), async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    const updated = await prisma.token.update({
      where: { id: String(req.params.id) },
      data: { status },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

tokensRouter.post('/:id/reprint', authenticate, requirePermission('tokens', 'print'), async (req, res, next) => {
  try {
    const updated = await prisma.token.update({
      where: { id: String(req.params.id) },
      data: { printedCount: { increment: 1 } },
      include: { bill: { include: { items: true } } },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});
