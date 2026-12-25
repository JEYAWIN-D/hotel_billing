import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Minus,
  Trash2,
  Printer,
  PauseCircle,
  PlayCircle,
  XCircle,
  Save,
  CreditCard,
  Search,
  Percent,
  RotateCcw,
  Star,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Keyboard,
  Split,
  Package,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  calculateBillTotals,
  computeCashChange,
  round2,
  type BillOrderType,
  type ChangeHandlingOption,
  type DiscountType,
  type PaymentMethod,
  type RoundingMode,
} from '@pos/shared';
import {
  openBrowserPrint,
  printBillDocument,
  type BusinessPrintSettings,
  type PrintableBill,
} from '../lib/print';
import { useAuth } from '../context/AuthContext';
import { useShortcuts } from '../context/ShortcutContext';
import { useLanguage } from '../context/LanguageContext';

interface Category {
  id: string;
  name: string;
}

interface MenuItem {
  id: string;
  sku?: string | null;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
  sellingPrice: number;
  unit: string;
  allowDecimalQty: boolean;
  gstApplicable: boolean;
  gstRatePercent: number;
  priceVerifyFlag: boolean;
  isAvailable: boolean;
  isFrequent: boolean;
  barcode?: string | null;
}

interface AddonOption {
  id: string;
  name: string;
  price: number;
}

interface CartLine {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  allowDecimalQty: boolean;
  gstApplicable: boolean;
  gstRatePercent: number;
  addons: AddonOption[];
  discountAmount: number;
  remarks: string;
}

interface SplitPaymentRow {
  id: string;
  method: PaymentMethod;
  amount: string;
  referenceNumber: string;
  verificationStatus: 'CONFIRMED' | 'PENDING' | 'FAILED';
}

interface PackagingOption {
  id: string;
  name: string;
  category: { id: string; name: string };
  pricePerUnit: number;
  pricingMethod: string;
  applicableOrderTypes: BillOrderType[];
  isMandatory: boolean;
}

interface SelectedPackagingLine {
  packagingItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  isFree: boolean;
  isAutoSuggested: boolean;
}

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  GPAY: 'GPay',
  UPI: 'UPI',
  PHONEPE: 'PhonePe',
  PAYTM: 'Paytm',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank Transfer',
  CREDIT_PENDING: 'Credit / Pending',
  OTHER: 'Other',
};

const DIGITAL_METHODS = new Set<PaymentMethod>(['GPAY', 'UPI', 'PHONEPE', 'PAYTM', 'CARD', 'BANK_TRANSFER']);

const CATEGORY_COLORS = [
  'border-t-amber-500',
  'border-t-teal-500',
  'border-t-orange-500',
  'border-t-rose-500',
  'border-t-emerald-500',
  'border-t-indigo-500',
  'border-t-purple-500',
  'border-t-cyan-500',
  'border-t-lime-500',
];

const CATEGORY_DOT_COLORS = [
  'bg-amber-500',
  'bg-teal-500',
  'bg-orange-500',
  'bg-rose-500',
  'bg-emerald-500',
  'bg-indigo-500',
  'bg-purple-500',
  'bg-cyan-500',
  'bg-lime-500',
];

const MEAL_GROUPS = [
  {
    id: 'BREAKFAST',
    name: 'Breakfast',
    color: 'bg-amber-500',
    categories: ['Breakfast', 'Tiffin', 'Regular Dosa', 'Masala Dosa', 'Ghee & Butter Dosa', 'Podi Dosa', 'Special Dosa', 'Premium Dosa', 'Beverages'],
  },
  {
    id: 'LUNCH',
    name: 'Lunch',
    color: 'bg-emerald-500',
    categories: ['Lunch', 'Meals', 'Variety Rice', 'Briyani', 'Main Course'],
  },
  {
    id: 'DINNER',
    name: 'Dinner',
    color: 'bg-indigo-500',
    categories: ['Dinner', 'Tiffin', 'Regular Dosa', 'Masala Dosa', 'Ghee & Butter Dosa', 'Podi Dosa', 'Special Dosa', 'Premium Dosa', 'Main Course', 'Briyani', 'Beverages'],
  },
  {
    id: 'SNACKS',
    name: 'Snacks',
    color: 'bg-rose-500',
    categories: ['Snacks', 'Beverages', 'Special Items'],
  },
] as const;

