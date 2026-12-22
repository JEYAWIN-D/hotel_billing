import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { round2 } from '@pos/shared';

export const packagingRouter = Router();

packagingRouter.get('/categories', authenticate, async (_req, res, next) => {
  try {
    const categories = await prisma.packagingCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    res.json(categories);
  } catch (err) {
    next(err);
  }
});

packagingRouter.post('/categories', authenticate, requirePermission('items', 'create'), async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().min(1).max(100),
        description: z.string().max(255).optional().nullable(),
        sortOrder: z.number().int().min(0).optional(),
      })
      .parse(req.body);
    const created = await prisma.packagingCategory.create({ data });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

packagingRouter.get('/items', authenticate, async (req, res, next) => {
  try {
    const enabledOnly = req.query.enabledOnly === 'true';
    const orderType = typeof req.query.orderType === 'string' ? req.query.orderType : undefined;
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;

    const items = await prisma.packagingItem.findMany({
      where: {
        ...(enabledOnly ? { isEnabled: true } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(orderType ? { applicableOrderTypes: { has: orderType as any } } : {}),
      },
      include: { category: { select: { id: true, name: true } } },
      orderBy: [{ category: { sortOrder: 'asc' } }, { name: 'asc' }],
    });

    res.json(
      items.map((i) => ({
        ...i,
        pricePerUnit: Number(i.pricePerUnit),
        isLowStock:
          i.availableQuantity !== null &&
          i.lowStockAlertAt !== null &&
          i.availableQuantity <= i.lowStockAlertAt,
      }))
    );
  } catch (err) {
    next(err);
  }
});

const pkgItemSchema = z.object({
  name: z.string().min(1).max(120),
  categoryId: z.string().uuid(),
  description: z.string().max(500).optional().nullable(),
  pricePerUnit: z.number().min(0),
  pricingMethod: z.enum(['PER_PIECE', 'PER_BAG', 'PER_PARCEL', 'PER_ORDER', 'FREE']),
  applicableOrderTypes: z.array(z.enum(['DINE_IN', 'PARCEL', 'DELIVERY', 'SCHEDULED'])).min(1),
  availableQuantity: z.number().int().min(0).optional().nullable(),
  lowStockAlertAt: z.number().int().min(0).optional().nullable(),
  isMandatory: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
});

packagingRouter.post('/items', authenticate, requirePermission('items', 'create'), async (req, res, next) => {
  try {
    const data = pkgItemSchema.parse(req.body);
    const created = await prisma.packagingItem.create({
      data: {
        ...data,
        pricePerUnit: data.pricingMethod === 'FREE' ? 0 : data.pricePerUnit,
      },
      include: { category: { select: { id: true, name: true } } },
    });
    res.status(201).json({ ...created, pricePerUnit: Number(created.pricePerUnit) });
  } catch (err) {
    next(err);
  }
});

packagingRouter.put('/items/:id', authenticate, requirePermission('items', 'update'), async (req, res, next) => {
  try {
    const data = pkgItemSchema.partial().parse(req.body);
    const updated = await prisma.packagingItem.update({
      where: { id: String(req.params.id) },
      data: {
        ...data,
        ...(data.pricingMethod === 'FREE' ? { pricePerUnit: 0 } : {}),
      },
      include: { category: { select: { id: true, name: true } } },
    });
    res.json({ ...updated, pricePerUnit: Number(updated.pricePerUnit) });
  } catch (err) {
    next(err);
  }
});

packagingRouter.patch('/items/:id/toggle', authenticate, requirePermission('items', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.packagingItem.findUniqueOrThrow({ where: { id } });
    const updated = await prisma.packagingItem.update({
      where: { id },
      data: { isEnabled: !existing.isEnabled },
    });
    res.json({ ...updated, pricePerUnit: Number(updated.pricePerUnit) });
  } catch (err) {
    next(err);
  }
});

