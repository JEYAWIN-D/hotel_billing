import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Plus, Search, Download, Upload, Edit2, Trash2, Star } from 'lucide-react';
import { api } from '../lib/api';
import { exportToExcel } from '../lib/export';

interface Category {
  id: string;
  name: string;
}

interface Item {
  id: string;
  sku?: string | null;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
  sellingPrice: number;
  purchaseCost?: number | null;
  unit: 'Piece' | 'Plate' | 'Cup' | 'Glass' | 'Portion';
  gstApplicable: boolean;
  gstRatePercent: number;
  displayOrder: number;
  priceVerifyFlag: boolean;
  description?: string | null;
  isAvailable: boolean;
  isFrequent: boolean;
}

export function ItemsPage() {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [purchaseCost, setPurchaseCost] = useState('');
  const [unit, setUnit] = useState<'Piece' | 'Plate' | 'Cup' | 'Glass' | 'Portion'>('Plate');
  const [gstApplicable, setGstApplicable] = useState(true);
  const [gstRatePercent, setGstRatePercent] = useState('5');
  const [description, setDescription] = useState('');
  const [isFrequent, setIsFrequent] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const { data: categories = [], refetch: refetchCats } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<Category[]>('/catalog/categories'),
  });

  const { data: items = [], refetch } = useQuery({
    queryKey: ['items', search, catFilter],
    queryFn: () =>
      api.get<Item[]>(
        `/catalog/items?search=${encodeURIComponent(search)}&categoryId=${encodeURIComponent(catFilter)}`
      ),
  });

  const openAdd = () => {
    setEditing(null);
    setSku('');
    setName('');
    setCategoryId(categories[0]?.id || '');
    setSellingPrice('');
    setPurchaseCost('');
    setUnit('Plate');
    setGstApplicable(true);
    setGstRatePercent('5');
    setDescription('');
    setIsFrequent(false);
    setShowModal(true);
  };

  const openEdit = (it: Item) => {
    setEditing(it);
    setSku(it.sku || '');
    setName(it.name);
    setCategoryId(it.categoryId);
    setSellingPrice(String(it.sellingPrice));
    setPurchaseCost(it.purchaseCost ? String(it.purchaseCost) : '');
    setUnit(it.unit || 'Plate');
    setGstApplicable(it.gstApplicable ?? true);
    setGstRatePercent(String(it.gstRatePercent ?? 5));
    setDescription(it.description || '');
    setIsFrequent(it.isFrequent);
    setShowModal(true);
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      sku: sku.trim() || null,
      name: name.trim(),
      categoryId,
      sellingPrice: Number(sellingPrice),
      purchaseCost: purchaseCost ? Number(purchaseCost) : null,
      unit,
      gstApplicable,
      gstRatePercent: Number(gstRatePercent) || 5,
      priceVerifyFlag: false,
      description: description.trim() || null,
      isFrequent,
    };
    if (editing) {
      await api.put(`/catalog/items/${editing.id}`, payload);
    } else {
      await api.post('/catalog/items', payload);
    }
    setShowModal(false);
    refetch();
  };

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws);
    const mapped = rows
      .filter((r) => r.name || r.Name)
      .map((r) => ({
        name: String(r.name || r.Name),
        categoryName: String(r.category || r.Category || 'Special Items'),
        sellingPrice: Number(r.sellingPrice || r.Price || r.price || 0),
        purchaseCost: r.purchaseCost ? Number(r.purchaseCost) : null,
        isFrequent: Boolean(r.isFrequent),
      }));
    if (mapped.length > 0) {
      await api.post('/catalog/items/bulk-import', { items: mapped });
      refetchCats();
      refetch();
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Menu & Item Management</h1>
          <p className="text-sm text-slate-500">Price updates never alter historical bills</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCatModal(true)}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold"
          >
            + Category
          </button>
          <label className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-4 h-4" /> Import Excel/CSV
            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleBulkUpload} className="hidden" />
          </label>
          <button
            type="button"
            onClick={() =>
              exportToExcel(
                'menu-items',
                'Items',
                items.map((i) => ({
                  Name: i.name,
                  Category: i.category.name,
                  SellingPrice: i.sellingPrice,
                  PurchaseCost: i.purchaseCost ?? '',
                  Available: i.isAvailable ? 'Yes' : 'No',
                  Frequent: i.isFrequent ? 'Yes' : 'No',
                }))
              )
            }
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Item
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">SKU</th>
              <th className="p-3.5">Item</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Unit</th>
              <th className="p-3.5 text-right">Selling Price</th>
              <th className="p-3.5 text-center">GST</th>
              <th className="p-3.5 text-center">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((it) => (
              <tr key={it.id}>
                <td className="p-3.5 font-mono text-xs text-slate-500">{it.sku || '-'}</td>
                <td className="p-3.5 font-semibold flex items-center gap-1.5">
                  {it.isFrequent && <Star className="w-4 h-4 text-amber-500 fill-amber-500" />}
                  <span>{it.name}</span>
                  {it.priceVerifyFlag && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                      VERIFY PRICE
                    </span>
                  )}
                </td>
                <td className="p-3.5 text-slate-500">{it.category.name}</td>
                <td className="p-3.5 text-xs">{it.unit || 'Plate'}</td>
                <td className="p-3.5 text-right font-bold">₹{it.sellingPrice.toFixed(2)}</td>
                <td className="p-3.5 text-center text-xs">
                  {it.gstApplicable ? `${it.gstRatePercent}%` : 'Exempt'}
                </td>
                <td className="p-3.5 text-center">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.patch(`/catalog/items/${it.id}/toggle`);
                      refetch();
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      it.isAvailable
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {it.isAvailable ? 'Available' : 'Inactive'}
                  </button>
                </td>
                <td className="p-3.5 text-right space-x-2">
                  <button type="button" onClick={() => openEdit(it)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`Delete ${it.name}?`)) return;
                      await api.delete(`/catalog/items/${it.id}`);
                      refetch();
                    }}
                    className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={saveItem} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">{editing ? 'Edit Item' : 'Add Food Item'}</h3>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU (e.g. TIF-001)"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Item Name"
                className="col-span-2 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as any)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Plate">Plate</option>
                <option value="Piece">Piece</option>
                <option value="Cup">Cup</option>
                <option value="Glass">Glass</option>
                <option value="Portion">Portion</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                type="number"
                step="0.01"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                placeholder="Selling Price"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="number"
                step="0.01"
                value={purchaseCost}
                onChange={(e) => setPurchaseCost(e.target.value)}
                placeholder="Cost"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
              <input
                type="number"
                step="0.5"
                value={gstRatePercent}
                onChange={(e) => setGstRatePercent(e.target.value)}
                placeholder="GST %"
                className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={gstApplicable} onChange={(e) => setGstApplicable(e.target.checked)} />
              GST Applicable on this item
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description (Optional)"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={isFrequent} onChange={(e) => setIsFrequent(e.target.checked)} />
              Mark as Frequently Used Item
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {showCatModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/catalog/categories', { name: newCatName.trim() });
              setNewCatName('');
              setShowCatModal(false);
              refetchCats();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm space-y-3"
          >
            <h3 className="font-bold text-lg">Add Custom Category</h3>
            <input
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Category Name"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowCatModal(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">
                Cancel
              </button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
