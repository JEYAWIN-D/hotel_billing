import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { categorySchema, itemSchema } from '@pos/shared';
import { recordAudit } from '../lib/audit.js';

export const catalogRouter = Router();

catalogRouter.get('/categories', authenticate, async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    res.json(categories);
  } catch (err) {
    next(err);
  }
});

catalogRouter.post('/categories', authenticate, requirePermission('items', 'create'), async (req, res, next) => {
  try {
    const data = categorySchema.parse(req.body);
    const created = await prisma.category.create({ data });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

catalogRouter.put('/categories/:id', authenticate, requirePermission('items', 'update'), async (req, res, next) => {
  try {
    const data = categorySchema.partial().parse(req.body);
    const updated = await prisma.category.update({
      where: { id: String(req.params.id) },
      data,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

catalogRouter.get('/items', authenticate, async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : '';
    const onlyAvailable = req.query.available === 'true';
    const frequentOnly = req.query.frequent === 'true';

    const items = await prisma.item.findMany({
      where: {
        deletedAt: null,
        ...(categoryId ? { categoryId } : {}),
        ...(onlyAvailable ? { isAvailable: true } : {}),
        ...(frequentOnly ? { isFrequent: true } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { barcode: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { category: { select: { id: true, name: true } } },
      orderBy: [{ isFrequent: 'desc' }, { name: 'asc' }],
    });

    res.json(
      items.map((i) => ({
        ...i,
        sellingPrice: Number(i.sellingPrice),
        purchaseCost: i.purchaseCost ? Number(i.purchaseCost) : null,
      }))
    );
  } catch (err) {
    next(err);
  }
});

catalogRouter.post('/items', authenticate, requirePermission('items', 'create'), async (req, res, next) => {
  try {
    const data = itemSchema.parse(req.body);
    const created = await prisma.item.create({
      data: {
        name: data.name,
        categoryId: data.categoryId,
        sellingPrice: data.sellingPrice,
        purchaseCost: data.purchaseCost ?? null,
        description: data.description ?? null,
        imageUrl: data.imageUrl ?? null,
        isAvailable: data.isAvailable ?? true,
        isFrequent: data.isFrequent ?? false,
        barcode: data.barcode ?? null,
      },
      include: { category: { select: { id: true, name: true } } },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'CREATE_ITEM',
      entity: 'Item',
      entityId: created.id,
      newData: created,
    });
    res.status(201).json({
      ...created,
      sellingPrice: Number(created.sellingPrice),
      purchaseCost: created.purchaseCost ? Number(created.purchaseCost) : null,
    });
  } catch (err) {
    next(err);
  }
});

catalogRouter.put('/items/:id', authenticate, requirePermission('items', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = itemSchema.partial().parse(req.body);
    const existing = await prisma.item.findUniqueOrThrow({ where: { id } });
    const updated = await prisma.item.update({
      where: { id },
      data,
      include: { category: { select: { id: true, name: true } } },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'UPDATE_ITEM',
      entity: 'Item',
      entityId: id,
      oldData: existing,
      newData: updated,
    });
    res.json({
      ...updated,
      sellingPrice: Number(updated.sellingPrice),
      purchaseCost: updated.purchaseCost ? Number(updated.purchaseCost) : null,
    });
  } catch (err) {
    next(err);
  }
});

catalogRouter.patch('/items/:id/toggle', authenticate, requirePermission('items', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.item.findUniqueOrThrow({ where: { id } });
    const updated = await prisma.item.update({
      where: { id },
      data: { isAvailable: !existing.isAvailable },
    });
    res.json({ ...updated, sellingPrice: Number(updated.sellingPrice) });
  } catch (err) {
    next(err);
  }
});

catalogRouter.delete('/items/:id', authenticate, requirePermission('items', 'delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.item.update({
      where: { id },
      data: { deletedAt: new Date(), isAvailable: false },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'SOFT_DELETE_ITEM',
      entity: 'Item',
      entityId: id,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const bulkImportSchema = z.object({
  items: z.array(
    z.object({
      name: z.string().min(1),
      categoryName: z.string().min(1),
      sellingPrice: z.number().min(0),
      purchaseCost: z.number().min(0).optional().nullable(),
      description: z.string().optional().nullable(),
      isAvailable: z.boolean().optional(),
      isFrequent: z.boolean().optional(),
    })
  ),
});

catalogRouter.post('/items/bulk-import', authenticate, requirePermission('items', 'create'), async (req, res, next) => {
  try {
    const { items } = bulkImportSchema.parse(req.body);
    let imported = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of items) {
        const category = await tx.category.upsert({
          where: { name: row.categoryName.trim() },
          update: {},
          create: { name: row.categoryName.trim(), sortOrder: 99 },
        });
        await tx.item.create({
          data: {
            name: row.name.trim(),
            categoryId: category.id,
            sellingPrice: row.sellingPrice,
            purchaseCost: row.purchaseCost ?? null,
            description: row.description ?? null,
            isAvailable: row.isAvailable ?? true,
            isFrequent: row.isFrequent ?? false,
          },
        });
        imported++;
      }
    });

    await recordAudit({
      userId: req.user?.id,
      action: 'BULK_IMPORT_ITEMS',
      entity: 'Item',
      newData: { count: imported },
    });

    res.status(201).json({ imported });
  } catch (err) {
    next(err);
  }
});
