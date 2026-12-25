import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { calculateEmployeeWage, employeeSchema, round2 } from '@pos/shared';
import { generateSequenceNumber } from '../lib/sequence.js';
import { recordAudit } from '../lib/audit.js';
import { recordLedgerEntry } from '../lib/ledger.js';

export const employeesRouter = Router();

employeesRouter.get('/', authenticate, requirePermission('employees', 'read'), async (_req, res, next) => {
  try {
    const employees = await prisma.employee.findMany({
      include: {
        advances: { where: { status: { in: ['PENDING_ADJUSTMENT', 'PARTIALLY_ADJUSTED'] } } },
        wagePayments: { orderBy: { paymentDate: 'desc' }, take: 5 },
      },
      orderBy: { name: 'asc' },
    });

    res.json(
      employees.map((e) => {
        const pendingAdvance = e.advances.reduce((s, a) => s + Number(a.remainingAmount), 0);
        const lastWageBalance = e.wagePayments[0] ? Number(e.wagePayments[0].remainingBalance) : 0;
        return {
          ...e,
          wageAmount: Number(e.wageAmount),
          pendingAdvance,
          lastWageBalance,
        };
      })
    );
  } catch (err) {
    next(err);
  }
});

employeesRouter.post('/', authenticate, requirePermission('employees', 'create'), async (req, res, next) => {
  try {
    const data = employeeSchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const employeeCode = await generateSequenceNumber(tx, 'employee', 'EMP');
      return tx.employee.create({
        data: {
          employeeCode,
          name: data.name,
          mobile: data.mobile,
          address: data.address ?? null,
          designation: data.designation,
          joiningDate: new Date(`${data.joiningDate.slice(0, 10)}T00:00:00.000Z`),
          wageType: data.wageType,
          wageAmount: data.wageAmount,
          isActive: data.isActive ?? true,
        },
      });
    });
    res.status(201).json({ ...created, wageAmount: Number(created.wageAmount) });
  } catch (err) {
    next(err);
  }
});

