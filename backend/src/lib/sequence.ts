import { Prisma } from '@prisma/client';

export function getBusinessDateOnly(date = new Date()): Date {
  const iso = date.toISOString().slice(0, 10);
  return new Date(`${iso}T00:00:00.000Z`);
}

export function formatDateStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export async function generateUniqueBillNumber(
  tx: Prisma.TransactionClient,
  prefix = 'BILL'
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(1001)`;
  const stamp = formatDateStamp();
  const pattern = `${prefix}-${stamp}-`;
  const last = await tx.bill.findFirst({
    where: { billNumber: { startsWith: pattern } },
    orderBy: { billNumber: 'desc' },
    select: { billNumber: true },
  });
  let seq = 1;
  if (last) {
    const parts = last.billNumber.split('-');
    const parsed = parseInt(parts[parts.length - 1] ?? '0', 10);
    if (!Number.isNaN(parsed)) seq = parsed + 1;
  }
  return `${pattern}${String(seq).padStart(4, '0')}`;
}

export async function generateDailyTokenNumber(
  tx: Prisma.TransactionClient,
  businessDate: Date,
  prefix = 'TKN'
): Promise<{ tokenNumber: number; displayToken: string }> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(1002)`;
  const last = await tx.token.findFirst({
    where: { businessDate },
    orderBy: { tokenNumber: 'desc' },
    select: { tokenNumber: true },
  });
  const tokenNumber = (last?.tokenNumber ?? 0) + 1;
  const displayToken = `${prefix}-${String(tokenNumber).padStart(3, '0')}`;
  return { tokenNumber, displayToken };
}

export async function generateSequenceNumber(
  tx: Prisma.TransactionClient,
  model: 'order' | 'expense' | 'advance' | 'outstanding' | 'employee',
  prefix: string
): Promise<string> {
  const stamp = formatDateStamp();
  const pattern = `${prefix}-${stamp}-`;
  let lastCode: string | null = null;

  if (model === 'order') {
    const row = await tx.order.findFirst({
      where: { orderNumber: { startsWith: pattern } },
      orderBy: { orderNumber: 'desc' },
      select: { orderNumber: true },
    });
    lastCode = row?.orderNumber ?? null;
  } else if (model === 'expense') {
    const row = await tx.expense.findFirst({
      where: { expenseNumber: { startsWith: pattern } },
      orderBy: { expenseNumber: 'desc' },
      select: { expenseNumber: true },
    });
    lastCode = row?.expenseNumber ?? null;
  } else if (model === 'advance') {
    const row = await tx.advance.findFirst({
      where: { advanceNumber: { startsWith: pattern } },
      orderBy: { advanceNumber: 'desc' },
      select: { advanceNumber: true },
    });
    lastCode = row?.advanceNumber ?? null;
  } else if (model === 'outstanding') {
    const row = await tx.outstandingTransaction.findFirst({
      where: { referenceNumber: { startsWith: pattern } },
      orderBy: { referenceNumber: 'desc' },
      select: { referenceNumber: true },
    });
    lastCode = row?.referenceNumber ?? null;
  } else if (model === 'employee') {
    const row = await tx.employee.findFirst({
      orderBy: { employeeCode: 'desc' },
      select: { employeeCode: true },
    });
    const lastNum = row ? parseInt(row.employeeCode.replace(/\D/g, ''), 10) || 0 : 0;
    return `${prefix}-${String(lastNum + 1).padStart(4, '0')}`;
  }

  let seq = 1;
  if (lastCode) {
    const parts = lastCode.split('-');
    const parsed = parseInt(parts[parts.length - 1] ?? '0', 10);
    if (!Number.isNaN(parsed)) seq = parsed + 1;
  }
  return `${pattern}${String(seq).padStart(4, '0')}`;
}
