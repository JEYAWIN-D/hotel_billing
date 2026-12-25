export type RoleName =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'OWNER'
  | 'MANAGER'
  | 'CASHIER'
  | 'PARCEL'
  | 'INVENTORY'
  | 'STAFF';

export type PaymentMethod =
  | 'CASH'
  | 'GPAY'
  | 'UPI'
  | 'PHONEPE'
  | 'PAYTM'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'CREDIT_PENDING'
  | 'OTHER';

export type RoundingMode = 'NEAREST' | 'ROUND_UP' | 'ROUND_DOWN' | 'NONE';

export type PaymentVerificationStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'REVERSED';

export type ChangeHandlingOption = 'RETURNED' | 'DISCOUNT' | 'TIP' | 'EXCESS';

export type PackagingPricingMethod = 'PER_PIECE' | 'PER_BAG' | 'PER_PARCEL' | 'PER_ORDER' | 'FREE';

export type BillOrderType = 'DINE_IN' | 'PARCEL' | 'DELIVERY' | 'SCHEDULED';

export type BillStatus = 'DRAFT' | 'HELD' | 'COMPLETED' | 'CANCELLED';

export type PaymentStatus = 'PAID' | 'PARTIAL' | 'PENDING';

export type TokenStatus = 'PENDING' | 'PREPARING' | 'READY' | 'DELIVERED' | 'CANCELLED';

export type OrderPriority = 'NORMAL' | 'PRE_PLANNED' | 'EMERGENCY';

export type OrderStatus = 'CONFIRMED' | 'PREPARING' | 'READY' | 'DISPATCHED' | 'COMPLETED' | 'CANCELLED';

export type TransportType = 'CUSTOMER_OWN' | 'RESTAURANT_ARRANGED' | 'CUSTOMER_PICKUP' | 'OTHER';

export type PaperSize = 'THERMAL_58' | 'THERMAL_80' | 'A4' | 'A5';