export function BillingPage() {
  const { user } = useAuth();
  const { setShowHelp, registerActionHandler } = useShortcuts();
  const { lang, setLang, t, tCat, tItem } = useLanguage();
  const qc = useQueryClient();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const customerInputRef = useRef<HTMLInputElement>(null);
  const cashReceivedRef = useRef<HTMLInputElement>(null);

  const [selectedCategory, setSelectedCategory] = useState<string>('FREQUENT');
  const [searchTerm, setSearchTerm] = useState('');
  const [orderType, setOrderType] = useState<BillOrderType>('DINE_IN');
  const [tableNumber, setTableNumber] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedLineIndex, setSelectedLineIndex] = useState<number | null>(null);
  const [selectedPackaging, setSelectedPackaging] = useState<SelectedPackagingLine[]>([]);
  const [selectedPkgIndex, setSelectedPkgIndex] = useState<number | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('NONE');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState('');
  const [managerAuthName, setManagerAuthName] = useState('');
  const [additionalCharges, setAdditionalCharges] = useState<number>(0);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>('NEAREST');
  const [manualRoundOff, setManualRoundOff] = useState<number | undefined>(undefined);
  const [gstEnabled, setGstEnabled] = useState<boolean>(false);

  // Payment & Cash Settlement State
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [splitRows, setSplitRows] = useState<SplitPaymentRow[]>([]);
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [changeHandling, setChangeHandling] = useState<ChangeHandlingOption>('RETURNED');
  const [generateToken, setGenerateToken] = useState<boolean>(true);

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastBill, setLastBill] = useState<PrintableBill | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'warning'; text: string } | null>(null);

  // Modals
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showPackagingModal, setShowPackagingModal] = useState(false);
  const [mobilePane, setMobilePane] = useState<'MENU' | 'BILL'>('MENU');
  const [cancelReason, setCancelReason] = useState('');

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () =>
      api.get<
        BusinessPrintSettings & {
          gstEnabled: boolean;
          gstRatePercent: number;
          tokenEnabled: boolean;
          defaultPaymentMethod: PaymentMethod;
          autoRoundOff: boolean;
          roundingMode: RoundingMode;
          maxCashierDiscountPct: number;
          maxCashierDiscountAmt: number;
        }
      >('/settings'),
  });

  useEffect(() => {
    if (settings) {
      setGstEnabled(settings.gstEnabled);
      setGenerateToken(settings.tokenEnabled);
      setPaymentMethod(settings.defaultPaymentMethod || 'CASH');
      setRoundingMode(settings.roundingMode || 'NEAREST');
    }
  }, [settings]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/catalog/categories'),
  });

  const { data: items = [] } = useQuery({
    queryKey: ['items'],
    queryFn: () => api.get<MenuItem[]>('/catalog/items'),
  });

  const { data: availableAddons = [] } = useQuery({
    queryKey: ['addons'],
    queryFn: () => api.get<AddonOption[]>('/catalog/addons'),
  });

  const { data: heldBills = [], refetch: refetchHeld } = useQuery({
    queryKey: ['held-bills'],
    queryFn: () => api.get<PrintableBill[]>('/bills/held'),
  });

  const { data: enabledPackaging = [] } = useQuery({
    queryKey: ['pkg-enabled'],
    queryFn: () => api.get<PackagingOption[]>('/packaging/items?enabledOnly=true'),
  });

  const { data: itemPkgConfigs = [] } = useQuery({
    queryKey: ['pkg-configs'],
    queryFn: () => api.get<Array<{ itemId: string; packagingItemId: string; defaultQtyPerUnit: number }>>('/packaging/item-configs'),
  });

  const applicablePackaging = useMemo(() => {
    return enabledPackaging.filter((p) => p.applicableOrderTypes.includes(orderType));
  }, [enabledPackaging, orderType]);

  const currency = settings?.currencySymbol || '₹';

  const categoryColorIndex = useMemo(() => {
    const map = new Map<string, number>();
    categories.forEach((c, idx) => map.set(c.id, idx % CATEGORY_COLORS.length));
    return map;
  }, [categories]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      map.set(it.categoryId, (map.get(it.categoryId) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      map.set(c.itemId, c.quantity);
    }
    return map;
  }, [cart]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      // When searching, search across ALL items regardless of category tab so cashiers find items instantly!
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const tamilName = tItem(item.name).primary.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          tamilName.includes(q) ||
          (item.sku && item.sku.toLowerCase().includes(q)) ||
          item.category.name.toLowerCase().includes(q) ||
          (item.barcode && item.barcode.toLowerCase().includes(q))
        );
      }
      if (selectedCategory === 'FREQUENT' && !item.isFrequent) return false;
      const mealGroup = MEAL_GROUPS.find((g) => g.id === selectedCategory);
      if (mealGroup) {
        return (mealGroup.categories as readonly string[]).includes(item.category?.name);
      }
      if (selectedCategory !== 'ALL' && selectedCategory !== 'FREQUENT' && item.categoryId !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [items, selectedCategory, searchTerm, tItem]);

  const totals = useMemo(() => {
    return calculateBillTotals({
      items: cart.map((c) => ({
        quantity: c.quantity,
        unitPrice: c.unitPrice,
        addonsTotal: c.addons.reduce((s, a) => s + a.price, 0),
        discountAmount: c.discountAmount,
        gstApplicable: c.gstApplicable,
        gstRatePercent: c.gstRatePercent,
      })),
      packagingItems: selectedPackaging.map((pk) => ({
        quantity: pk.quantity,
        unitPrice: pk.unitPrice,
        isFree: pk.isFree,
      })),
      discountType,
      discountValue,
      additionalCharges,
      gstEnabled,
      gstRatePercent: settings?.gstRatePercent ?? 5,
      roundingMode,
      autoRoundOff: manualRoundOff !== undefined ? false : roundingMode !== 'NONE',
      manualRoundOff,
    });
  }, [cart, discountType, discountValue, additionalCharges, gstEnabled, roundingMode, manualRoundOff, settings]);

  const totalDiscount = round2(totals.discountAmount + totals.itemDiscountTotal);
  const exceedsCashierLimit = useMemo(() => {
    if (user?.role !== 'CASHIER' || totalDiscount <= 0) return false;
    const maxPct = settings?.maxCashierDiscountPct ?? 15;
    const maxAmt = settings?.maxCashierDiscountAmt ?? 200;
    const actualPct = totals.subtotal > 0 ? (totalDiscount / totals.subtotal) * 100 : 0;
    return actualPct > maxPct || totalDiscount > maxAmt;
  }, [user, totalDiscount, totals.subtotal, settings]);

  const splitConfirmedTotal = useMemo(() => {
    return round2(
      splitRows
        .filter((r) => r.method !== 'CREDIT_PENDING' && r.verificationStatus === 'CONFIRMED')
        .reduce((s, r) => s + (Number(r.amount) || 0), 0)
    );
  }, [splitRows]);

  const splitAllocatedTotal = useMemo(() => {
    return round2(splitRows.reduce((s, r) => s + (Number(r.amount) || 0), 0));
  }, [splitRows]);

  const cashDue = useMemo(() => {
    if (splitRows.length > 0) {
      return round2(
        splitRows
          .filter((r) => r.method === 'CASH')
          .reduce((s, r) => s + (Number(r.amount) || 0), 0)
      );
    }
    return paymentMethod === 'CASH' ? totals.finalAmount : 0;
  }, [splitRows, paymentMethod, totals.finalAmount]);

  const cashReceivedNum = cashReceivedInput !== '' ? Number(cashReceivedInput) || 0 : cashDue;
  const { changeToReturn } = computeCashChange(cashDue, cashReceivedNum);

  const addPackagingLine = (pkg: PackagingOption, qty = 1, isAutoSuggested = false) => {
    setSelectedPackaging((prev) => {
      const idx = prev.findIndex((p) => p.packagingItemId === pkg.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: round2(next[idx].quantity + qty) };
        setSelectedPkgIndex(idx);
        return next;
      }
      setSelectedPkgIndex(prev.length);
      return [
        ...prev,
        {
          packagingItemId: pkg.id,
          name: pkg.name,
          unitPrice: pkg.pricePerUnit,
          quantity: qty,
          isFree: pkg.pricingMethod === 'FREE',
          isAutoSuggested,
        },
      ];
    });
  };

  const addItemToCart = (item: MenuItem) => {
    if (!item.isAvailable) {
      setBanner({ type: 'warning', text: `${item.name} is currently marked unavailable.` });
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.itemId === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        setSelectedLineIndex(idx);
        return next;
      }
      setSelectedLineIndex(prev.length);
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          unitPrice: item.sellingPrice,
          quantity: 1,
          allowDecimalQty: item.allowDecimalQty,
          gstApplicable: item.gstApplicable,
          gstRatePercent: item.gstRatePercent,
          addons: [],
          discountAmount: 0,
          remarks: '',
        },
      ];
    });

    if (orderType !== 'DINE_IN') {
      const matchedConfigs = itemPkgConfigs.filter((c) => c.itemId === item.id);
      for (const cfg of matchedConfigs) {
        const pkg = enabledPackaging.find((p) => p.id === cfg.packagingItemId);
        if (pkg && pkg.applicableOrderTypes.includes(orderType)) {
          addPackagingLine(pkg, Math.max(1, Math.ceil(cfg.defaultQtyPerUnit)), true);
        }
      }
    }
  };

  const updateQty = (idx: number, delta: number) => {
    setCart((prev) => {
      const next = [...prev];
      if (!next[idx]) return prev;
      const newQty = next[idx].quantity + delta;
      if (newQty <= 0) {
        next.splice(idx, 1);
        setSelectedLineIndex(next.length > 0 ? Math.min(idx, next.length - 1) : null);
      } else {
        next[idx] = { ...next[idx], quantity: newQty };
      }
      return next;
    });
  };

  const removeLine = (idx: number) => {
    setCart((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      setSelectedLineIndex(next.length > 0 ? Math.min(idx, next.length - 1) : null);
      return next;
    });
  };

  const resetBill = () => {
    setCart([]);
    setSelectedLineIndex(null);
    setSelectedPackaging([]);
    setSelectedPkgIndex(null);
    setTableNumber('');
    setCustomerName('');
    setCustomerMobile('');
    setDiscountType('NONE');
    setDiscountValue(0);
    setDiscountReason('');
    setManagerAuthName('');
    setAdditionalCharges(0);
    setManualRoundOff(undefined);
    setSplitRows([]);
    setCashReceivedInput('');
    setChangeHandling('RETURNED');
    setGstEnabled(settings?.gstEnabled ?? false);
    setRoundingMode(settings?.roundingMode ?? 'NEAREST');
    setIdempotencyKey(crypto.randomUUID());
  };

  const addSplitRow = (method: PaymentMethod = 'GPAY', amountStr = '') => {
    const rem = round2(Math.max(0, totals.finalAmount - splitAllocatedTotal));
    setSplitRows((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        method,
        amount: amountStr || (rem > 0 ? String(rem) : ''),
        referenceNumber: '',
        verificationStatus: 'CONFIRMED',
      },
    ]);
  };

  const openPaymentModal = () => {
    if (splitRows.length === 0 && totals.finalAmount > 0) {
      setSplitRows([
        {
          id: crypto.randomUUID(),
          method: paymentMethod,
          amount: String(totals.finalAmount),
          referenceNumber: '',
          verificationStatus: 'CONFIRMED',
        },
      ]);
    }
    setShowPaymentModal(true);
  };

  const applyChangeHandling = (option: ChangeHandlingOption) => {
    setChangeHandling(option);
    if (option === 'DISCOUNT' && changeToReturn > 0) {
      // Customer refuses change or cashier applies remaining shortfall as discount
      setDiscountType('CHANGE_ADJUSTMENT');
      setDiscountValue(round2((discountType === 'CHANGE_ADJUSTMENT' ? discountValue : 0) + changeToReturn));
      setDiscountReason('Change adjustment discount');
    }
  };

  const submitBill = async (mode: 'COMPLETE_AND_PRINT' | 'SAVE_ONLY' | 'HOLD') => {
    if (cart.length === 0) {
      setBanner({ type: 'warning', text: 'Add at least one item before billing.' });
      return;
    }
    if (exceedsCashierLimit && !managerAuthName.trim()) {
      setBanner({
        type: 'warning',
        text: 'Discount exceeds cashier limit. Enter Manager Authorization in Discount modal (F7).',
      });
      setShowDiscountModal(true);
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    setBanner(null);

    try {
      const activeSplits = splitRows
        .filter((r) => Number(r.amount) > 0)
        .map((r) => ({
          method: r.method,
          amount: round2(Number(r.amount)),
          provider: DIGITAL_METHODS.has(r.method) ? PAYMENT_METHOD_LABELS[r.method] : null,
          referenceNumber: r.referenceNumber.trim() || null,
          verificationStatus: r.verificationStatus,
        }));

      const tipAmount = changeHandling === 'TIP' ? changeToReturn : 0;
      const excessAmount = changeHandling === 'EXCESS' ? changeToReturn : 0;

      const created = await api.post<PrintableBill>('/bills', {
        idempotencyKey,
        orderType,
        tableNumber: orderType === 'DINE_IN' && tableNumber.trim() ? tableNumber.trim() : null,
        customerName: customerName.trim() || null,
        customerMobile: customerMobile.trim() || null,
        items: cart.map((c) => ({
          itemId: c.itemId,
          quantity: c.quantity,
          discountAmount: c.discountAmount,
          addons: c.addons,
          remarks: c.remarks || null,
        })),
        packagingItems: selectedPackaging.map((pk) => ({
          packagingItemId: pk.packagingItemId,
          quantity: pk.quantity,
          unitPrice: pk.unitPrice,
          isFree: pk.isFree,
          isAutoSuggested: pk.isAutoSuggested,
        })),
        discountType,
        discountValue,
        discountReason: discountReason.trim() || null,
        managerAuthorizedBy: managerAuthName.trim() || null,
        additionalCharges,
        gstEnabled,
        gstRatePercent: gstEnabled ? (settings?.gstRatePercent ?? 5) : 0,
        roundingMode,
        autoRoundOff: manualRoundOff !== undefined ? false : roundingMode !== 'NONE',
        manualRoundOff,
        status: mode === 'HOLD' ? 'HELD' : 'COMPLETED',
        paymentMethod,
        ...(mode !== 'HOLD' && activeSplits.length > 0
          ? { payments: activeSplits }
          : { paidAmount: mode === 'HOLD' ? 0 : paymentMethod === 'CREDIT_PENDING' ? 0 : totals.finalAmount }),
        cashReceived: mode === 'HOLD' ? 0 : cashReceivedNum,
        changeHandling,
        tipAmount,
        excessAmount,
        generateToken: mode === 'HOLD' ? false : generateToken,
      });

      if (mode === 'HOLD') {
        setBanner({ type: 'success', text: `Bill ${created.billNumber} placed on hold.` });
        refetchHeld();
        resetBill();
        return;
      }

      setLastBill(created);
      qc.invalidateQueries({ queryKey: ['held-bills'] });

      if (mode === 'COMPLETE_AND_PRINT' && settings) {
        const printRes = await printBillDocument(created, settings, false);
        setBanner({
          type: printRes.ok ? 'success' : 'warning',
          text: printRes.ok
            ? `Bill ${created.billNumber} ${created.token ? `(${created.token.displayToken})` : ''} completed. ${printRes.message}`
            : `Bill ${created.billNumber} ${created.token ? `(${created.token.displayToken})` : ''} SAVED! ${printRes.message}`,
        });
      } else {
        setBanner({
          type: 'success',
          text: `Bill ${created.billNumber} saved (${currency}${created.finalAmount.toFixed(2)}).`,
        });
      }

      resetBill();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to save bill' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReprint = async () => {
    if (!lastBill || !settings) {
      setBanner({ type: 'warning', text: 'No recent bill to reprint in this session.' });
      return;
    }
    const res = await printBillDocument(lastBill, settings, true);
    setBanner({
      type: res.ok ? 'success' : 'error',
      text: `Reprint ${lastBill.billNumber}: ${res.message}`,
    });
  };

  const handleResumeHeld = async (held: PrintableBill) => {
    setCart(
      held.items.map((it: any) => ({
        itemId: it.itemId,
        name: it.itemName,
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        allowDecimalQty: false,
        gstApplicable: true,
        gstRatePercent: 5,
        addons: it.addonsJson || [],
        discountAmount: it.discountAmount || 0,
        remarks: it.remarks || '',
      }))
    );
    setCustomerName(held.customerName || '');
    setCustomerMobile(held.customerMobile || '');
    await api.delete(`/bills/${held.id}/held`).catch(() => {});
    refetchHeld();
    setShowHeldModal(false);
    setBanner({ type: 'success', text: `Resumed held bill ${held.billNumber}.` });
  };

  // Register context-aware Billing actions with the Global Shortcut Manager
  useEffect(() => {
    registerActionHandler((action, e) => {
      switch (action) {
        case 'NEW_BILL':
        case 'NEW_BILL_ALT':
          e.preventDefault();
          resetBill();
          return true;
        case 'SEARCH_ITEM':
        case 'SEARCH_GLOBAL':
        case 'ITEM_SEARCH_CTRL_F':
          e.preventDefault();
          searchInputRef.current?.focus();
          return true;
        case 'FOCUS_CUSTOMER':
          e.preventDefault();
          customerInputRef.current?.focus();
          return true;
        case 'HOLD_BILL':
          e.preventDefault();
          submitBill('HOLD');
          return true;
        case 'RESUME_BILL':
          e.preventDefault();
          setShowHeldModal(true);
          return true;
        case 'PAYMENT':
          e.preventDefault();
          openPaymentModal();
          return true;
        case 'APPLY_DISCOUNT':
        case 'PAY_DISCOUNT':
          e.preventDefault();
          setShowDiscountModal(true);
          return true;
        case 'PRINT_BILL':
          e.preventDefault();
          submitBill('COMPLETE_AND_PRINT');
          return true;
        case 'CANCEL_BILL':
          e.preventDefault();
          setShowCancelModal(true);
          return true;
        case 'SAVE_BILL':
          e.preventDefault();
          submitBill('SAVE_ONLY');
          return true;
        case 'REPRINT_BILL':
          e.preventDefault();
          handleReprint();
          return true;
        case 'PAY_CASH':
          e.preventDefault();
          setSplitRows([]);
          setPaymentMethod('CASH');
          return true;
        case 'PAY_GPAY':
          e.preventDefault();
          setSplitRows([]);
          setPaymentMethod('GPAY');
          return true;
        case 'PAY_PHONEPE':
          e.preventDefault();
          setSplitRows([]);
          setPaymentMethod('PHONEPE');
          return true;
        case 'PAY_CARD':
          e.preventDefault();
          setSplitRows([]);
          setPaymentMethod('CARD');
          return true;
        case 'PAY_PENDING':
          e.preventDefault();
          setSplitRows([]);
          setPaymentMethod('CREDIT_PENDING');
          return true;
        case 'PAY_OTHER':
          e.preventDefault();
          setSplitRows([]);
          setPaymentMethod('OTHER');
          return true;
        case 'PAY_ROUNDOFF':
          e.preventDefault();
          setShowDiscountModal(true);
          return true;
        case 'PAY_CALC_CHANGE':
          e.preventDefault();
          openPaymentModal();
          setTimeout(() => cashReceivedRef.current?.focus(), 50);
          return true;
        case 'CLOSE_POPUP':
          setShowHeldModal(false);
          setShowDiscountModal(false);
          setShowPaymentModal(false);
          setShowCancelModal(false);
          setShowPackagingModal(false);
          return true;
        case 'OPEN_PACKAGING':
          e.preventDefault();
          if (orderType === 'DINE_IN') setOrderType('PARCEL');
          setShowPackagingModal((v) => !v);
          return true;
        case 'ADD_GRAVY_CONTAINER': {
          e.preventDefault();
          const gravy = enabledPackaging.find((p) => p.name.toLowerCase().includes('gravy'));
          if (gravy) {
            if (orderType === 'DINE_IN') setOrderType('PARCEL');
            addPackagingLine(gravy, 1, false);
          }
          return true;
        }
        case 'ADD_CARRY_BAG': {
          e.preventDefault();
          const bag = enabledPackaging.find((p) => p.name.toLowerCase().includes('bag'));
          if (bag) {
            if (orderType === 'DINE_IN') setOrderType('PARCEL');
            addPackagingLine(bag, 1, false);
          }
          return true;
        }
        case 'MODIFY_PACKAGING_QTY':
          e.preventDefault();
          setShowPackagingModal(true);
          return true;
        case 'ORDER_DINE_IN':
          e.preventDefault();
          setOrderType('DINE_IN');
          return true;
        case 'ORDER_PARCEL':
          e.preventDefault();
          setOrderType('PARCEL');
          return true;
        case 'ORDER_DELIVERY':
          e.preventDefault();
          setOrderType('DELIVERY');
          return true;
        case 'ORDER_SCHEDULED':
          e.preventDefault();
          setOrderType('SCHEDULED');
          return true;
        case 'ITEM_NAV_UP':
          if (cart.length > 0) {
            e.preventDefault();
            setSelectedLineIndex((prev) => (prev === null ? cart.length - 1 : Math.max(0, prev - 1)));
            return true;
          }
          return false;
        case 'ITEM_NAV_DOWN':
          if (cart.length > 0) {
            e.preventDefault();
            setSelectedLineIndex((prev) => (prev === null ? 0 : Math.min(cart.length - 1, prev + 1)));
            return true;
          }
          return false;
        case 'ITEM_QTY_INC': {
          const idx = selectedLineIndex ?? cart.length - 1;
          if (idx >= 0) {
            e.preventDefault();
            updateQty(idx, 1);
            return true;
          }
          return false;
        }
        case 'ITEM_QTY_DEC': {
          const idx = selectedLineIndex ?? cart.length - 1;
          if (idx >= 0) {
            e.preventDefault();
            updateQty(idx, -1);
            return true;
          }
          return false;
        }
        case 'REMOVE_ITEM':
          if (showPackagingModal && selectedPkgIndex !== null) {
            e.preventDefault();
            setSelectedPackaging((prev) => prev.filter((_, i) => i !== selectedPkgIndex));
            setSelectedPkgIndex(null);
            return true;
          }
          if (selectedLineIndex !== null) {
            e.preventDefault();
            removeLine(selectedLineIndex);
            return true;
          }
          return false;
        case 'PAY_CONFIRM':
          if (showPaymentModal) {
            e.preventDefault();
            setShowPaymentModal(false);
            submitBill('COMPLETE_AND_PRINT');
            return true;
          }
          return false;
      }
      return false;
    });
    return () => registerActionHandler(null);
  });

  return (
    <div className="flex flex-col min-h-[calc(100dvh-4.5rem)] lg:h-[calc(100dvh-2rem)] gap-2.5 pb-16 lg:pb-0">
      {/* Mobile/Tablet Pane Switcher (< lg) */}
      <div className="lg:hidden grid grid-cols-2 gap-2 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 sticky top-0 z-20 shadow-sm">
        <button
          type="button"
          onClick={() => setMobilePane('MENU')}
          className={`py-2.5 rounded-xl text-sm font-extrabold transition ${
            mobilePane === 'MENU'
              ? 'bg-amber-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t('nav_items')}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('BILL')}
          className={`py-2.5 rounded-xl text-sm font-extrabold transition flex items-center justify-center gap-1.5 ${
            mobilePane === 'BILL'
              ? 'bg-emerald-600 text-white shadow'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <span>{t('nav_billing')} ({cart.length})</span>
          <span className="px-1.5 py-0.5 rounded-md bg-black/15 text-xs">
            {currency}{totals.finalAmount.toFixed(0)}
          </span>
        </button>
      </div>
      {banner && (
        <div
          className={`px-4 py-2.5 rounded-xl flex items-center justify-between text-sm font-medium shadow-sm ${
            banner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              : banner.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
              : 'bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
            <span>{banner.text}</span>
          </div>
          <div className="flex items-center gap-2">
            {lastBill && settings && banner.type !== 'success' && (
              <>
                <button type="button" onClick={handleReprint} className="px-3 py-1 rounded-lg bg-amber-600 text-white font-semibold text-xs">
                  Retry Direct Print
                </button>
                <button
                  type="button"
                  onClick={() => openBrowserPrint(lastBill, settings, true)}
                  className="px-3 py-1 rounded-lg bg-slate-700 text-white font-semibold text-xs"
                >
                  Browser Preview
                </button>
              </>
            )}
            <button type="button" onClick={() => setBanner(null)} className="text-xs underline">Dismiss</button>
          </div>
        </div>
      )}

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
        {/* LEFT SIDE: EASY-NAV CATEGORY RAIL + BIG TOUCH ITEM CARDS */}
        <div
          className={`lg:col-span-7 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden ${
            mobilePane === 'MENU' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredItems.length > 0) {
                    e.preventDefault();
                    addItemToCart(filteredItems[0]);
                    setSearchTerm('');
                  }
                }}
                placeholder={t('search_placeholder')}
                className="w-full pl-11 pr-8 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base focus:ring-2 focus:ring-amber-500 outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-2.5 text-xs px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
              {(
                [
                  { id: 'ta', label: 'தமிழ்' },
                  { id: 'both', label: 'த+EN' },
                  { id: 'en', label: 'EN' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLang(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg ${
                    lang === opt.id ? 'bg-amber-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5"
            >
              <Keyboard className="w-4 h-4 text-amber-600" />
              <span className="hidden sm:inline">{t('shortcuts_btn')}</span>
            </button>
          </div>

          {/* Top Category Bar right after Search Bar */}
          <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50/70 dark:bg-slate-950/40">
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('FREQUENT');
              }}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition ${
                selectedCategory === 'FREQUENT' && !searchTerm
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400'
              }`}
            >
              <Star className="w-4 h-4 shrink-0" />
              <span>{t('frequent_items')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('ALL');
              }}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition ${
                selectedCategory === 'ALL' && !searchTerm
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400'
              }`}
            >
              <span>{t('all_items')}</span>
              <span className="text-[10px] opacity-75">({items.length})</span>
            </button>

            {MEAL_GROUPS.map((grp) => {
              const count = items.filter((it) =>
                (grp.categories as readonly string[]).includes(it.category?.name)
              ).length;
              const active = selectedCategory === grp.id && !searchTerm;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedCategory(grp.id);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-slate-900 dark:bg-amber-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${grp.color}`} />
                  <span>{tCat(grp.name)}</span>
                  <span className="text-[10px] opacity-75">({count})</span>
                </button>
              );
            })}
          </div>

          {/* Touch-Friendly Auto-Sizing Item Cards (Full Width) */}
          <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 content-start">
              {filteredItems.map((item) => {
                const colorIdx = categoryColorIndex.get(item.categoryId) ?? 0;
                const inCartQty = cartQtyMap.get(item.id) ?? 0;
                const label = tItem(item.name);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addItemToCart(item)}
                    disabled={!item.isAvailable}
                    className={`relative text-left p-3 rounded-2xl border border-t-4 transition active:scale-[0.97] flex flex-col justify-between min-h-[104px] h-auto ${
                      CATEGORY_COLORS[colorIdx]
                    } ${
                      inCartQty > 0
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-500 ring-1 ring-amber-500/40'
                        : item.isAvailable
                        ? 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-amber-500 hover:shadow-md'
                        : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    {inCartQty > 0 && (
                      <span className="absolute -top-2 -right-2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold shadow">
                        ×{inCartQty}
                      </span>
                    )}
                    <div>
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                        {tCat(item.category?.name)}
                      </div>
                      <div className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white mt-0.5 leading-snug">
                        {label.primary}
                      </div>
                      {label.secondary && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                          {label.secondary}
                        </div>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-lg font-black text-amber-600 dark:text-amber-400">
                        {currency}{item.sellingPrice.toFixed(0)}
                      </span>
                      {item.priceVerifyFlag && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                          VERIFY
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
              {filteredItems.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-400">
                  No matching items found.
                </div>
              )}
          </div>
        </div>

        {/* RIGHT SIDE: CURRENT BILL */}
        <div
          className={`lg:col-span-5 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden ${
            mobilePane === 'BILL' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex gap-1">
              {(
                [
                  { id: 'DINE_IN', label: t('dine_in'), key: 'Alt+7' },
                  { id: 'PARCEL', label: t('parcel'), key: 'Alt+8' },
                  { id: 'DELIVERY', label: t('delivery'), key: 'Alt+9' },
                  { id: 'SCHEDULED', label: t('scheduled'), key: 'Alt+0' },
                ] as const
              ).map((ot) => (
                <button
                  key={ot.id}
                  type="button"
                  onClick={() => setOrderType(ot.id)}
                  className={`px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${
                    orderType === ot.id
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span>{ot.label}</span>
                  <span className="text-[9px] opacity-75">{ot.key}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowPackagingModal(true)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 border ${
                selectedPackaging.length > 0
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300'
              }`}
            >
              <Package className="w-3.5 h-3.5" /> {t('packaging_btn')} ({selectedPackaging.length}) <span className="text-[9px] opacity-80">Alt+P</span>
            </button>
          </div>

          <div className="p-3 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2">
            <input
              ref={customerInputRef}
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={t('customer_name')}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-amber-500"
            />
            <input
              type="tel"
              value={customerMobile}
              onChange={(e) => setCustomerMobile(e.target.value)}
              placeholder={t('mobile_number')}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-amber-500"
            />
            <input
              type="text"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder={t('table_number')}
              disabled={orderType !== 'DINE_IN'}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-40"
            />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 p-6 text-center">
                <p className="font-bold text-base">{t('empty_cart')}</p>
                <p className="text-xs mt-1">{t('empty_cart_hint')}</p>
              </div>
            ) : (
              cart.map((line, idx) => (
                <div
                  key={line.itemId}
                  onClick={() => setSelectedLineIndex(idx)}
                  className={`p-3 transition cursor-pointer ${
                    selectedLineIndex === idx ? 'bg-amber-50/70 dark:bg-amber-950/20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm truncate">{tItem(line.name).primary}</div>
                      <div className="text-xs text-slate-500">
                        {currency}{line.unitPrice.toFixed(2)} × {line.quantity}
                        {line.discountAmount > 0 && ` (-${currency}${line.discountAmount.toFixed(2)})`}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateQty(idx, -1);
                        }}
                        className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={line.allowDecimalQty ? 0.25 : 1}
                        step={line.allowDecimalQty ? 0.25 : 1}
                        value={line.quantity}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (!Number.isFinite(raw) || raw <= 0) return;
                          const val = line.allowDecimalQty ? raw : Math.max(1, Math.floor(raw));
                          setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: val } : it)));
                        }}
                        className="w-11 text-center font-bold bg-slate-100 dark:bg-slate-800 rounded-lg py-1 text-sm outline-none"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          updateQty(idx, 1);
                        }}
                        className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="w-20 text-right font-bold text-sm">
                      {currency}
                      {Math.max(
                        0,
                        line.quantity * (line.unitPrice + line.addons.reduce((s, a) => s + a.price, 0)) -
                          line.discountAmount
                      ).toFixed(2)}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeLine(idx);
                      }}
                      className="p-1.5 text-rose-500 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <MessageSquare className="w-3 h-3 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={line.remarks}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, remarks: val } : it)));
                      }}
                      placeholder="Note (e.g. Less spicy, Extra crispy)..."
                      className="flex-1 min-w-[120px] text-xs bg-transparent outline-none text-slate-500"
                    />
                    {availableAddons.length > 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const addon = availableAddons.find((a) => a.id === e.target.value);
                          if (!addon) return;
                          setCart((prev) =>
                            prev.map((it, i) =>
                              i === idx && !it.addons.some((x) => x.id === addon.id)
                                ? { ...it, addons: [...it.addons, addon] }
                                : it
                            )
                          );
                        }}
                        className="text-[11px] bg-slate-100 dark:bg-slate-800 rounded px-1.5 py-0.5 outline-none"
                      >
                        <option value="">+ Add-on</option>
                        {availableAddons.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} (+{currency}{a.price})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  {line.addons.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {line.addons.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? { ...it, addons: it.addons.filter((x) => x.id !== a.id) }
                                  : it
                              )
                            )
                          }
                          className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-semibold"
                        >
                          +{a.name} ({currency}{a.price}) ×
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Totals & Payment Controls */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                <input type="checkbox" checked={gstEnabled} onChange={(e) => setGstEnabled(e.target.checked)} className="w-4 h-4 accent-amber-600" />
                {t('gst_label')} ({settings?.gstRatePercent ?? 5}%)
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                <input type="checkbox" checked={generateToken} onChange={(e) => setGenerateToken(e.target.checked)} className="w-4 h-4 accent-amber-600" />
                {t('token_label')}
              </label>

              <button
                type="button"
                onClick={() => setShowDiscountModal(true)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 font-semibold flex items-center gap-1"
              >
                <Percent className="w-3.5 h-3.5" /> {t('disc_round_btn')}
              </button>
            </div>

            <div className="text-xs space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>{t('food_subtotal')}</span>
                <span>{currency}{totals.subtotal.toFixed(2)}</span>
              </div>
              {totals.packagingTotal > 0 && (
                <div className="flex justify-between text-blue-600 font-semibold">
                  <span>{t('packaging_charges')} ({selectedPackaging.length})</span>
                  <span>+{currency}{totals.packagingTotal.toFixed(2)}</span>
                </div>
              )}
              {totalDiscount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>{t('discount')} {discountReason ? `(${discountReason})` : ''}</span>
                  <span>-{currency}{totalDiscount.toFixed(2)}</span>
                </div>
              )}
              {gstEnabled && totals.taxAmount > 0 && (
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>GST (CGST {currency}{totals.cgstAmount.toFixed(2)} + SGST {currency}{totals.sgstAmount.toFixed(2)})</span>
                  <span>+{currency}{totals.taxAmount.toFixed(2)}</span>
                </div>
              )}
              {totals.roundOff !== 0 && (
                <div className="flex justify-between text-amber-600">
                  <span>{t('round_off')} ({roundingMode})</span>
                  <span>{totals.roundOff > 0 ? `+${totals.roundOff.toFixed(2)}` : totals.roundOff.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-1 border-t border-slate-200 dark:border-slate-700">
                <span className="font-bold text-sm">{t('final_payable')}</span>
                <span className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                  {currency}{totals.finalAmount.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Quick Payment Mode Buttons with Alt+1..6 Shortcuts */}
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {(
                [
                  { id: 'CASH', label: t('cash'), key: 'Alt+1' },
                  { id: 'GPAY', label: t('gpay'), key: 'Alt+2' },
                  { id: 'PHONEPE', label: t('phonepe'), key: 'Alt+3' },
                  { id: 'CARD', label: t('card'), key: 'Alt+4' },
                  { id: 'CREDIT_PENDING', label: t('pending'), key: 'Alt+5' },
                  { id: 'OTHER', label: t('other'), key: 'Alt+6' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSplitRows([]);
                    setPaymentMethod(m.id);
                  }}
                  className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border flex flex-col items-center ${
                    splitRows.length === 0 && paymentMethod === m.id
                      ? 'bg-slate-900 dark:bg-amber-600 text-white border-slate-900 dark:border-amber-600'
                      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="text-[8px] opacity-70">{m.key}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={openPaymentModal}
                className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border flex flex-col items-center ${
                  splitRows.length > 0
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-300'
                }`}
              >
                <span className="flex items-center gap-0.5"><Split className="w-3 h-3" /> {t('split')}</span>
                <span className="text-[8px] opacity-80">F6</span>
              </button>
            </div>

            {splitRows.length > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs flex justify-between font-semibold text-blue-800 dark:text-blue-200">
                <span>
                  {splitRows.map((r) => `${PAYMENT_METHOD_LABELS[r.method]}: ${currency}${r.amount || 0}`).join(' • ')}
                </span>
                {changeToReturn > 0 && <span className="text-emerald-600">Chg: {currency}{changeToReturn.toFixed(2)}</span>}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitBill('COMPLETE_AND_PRINT')}
                className="col-span-2 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base sm:text-lg shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Printer className="w-5 h-5" />
                {t('bill_and_print')}
              </button>

              <button
                type="button"
                onClick={openPaymentModal}
                className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <CreditCard className="w-4 h-4" /> {t('split_pay_btn')}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => submitBill('SAVE_ONLY')}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Save className="w-4 h-4" /> {t('save_btn')}
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              <button type="button" onClick={resetBill} className="py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-semibold flex flex-col items-center">
                <RotateCcw className="w-3.5 h-3.5" /> {t('new_btn')}
              </button>
              <button type="button" onClick={() => submitBill('HOLD')} className="py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-semibold flex flex-col items-center">
                <PauseCircle className="w-3.5 h-3.5 text-amber-600" /> {t('hold_btn')}
              </button>
              <button type="button" onClick={() => setShowHeldModal(true)} className="py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-semibold flex flex-col items-center">
                <PlayCircle className="w-3.5 h-3.5 text-blue-600" /> {t('resume_btn')}
              </button>
              <button type="button" onClick={handleReprint} className="py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-semibold flex flex-col items-center">
                <Printer className="w-3.5 h-3.5" /> {t('reprint_btn')}
              </button>
              <button type="button" onClick={() => setShowCancelModal(true)} className="py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-900 text-rose-600 text-[10px] font-semibold flex flex-col items-center">
                <XCircle className="w-3.5 h-3.5" /> {t('cancel_btn')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Mobile/Tablet Bottom Quick Action Bar when viewing Menu */}
      {mobilePane === 'MENU' && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-2 left-2 right-2 z-30 flex gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl">
          <button
            type="button"
            onClick={() => setMobilePane('BILL')}
            className="flex-1 py-3 rounded-xl bg-amber-600 text-white font-extrabold text-sm"
          >
            {t('nav_billing')} ({cart.length}) • {currency}{totals.finalAmount.toFixed(0)}
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => submitBill('COMPLETE_AND_PRINT')}
            className="px-4 py-3 rounded-xl bg-emerald-600 text-white font-extrabold text-sm flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> {t('bill_and_print')}
          </button>
        </div>
      )}

      {/* Discount, Rounding Mode & Manager Auth Modal (F7 / Alt+D / Alt+R) */}
      {showDiscountModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">Discount, Charges &amp; Rounding</h3>
            <div className="grid grid-cols-4 gap-1.5">
              {(['NONE', 'PERCENTAGE', 'FIXED', 'MANUAL'] as DiscountType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDiscountType(t)}
                  className={`py-2 rounded-xl text-[11px] font-bold border ${
                    discountType === t ? 'bg-amber-600 text-white border-amber-600' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {discountType !== 'NONE' && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                  placeholder={discountType === 'PERCENTAGE' ? 'Discount %' : 'Discount ₹'}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <input
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder="Discount Reason"
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            )}

            {exceedsCashierLimit && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-xs space-y-1.5">
                <div className="font-bold text-rose-700 dark:text-rose-300">
                  Manager Authorization Required (Exceeds Cashier Limit)
                </div>
                <input
                  type="text"
                  value={managerAuthName}
                  onChange={(e) => setManagerAuthName(e.target.value)}
                  placeholder="Authorizing Manager Name / Code"
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-300 bg-white dark:bg-slate-900"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold">Additional Charges ({currency})</label>
                <input
                  type="number"
                  min={0}
                  value={additionalCharges}
                  onChange={(e) => setAdditionalCharges(Number(e.target.value) || 0)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Rounding Mode</label>
                <select
                  value={roundingMode}
                  onChange={(e) => {
                    setManualRoundOff(undefined);
                    setRoundingMode(e.target.value as RoundingMode);
                  }}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="NEAREST">Nearest Rupee</option>
                  <option value="ROUND_UP">Round Up</option>
                  <option value="ROUND_DOWN">Round Down</option>
                  <option value="NONE">No Rounding</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold">Manual Round-Off Override (Optional)</label>
              <input
                type="number"
                step="0.5"
                value={manualRoundOff ?? ''}
                onChange={(e) => setManualRoundOff(e.target.value === '' ? undefined : Number(e.target.value))}
                placeholder="e.g. -2 or +0.5"
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            <button type="button" onClick={() => setShowDiscountModal(false)} className="w-full py-3 rounded-xl bg-amber-600 text-white font-bold">
              Apply
            </button>
          </div>
        </div>
      )}

      {/* Advanced Split Payment & Cash Change Settlement Modal (F6) */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-lg">Split Payment &amp; Cash Settlement</h3>
              <button type="button" onClick={() => setShowPaymentModal(false)} className="text-xs underline">
                Close (Esc)
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                <div className="text-[11px] text-slate-500">Bill Amount</div>
                <div className="text-lg font-extrabold text-amber-600">{currency}{totals.finalAmount.toFixed(2)}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                <div className="text-[11px] text-slate-500">Confirmed Received</div>
                <div className="text-lg font-extrabold text-emerald-600">{currency}{splitConfirmedTotal.toFixed(2)}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                <div className="text-[11px] text-slate-500">Pending / Remaining</div>
                <div className="text-lg font-extrabold text-rose-600">
                  {currency}{round2(Math.max(0, totals.finalAmount - splitAllocatedTotal)).toFixed(2)}
                </div>
              </div>
            </div>

            {/* Payment Entries List */}
            <div className="space-y-2">
              {splitRows.map((row) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                  <select
                    value={row.method}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, method: e.target.value as PaymentMethod } : r))
                      )
                    }
                    className="col-span-3 px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                  >
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                      <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                    ))}
                  </select>

                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.amount}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, amount: e.target.value } : r))
                      )
                    }
                    placeholder="Amount"
                    className="col-span-3 px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-bold"
                  />

                  <input
                    type="text"
                    value={row.referenceNumber}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, referenceNumber: e.target.value } : r))
                      )
                    }
                    placeholder={DIGITAL_METHODS.has(row.method) ? 'Ref / UTR #' : 'Note'}
                    className="col-span-3 px-2 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs"
                  />

                  <select
                    value={row.verificationStatus}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, verificationStatus: e.target.value as any } : r))
                      )
                    }
                    className="col-span-2 px-1.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold"
                  >
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="PENDING">Pending</option>
                    <option value="FAILED">Failed</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSplitRows((prev) => prev.filter((r) => r.id !== row.id))}
                    className="col-span-1 p-1.5 text-rose-500 flex justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <div className="flex flex-wrap gap-1.5">
                {(['CASH', 'GPAY', 'PHONEPE', 'UPI', 'CARD', 'CREDIT_PENDING'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => addSplitRow(m)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold"
                  >
                    + {PAYMENT_METHOD_LABELS[m]}
                  </button>
                ))}
              </div>
            </div>

            {/* Cash Received & Change Calculation */}
            {cashDue > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-3">
                <div className="grid grid-cols-3 gap-3 items-center">
                  <div>
                    <div className="text-xs font-semibold text-slate-500">Cash Due</div>
                    <div className="text-lg font-bold">{currency}{cashDue.toFixed(2)}</div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold block">Cash Received (Alt+C)</label>
                    <input
                      ref={cashReceivedRef}
                      type="number"
                      min={0}
                      step="1"
                      value={cashReceivedInput}
                      onChange={(e) => setCashReceivedInput(e.target.value)}
                      placeholder={String(cashDue)}
                      className="w-full mt-0.5 px-3 py-2 rounded-xl border border-amber-300 bg-white dark:bg-slate-900 font-bold text-base"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-500">Change to Return</div>
                    <div className="text-2xl font-extrabold text-emerald-600">{currency}{changeToReturn.toFixed(2)}</div>
                  </div>
                </div>

                {changeToReturn > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-amber-200 dark:border-amber-800">
                    <div className="text-xs font-bold">Customer does not want change? Choose handling:</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'RETURNED', label: '1. Return Change' },
                          { id: 'DISCOUNT', label: '2. Apply as Discount' },
                          { id: 'TIP', label: '3. Record as Tip' },
                          { id: 'EXCESS', label: '4. Unallocated Excess' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => applyChangeHandling(opt.id)}
                          className={`py-2 px-2 rounded-lg text-xs font-bold border ${
                            changeHandling === opt.id
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-white dark:bg-slate-900 border-amber-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <button type="button" onClick={() => setShowPaymentModal(false)} className="flex-1 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold">
                Apply &amp; Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPaymentModal(false);
                  submitBill('COMPLETE_AND_PRINT');
                }}
                className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-bold"
              >
                Confirm &amp; Print (Enter / F8)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Held Bills Modal */}
      {showHeldModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-lg space-y-3 max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg">Held Bills ({heldBills.length})</h3>
              <button type="button" onClick={() => setShowHeldModal(false)} className="text-sm underline">Close (Esc)</button>
            </div>
            <div className="overflow-y-auto space-y-2">
              {heldBills.map((hb) => (
                <div key={hb.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <div>
                    <div className="font-bold">{hb.billNumber}</div>
                    <div className="text-xs text-slate-500">{hb.customerName || 'Walk-in'} • {currency}{hb.finalAmount.toFixed(2)}</div>
                  </div>
                  <button type="button" onClick={() => handleResumeHeld(hb)} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-sm">
                    Resume
                  </button>
                </div>
              ))}
              {heldBills.length === 0 && <p className="text-sm text-slate-400 py-6 text-center">No held bills.</p>}
            </div>
          </div>
        </div>
      )}

      {/* Parcel Packaging Selection Modal (Alt+P) */}
      {showPackagingModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Package className="w-5 h-5 text-blue-600" /> Parcel Packaging ({orderType})
              </h3>
              <button type="button" onClick={() => setShowPackagingModal(false)} className="text-xs underline">
                Close (Esc)
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {applicablePackaging.map((pkg) => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => addPackagingLine(pkg, 1, false)}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 text-left"
                >
                  <div className="text-[10px] uppercase text-slate-500">{pkg.category.name}</div>
                  <div className="font-bold text-sm">{pkg.name}</div>
                  <div className="text-xs font-extrabold text-blue-600 mt-1">
                    {pkg.pricingMethod === 'FREE' ? 'FREE' : `${currency}${pkg.pricePerUnit.toFixed(2)}`}
                  </div>
                </button>
              ))}
              {applicablePackaging.length === 0 && (
                <div className="col-span-full text-sm text-slate-400 py-4 text-center">
                  No enabled packaging options for {orderType}.
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-2">
              {selectedPackaging.map((pk, idx) => (
                <div
                  key={pk.packagingItemId}
                  onClick={() => setSelectedPkgIndex(idx)}
                  className={`py-2 px-2 flex items-center justify-between gap-2 rounded-lg ${
                    selectedPkgIndex === idx ? 'bg-blue-50 dark:bg-blue-950/30' : ''
                  }`}
                >
                  <div className="flex-1">
                    <div className="font-semibold text-sm">{pk.name}</div>
                    <div className="text-xs text-slate-500">
                      {pk.isFree ? 'Free / Own Container' : `${currency}${pk.unitPrice.toFixed(2)} each`}
                    </div>
                  </div>

                  <label className="text-xs flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pk.isFree}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSelectedPackaging((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, isFree: checked } : item))
                        );
                      }}
                    />
                    Free
                  </label>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPackaging((prev) =>
                          prev
                            .map((item, i) => (i === idx ? { ...item, quantity: item.quantity - 1 } : item))
                            .filter((item) => item.quantity > 0)
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center font-bold text-sm">{pk.quantity}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPackaging((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, quantity: item.quantity + 1 } : item))
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="w-16 text-right font-bold text-sm">
                    {pk.isFree ? '₹0.00' : `${currency}${(pk.quantity * pk.unitPrice).toFixed(2)}`}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPackaging((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="font-bold">Total Packaging: {currency}{totals.packagingTotal.toFixed(2)}</span>
              <button type="button" onClick={() => setShowPackagingModal(false)} className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-sm">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Bill Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm space-y-4">
            <h3 className="font-bold text-lg text-rose-600">Cancel Current / Last Bill</h3>
            {cart.length > 0 ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowCancelModal(false)} className="flex-1 py-2.5 rounded-xl border">Keep</button>
                <button type="button" onClick={() => { resetBill(); setShowCancelModal(false); }} className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold">Clear Draft</button>
              </div>
            ) : lastBill ? (
              <>
                <input type="text" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Cancellation reason" className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowCancelModal(false)} className="flex-1 py-2.5 rounded-xl border">Close</button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (cancelReason.trim().length < 3) return;
                      await api.post(`/bills/${lastBill.id}/cancel`, { reason: cancelReason.trim() });
                      setBanner({ type: 'success', text: `Bill ${lastBill.billNumber} cancelled.` });
                      setLastBill(null);
                      setCancelReason('');
                      setShowCancelModal(false);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white font-bold"
                  >
                    Confirm Cancel
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Nothing to cancel.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
