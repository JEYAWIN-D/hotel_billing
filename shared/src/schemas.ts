import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().min(2).max(50),
  password: z.string().min(4).max(100),
});

export const categorySchema = z.object({
  name: z.string().min(1).max(80),
  description: z.string().max(255).optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const itemSchema = z.object({
  sku: z.string().max(40).optional().nullable(),
  name: z.string().min(1).max(120),
  categoryId: z.string().uuid(),
  sellingPrice: z.number().min(0),
  purchaseCost: z.number().min(0).optional().nullable(),
  unit: z.enum(['Piece', 'Plate', 'Cup', 'Glass', 'Portion']).optional(),
  allowDecimalQty: z.boolean().optional(),
  gstApplicable: z.boolean().optional(),
  gstRatePercent: z.number().min(0).max(50).optional(),
  displayOrder: z.number().int().min(0).optional(),
  priceVerifyFlag: z.boolean().optional(),
  description: z.string().max(500).optional().nullable(),
  imageUrl: z.string().max(1000).optional().nullable(),
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isFrequent: z.boolean().optional(),
  barcode: z.string().max(64).optional().nullable(),
});

export const customerSchema = z.object({
  name: z.string().min(1).max(120),
  mobile: z.string().min(6).max(20),
  address: z.string().max(500).optional().nullable(),
  customerType: z.enum(['REGULAR', 'WALK_IN', 'CORPORATE', 'CATERING']).optional(),
  notes: z.string().max(500).optional().nullable(),
});

export const paymentMethodEnum = z.enum([
  'CASH',
  'GPAY',
  'UPI',
  'PHONEPE',
  'PAYTM',
  'CARD',
  'BANK_TRANSFER',
  'CREDIT_PENDING',
  'OTHER',
]);

export const billItemInputSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  discountAmount: z.number().min(0).optional(),
  addons: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().min(1).max(80),
        price: z.number().min(0),
      })
    )
    .optional(),
  remarks: z.string().max(255).optional().nullable(),
});

export const splitPaymentEntrySchema = z.object({
  method: paymentMethodEnum,
  amount: z.number().min(0),
  provider: z.string().max(60).optional().nullable(),
  referenceNumber: z.string().max(120).optional().nullable(),
  transactionDate: z.string().optional(),
  verificationStatus: z.enum(['PENDING', 'CONFIRMED', 'FAILED']).optional(),
  notes: z.string().max(255).optional().nullable(),
});

export const billPackagingInputSchema = z.object({
  packagingItemId: z.string().uuid(),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  isFree: z.boolean().optional(),
  isAutoSuggested: z.boolean().optional(),
});

export const createBillSchema = z.object({
  idempotencyKey: z.string().min(8).max(100).optional(),
  orderType: z.enum(['DINE_IN', 'PARCEL', 'DELIVERY', 'SCHEDULED']).optional(),
  tableNumber: z.string().max(20).optional().nullable(),
  isInterstate: z.boolean().optional(),
  customerId: z.string().uuid().optional().nullable(),
  customerName: z.string().max(120).optional().nullable(),
  customerMobile: z.string().max(20).optional().nullable(),
  items: z.array(billItemInputSchema).min(1),
  packagingItems: z.array(billPackagingInputSchema).optional(),
  discountType: z.enum(['NONE', 'PERCENTAGE', 'FIXED', 'MANUAL', 'CHANGE_ADJUSTMENT']).optional(),
  discountValue: z.number().min(0).optional(),
  discountReason: z.string().max(255).optional().nullable(),
  managerAuthorizedBy: z.string().max(100).optional().nullable(),
  additionalCharges: z.number().min(0).optional(),
  gstEnabled: z.boolean().optional(),
  gstRatePercent: z.number().min(0).max(50).optional(),
  roundingMode: z.enum(['NEAREST', 'ROUND_UP', 'ROUND_DOWN', 'NONE']).optional(),
  autoRoundOff: z.boolean().optional(),
  manualRoundOff: z.number().optional(),
  status: z.enum(['HELD', 'COMPLETED']).optional(),
  paymentMethod: paymentMethodEnum.optional(),
  paidAmount: z.number().min(0).optional(),
  paymentReference: z.string().max(120).optional().nullable(),
  payments: z.array(splitPaymentEntrySchema).optional(),
  cashReceived: z.number().min(0).optional(),
  changeHandling: z.enum(['RETURNED', 'DISCOUNT', 'TIP', 'EXCESS']).optional(),
  tipAmount: z.number().min(0).optional(),
  excessAmount: z.number().min(0).optional(),
  generateToken: z.boolean().optional(),
  notes: z.string().max(500).optional().nullable(),
});

