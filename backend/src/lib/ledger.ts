import { LedgerDirection, PaymentMethod, Prisma, ShiftType } from '@prisma/client';
import { round2 } from '@pos/shared';
import { formatDateStamp, getBusinessDateOnly } from './sequence.js';
import { AppError } from '../middleware/errorHandler.js';

const ACCOUNT_MAP: Record<
  Exclude<PaymentMethod, 'CREDIT_PENDING'>,
  { code: string; name: string; baseMode: PaymentMethod }
> = {
  CASH: { code: 'CASH_MAIN', name: 'Main Cash Counter', baseMode: 'CASH' },
  GPAY: { code: 'UPI_MAIN', name: 'UPI / GPay / PhonePe', baseMode: 'UPI' },
  UPI: { code: 'UPI_MAIN', name: 'UPI / GPay / PhonePe', baseMode: 'UPI' },
  PHONEPE: { code: 'UPI_MAIN', name: 'UPI / GPay / PhonePe', baseMode: 'UPI' },
  PAYTM: { code: 'UPI_MAIN', name: 'UPI / GPay / PhonePe', baseMode: 'UPI' },
  BANK_TRANSFER: { code: 'BANK_MAIN', name: 'Hotel Bank Account', baseMode: 'BANK_TRANSFER' },
  CARD: { code: 'CARD_MAIN', name: 'Card POS Terminal', baseMode: 'CARD' },
  OTHER: { code: 'OTHER_MAIN', name: 'Other Payment Account', baseMode: 'OTHER' },
};

export async function resolveAccountForMethod(
  tx: Prisma.TransactionClient,
  method: PaymentMethod,
  explicitAccountId?: string | null
) {
  if (explicitAccountId) {
    return tx.financialAccount.findUniqueOrThrow({ where: { id: explicitAccountId } });
  }
  if (method === 'CREDIT_PENDING') return null;
  const spec = ACCOUNT_MAP[method] ?? ACCOUNT_MAP.OTHER;
  const existing = await tx.financialAccount.findUnique({ where: { code: spec.code } });
  if (existing) return existing;
  return tx.financialAccount.create({
    data: {
      code: spec.code,
      name: spec.name,
      paymentMode: spec.baseMode,
      allowNegative: spec.baseMode === 'OTHER',
    },
  });
}

async function generateTransactionNumber(tx: Prisma.TransactionClient): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(1003)`;
  const stamp = formatDateStamp();
  const pattern = `TXN-${stamp}-`;
  const last = await tx.financialTransaction.findFirst({
    where: { transactionNumber: { startsWith: pattern } },
    orderBy: { transactionNumber: 'desc' },
    select: { transactionNumber: true },
  });
  let seq = 1;
  if (last) {
    const parts = last.transactionNumber.split('-');
    const parsed = parseInt(parts[parts.length - 1] ?? '0', 10);
    if (!Number.isNaN(parsed)) seq = parsed + 1;
  }
  return `${pattern}${String(seq).padStart(4, '0')}`;
}

export interface RecordLedgerParams {
  idempotencyKey?: string;
  businessDate?: Date;
  shift?: ShiftType;
  accountId?: string | null;
  paymentMode: PaymentMethod;
  direction: LedgerDirection;
  category: string;
  amount: number;
  referenceNumber?: string | null;
  billId?: string | null;
  billNumber?: string | null;
  partyName?: string | null;
  description: string;
  enteredById?: string | null;
  approvedById?: string | null;
  allowNegativeOverride?: boolean;
}

export async function recordLedgerEntry(
  tx: Prisma.TransactionClient,
  params: RecordLedgerParams
) {
  const amt = round2(params.amount);
  if (amt <= 0 || params.paymentMode === 'CREDIT_PENDING') return null;

  if (params.idempotencyKey) {
    const existing = await tx.financialTransaction.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existing) return existing;
  }

  const businessDate = params.businessDate ?? getBusinessDateOnly();
  const shift = params.shift ?? 'FULL_DAY';

  const shiftClosing = await tx.shiftClosing.findUnique({
    where: { businessDate_shift: { businessDate, shift } },
  });
  if (shiftClosing && shiftClosing.status === 'VERIFIED') {
    throw new AppError(
      'This financial period/shift is closed and locked. Reopen or post an authorized adjustment.',
      409
    );
  }

  const account = await resolveAccountForMethod(tx, params.paymentMode, params.accountId);
  if (!account) return null;

  const currentBal = Number(account.currentBalance);
  const nextBal =
    params.direction === 'CREDIT' ? round2(currentBal + amt) : round2(currentBal - amt);

  if (
    params.direction === 'DEBIT' &&
    nextBal < 0 &&
    !account.allowNegative &&
    !params.allowNegativeOverride
  ) {
    throw new AppError(
      `Insufficient balance in ${account.name} (Available: ${currentBal.toFixed(2)}, Required: ${amt.toFixed(2)})`,
      400
    );
  }

  await tx.financialAccount.update({
    where: { id: account.id },
    data: { currentBalance: nextBal },
  });

  const transactionNumber = await generateTransactionNumber(tx);

  return tx.financialTransaction.create({
    data: {
      transactionNumber,
      idempotencyKey: params.idempotencyKey ?? null,
      businessDate,
      shift,
      accountId: account.id,
      paymentMode: params.paymentMode,
      direction: params.direction,
      category: params.category,
      amount: amt,
      referenceNumber: params.referenceNumber ?? null,
      billId: params.billId ?? null,
      billNumber: params.billNumber ?? null,
      partyName: params.partyName ?? null,
      description: params.description,
      enteredById: params.enteredById ?? null,
      approvedById: params.approvedById ?? null,
      status: 'CONFIRMED',
    },
  });
}
