import type { RoundingMode } from './types.js';

export type DiscountType = 'NONE' | 'PERCENTAGE' | 'FIXED' | 'MANUAL' | 'CHANGE_ADJUSTMENT';

export interface BillLineInput {
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  addonsTotal?: number;
  gstApplicable?: boolean;
  gstRatePercent?: number;
}

export interface BillPackagingInput {
  quantity: number;
  unitPrice: number;
  isFree?: boolean;
}

export interface BillCalculationInput {
  items: BillLineInput[];
  packagingItems?: BillPackagingInput[];
  discountType?: DiscountType;
  discountValue?: number;
  additionalCharges?: number;
  gstEnabled?: boolean;
  gstRatePercent?: number;
  isInterstate?: boolean;
  roundingMode?: RoundingMode;
  autoRoundOff?: boolean;
  manualRoundOff?: number;
}

export interface BillCalculationResult {
  subtotal: number;
  packagingTotal: number;
  itemDiscountTotal: number;
  discountAmount: number;
  additionalCharges: number;
  taxableAmount: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  beforeRoundOff: number;
  roundOff: number;
  finalAmount: number;
}

/**
 * Decimal-safe rounding to 2 decimal places using integer paise arithmetic
 * to avoid IEEE-754 floating-point drift.
 */
export function toPaise(value: number): number {
  return Math.round((Number(value) || 0) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function round2(value: number): number {
  return fromPaise(toPaise(value));
}

export function applyRoundingMode(amount: number, mode: RoundingMode): { rounded: number; roundOff: number } {
  const paise = toPaise(amount);
  let targetRupees = amount;
  switch (mode) {
    case 'NEAREST':
      targetRupees = Math.round(paise / 100);
      break;
    case 'ROUND_UP':
      targetRupees = Math.ceil(paise / 100);
      break;
    case 'ROUND_DOWN':
      targetRupees = Math.floor(paise / 100);
      break;
    case 'NONE':
    default:
      return { rounded: fromPaise(paise), roundOff: 0 };
  }
  const targetPaise = targetRupees * 100;
  return {
    rounded: fromPaise(targetPaise),
    roundOff: fromPaise(targetPaise - paise),
  };
}

export function computeCashChange(cashDue: number, cashReceived: number): { changeToReturn: number; cashShortfall: number } {
  const duePaise = Math.max(0, toPaise(cashDue));
  const recPaise = Math.max(0, toPaise(cashReceived));
  if (recPaise >= duePaise) {
    return { changeToReturn: fromPaise(recPaise - duePaise), cashShortfall: 0 };
  }
  return { changeToReturn: 0, cashShortfall: fromPaise(duePaise - recPaise) };
}

/**
 * Computes bill totals consistently on both frontend and backend.
 * Keeps item-level discounts, bill-level discounts, tax, and round-off strictly separate.
 * GST is optional and only applied when gstEnabled is true.
 */
export function calculateBillTotals(input: BillCalculationInput): BillCalculationResult {
  let grossSubtotalPaise = 0;
  let itemDiscountPaise = 0;

  const lineNets: Array<{ netPaise: number; gstApplicable: boolean; gstRate: number }> = [];

  for (const item of input.items) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unitPaise = Math.max(0, toPaise(item.unitPrice));
    const addonsPaise = Math.max(0, toPaise(item.addonsTotal ?? 0));
    const lineGrossPaise = Math.round(qty * (unitPaise + addonsPaise));
    const lineDiscPaise = Math.min(lineGrossPaise, Math.max(0, toPaise(item.discountAmount ?? 0)));
    grossSubtotalPaise += lineGrossPaise;
    itemDiscountPaise += lineDiscPaise;
    lineNets.push({
      netPaise: lineGrossPaise - lineDiscPaise,
      gstApplicable: item.gstApplicable !== false,
      gstRate: item.gstRatePercent !== undefined ? Math.max(0, Number(item.gstRatePercent) || 0) : Math.max(0, Number(input.gstRatePercent) || 0),
    });
  }

  const netAfterItemDiscPaise = Math.max(0, grossSubtotalPaise - itemDiscountPaise);
  const discountType = input.discountType ?? 'NONE';
  const rawDiscountVal = Math.max(0, Number(input.discountValue) || 0);
  let billDiscountPaise = 0;

  if (discountType === 'PERCENTAGE') {
    const cappedPct = Math.min(100, rawDiscountVal);
    billDiscountPaise = Math.round((netAfterItemDiscPaise * cappedPct) / 100);
  } else if (discountType === 'FIXED' || discountType === 'MANUAL' || discountType === 'CHANGE_ADJUSTMENT') {
    billDiscountPaise = Math.min(netAfterItemDiscPaise, toPaise(rawDiscountVal));
  }

  const chargesPaise = Math.max(0, toPaise(input.additionalCharges ?? 0));
  let packagingPaise = 0;
  for (const pkg of input.packagingItems ?? []) {
    if (pkg.isFree) continue;
    const qty = Math.max(0, Number(pkg.quantity) || 0);
    const unitPaise = Math.max(0, toPaise(pkg.unitPrice));
    packagingPaise += Math.round(qty * unitPaise);
  }

  const taxablePaise = Math.max(0, netAfterItemDiscPaise - billDiscountPaise + chargesPaise + packagingPaise);

  let taxPaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (input.gstEnabled) {
    const defaultRate = Math.max(0, Number(input.gstRatePercent) || 0);
    const discountRatio =
      netAfterItemDiscPaise > 0
        ? (netAfterItemDiscPaise - billDiscountPaise) / netAfterItemDiscPaise
        : 1;

    for (const ln of lineNets) {
      if (!ln.gstApplicable) continue;
      const lineTaxablePaise = Math.round(ln.netPaise * discountRatio);
      taxPaise += Math.round((lineTaxablePaise * ln.gstRate) / 100);
    }

    if (chargesPaise + packagingPaise > 0) {
      taxPaise += Math.round(((chargesPaise + packagingPaise) * defaultRate) / 100);
    }

    if (input.isInterstate) {
      igstPaise = taxPaise;
    } else {
      cgstPaise = Math.round(taxPaise / 2);
      sgstPaise = taxPaise - cgstPaise;
    }
  }

  const beforeRoundPaise = taxablePaise + taxPaise;
  const beforeRoundOff = fromPaise(beforeRoundPaise);

  let roundOffPaise = 0;
  if (typeof input.manualRoundOff === 'number' && !Number.isNaN(input.manualRoundOff)) {
    roundOffPaise = toPaise(input.manualRoundOff);
  } else {
    const mode: RoundingMode = input.roundingMode ?? (input.autoRoundOff ? 'NEAREST' : 'NONE');
    const r = applyRoundingMode(beforeRoundOff, mode);
    roundOffPaise = toPaise(r.roundOff);
  }

  const finalPaise = Math.max(0, beforeRoundPaise + roundOffPaise);

  return {
    subtotal: fromPaise(grossSubtotalPaise),
    packagingTotal: fromPaise(packagingPaise),
    itemDiscountTotal: fromPaise(itemDiscountPaise),
    discountAmount: fromPaise(billDiscountPaise),
    additionalCharges: fromPaise(chargesPaise),
    taxableAmount: fromPaise(taxablePaise),
    taxAmount: fromPaise(taxPaise),
    cgstAmount: fromPaise(cgstPaise),
    sgstAmount: fromPaise(sgstPaise),
    igstAmount: fromPaise(igstPaise),
    beforeRoundOff,
    roundOff: fromPaise(roundOffPaise),
    finalAmount: fromPaise(finalPaise),
  };
}

export type WageType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'HOURLY';

export interface WageCalculationInput {
  wageType: WageType;
  baseRate: number;
  presentDays: number;
  halfDays: number;
  overtimeHours?: number;
  overtimeRatePerHour?: number;
  additionalPayments?: number;
  deductions?: number;
  advanceRecovered?: number;
  previousPending?: number;
  workingDaysInMonth?: number;
  totalHoursWorked?: number;
}

export interface WageCalculationResult {
  grossWage: number;
  overtimePay: number;
  totalEarnings: number;
  totalDeductions: number;
  netPayable: number;
}

export function calculateEmployeeWage(input: WageCalculationInput): WageCalculationResult {
  const effectiveDays = Math.max(0, input.presentDays) + Math.max(0, input.halfDays) * 0.5;
  let grossWage = 0;

  switch (input.wageType) {
    case 'DAILY':
      grossWage = round2(effectiveDays * input.baseRate);
      break;
    case 'WEEKLY':
      grossWage = round2((effectiveDays / 7) * input.baseRate);
      break;
    case 'MONTHLY': {
      const monthDays = input.workingDaysInMonth && input.workingDaysInMonth > 0 ? input.workingDaysInMonth : 30;
      grossWage = round2((effectiveDays / monthDays) * input.baseRate);
      break;
    }
    case 'HOURLY':
      grossWage = round2(Math.max(0, input.totalHoursWorked ?? 0) * input.baseRate);
      break;
  }

  const overtimePay = round2(Math.max(0, input.overtimeHours ?? 0) * Math.max(0, input.overtimeRatePerHour ?? 0));
  const additional = round2(Math.max(0, input.additionalPayments ?? 0));
  const prevPending = round2(Math.max(0, input.previousPending ?? 0));
  const totalEarnings = round2(grossWage + overtimePay + additional + prevPending);

  const deductions = round2(Math.max(0, input.deductions ?? 0));
  const advanceRecovered = round2(Math.max(0, input.advanceRecovered ?? 0));
  const totalDeductions = round2(deductions + advanceRecovered);

  const netPayable = round2(Math.max(0, totalEarnings - totalDeductions));

  return {
    grossWage,
    overtimePay,
    totalEarnings,
    totalDeductions,
    netPayable,
  };
}
