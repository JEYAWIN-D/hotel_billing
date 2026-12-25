import { PackagingPricingMethod, PaymentMethod, PrismaClient, RoleName } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_SHORTCUTS, PERMISSION_MODULES } from '@pos/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Restaurant Billing database...');

  const roleConfigs: Record<
    RoleName,
    {
      description: string;
      defaults: {
        create: boolean;
        read: boolean;
        update: boolean;
        delete: boolean;
        print: boolean;
        export: boolean;
        approve: boolean;
      };
    }
  > = {
    SUPER_ADMIN: {
      description: 'Super Administrator with full multi-system, security & configuration access',
      defaults: { create: true, read: true, update: true, delete: true, print: true, export: true, approve: true },
    },
    ADMIN: {
      description: 'Full system access',
      defaults: { create: true, read: true, update: true, delete: true, print: true, export: true, approve: true },
    },
    OWNER: {
      description: 'Hotel owner financial dashboards, approvals and reports',
      defaults: { create: true, read: true, update: true, delete: false, print: true, export: true, approve: true },
    },
    MANAGER: {
      description: 'Billing, reports, orders, expenses and employee management',
      defaults: { create: true, read: true, update: true, delete: false, print: true, export: true, approve: true },
    },
    CASHIER: {
      description: 'POS billing, customer management and payment collection',
      defaults: { create: true, read: true, update: false, delete: false, print: true, export: false, approve: false },
    },
    PARCEL: {
      description: 'Parcel billing, scheduled orders, packaging & token dispatch',
      defaults: { create: false, read: false, update: false, delete: false, print: false, export: false, approve: false },
    },
    INVENTORY: {
      description: 'Menu items, packaging stock, suppliers & purchase expenses',
      defaults: { create: false, read: false, update: false, delete: false, print: false, export: false, approve: false },
    },
    STAFF: {
      description: 'Order status and kitchen token updates',
      defaults: { create: false, read: true, update: true, delete: false, print: true, export: false, approve: false },
    },
  };

  for (const [roleName, cfg] of Object.entries(roleConfigs)) {
    const role = await prisma.role.upsert({
      where: { name: roleName as RoleName },
      update: { description: cfg.description },
      create: { name: roleName as RoleName, description: cfg.description },
    });

    for (const mod of PERMISSION_MODULES) {
      let perms = { ...cfg.defaults };
      if (roleName === 'CASHIER' && !['billing', 'tokens', 'customers', 'pending', 'items', 'cash_bank'].includes(mod)) {
        perms = { create: false, read: mod === 'orders', update: false, delete: false, print: false, export: false, approve: false };
      }
      if (roleName === 'PARCEL') {
        if (['billing', 'orders', 'customers'].includes(mod)) {
          perms = { create: true, read: true, update: true, delete: false, print: true, export: false, approve: false };
        } else if (mod === 'tokens') {
          perms = { create: false, read: true, update: true, delete: false, print: true, export: false, approve: false };
        } else if (mod === 'items') {
          perms = { create: false, read: true, update: false, delete: false, print: false, export: false, approve: false };
        }
      }
      if (roleName === 'INVENTORY') {
        if (['items', 'suppliers'].includes(mod)) {
          perms = { create: true, read: true, update: true, delete: false, print: true, export: true, approve: false };
        } else if (mod === 'expenses') {
          perms = { create: true, read: true, update: true, delete: false, print: false, export: true, approve: false };
        } else if (mod === 'reports') {
          perms = { create: false, read: true, update: false, delete: false, print: true, export: true, approve: false };
        }
      }
      if (roleName === 'STAFF' && !['tokens', 'orders'].includes(mod)) {
        perms = { create: false, read: false, update: false, delete: false, print: false, export: false, approve: false };
      }
      if (roleName === 'MANAGER' && ['backup', 'users'].includes(mod)) {
        perms = { create: false, read: true, update: false, delete: false, print: false, export: false, approve: false };
      }

      await prisma.permission.upsert({
        where: { roleId_module: { roleId: role.id, module: mod } },
        update: {},
        create: {
          roleId: role.id,
          module: mod,
          canCreate: perms.create,
          canRead: perms.read,
          canUpdate: perms.update,
          canDelete: perms.delete,
          canPrint: perms.print,
          canExport: perms.export,
          canApprove: perms.approve,
        },
      });
    }
  }

  const superAdminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
  const ownerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'OWNER' } });
  const cashierRole = await prisma.role.findUniqueOrThrow({ where: { name: 'CASHIER' } });
  const managerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'MANAGER' } });
  const parcelRole = await prisma.role.findUniqueOrThrow({ where: { name: 'PARCEL' } });
  const inventoryRole = await prisma.role.findUniqueOrThrow({ where: { name: 'INVENTORY' } });
  const staffRole = await prisma.role.findUniqueOrThrow({ where: { name: 'STAFF' } });

  const users = [
    { username: 'superadmin', fullName: 'Super Administrator', password: 'password123', roleId: superAdminRole.id },
    { username: 'admin', fullName: 'System Administrator', password: 'password123', roleId: adminRole.id },
    { username: 'owner', fullName: 'Hotel Owner', password: 'password123', roleId: ownerRole.id },
    { username: 'manager', fullName: 'Restaurant Manager', password: 'password123', roleId: managerRole.id },
    { username: 'cashier', fullName: 'Front Desk Cashier', password: 'password123', roleId: cashierRole.id },
    { username: 'parcel', fullName: 'Parcel & Dispatch Desk', password: 'password123', roleId: parcelRole.id },
    { username: 'inventory', fullName: 'Inventory & Stock Manager', password: 'password123', roleId: inventoryRole.id },
    { username: 'staff', fullName: 'Kitchen Staff', password: 'password123', roleId: staffRole.id },
  ];

  for (const u of users) {
    const hash = await bcrypt.hash(u.password, 10);
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        fullName: u.fullName,
        passwordHash: hash,
        roleId: u.roleId,
        isActive: true,
      },
    });
  }

  await prisma.businessSetting.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      restaurantName: 'Spice Garden Restaurant',
      address: '123 Main Market Road, City Center',
      mobile: '9876543210',
      gstEnabled: false,
      gstRatePercent: 5.0,
      currencySymbol: '₹',
      billPrefix: 'BILL',
      tokenPrefix: 'TKN',
      tokenEnabled: true,
      paperSize: 'THERMAL_80',
      printerName: 'POS-80 Thermal Printer',
      defaultPaymentMethod: 'CASH',
      autoRoundOff: true,
      shortcutsJson: DEFAULT_SHORTCUTS as unknown as object,
      receiptFooter: 'Thank you for dining with us! Visit again.',
    },
  });

  const defaultCategories = [
    { name: 'Breakfast', sortOrder: 1 },
    { name: 'Lunch', sortOrder: 2 },
    { name: 'Dinner', sortOrder: 3 },
    { name: 'Snacks', sortOrder: 4 },
    { name: 'Beverages', sortOrder: 5 },
    { name: 'Special Items', sortOrder: 6 },
  ];

  const categoryMap: Record<string, string> = {};
  for (const c of defaultCategories) {
    const cat = await prisma.category.upsert({
      where: { name: c.name },
      update: { sortOrder: c.sortOrder },
      create: c,
    });
    categoryMap[c.name] = cat.id;
  }

  const existingItems = await prisma.item.count();
  if (existingItems === 0) {
    const sampleItems = [
      { name: 'Masala Dosa', category: 'Breakfast', sellingPrice: 80, purchaseCost: 30, isFrequent: true },
      { name: 'Idli Vada (2+1)', category: 'Breakfast', sellingPrice: 60, purchaseCost: 22, isFrequent: true },
      { name: 'Poori Bhaji', category: 'Breakfast', sellingPrice: 75, purchaseCost: 28, isFrequent: false },
      { name: 'Full Meals Thali', category: 'Lunch', sellingPrice: 160, purchaseCost: 65, isFrequent: true },
      { name: 'Veg Biryani', category: 'Lunch', sellingPrice: 150, purchaseCost: 55, isFrequent: true },
      { name: 'Chicken Biryani', category: 'Lunch', sellingPrice: 220, purchaseCost: 95, isFrequent: true },
      { name: 'Paneer Butter Masala & 2 Naan', category: 'Dinner', sellingPrice: 210, purchaseCost: 85, isFrequent: false },
      { name: 'Parotta & Salna (2 pcs)', category: 'Dinner', sellingPrice: 90, purchaseCost: 35, isFrequent: true },
      { name: 'Samosa (2 pcs)', category: 'Snacks', sellingPrice: 40, purchaseCost: 14, isFrequent: true },
      { name: 'Masala Tea', category: 'Beverages', sellingPrice: 25, purchaseCost: 8, isFrequent: true },
      { name: 'Filter Coffee', category: 'Beverages', sellingPrice: 35, purchaseCost: 12, isFrequent: true },
      { name: 'Fresh Lime Soda', category: 'Beverages', sellingPrice: 50, purchaseCost: 15, isFrequent: false },
      { name: 'Chef Special Platter', category: 'Special Items', sellingPrice: 320, purchaseCost: 130, isFrequent: false },
    ];

    for (const item of sampleItems) {
      await prisma.item.create({
        data: {
          name: item.name,
          categoryId: categoryMap[item.category],
          sellingPrice: item.sellingPrice,
          purchaseCost: item.purchaseCost,
          isFrequent: item.isFrequent,
          isAvailable: true,
        },
      });
    }
  }

  const paymentMethods: Array<{ code: PaymentMethod; displayName: string; requiresReference: boolean; sortOrder: number }> = [
    { code: 'CASH', displayName: 'Cash', requiresReference: false, sortOrder: 1 },
    { code: 'GPAY', displayName: 'GPay / Google Pay', requiresReference: true, sortOrder: 2 },
    { code: 'UPI', displayName: 'UPI', requiresReference: true, sortOrder: 3 },
    { code: 'PHONEPE', displayName: 'PhonePe', requiresReference: true, sortOrder: 4 },
    { code: 'PAYTM', displayName: 'Paytm', requiresReference: true, sortOrder: 5 },
    { code: 'CARD', displayName: 'Debit / Credit Card', requiresReference: true, sortOrder: 6 },
    { code: 'BANK_TRANSFER', displayName: 'Bank Transfer', requiresReference: true, sortOrder: 7 },
    { code: 'CREDIT_PENDING', displayName: 'Credit / Pending', requiresReference: false, sortOrder: 8 },
    { code: 'OTHER', displayName: 'Other', requiresReference: false, sortOrder: 9 },
  ];

  for (const pm of paymentMethods) {
    await prisma.paymentMethodConfig.upsert({
      where: { code: pm.code },
      update: { displayName: pm.displayName, requiresReference: pm.requiresReference, sortOrder: pm.sortOrder },
      create: pm,
    });
  }

  for (const sc of DEFAULT_SHORTCUTS) {
    await prisma.shortcutConfiguration.upsert({
      where: { action: sc.action },
      update: {},
      create: {
        action: sc.action,
        label: sc.label,
        keys: sc.keys,
        scope: sc.scope || 'GLOBAL',
        isEnabled: true,
      },
    });
  }

  const packagingCategoryNames = [
    'Gravy containers',
    'Small containers',
    'Medium containers',
    'Large containers',
    'Plastic containers',
    'Food-grade containers',
    'Cotton carry bags',
    'Paper bags',
    'Parcel covers',
    'Aluminium foil',
    'Disposable plates',
    'Disposable spoons',
    'Disposable cups',
    'Other packaging materials',
  ];

  const pkgCatMap: Record<string, string> = {};
  for (let i = 0; i < packagingCategoryNames.length; i++) {
    const name = packagingCategoryNames[i];
    const cat = await prisma.packagingCategory.upsert({
      where: { name },
      update: { sortOrder: i + 1 },
      create: { name, sortOrder: i + 1 },
    });
    pkgCatMap[name] = cat.id;
  }

  const existingPkg = await prisma.packagingItem.count();
  if (existingPkg === 0) {
    const gravyCont = await prisma.packagingItem.create({
      data: {
        name: 'Gravy Container (250ml)',
        categoryId: pkgCatMap['Gravy containers'],
        pricePerUnit: 5,
        pricingMethod: PackagingPricingMethod.PER_PIECE,
        applicableOrderTypes: ['PARCEL', 'DELIVERY', 'SCHEDULED'],
        availableQuantity: 500,
        lowStockAlertAt: 50,
        isEnabled: true,
      },
    });
    const biryaniBox = await prisma.packagingItem.create({
      data: {
        name: 'Biryani Food-Grade Box',
        categoryId: pkgCatMap['Food-grade containers'],
        pricePerUnit: 10,
        pricingMethod: PackagingPricingMethod.PER_PIECE,
        applicableOrderTypes: ['PARCEL', 'DELIVERY', 'SCHEDULED'],
        availableQuantity: 400,
        lowStockAlertAt: 50,
        isEnabled: true,
      },
    });
    const cottonBag = await prisma.packagingItem.create({
      data: {
        name: 'Cotton Carry Bag',
        categoryId: pkgCatMap['Cotton carry bags'],
        pricePerUnit: 10,
        pricingMethod: PackagingPricingMethod.PER_BAG,
        applicableOrderTypes: ['PARCEL', 'DELIVERY', 'SCHEDULED'],
        availableQuantity: 300,
        lowStockAlertAt: 40,
        isEnabled: true,
      },
    });
    await prisma.packagingItem.create({
      data: {
        name: 'Paper Bag',
        categoryId: pkgCatMap['Paper bags'],
        pricePerUnit: 5,
        pricingMethod: PackagingPricingMethod.PER_BAG,
        applicableOrderTypes: ['PARCEL', 'DELIVERY'],
        availableQuantity: 300,
        lowStockAlertAt: 40,
        isEnabled: true,
      },
    });
    await prisma.packagingItem.create({
      data: {
        name: 'Disposable Spoon',
        categoryId: pkgCatMap['Disposable spoons'],
        pricePerUnit: 0,
        pricingMethod: PackagingPricingMethod.FREE,
        applicableOrderTypes: ['PARCEL', 'DELIVERY', 'DINE_IN'],
        availableQuantity: 1000,
        lowStockAlertAt: 100,
        isEnabled: true,
      },
    });

    // Link Biryani items to Biryani Box + Cotton Bag
    const biryaniItems = await prisma.item.findMany({
      where: { name: { contains: 'Biryani', mode: 'insensitive' } },
    });
    for (const bi of biryaniItems) {
      await prisma.packagingConfiguration.create({
        data: { itemId: bi.id, packagingItemId: biryaniBox.id, defaultQtyPerUnit: 1 },
      });
    }
    const parottaItem = await prisma.item.findFirst({
      where: { name: { contains: 'Parotta', mode: 'insensitive' } },
    });
    if (parottaItem) {
      await prisma.packagingConfiguration.create({
        data: { itemId: parottaItem.id, packagingItemId: gravyCont.id, defaultQtyPerUnit: 0.5 },
      });
      await prisma.packagingConfiguration.create({
        data: { itemId: parottaItem.id, packagingItemId: cottonBag.id, defaultQtyPerUnit: 0.25 },
      });
    }
  }

  const defaultAccounts = [
    { code: 'CASH_MAIN', name: 'Main Cash Counter', paymentMode: PaymentMethod.CASH, allowNegative: false },
    { code: 'UPI_MAIN', name: 'UPI / GPay / PhonePe', paymentMode: PaymentMethod.UPI, allowNegative: false },
    { code: 'BANK_MAIN', name: 'Hotel Bank Account', paymentMode: PaymentMethod.BANK_TRANSFER, allowNegative: false },
    { code: 'CARD_MAIN', name: 'Card POS Terminal', paymentMode: PaymentMethod.CARD, allowNegative: false },
    { code: 'OTHER_MAIN', name: 'Other Payment Account', paymentMode: PaymentMethod.OTHER, allowNegative: true },
  ];

  for (const acc of defaultAccounts) {
    await prisma.financialAccount.upsert({
      where: { code: acc.code },
      update: {},
      create: acc,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
