export type AppLanguage = 'ta' | 'both' | 'en';

export const UI_TEXT: Record<string, { ta: string; en: string }> = {
  // Navigation
  nav_billing: { ta: 'பில்லிங்', en: 'POS Billing' },
  nav_tokens: { ta: 'டோக்கன்', en: 'Tokens' },
  nav_dashboard: { ta: 'முகப்பு', en: 'Dashboard' },
  nav_orders: { ta: 'ஆர்டர்கள்', en: 'Orders' },
  nav_items: { ta: 'உணவுப் பட்டியல்', en: 'Menu Items' },
  nav_packaging: { ta: 'பார்சல் கவர்', en: 'Packaging' },
  nav_customers: { ta: 'வாடிக்கையாளர்', en: 'Customers' },
  nav_expenses: { ta: 'செலவுகள்', en: 'Expenses' },
  nav_employees: { ta: 'ஊழியர் & சம்பளம்', en: 'Staff & Wages' },
  nav_advances: { ta: 'முன்பணம்', en: 'Advances' },
  nav_pending: { ta: 'பாக்கி தொகை', en: 'Pending Dues' },
  nav_suppliers: { ta: 'சப்ளையர்கள்', en: 'Suppliers' },
  nav_cash_bank: { ta: 'ரொக்கம் & வங்கி', en: 'Cash & Bank' },
  nav_reports: { ta: 'அறிக்கைகள்', en: 'Reports' },
  nav_settings: { ta: 'அமைப்புகள்', en: 'Settings' },

  // Billing UI
  search_placeholder: {
    ta: 'உணவுப் பெயர் / எண் தேடுங்கள்... (F2)',
    en: 'Search item / SKU... (F2)',
  },
  all_items: { ta: 'அனைத்து உணவுகள்', en: 'All Items' },
  frequent_items: { ta: 'அதிகம் விற்பனை', en: 'Popular' },
  dine_in: { ta: 'உள்ளே சாப்பிட', en: 'Dine-In' },
  parcel: { ta: 'பார்சல்', en: 'Parcel' },
  delivery: { ta: 'டெலிவரி', en: 'Delivery' },
  scheduled: { ta: 'முன்பதிவு', en: 'Scheduled' },
  packaging_btn: { ta: 'பார்சல் கவர்', en: 'Packaging' },
  customer_name: { ta: 'வாடிக்கையாளர் பெயர் (F3)', en: 'Customer (F3)' },
  mobile_number: { ta: 'மொபைல் எண்', en: 'Mobile' },
  table_number: { ta: 'டேபிள் எண்', en: 'Table #' },
  empty_cart: { ta: 'பில் காலியாக உள்ளது', en: 'No items in current bill' },
  empty_cart_hint: {
    ta: 'இடதுபுறத்தில் உள்ள உணவைத் தொடவும்',
    en: 'Tap any food item on the left to add',
  },
  food_subtotal: { ta: 'உணவுத் தொகை', en: 'Food Subtotal' },
  packaging_charges: { ta: 'பார்சல் கட்டணம்', en: 'Packaging' },
  discount: { ta: 'தள்ளுபடி', en: 'Discount' },
  round_off: { ta: 'ரவுண்ட் ஆஃப்', en: 'Round-Off' },
  final_payable: { ta: 'மொத்த தொகை', en: 'Final Payable' },
  gst_label: { ta: 'ஜிஎஸ்டி (GST)', en: 'GST' },
  token_label: { ta: 'டோக்கன்', en: 'Token' },
  disc_round_btn: { ta: 'தள்ளுபடி (F7)', en: 'Disc / Round (F7)' },
  cash: { ta: 'ரொக்கம்', en: 'Cash' },
  gpay: { ta: 'ஜிபே', en: 'GPay' },
  phonepe: { ta: 'போன்பே', en: 'PhonePe' },
  card: { ta: 'கார்டு', en: 'Card' },
  pending: { ta: 'பாக்கி', en: 'Pending' },
  other: { ta: 'மற்றவை', en: 'Other' },
  split: { ta: 'பிரித்து', en: 'Split' },
  bill_and_print: { ta: 'பில் & பிரிண்ட் (F8)', en: 'BILL & PRINT (F8)' },
  split_pay_btn: { ta: 'பிரித்து செலுத்து / சில்லறை (F6)', en: 'Split / Cash Change (F6)' },
  save_btn: { ta: 'சேமி (Ctrl+S)', en: 'Save (Ctrl+S)' },
  new_btn: { ta: 'புதியது (F1)', en: 'New (F1)' },
  hold_btn: { ta: 'நிறுத்து (F4)', en: 'Hold (F4)' },
  resume_btn: { ta: 'தொடர் (F5)', en: 'Resume (F5)' },
  reprint_btn: { ta: 'மறு பிரிண்ட்', en: 'Reprint' },
  cancel_btn: { ta: 'ரத்து (F9)', en: 'Cancel (F9)' },
  shortcuts_btn: { ta: 'உதவி (Ctrl+/)', en: 'Help (Ctrl+/)' },
};

export const CATEGORY_TAMIL: Record<string, string> = {
  Tiffin: 'டிபன்',
  Snacks: 'சிற்றுண்டி',
  Beverages: 'பானங்கள்',
  'Regular Dosa': 'சாதா தோசை வகைகள்',
  'Masala Dosa': 'மசாலா தோசை',
  'Ghee & Butter Dosa': 'நெய் & பட்டர் தோசை',
  'Podi Dosa': 'பொடி தோசை',
  'Special Dosa': 'ஸ்பெஷல் தோசை',
  'Premium Dosa': 'பிரீமியம் தோசை',
  'Main Course': 'மெயின் கோர்ஸ்',
  Meals: 'சாப்பாடு / மீல்ஸ்',
  'Variety Rice': 'வெரைட்டி சாதம்',
  Briyani: 'பிரியாணி',
  Breakfast: 'காலை உணவு',
  Lunch: 'மதிய உணவு',
  Dinner: 'இரவு உணவு',
  'Special Items': 'ஸ்பெஷல் உணவுகள்',
};

