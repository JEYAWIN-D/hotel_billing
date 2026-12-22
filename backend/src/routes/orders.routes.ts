import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { createOrderSchema, round2 } from '@pos/shared';
import { generateSequenceNumber, getBusinessDateOnly } from '../lib/sequence.js';
import { recordAudit } from '../lib/audit.js';

export const ordersRouter = Router();

function serializeOrder(o: any) {
  return {
    ...o,
    transportCharge: Number(o.transportCharge),
    subtotal: Number(o.subtotal),
    totalAmount: Number(o.totalAmount),
    advancePaid: Number(o.advancePaid),
    balanceAmount: Number(o.balanceAmount),
    items: (o.items ?? []).map((i: any) => ({
      ...i,
      quantity: Number(i.quantity),
      unitPrice: Number(i.unitPrice),
      totalPrice: Number(i.totalPrice),
    })),
    payments: (o.payments ?? []).map((p: any) => ({
      ...p,
      amount: Number(p.amount),
    })),
  };
}

ordersRouter.get('/', authenticate, requirePermission('orders', 'read'), async (req, res, next) => {
  try {
    const priority = typeof req.query.priority === 'string' ? req.query.priority : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const orders = await prisma.order.findMany({
      where: {
        ...(priority ? { priority: priority as any } : {}),
        ...(status ? { status: status as any } : {}),
        ...(search
          ? {
              OR: [
                { orderNumber: { contains: search, mode: 'insensitive' } },
                { customerName: { contains: search, mode: 'insensitive' } },
                { customerMobile: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { items: true, payments: true },
      orderBy: [{ priority: 'desc' }, { deliveryDate: 'asc' }],
      take: 200,
    });

    res.json(orders.map(serializeOrder));
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/alerts/summary', authenticate, requirePermission('orders', 'read'), async (_req, res, next) => {
  try {
    const today = getBusinessDateOnly();
    const tomorrow = new Date(today);
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const dayAfter = new Date(tomorrow);
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);

    const activeStatuses = ['CONFIRMED', 'PREPARING', 'READY', 'DISPATCHED'] as any;

    const [emergencyOrders, nextDayPrep, overdueOrders, pendingVessels] = await Promise.all([
      prisma.order.findMany({
        where: { priority: 'EMERGENCY', status: { in: activeStatuses } },
        include: { items: true },
        orderBy: { deliveryDate: 'asc' },
      }),
      prisma.order.findMany({
        where: {
          deliveryDate: { gte: today, lt: dayAfter },
          status: { in: activeStatuses },
        },
        include: { items: true },
        orderBy: [{ deliveryDate: 'asc' }, { deliveryTime: 'asc' }],
      }),
      prisma.order.findMany({
        where: {
          deliveryDate: { lt: today },
          status: { in: ['CONFIRMED', 'PREPARING', 'READY'] },
        },
        include: { items: true },
      }),
      prisma.order.findMany({
        where: {
          vesselProvided: true,
          vesselStatus: { in: ['PROVIDED', 'PARTIAL_RETURNED'] },
        },
        orderBy: { vesselReturnDate: 'asc' },
      }),
    ]);

    res.json({
      emergencyOrders: emergencyOrders.map(serializeOrder),
      nextDayPrep: nextDayPrep.map(serializeOrder),
      overdueOrders: overdueOrders.map(serializeOrder),
      pendingVessels: pendingVessels.map(serializeOrder),
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/', authenticate, requirePermission('orders', 'create'), async (req, res, next) => {
  try {
    const input = createOrderSchema.parse(req.body);

    const created = await prisma.$transaction(async (tx) => {
      const orderNumber = await generateSequenceNumber(tx, 'order', 'ORD');
      const itemsData = input.items.map((it) => ({
        itemId: it.itemId ?? null,
        itemName: it.itemName,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: round2(it.quantity * it.unitPrice),
        specialInstructions: it.specialInstructions ?? null,
      }));

      const subtotal = round2(itemsData.reduce((s, i) => s + i.totalPrice, 0));
      const transportCharge = round2(input.transportCharge ?? 0);
      const totalAmount = round2(subtotal + transportCharge);
      const advancePaid = round2(input.advancePaid ?? 0);
      const balanceAmount = round2(Math.max(0, totalAmount - advancePaid));
      const paymentStatus =
        advancePaid >= totalAmount ? 'PAID' : advancePaid > 0 ? 'PARTIAL' : 'PENDING';

      const order = await tx.order.create({
        data: {
          orderNumber,
          customerId: input.customerId ?? null,
          customerName: input.customerName,
          customerMobile: input.customerMobile,
          deliveryAddress: input.deliveryAddress ?? null,
          orderDate: input.orderDate ? new Date(input.orderDate) : new Date(),
          deliveryDate: new Date(`${input.deliveryDate.slice(0, 10)}T00:00:00.000Z`),
          deliveryTime: input.deliveryTime,
          orderType: input.orderType ?? 'CATERING',
          priority: input.priority ?? 'NORMAL',
          transportType: input.transportType ?? 'CUSTOMER_PICKUP',
          vehicleDetails: input.vehicleDetails ?? null,
          driverName: input.driverName ?? null,
          driverMobile: input.driverMobile ?? null,
          transportCharge,
          deliveryRemarks: input.deliveryRemarks ?? null,
          specialInstructions: input.specialInstructions ?? null,
          subtotal,
          totalAmount,
          advancePaid,
          balanceAmount,
          paymentStatus,
          vesselProvided: input.vesselProvided ?? false,
          vesselQuantity: input.vesselQuantity ?? 0,
          vesselType: input.vesselType ?? null,
          vesselReturnDate: input.vesselReturnDate
            ? new Date(`${input.vesselReturnDate.slice(0, 10)}T00:00:00.000Z`)
            : null,
          vesselStatus: input.vesselProvided ? 'PROVIDED' : 'NOT_APPLICABLE',
          customerConfirmed: input.customerConfirmed ?? false,
          items: { create: itemsData },
        },
        include: { items: true, payments: true },
      });

      if (advancePaid > 0) {
        const advNum = await generateSequenceNumber(tx, 'advance', 'ADV');
        await tx.advance.create({
          data: {
            advanceNumber: advNum,
            personName: input.customerName,
            mobile: input.customerMobile,
            category: 'CUSTOMER_ADVANCE',
            direction: 'RECEIVED',
            amount: advancePaid,
            remainingAmount: advancePaid,
            date: getBusinessDateOnly(),
            paymentMethod: input.advanceMethod ?? 'CASH',
            customerId: input.customerId ?? null,
            orderId: order.id,
            remarks: `Order advance for ${orderNumber}`,
          },
        });

        await tx.payment.create({
          data: {
            orderId: order.id,
            amount: advancePaid,
            method: input.advanceMethod ?? 'CASH',
            notes: 'Order advance payment',
            createdById: req.user!.id,
          },
        });
      }

      await recordAudit(
        {
          userId: req.user!.id,
          action: 'CREATE_ORDER',
          entity: 'Order',
          entityId: order.id,
          newData: { orderNumber, priority: order.priority, totalAmount },
        },
        tx
      );

      return order;
    });

    res.status(201).json(serializeOrder(created));
  } catch (err) {
    next(err);
  }
});

const updateOrderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'PREPARING', 'READY', 'DISPATCHED', 'COMPLETED', 'CANCELLED']),
  vesselStatus: z.enum(['NOT_APPLICABLE', 'PROVIDED', 'RETURNED', 'PARTIAL_RETURNED']).optional(),
  customerConfirmed: z.boolean().optional(),
});

ordersRouter.patch('/:id/status', authenticate, requirePermission('orders', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = updateOrderStatusSchema.parse(req.body);
    const updated = await prisma.order.update({
      where: { id },
      data,
      include: { items: true, payments: true },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'UPDATE_ORDER_STATUS',
      entity: 'Order',
      entityId: id,
      newData: data,
    });
    res.json(serializeOrder(updated));
  } catch (err) {
    next(err);
  }
});

const orderPaymentSchema = z.object({
  amount: z.number().positive(),
  method: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
  reference: z.string().optional().nullable(),
});

ordersRouter.post('/:id/payments', authenticate, requirePermission('orders', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = orderPaymentSchema.parse(req.body);
    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUniqueOrThrow({ where: { id } });
      await tx.payment.create({
        data: {
          orderId: id,
          amount: data.amount,
          method: data.method,
          reference: data.reference ?? null,
          createdById: req.user!.id,
        },
      });
      const newPaid = round2(Number(order.advancePaid) + data.amount);
      const total = Number(order.totalAmount);
      const balance = round2(Math.max(0, total - newPaid));
      return tx.order.update({
        where: { id },
        data: {
          advancePaid: newPaid,
          balanceAmount: balance,
          paymentStatus: newPaid >= total ? 'PAID' : 'PARTIAL',
        },
        include: { items: true, payments: true },
      });
    });
    res.json(serializeOrder(updated));
  } catch (err) {
    next(err);
  }
});
