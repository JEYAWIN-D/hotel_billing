import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface MenuSeedItem {
  sku: string;
  name: string;
  aliases?: string[];
  category: string;
  price: number;
  unit: 'Piece' | 'Plate' | 'Cup' | 'Glass' | 'Portion';
  isFrequent?: boolean;
  priceVerifyFlag?: boolean;
  description?: string;
}

const MENU_CATEGORIES = [
  { name: 'Tiffin', sortOrder: 1 },
  { name: 'Snacks', sortOrder: 2 },
  { name: 'Beverages', sortOrder: 3 },
  { name: 'Regular Dosa', sortOrder: 4 },
  { name: 'Masala Dosa', sortOrder: 5 },
  { name: 'Ghee & Butter Dosa', sortOrder: 6 },
  { name: 'Podi Dosa', sortOrder: 7 },
  { name: 'Special Dosa', sortOrder: 8 },
  { name: 'Premium Dosa', sortOrder: 9 },
  { name: 'Main Course', sortOrder: 10 },
  { name: 'Meals', sortOrder: 11 },
  { name: 'Variety Rice', sortOrder: 12 },
  { name: 'Briyani', sortOrder: 13 },
];

const MENU_ITEMS: MenuSeedItem[] = [
  // CATEGORY 1 — TIFFIN
  { sku: 'TIF-001', name: 'Idly', category: 'Tiffin', price: 15, unit: 'Plate', isFrequent: true },
  { sku: 'TIF-002', name: 'Dosa', category: 'Tiffin', price: 20, unit: 'Plate', isFrequent: true },
  { sku: 'TIF-003', name: 'Chappathi (1 Piece)', category: 'Tiffin', price: 25, unit: 'Piece', isFrequent: true },
  { sku: 'TIF-004', name: 'Poori (1 Piece)', category: 'Tiffin', price: 25, unit: 'Piece' },
  { sku: 'TIF-005', name: 'Parota (1 Piece)', category: 'Tiffin', price: 25, unit: 'Piece', isFrequent: true },

  // CATEGORY 2 — SNACKS
  { sku: 'SNK-001', name: 'Vada', category: 'Snacks', price: 10, unit: 'Piece', isFrequent: true },

  // CATEGORY 3 — BEVERAGES
  { sku: 'BEV-001', name: 'Tea', category: 'Beverages', price: 15, unit: 'Cup', isFrequent: true },
  { sku: 'BEV-002', name: 'Coffee', category: 'Beverages', price: 20, unit: 'Cup', isFrequent: true },
  { sku: 'BEV-003', name: 'Lemon Tea', category: 'Beverages', price: 15, unit: 'Cup' },
  { sku: 'BEV-004', name: 'Green Tea', category: 'Beverages', price: 20, unit: 'Cup' },

  // CATEGORY 4 — REGULAR DOSA VARIETIES
  { sku: 'RDOS-001', name: 'Roast', category: 'Regular Dosa', price: 60, unit: 'Plate', isFrequent: true },
  { sku: 'RDOS-002', name: 'Uthappam', category: 'Regular Dosa', price: 60, unit: 'Plate' },
  { sku: 'RDOS-003', name: 'Onion Roast', category: 'Regular Dosa', price: 80, unit: 'Plate', isFrequent: true },
  { sku: 'RDOS-004', name: 'Onion Uthappam', category: 'Regular Dosa', price: 80, unit: 'Plate' },
  { sku: 'RDOS-005', name: 'Ghee Roast', category: 'Regular Dosa', price: 100, unit: 'Plate', isFrequent: true },
  { sku: 'RDOS-006', name: 'Rava Roast', category: 'Regular Dosa', price: 80, unit: 'Plate' },
  { sku: 'RDOS-007', name: 'Wheat Dosa', category: 'Regular Dosa', price: 30, unit: 'Plate' },
  { sku: 'RDOS-008', name: 'Ragi Dosa', aliases: ['Raggi Dosa'], category: 'Regular Dosa', price: 30, unit: 'Plate' },
  { sku: 'RDOS-009', name: 'Plain Dosa', category: 'Regular Dosa', price: 40, unit: 'Plate', isFrequent: true },
  { sku: 'RDOS-010', name: 'Kal Dosa', category: 'Regular Dosa', price: 50, unit: 'Plate' },
  { sku: 'RDOS-011', name: 'Set Dosa', category: 'Regular Dosa', price: 60, unit: 'Plate' },
  { sku: 'RDOS-012', name: 'Tomato Dosa', category: 'Regular Dosa', price: 70, unit: 'Plate' },
  { sku: 'RDOS-013', name: 'Vegetable Dosa', category: 'Regular Dosa', price: 80, unit: 'Plate' },

  // CATEGORY 5 — MASALA DOSA
  { sku: 'MDOS-001', name: 'Masala Dosa', category: 'Masala Dosa', price: 70, unit: 'Plate', isFrequent: true },
  { sku: 'MDOS-002', name: 'Mysore Masala Dosa', category: 'Masala Dosa', price: 80, unit: 'Plate' },
  { sku: 'MDOS-003', name: 'Butter Masala Dosa', category: 'Masala Dosa', price: 100, unit: 'Plate' },
  { sku: 'MDOS-004', name: 'Paneer Masala Dosa', category: 'Masala Dosa', price: 120, unit: 'Plate' },
  { sku: 'MDOS-005', name: 'Cheese Masala Dosa', category: 'Masala Dosa', price: 120, unit: 'Plate' },

  // CATEGORY 6 — GHEE & BUTTER DOSA
  { sku: 'GDOS-001', name: 'Butter Dosa', category: 'Ghee & Butter Dosa', price: 80, unit: 'Plate' },
  { sku: 'GDOS-002', name: 'Paper Roast', category: 'Ghee & Butter Dosa', price: 80, unit: 'Plate' },
  { sku: 'GDOS-003', name: 'Paper Ghee Roast', category: 'Ghee & Butter Dosa', price: 120, unit: 'Plate' },

  // CATEGORY 7 — PODI DOSA
  { sku: 'PDOS-001', name: 'Podi Dosa', category: 'Podi Dosa', price: 70, unit: 'Plate', isFrequent: true },
  { sku: 'PDOS-002', name: 'Ghee Podi Dosa', category: 'Podi Dosa', price: 90, unit: 'Plate' },
  { sku: 'PDOS-003', name: 'Onion Podi Dosa', category: 'Podi Dosa', price: 90, unit: 'Plate' },

  // CATEGORY 8 — SPECIAL DOSA
  { sku: 'SDOS-001', name: 'Paneer Dosa', aliases: ['Paneer Special Dosa'], category: 'Special Dosa', price: 100, unit: 'Plate' },
  { sku: 'SDOS-002', name: 'Cheese Dosa', aliases: ['Cheese Special Dosa'], category: 'Special Dosa', price: 100, unit: 'Plate' },
  { sku: 'SDOS-003', name: 'Mushroom Dosa', category: 'Special Dosa', price: 100, unit: 'Plate' },
  { sku: 'SDOS-004', name: 'Ragi Onion Dosa', category: 'Special Dosa', price: 60, unit: 'Plate' },
  { sku: 'SDOS-005', name: 'Wheat Onion Dosa', category: 'Special Dosa', price: 60, unit: 'Plate' },
  { sku: 'SDOS-006', name: 'Spring Dosa', category: 'Special Dosa', price: 100, unit: 'Plate' },
  { sku: 'SDOS-007', name: 'Special Vegetable Dosa', category: 'Special Dosa', price: 100, unit: 'Plate' },

  // CATEGORY 9 — MAIN COURSE
  { sku: 'MAIN-001', name: 'Kothhu Parota', category: 'Main Course', price: 80, unit: 'Plate', isFrequent: true },

  // CATEGORY 10 — MEALS
  { sku: 'MEAL-001', name: 'Mini Meals', category: 'Meals', price: 80, unit: 'Plate', isFrequent: true },
  {
    sku: 'MEAL-002',
    name: 'Full Meals',
    category: 'Meals',
    price: 12,
    unit: 'Plate',
    priceVerifyFlag: true,
    description: 'VERIFY BEFORE PRODUCTION: Supplied price is ₹12 (verify if ₹120 intended).',
  },

  // CATEGORY 11 — VARIETY RICE
  { sku: 'VRICE-001', name: 'Tomato Rice', category: 'Variety Rice', price: 60, unit: 'Plate' },
  { sku: 'VRICE-002', name: 'Lemon Rice', category: 'Variety Rice', price: 60, unit: 'Plate' },
  { sku: 'VRICE-003', name: 'Pulli Satham', category: 'Variety Rice', price: 60, unit: 'Plate' },
  { sku: 'VRICE-004', name: 'Curd Rice', category: 'Variety Rice', price: 60, unit: 'Plate', isFrequent: true },
  { sku: 'VRICE-005', name: 'Sambar Rice', category: 'Variety Rice', price: 60, unit: 'Plate' },
  { sku: 'VRICE-006', name: 'Green Gram Satham', category: 'Variety Rice', price: 60, unit: 'Plate' },
  { sku: 'VRICE-007', name: 'Horse Gram Satham', category: 'Variety Rice', price: 60, unit: 'Plate' },
  { sku: 'VRICE-008', name: 'Coconut Satham', category: 'Variety Rice', price: 60, unit: 'Plate' },

  // CATEGORY 12 — BRIYANI
  { sku: 'BRY-001', name: 'Veg Briyani', aliases: ['Veg Biryani'], category: 'Briyani', price: 80, unit: 'Plate', isFrequent: true },
  { sku: 'BRY-002', name: 'Mushroom Briyani', category: 'Briyani', price: 80, unit: 'Plate' },
];