export const ITEM_TAMIL: Record<string, string> = {
  Idly: 'இட்லி',
  Dosa: 'தோசை',
  'Chappathi (1 Piece)': 'சப்பாத்தி (1)',
  'Poori (1 Piece)': 'பூரி (1)',
  'Parota (1 Piece)': 'பரோட்டா (1)',
  Vada: 'வடை',
  Tea: 'டீ',
  Coffee: 'காபி',
  'Lemon Tea': 'லெமன் டீ',
  'Green Tea': 'கிரீன் டீ',
  Roast: 'ரோஸ்ட்',
  Uthappam: 'ஊத்தப்பம்',
  'Onion Roast': 'வெங்காய ரோஸ்ட்',
  'Onion Uthappam': 'வெங்காய ஊத்தப்பம்',
  'Ghee Roast': 'நெய் ரோஸ்ட்',
  'Rava Roast': 'ரவா ரோஸ்ட்',
  'Wheat Dosa': 'கோதுமை தோசை',
  'Ragi Dosa': 'ராகி தோசை',
  'Plain Dosa': 'சாதா தோசை',
  'Kal Dosa': 'கல் தோசை',
  'Set Dosa': 'செட் தோசை',
  'Tomato Dosa': 'தக்காளி தோசை',
  'Vegetable Dosa': 'காய்கறி தோசை',
  'Masala Dosa': 'மசாலா தோசை',
  'Mysore Masala Dosa': 'மைசூர் மசாலா தோசை',
  'Butter Masala Dosa': 'பட்டர் மசாலா தோசை',
  'Paneer Masala Dosa': 'பன்னீர் மசாலா தோசை',
  'Cheese Masala Dosa': 'சீஸ் மசாலா தோசை',
  'Butter Dosa': 'பட்டர் தோசை',
  'Paper Roast': 'பேப்பர் ரோஸ்ட்',
  'Paper Ghee Roast': 'பேப்பர் நெய் ரோஸ்ட்',
  'Podi Dosa': 'பொடி தோசை',
  'Ghee Podi Dosa': 'நெய் பொடி தோசை',
  'Onion Podi Dosa': 'வெங்காய பொடி தோசை',
  'Paneer Dosa': 'பன்னீர் தோசை',
  'Cheese Dosa': 'சீஸ் தோசை',
  'Mushroom Dosa': 'காளான் தோசை',
  'Ragi Onion Dosa': 'ராகி வெங்காய தோசை',
  'Wheat Onion Dosa': 'கோதுமை வெங்காய தோசை',
  'Spring Dosa': 'ஸ்பிரிங் தோசை',
  'Special Vegetable Dosa': 'ஸ்பெஷல் காய்கறி தோசை',
  'Kothhu Parota': 'கொத்து பரோட்டா',
  'Mini Meals': 'மினி மீல்ஸ்',
  'Full Meals': 'ஃபுல் மீல்ஸ்',
  'Tomato Rice': 'தக்காளி சாதம்',
  'Lemon Rice': 'எலுமிச்சை சாதம்',
  'Pulli Satham': 'புளி சாதம்',
  'Curd Rice': 'தயிர் சாதம்',
  'Sambar Rice': 'சாம்பார் சாதம்',
  'Green Gram Satham': 'பாசிப்பயறு சாதம்',
  'Horse Gram Satham': 'கொள்ளு சாதம்',
  'Coconut Satham': 'தேங்காய் சாதம்',
  'Veg Briyani': 'வெஜ் பிரியாணி',
  'Mushroom Briyani': 'காளான் பிரியாணி',
  'Chicken Biryani': 'சிக்கன் பிரியாணி',
  'Filter Coffee': 'பில்டர் காபி',
  'Masala Tea': 'மசாலா டீ',
  'Fresh Lime Soda': 'லெமன் சோடா',
  'Samosa (2 pcs)': 'சமோசா (2)',
  'Idli Vada (2+1)': 'இட்லி வடை (2+1)',
  'Poori Bhaji': 'பூரி மசாலா',
  'Full Meals Thali': 'முழு சாப்பாடு',
  'Parotta & Salna (2 pcs)': 'பரோட்டா சால்னா (2)',
  'Paneer Butter Masala & 2 Naan': 'பன்னீர் பட்டர் மசாலா & நான்',
  'Chef Special Platter': 'செஃப் ஸ்பெஷல்',
};

export function translateUi(key: string, lang: AppLanguage): string {
  const entry = UI_TEXT[key];
  if (!entry) return key;
  if (lang === 'ta') return entry.ta;
  if (lang === 'en') return entry.en;
  return `${entry.ta}`;
}

export function translateCategory(name: string, lang: AppLanguage): string {
  const ta = CATEGORY_TAMIL[name];
  if (!ta || lang === 'en') return name;
  if (lang === 'ta') return ta;
  return `${ta} (${name})`;
}

export function translateItem(name: string, lang: AppLanguage): { primary: string; secondary?: string } {
  const ta = ITEM_TAMIL[name];
  if (!ta || lang === 'en') return { primary: name };
  if (lang === 'ta') return { primary: ta, secondary: name };
  return { primary: ta, secondary: name };
}