export const cancelBillSchema = z.object({
  reason: z.string().min(3).max(500),
});

export const orderItemInputSchema = z.object({
  itemId: z.string().uuid().optional().nullable(),
  itemName: z.string().min(1).max(120),
  quantity: z.number().positive(),
  unitPrice: z.number().min(0),
  specialInstructions: z.string().max(500).optional().nullable(),
});

export const createOrderSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  customerName: z.string().min(1).max(120),
  customerMobile: z.string().min(6).max(20),
  deliveryAddress: z.string().max(500).optional().nullable(),
  orderDate: z.string().optional(),
  deliveryDate: z.string(),
  deliveryTime: z.string().min(1).max(30),
  orderType: z.enum(['DINE_IN', 'TAKEAWAY', 'CATERING', 'DELIVERY']).optional(),
  priority: z.enum(['NORMAL', 'PRE_PLANNED', 'EMERGENCY']).optional(),
  transportType: z.enum(['CUSTOMER_OWN', 'RESTAURANT_ARRANGED', 'CUSTOMER_PICKUP', 'OTHER']).optional(),
  vehicleDetails: z.string().max(200).optional().nullable(),
  driverName: z.string().max(120).optional().nullable(),
  driverMobile: z.string().max(20).optional().nullable(),
  transportCharge: z.number().min(0).optional(),
  deliveryRemarks: z.string().max(500).optional().nullable(),
  specialInstructions: z.string().max(1000).optional().nullable(),
  advancePaid: z.number().min(0).optional(),
  advanceMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']).optional(),
  vesselProvided: z.boolean().optional(),
  vesselQuantity: z.number().int().min(0).optional(),
  vesselType: z.string().max(120).optional().nullable(),
  vesselReturnDate: z.string().optional().nullable(),
  customerConfirmed: z.boolean().optional(),
  items: z.array(orderItemInputSchema).min(1),
});

export const expenseSchema = z.object({
  category: z.enum([
    'RAW_MATERIALS',
    'VEGETABLES',
    'GROCERIES',
    'ELECTRICITY',
    'WATER',
    'GAS',
    'RENT',
    'MAINTENANCE',
    'TRANSPORT',
    'CLEANING',
    'PACKAGING',
    'MISCELLANEOUS',
  ]),
  description: z.string().min(1).max(500),
  amount: z.number().positive(),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
  expenseDate: z.string(),
  paidTo: z.string().max(120).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  receiptUrl: z.string().max(500).optional().nullable(),
});

export const employeeSchema = z.object({
  name: z.string().min(1).max(120),
  mobile: z.string().min(6).max(20),
  address: z.string().max(500).optional().nullable(),
  designation: z.string().min(1).max(100),
  joiningDate: z.string(),
  wageType: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'HOURLY']),
  wageAmount: z.number().min(0),
  isActive: z.boolean().optional(),
});

export const advanceSchema = z.object({
  personName: z.string().min(1).max(120),
  mobile: z.string().max(20).optional().nullable(),
  category: z.enum(['CUSTOMER_ADVANCE', 'EMPLOYEE_ADVANCE', 'SUPPLIER_ADVANCE', 'OTHER_ADVANCE']),
  amount: z.number().positive(),
  date: z.string(),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'OTHER']),
  employeeId: z.string().uuid().optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  orderId: z.string().uuid().optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
});

export const supplierSchema = z.object({
  name: z.string().min(1).max(120),
  mobile: z.string().min(6).max(20),
  address: z.string().max(500).optional().nullable(),
  suppliedProducts: z.string().max(500).optional().nullable(),
});
