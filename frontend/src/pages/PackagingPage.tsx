import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, AlertTriangle, Trash2, PackagePlus } from 'lucide-react';
import { api } from '../lib/api';
import type { BillOrderType, PackagingPricingMethod } from '@pos/shared';

interface PackagingCategory {
  id: string;
  name: string;
}

interface PackagingItem {
  id: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
  pricePerUnit: number;
  pricingMethod: PackagingPricingMethod;
  applicableOrderTypes: BillOrderType[];
  availableQuantity?: number | null;
  lowStockAlertAt?: number | null;
  isMandatory: boolean;
  isEnabled: boolean;
  isLowStock: boolean;
}

export function PackagingPage() {
  const [tab, setTab] = useState<'items' | 'configs' | 'reports'>('items');
  const [showAdd, setShowAdd] = useState(false);
  const [showCat, setShowCat] = useState(false);
  const [catName, setCatName] = useState('');

  // New Packaging Item Form
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('5');
  const [pricingMethod, setPricingMethod] = useState<PackagingPricingMethod>('PER_PIECE');
  const [orderTypes, setOrderTypes] = useState<BillOrderType[]>(['PARCEL', 'DELIVERY', 'SCHEDULED']);
  const [stockQty, setStockQty] = useState('200');

  // Item Config Form
  const [foodItemId, setFoodItemId] = useState('');
  const [pkgItemId, setPkgItemId] = useState('');
  const [qtyPerUnit, setQtyPerUnit] = useState('1');

  const { data: categories = [], refetch: refetchCats } = useQuery({
    queryKey: ['pkg-categories'],
    queryFn: () => api.get<PackagingCategory[]>('/packaging/categories'),
  });

  const { data: pkgItems = [], refetch: refetchItems } = useQuery({
    queryKey: ['pkg-items'],
    queryFn: () => api.get<PackagingItem[]>('/packaging/items'),
  });

  const { data: foodItems = [] } = useQuery({
    queryKey: ['items'],
    queryFn: () => api.get<Array<{ id: string; name: string }>>('/catalog/items'),
  });

  const { data: configs = [], refetch: refetchConfigs } = useQuery({
    queryKey: ['pkg-configs'],
    queryFn: () => api.get<any[]>('/packaging/item-configs'),
  });

  const { data: report } = useQuery({
    queryKey: ['pkg-reports'],
    queryFn: () => api.get<any>('/packaging/reports?range=month'),
  });

  const toggleOrderType = (t: BillOrderType) => {
    setOrderTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Parcel Packaging &amp; Charges</h1>
          <p className="text-sm text-slate-500">
            Configure containers, bags, pricing rules, item mappings &amp; stock alerts
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowCat(true)}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold"
          >
            + Category
          </button>
          <button
            type="button"
            onClick={() => {
              setCategoryId(categories[0]?.id || '');
              setShowAdd(true);
            }}
            className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Packaging
          </button>
        </div>
      </div>

      {/* Low Stock Banner */}
      {report?.lowStockAlerts?.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Low Stock Alert: {report.lowStockAlerts.map((a: any) => `${a.name} (${a.availableQuantity} left)`).join(', ')}
          </span>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(['items', 'configs', 'reports'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize ${
              tab === t ? 'bg-amber-600 text-white' : 'bg-white dark:bg-slate-900'
            }`}
          >
            {t === 'items' ? 'Packaging Options' : t === 'configs' ? 'Item-Specific Rules' : 'Packaging Reports'}
          </button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3.5">Packaging Name</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Method</th>
                <th className="p-3.5 text-right">Price</th>
                <th className="p-3.5 text-right">Stock</th>
                <th className="p-3.5 text-center">Cashier Visible</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pkgItems.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5 font-semibold">{p.name}</td>
                  <td className="p-3.5 text-xs text-slate-500">{p.category.name}</td>
                  <td className="p-3.5 text-xs">{p.pricingMethod}</td>
                  <td className="p-3.5 text-right font-bold">
                    {p.pricingMethod === 'FREE' ? 'FREE' : `₹${p.pricePerUnit.toFixed(2)}`}
                  </td>
                  <td className="p-3.5 text-right">
                    <span className={p.isLowStock ? 'text-rose-600 font-bold' : ''}>
                      {p.availableQuantity ?? '-'}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const qty = prompt('Add stock quantity (use negative to reduce):', '50');
                        if (!qty) return;
                        await api.post('/packaging/stock/adjust', {
                          packagingItemId: p.id,
                          changeQty: parseInt(qty, 10),
                          reason: 'Manual stock adjustment',
                        });
                        refetchItems();
                      }}
                      className="ml-2 p-1 text-blue-600 hover:bg-blue-50 rounded"
                      title="Adjust Stock"
                    >
                      <PackagePlus className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                  <td className="p-3.5 text-center">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.patch(`/packaging/items/${p.id}/toggle`);
                        refetchItems();
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        p.isEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {p.isEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'configs' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/packaging/item-configs', {
                itemId: foodItemId,
                packagingItemId: pkgItemId,
                defaultQtyPerUnit: Number(qtyPerUnit) || 1,
              });
              refetchConfigs();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <select required value={foodItemId} onChange={(e) => setFoodItemId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="">Select Food Item...</option>
              {foodItems.map((fi) => (
                <option key={fi.id} value={fi.id}>{fi.name}</option>
              ))}
            </select>
            <select required value={pkgItemId} onChange={(e) => setPkgItemId(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="">Select Packaging...</option>
              {pkgItems.map((pi) => (
                <option key={pi.id} value={pi.id}>{pi.name}</option>
              ))}
            </select>
            <input type="number" step="0.25" min="0.25" value={qtyPerUnit} onChange={(e) => setQtyPerUnit(e.target.value)} placeholder="Qty per food unit" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            <button type="submit" className="py-2 rounded-xl bg-amber-600 text-white font-bold text-sm">Link Item Packaging</button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Food Item</th>
                  <th className="p-3">Suggested Packaging</th>
                  <th className="p-3 text-right">Qty / Unit</th>
                  <th className="p-3 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {configs.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-semibold">{c.item?.name}</td>
                    <td className="p-3">{c.packagingItem?.name}</td>
                    <td className="p-3 text-right">{c.defaultQtyPerUnit}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/packaging/item-configs/${c.id}`);
                          refetchConfigs();
                        }}
                        className="p-1 text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reports' && report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Packaging Revenue', `₹${report.totalRevenue.toFixed(2)}`],
              ['Total Units Used', report.totalQuantity],
              ['Paid Units', report.paidQty],
              ['Free Units', report.freeQty],
            ].map(([k, v]) => (
              <div key={String(k)} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500">{k}</div>
                <div className="text-xl font-bold mt-1">{v}</div>
              </div>
            ))}
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Packaging Item</th>
                  <th className="p-3">Category</th>
                  <th className="p-3 text-right">Paid Qty</th>
                  <th className="p-3 text-right">Free Qty</th>
                  <th className="p-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.byItem.map((r: any) => (
                  <tr key={r.name}>
                    <td className="p-3 font-semibold">{r.name}</td>
                    <td className="p-3 text-slate-500">{r.category}</td>
                    <td className="p-3 text-right">{r.paidQty}</td>
                    <td className="p-3 text-right">{r.freeQty}</td>
                    <td className="p-3 text-right font-bold">₹{r.revenue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/packaging/items', {
                name,
                categoryId,
                pricePerUnit: Number(pricePerUnit) || 0,
                pricingMethod,
                applicableOrderTypes: orderTypes,
                availableQuantity: stockQty ? Number(stockQty) : null,
              });
              setName('');
              setShowAdd(false);
              refetchItems();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3"
          >
            <h3 className="font-bold text-lg">Add Packaging Option</h3>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Packaging Name (e.g. Small Container)" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={pricingMethod} onChange={(e) => setPricingMethod(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="PER_PIECE">Per Piece</option>
                <option value="PER_BAG">Per Bag</option>
                <option value="PER_PARCEL">Per Parcel</option>
                <option value="PER_ORDER">Per Order</option>
                <option value="FREE">Free</option>
              </select>
              <input type="number" step="0.5" value={pricePerUnit} onChange={(e) => setPricePerUnit(e.target.value)} placeholder="Price ₹" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <input type="number" value={stockQty} onChange={(e) => setStockQty(e.target.value)} placeholder="Initial Stock Qty (optional)" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="flex flex-wrap gap-2 text-xs">
              {(['DINE_IN', 'PARCEL', 'DELIVERY', 'SCHEDULED'] as BillOrderType[]).map((t) => (
                <label key={t} className="flex items-center gap-1">
                  <input type="checkbox" checked={orderTypes.includes(t)} onChange={() => toggleOrderType(t)} />
                  {t}
                </label>
              ))}
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2.5 rounded-xl border">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}

      {showCat && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/packaging/categories', { name: catName });
              setCatName('');
              setShowCat(false);
              refetchCats();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm space-y-3"
          >
            <h3 className="font-bold text-lg">Add Packaging Category</h3>
            <input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Category Name" className="w-full px-3 py-2 rounded-xl border bg-transparent" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowCat(false)} className="flex-1 py-2 rounded-xl border">Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-amber-600 text-white font-bold">Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