export interface ShortcutBinding {
  action: string;
  label: string;
  keys: string;
  scope: 'GLOBAL' | 'PAYMENT' | 'ITEM';
}

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  // Global shortcuts
  { action: 'NEW_BILL', label: 'New Bill', keys: 'F1', scope: 'GLOBAL' },
  { action: 'SEARCH_ITEM', label: 'Item Search', keys: 'F2', scope: 'GLOBAL' },
  { action: 'FOCUS_CUSTOMER', label: 'Customer Search', keys: 'F3', scope: 'GLOBAL' },
  { action: 'HOLD_BILL', label: 'Hold Bill', keys: 'F4', scope: 'GLOBAL' },
  { action: 'RESUME_BILL', label: 'Resume Bill', keys: 'F5', scope: 'GLOBAL' },
  { action: 'PAYMENT', label: 'Payment Screen', keys: 'F6', scope: 'GLOBAL' },
  { action: 'APPLY_DISCOUNT', label: 'Discount', keys: 'F7', scope: 'GLOBAL' },
  { action: 'PRINT_BILL', label: 'Bill & Print', keys: 'F8', scope: 'GLOBAL' },
  { action: 'CANCEL_BILL', label: 'Cancel Current Bill', keys: 'F9', scope: 'GLOBAL' },
  { action: 'OPEN_REPORTS', label: 'Reports', keys: 'F10', scope: 'GLOBAL' },
  { action: 'FULL_SCREEN', label: 'Full Screen', keys: 'F11', scope: 'GLOBAL' },
  { action: 'SHORTCUT_HELP', label: 'Keyboard Shortcut Help', keys: 'Ctrl+/', scope: 'GLOBAL' },
  { action: 'NEW_BILL_ALT', label: 'New Bill (Alt)', keys: 'Ctrl+N', scope: 'GLOBAL' },
  { action: 'SAVE_BILL', label: 'Save', keys: 'Ctrl+S', scope: 'GLOBAL' },
  { action: 'REPRINT_BILL', label: 'Reprint', keys: 'Ctrl+P', scope: 'GLOBAL' },
  { action: 'SEARCH_GLOBAL', label: 'Global Search', keys: 'Ctrl+K', scope: 'GLOBAL' },
  { action: 'NAV_DASHBOARD', label: 'Dashboard', keys: 'Ctrl+D', scope: 'GLOBAL' },
  { action: 'NAV_EXPENSES', label: 'Expenses', keys: 'Ctrl+E', scope: 'GLOBAL' },
  { action: 'NAV_WAGES', label: 'Wages', keys: 'Ctrl+W', scope: 'GLOBAL' },
  { action: 'NAV_ADVANCES', label: 'Advances', keys: 'Ctrl+A', scope: 'GLOBAL' },
  { action: 'NAV_ORDERS', label: 'Orders', keys: 'Ctrl+O', scope: 'GLOBAL' },
  { action: 'NAV_REPORTS', label: 'Reports (Ctrl+R)', keys: 'Ctrl+R', scope: 'GLOBAL' },
  { action: 'NAV_ITEMS', label: 'Items', keys: 'Ctrl+I', scope: 'GLOBAL' },
  { action: 'NAV_PENDING', label: 'Pending Payments', keys: 'Ctrl+H', scope: 'GLOBAL' },
  // Payment shortcuts
  { action: 'PAY_CASH', label: 'Cash', keys: 'Alt+1', scope: 'PAYMENT' },
  { action: 'PAY_GPAY', label: 'GPay / UPI', keys: 'Alt+2', scope: 'PAYMENT' },
  { action: 'PAY_PHONEPE', label: 'PhonePe', keys: 'Alt+3', scope: 'PAYMENT' },
  { action: 'PAY_CARD', label: 'Card', keys: 'Alt+4', scope: 'PAYMENT' },
  { action: 'PAY_PENDING', label: 'Credit / Pending', keys: 'Alt+5', scope: 'PAYMENT' },
  { action: 'PAY_OTHER', label: 'Other', keys: 'Alt+6', scope: 'PAYMENT' },
  { action: 'PAY_DISCOUNT', label: 'Discount (Alt+D)', keys: 'Alt+D', scope: 'PAYMENT' },
  { action: 'PAY_ROUNDOFF', label: 'Round-off (Alt+R)', keys: 'Alt+R', scope: 'PAYMENT' },
  { action: 'PAY_CALC_CHANGE', label: 'Calculate Change', keys: 'Alt+C', scope: 'PAYMENT' },
  { action: 'PAY_CONFIRM', label: 'Confirm Payment', keys: 'Enter', scope: 'PAYMENT' },
  { action: 'CLOSE_POPUP', label: 'Close Popup', keys: 'Escape', scope: 'PAYMENT' },
  // Item shortcuts
  { action: 'ITEM_NAV_UP', label: 'Navigate Up', keys: 'ArrowUp', scope: 'ITEM' },
  { action: 'ITEM_NAV_DOWN', label: 'Navigate Down', keys: 'ArrowDown', scope: 'ITEM' },
  { action: 'ITEM_ADD', label: 'Add Selected Item', keys: 'Enter', scope: 'ITEM' },
  { action: 'ITEM_QTY_INC', label: 'Increase Quantity', keys: '+', scope: 'ITEM' },
  { action: 'ITEM_QTY_DEC', label: 'Decrease Quantity', keys: '-', scope: 'ITEM' },
  { action: 'REMOVE_ITEM', label: 'Remove Selected Item', keys: 'Delete', scope: 'ITEM' },
  { action: 'ITEM_SEARCH_CTRL_F', label: 'Focus Item Search', keys: 'Ctrl+F', scope: 'ITEM' },
  // Packaging shortcuts
  { action: 'OPEN_PACKAGING', label: 'Open Parcel Packaging', keys: 'Alt+P', scope: 'GLOBAL' },
  { action: 'ADD_GRAVY_CONTAINER', label: 'Add Gravy Container', keys: 'Alt+G', scope: 'GLOBAL' },
  { action: 'ADD_CARRY_BAG', label: 'Add Carry Bag', keys: 'Alt+B', scope: 'GLOBAL' },
  { action: 'MODIFY_PACKAGING_QTY', label: 'Modify Packaging Qty', keys: 'Alt+M', scope: 'GLOBAL' },
  // Order type shortcuts
  { action: 'ORDER_DINE_IN', label: 'Order: Dine-In', keys: 'Alt+7', scope: 'GLOBAL' },
  { action: 'ORDER_PARCEL', label: 'Order: Parcel', keys: 'Alt+8', scope: 'GLOBAL' },
  { action: 'ORDER_DELIVERY', label: 'Order: Delivery', keys: 'Alt+9', scope: 'GLOBAL' },
  { action: 'ORDER_SCHEDULED', label: 'Order: Scheduled', keys: 'Alt+0', scope: 'GLOBAL' },
];

export const PERMISSION_MODULES = [
  'billing',
  'tokens',
  'items',
  'customers',
  'orders',
  'expenses',
  'employees',
  'advances',
  'pending',
  'suppliers',
  'cash_bank',
  'reports',
  'settings',
  'backup',
  'users',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'print' | 'export' | 'approve';