const ADDONS = [
  { name: 'Extra Ghee', price: 20, sortOrder: 1 },
  { name: 'Extra Butter', price: 20, sortOrder: 2 },
  { name: 'Extra Cheese', price: 30, sortOrder: 3 },
  { name: 'Extra Onion', price: 15, sortOrder: 4 },
  { name: 'Extra Masala', price: 20, sortOrder: 5 },
  { name: 'Extra Toppings', price: 25, sortOrder: 6 },
];

async function run() {
  let categoriesCreated = 0;
  let itemsAdded = 0;
  let itemsReused = 0;

  const categoryMap = new Map<string, string>();
  for (const cat of MENU_CATEGORIES) {
    const existing = await prisma.category.findUnique({ where: { name: cat.name } });
    if (!existing) categoriesCreated++;
    const row = await prisma.category.upsert({
      where: { name: cat.name },
      update: { sortOrder: cat.sortOrder, isActive: true },
      create: { name: cat.name, sortOrder: cat.sortOrder, isActive: true },
    });
    categoryMap.set(cat.name, row.id);
  }

  // Push legacy sample categories to higher sortOrder so new menu categories appear first
  await prisma.category.updateMany({
    where: { name: { in: ['Breakfast', 'Lunch', 'Dinner', 'Special Items'] } },
    data: { sortOrder: 90 },
  });

  const existingAll = await prisma.item.findMany({ where: { deletedAt: null } });

  for (let idx = 0; idx < MENU_ITEMS.length; idx++) {
    const m = MENU_ITEMS[idx];
    const catId = categoryMap.get(m.category)!;
    const matchNames = [m.name.toLowerCase(), ...(m.aliases ?? []).map((a) => a.toLowerCase())];

    const existing = existingAll.find(
      (it) =>
        (it.sku && it.sku === m.sku) ||
        matchNames.includes(it.name.trim().toLowerCase())
    );

    if (existing) {
      await prisma.item.update({
        where: { id: existing.id },
        data: {
          sku: m.sku,
          name: m.name,
          categoryId: catId,
          sellingPrice: m.price,
          unit: m.unit,
          displayOrder: idx + 1,
          isFrequent: Boolean(m.isFrequent),
          priceVerifyFlag: Boolean(m.priceVerifyFlag),
          ...(m.description ? { description: m.description } : {}),
        },
      });
      itemsReused++;
    } else {
      await prisma.item.create({
        data: {
          sku: m.sku,
          name: m.name,
          categoryId: catId,
          sellingPrice: m.price,
          unit: m.unit,
          displayOrder: idx + 1,
          isAvailable: true,
          isActive: true,
          isFrequent: Boolean(m.isFrequent),
          priceVerifyFlag: Boolean(m.priceVerifyFlag),
          description: m.description ?? null,
        },
      });
      itemsAdded++;
    }
  }

  for (const a of ADDONS) {
    await prisma.itemAddon.upsert({
      where: { name: a.name },
      update: { price: a.price, sortOrder: a.sortOrder, isActive: true },
      create: a,
    });
  }

  console.log(
    JSON.stringify(
      {
        status: 'SUCCESS',
        categoriesCreated,
        totalMenuProducts: MENU_ITEMS.length,
        itemsAdded,
        itemsReused,
        addonsSeeded: ADDONS.length,
      },
      null,
      2
    )
  );
}

run()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