employeesRouter.put('/:id', authenticate, requirePermission('employees', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = employeeSchema.partial().parse(req.body);
    const updated = await prisma.employee.update({
      where: { id },
      data: {
        ...data,
        ...(data.joiningDate ? { joiningDate: new Date(`${data.joiningDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
      },
    });
    res.json({ ...updated, wageAmount: Number(updated.wageAmount) });
  } catch (err) {
    next(err);
  }
});

const attendanceInputSchema = z.object({
  date: z.string(),
  records: z.array(
    z.object({
      employeeId: z.string().uuid(),
      status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE']),
      overtimeHours: z.number().min(0).optional(),
      notes: z.string().optional().nullable(),
    })
  ),
});

employeesRouter.get('/attendance', authenticate, requirePermission('employees', 'read'), async (req, res, next) => {
  try {
    const dateStr = typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);
    const date = new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
    const records = await prisma.attendance.findMany({
      where: { date },
      include: { employee: { select: { id: true, name: true, designation: true } } },
    });
    res.json(records.map((r) => ({ ...r, overtimeHours: Number(r.overtimeHours) })));
  } catch (err) {
    next(err);
  }
});

employeesRouter.post('/attendance', authenticate, requirePermission('employees', 'create'), async (req, res, next) => {
  try {
    const { date, records } = attendanceInputSchema.parse(req.body);
    const targetDate = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);

    await prisma.$transaction(
      records.map((r) =>
        prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: r.employeeId, date: targetDate } },
          update: {
            status: r.status,
            overtimeHours: r.overtimeHours ?? 0,
            notes: r.notes ?? null,
          },
          create: {
            employeeId: r.employeeId,
            date: targetDate,
            status: r.status,
            overtimeHours: r.overtimeHours ?? 0,
            notes: r.notes ?? null,
          },
        })
      )
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

const wagePaySchema = z.object({
  employeeId: z.string().uuid(),
  periodStart: z.string(),
  periodEnd: z.string(),
  presentDays: z.number().min(0),
  halfDays: z.number().min(0).default(0),
  overtimeHours: z.number().min(0).default(0),
  overtimeRatePerHour: z.number().min(0).default(0),
  additionalPayments: z.number().min(0).default(0),
  deductions: z.number().min(0).default(0),
  advanceRecovered: z.number().min(0).default(0),
  previousPending: z.number().min(0).default(0),
  amountPaid: z.number().min(0),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
  notes: z.string().optional().nullable(),
});

employeesRouter.get('/wages/history', authenticate, requirePermission('employees', 'read'), async (_req, res, next) => {
  try {
    const payments = await prisma.wagePayment.findMany({
      include: { employee: { select: { name: true, employeeCode: true, designation: true } } },
      orderBy: { paymentDate: 'desc' },
      take: 200,
    });
    res.json(
      payments.map((p) => ({
        ...p,
        presentDays: Number(p.presentDays),
        halfDays: Number(p.halfDays),
        overtimeHours: Number(p.overtimeHours),
        grossWage: Number(p.grossWage),
        additionalPayments: Number(p.additionalPayments),
        deductions: Number(p.deductions),
        advanceRecovered: Number(p.advanceRecovered),
        netPayable: Number(p.netPayable),
        amountPaid: Number(p.amountPaid),
        remainingBalance: Number(p.remainingBalance),
      }))
    );
  } catch (err) {
    next(err);
  }
});

employeesRouter.post('/wages/pay', authenticate, requirePermission('employees', 'create'), async (req, res, next) => {
  try {
    const input = wagePaySchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.findUniqueOrThrow({ where: { id: input.employeeId } });
      const calc = calculateEmployeeWage({
        wageType: emp.wageType,
        baseRate: Number(emp.wageAmount),
        presentDays: input.presentDays,
        halfDays: input.halfDays,
        overtimeHours: input.overtimeHours,
        overtimeRatePerHour: input.overtimeRatePerHour,
        additionalPayments: input.additionalPayments,
        deductions: input.deductions,
        advanceRecovered: input.advanceRecovered,
        previousPending: input.previousPending,
      });

      const remainingBalance = round2(Math.max(0, calc.netPayable - input.amountPaid));

      const wagePayment = await tx.wagePayment.create({
        data: {
          employeeId: emp.id,
          periodStart: new Date(`${input.periodStart.slice(0, 10)}T00:00:00.000Z`),
          periodEnd: new Date(`${input.periodEnd.slice(0, 10)}T00:00:00.000Z`),
          presentDays: input.presentDays,
          halfDays: input.halfDays,
          overtimeHours: input.overtimeHours,
          grossWage: calc.grossWage,
          additionalPayments: input.additionalPayments,
          deductions: input.deductions,
          advanceRecovered: input.advanceRecovered,
          netPayable: calc.netPayable,
          amountPaid: input.amountPaid,
          remainingBalance,
          paymentMethod: input.paymentMethod,
          notes: input.notes ?? null,
        },
      });

      // Adjust open employee advances FIFO without double-counting as an expense
      if (input.advanceRecovered > 0) {
        let toRecover = input.advanceRecovered;
        const openAdvances = await tx.advance.findMany({
          where: {
            employeeId: emp.id,
            category: 'EMPLOYEE_ADVANCE',
            status: { in: ['PENDING_ADJUSTMENT', 'PARTIALLY_ADJUSTED'] },
          },
          orderBy: { date: 'asc' },
        });

        for (const adv of openAdvances) {
          if (toRecover <= 0) break;
          const rem = Number(adv.remainingAmount);
          const adj = round2(Math.min(rem, toRecover));
          if (adj > 0) {
            await tx.advanceAdjustment.create({
              data: {
                advanceId: adv.id,
                amount: adj,
                reference: `Wage Payment ${wagePayment.id}`,
                notes: 'Recovered from wage payout',
              },
            });
            const newAdj = round2(Number(adv.adjustedAmount) + adj);
            const newRem = round2(Number(adv.amount) - newAdj);
            await tx.advance.update({
              where: { id: adv.id },
              data: {
                adjustedAmount: newAdj,
                remainingAmount: newRem,
                status: newRem <= 0 ? 'FULLY_ADJUSTED' : 'PARTIALLY_ADJUSTED',
              },
            });
            toRecover = round2(toRecover - adj);
          }
        }
      }

      if (input.amountPaid > 0) {
        await recordLedgerEntry(tx, {
          idempotencyKey: `wage-${wagePayment.id}`,
          paymentMode: input.paymentMethod,
          direction: 'DEBIT',
          category: 'STAFF_SALARY',
          amount: input.amountPaid,
          partyName: emp.name,
          description: `Wage payment for ${emp.name}`,
          enteredById: req.user!.id,
          allowNegativeOverride: true,
        });
      }

      await recordAudit(
        {
          userId: req.user!.id,
          action: 'PAY_WAGE',
          entity: 'WagePayment',
          entityId: wagePayment.id,
          newData: { employeeId: emp.id, amountPaid: input.amountPaid, advanceRecovered: input.advanceRecovered },
        },
        tx
      );

      return wagePayment;
    });

    res.status(201).json({
      ...created,
      grossWage: Number(created.grossWage),
      netPayable: Number(created.netPayable),
      amountPaid: Number(created.amountPaid),
      remainingBalance: Number(created.remainingBalance),
    });
  } catch (err) {
    next(err);
  }
});