packagingRouter.get('/item-configs', authenticate, async (_req, res, next) => {
  try {
    const configs = await prisma.packagingConfiguration.findMany({
      include: {
        item: { select: { id: true, name: true } },
        packagingItem: {
          include: { category: { select: { name: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(
      configs.map((c) => ({
        ...c,
        defaultQtyPerUnit: Number(c.defaultQtyPerUnit),
        packagingItem: {
          ...c.packagingItem,
          pricePerUnit: Number(c.packagingItem.pricePerUnit),
        },
      }))
    );
  } catch (err) {
    next(err);
  }
});

packagingRouter.post('/item-configs', authenticate, requirePermission('items', 'create'), async (req, res, next) => {
  try {
    const data = z
      .object({
        itemId: z.string().uuid(),
        packagingItemId: z.string().uuid(),
        defaultQtyPerUnit: z.number().positive().default(1),
        isMandatory: z.boolean().default(false),
      })
      .parse(req.body);

    const created = await prisma.packagingConfiguration.upsert({
      where: { itemId_packagingItemId: { itemId: data.itemId, packagingItemId: data.packagingItemId } },
      update: { defaultQtyPerUnit: data.defaultQtyPerUnit, isMandatory: data.isMandatory },
      create: data,
    });
    res.status(201).json({ ...created, defaultQtyPerUnit: Number(created.defaultQtyPerUnit) });
  } catch (err) {
    next(err);
  }
});

packagingRouter.delete('/item-configs/:id', authenticate, requirePermission('items', 'delete'), async (req, res, next) => {
  try {
    await prisma.packagingConfiguration.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

packagingRouter.post('/stock/adjust', authenticate, requirePermission('items', 'update'), async (req, res, next) => {
  try {
    const data = z
      .object({
        packagingItemId: z.string().uuid(),
        changeQty: z.number().int(),
        reason: z.string().min(2).max(200),
      })
      .parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.packagingItem.findUniqueOrThrow({ where: { id: data.packagingItemId } });
      const newBal = Math.max(0, (item.availableQuantity ?? 0) + data.changeQty);
      await tx.packagingStock.create({
        data: {
          packagingItemId: item.id,
          changeQty: data.changeQty,
          balanceAfter: newBal,
          reason: data.reason,
        },
      });
      return tx.packagingItem.update({
        where: { id: item.id },
        data: { availableQuantity: newBal },
      });
    });

    res.json({ ...updated, pricePerUnit: Number(updated.pricePerUnit) });
  } catch (err) {
    next(err);
  }
});

packagingRouter.get('/reports', authenticate, requirePermission('reports', 'read'), async (req, res, next) => {
  try {
    const range = typeof req.query.range === 'string' ? req.query.range : 'month';
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0));
    let start = todayStart;
    const end = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999));

    if (range === 'week') {
      start = new Date(todayStart);
      start.setUTCDate(start.getUTCDate() - 6);
    } else if (range === 'month') {
      start = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1, 0, 0, 0));
    } else if (range === 'custom' && typeof req.query.from === 'string' && typeof req.query.to === 'string') {
      start = new Date(`${req.query.from.slice(0, 10)}T00:00:00.000Z`);
    }

    const [txns, allItems] = await Promise.all([
      prisma.packagingTransaction.findMany({
        where: {
          createdAt: { gte: start, lte: end },
          bill: { status: 'COMPLETED' },
        },
        include: {
          packagingItem: { include: { category: { select: { name: true } } } },
        },
      }),
      prisma.packagingItem.findMany({
        include: { category: { select: { name: true } } },
      }),
    ]);

    let totalRevenue = 0;
    let totalQuantity = 0;
    let freeQty = 0;
    let paidQty = 0;

    const byCategory = new Map<string, { category: string; quantity: number; revenue: number }>();
    const byItem = new Map<string, { name: string; category: string; quantity: number; revenue: number; freeQty: number; paidQty: number }>();

    for (const t of txns) {
      const q = Number(t.quantity);
      const rev = Number(t.revenue);
      const cat = t.packagingItem.category.name;
      const name = t.packagingItem.name;

      totalQuantity = round2(totalQuantity + q);
      totalRevenue = round2(totalRevenue + rev);
      if (t.isFree || rev === 0) freeQty = round2(freeQty + q);
      else paidQty = round2(paidQty + q);

      const cRow = byCategory.get(cat) ?? { category: cat, quantity: 0, revenue: 0 };
      cRow.quantity = round2(cRow.quantity + q);
      cRow.revenue = round2(cRow.revenue + rev);
      byCategory.set(cat, cRow);

      const iRow = byItem.get(name) ?? { name, category: cat, quantity: 0, revenue: 0, freeQty: 0, paidQty: 0 };
      iRow.quantity = round2(iRow.quantity + q);
      iRow.revenue = round2(iRow.revenue + rev);
      if (t.isFree || rev === 0) iRow.freeQty = round2(iRow.freeQty + q);
      else iRow.paidQty = round2(iRow.paidQty + q);
      byItem.set(name, iRow);
    }

    const lowStockAlerts = allItems
      .filter((i) => i.availableQuantity !== null && i.lowStockAlertAt !== null && i.availableQuantity <= i.lowStockAlertAt)
      .map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category.name,
        availableQuantity: i.availableQuantity,
        lowStockAlertAt: i.lowStockAlertAt,
      }));

    res.json({
      totalRevenue,
      totalQuantity,
      freeQty,
      paidQty,
      byCategory: Array.from(byCategory.values()),
      byItem: Array.from(byItem.values()),
      lowStockAlerts,
    });
  } catch (err) {
    next(err);
  }
});
