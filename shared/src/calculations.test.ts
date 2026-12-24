import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBillTotals, calculateEmployeeWage } from './calculations.ts';

test('calculateBillTotals computes subtotal and disables GST by default', () => {
  const res = calculateBillTotals({
    items: [
      { quantity: 2, unitPrice: 80 },
      { quantity: 1, unitPrice: 60 },
    ],
  });
  assert.equal(res.subtotal, 220);
  assert.equal(res.taxAmount, 0);
  assert.equal(res.finalAmount, 220);
});

test('calculateBillTotals applies percentage discount, charges, optional GST, and auto round-off', () => {
  const res = calculateBillTotals({
    items: [{ quantity: 3, unitPrice: 100 }],
    discountType: 'PERCENTAGE',
    discountValue: 10,
    additionalCharges: 15,
    gstEnabled: true,
    gstRatePercent: 5,
    autoRoundOff: true,
  });
  // Subtotal = 300, Discount = 30, Charges = 15 => Taxable = 285
  // GST 5% of 285 = 14.25 => Before round = 299.25 => Round to 299 (roundOff = -0.25)
  assert.equal(res.subtotal, 300);
  assert.equal(res.discountAmount, 30);
  assert.equal(res.taxableAmount, 285);
  assert.equal(res.taxAmount, 14.25);
  assert.equal(res.roundOff, -0.25);
  assert.equal(res.finalAmount, 299);
});

test('calculateEmployeeWage handles daily wage, half days, overtime, and advance recovery', () => {
  const res = calculateEmployeeWage({
    wageType: 'DAILY',
    baseRate: 600,
    presentDays: 20,
    halfDays: 2,
    overtimeHours: 4,
    overtimeRatePerHour: 100,
    advanceRecovered: 1500,
    deductions: 100,
  });
  // Effective days = 21 => Gross = 12600, OT = 400 => Total Earnings = 13000
  // Deductions = 100 + 1500 = 1600 => Net Payable = 11400
  assert.equal(res.grossWage, 12600);
  assert.equal(res.overtimePay, 400);
  assert.equal(res.totalEarnings, 13000);
  assert.equal(res.totalDeductions, 1600);
  assert.equal(res.netPayable, 11400);
});

import { applyRoundingMode, computeCashChange } from './calculations.ts';

test('applyRoundingMode supports NEAREST, ROUND_UP, ROUND_DOWN, and NONE', () => {
  assert.deepEqual(applyRoundingMode(487.6, 'NEAREST'), { rounded: 488, roundOff: 0.4 });
  assert.deepEqual(applyRoundingMode(487.4, 'NEAREST'), { rounded: 487, roundOff: -0.4 });
  assert.deepEqual(applyRoundingMode(487.1, 'ROUND_UP'), { rounded: 488, roundOff: 0.9 });
  assert.deepEqual(applyRoundingMode(487.9, 'ROUND_DOWN'), { rounded: 487, roundOff: -0.9 });
  assert.deepEqual(applyRoundingMode(487.6, 'NONE'), { rounded: 487.6, roundOff: 0 });
});

test('computeCashChange calculates change to return accurately', () => {
  assert.deepEqual(computeCashChange(487, 500), { changeToReturn: 13, cashShortfall: 0 });
  assert.deepEqual(computeCashChange(500, 450), { changeToReturn: 0, cashShortfall: 50 });
});

test('calculateBillTotals separates item-level discount, bill-level discount, and roundOff', () => {
  const res = calculateBillTotals({
    items: [{ quantity: 2, unitPrice: 100, discountAmount: 10 }],
    discountType: 'FIXED',
    discountValue: 15,
    roundingMode: 'ROUND_DOWN',
  });
  assert.equal(res.subtotal, 200);
  assert.equal(res.itemDiscountTotal, 10);
  assert.equal(res.discountAmount, 15);
  assert.equal(res.finalAmount, 175);
});

test('calculateBillTotals supports GST disabled, item-level GST enabled, and add-ons', () => {
  const noGst = calculateBillTotals({
    items: [{ quantity: 2, unitPrice: 70, addonsTotal: 20 }],
    discountType: 'FIXED',
    discountValue: 10,
    gstEnabled: false,
  });
  assert.equal(noGst.subtotal, 180);
  assert.equal(noGst.taxAmount, 0);
  assert.equal(noGst.cgstAmount, 0);
  assert.equal(noGst.sgstAmount, 0);
  assert.equal(noGst.finalAmount, 170);

  const withGst = calculateBillTotals({
    items: [{ quantity: 2, unitPrice: 100, gstApplicable: true, gstRatePercent: 5 }],
    discountType: 'PERCENTAGE',
    discountValue: 10,
    gstEnabled: true,
    gstRatePercent: 5,
    roundingMode: 'NONE',
  });
  // Subtotal 200 - 10% (20) = 180 taxable; 5% GST = 9 (4.5 CGST + 4.5 SGST); Final = 189
  assert.equal(withGst.taxableAmount, 180);
  assert.equal(withGst.taxAmount, 9);
  assert.equal(withGst.cgstAmount, 4.5);
  assert.equal(withGst.sgstAmount, 4.5);
  assert.equal(withGst.finalAmount, 189);
});
