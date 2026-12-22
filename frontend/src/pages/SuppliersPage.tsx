import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../lib/api';

interface Supplier {
  id: string;
  name: string;
  mobile: string;
  address?: string | null;
  suppliedProducts?: string | null;
  totalPayable: number;
  amountPaid: number;
  remainingBalance: number;
}

export function SuppliersPage() {
  const [showAdd, setShowAdd] = useState(false);
  const [purchaseSupplier, setPurchaseSupplier] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [suppliedProducts, setSuppliedProducts] = useState('');
  const [desc, setDesc] = useState('');
  const [totalAmt, setTotalAmt] = useState('');
  const [paidAmt, setPaidAmt] = useState('0');

  const { data: suppliers = [], refetch } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => api.get<Supplier[]>('/suppliers'),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Supplier Management</h1>
          <p className="text-sm text-slate-500">Lightweight supplier ledger & purchase tracking</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Supplier
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Supplier</th>
              <th className="p-3.5">Products</th>
              <th className="p-3.5 text-right">Total Payable</th>
              <th className="p-3.5 text-right">Paid</th>
              <th className="p-3.5 text-right">Balance</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {suppliers.map((s) => (
              <tr key={s.id}>
                <td className="p-3.5">
                  <div className="font-semibold">{s.name}</div>
                  <div className="text-xs text-slate-500">{s.mobile}</div>
                </td>
                <td className="p-3.5 text-xs text-slate-500">{s.suppliedProducts || '-'}</td>
                <td className="p-3.5 text-right">₹{s.totalPayable.toFixed(2)}</td>
                <td className="p-3.5 text-right text-emerald-600">₹{s.amountPaid.toFixed(2)}</td>
                <td className="p-3.5 text-right font-bold text-rose-600">₹{s.remainingBalance.toFixed(2)}</td>
                <td className="p-3.5 text-right space-x-2">
                  <button
                    type="button"
                    onClick={() => setPurchaseSupplier(s)}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
                  >
                    + Purchase
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/suppliers', { name, mobile, suppliedProducts: suppliedProducts || null });
              setName('');
              setMobile('');
              setSuppliedProducts('');
              setShowAdd(false);
              refetch();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3"
          >
            <h3 className="font-bold text-lg">Add Supplier</h3>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Supplier Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile Number" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input value={suppliedProducts} onChange={(e) => setSuppliedProducts(e.target.value)} placeholder="Supplied Products (e.g. Vegetables, Milk)" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}

      {purchaseSupplier && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post(`/suppliers/${purchaseSupplier.id}/purchases`, {
                description: desc,
                totalAmount: Number(totalAmt),
                paidAmount: Number(paidAmt) || 0,
                purchaseDate: new Date().toISOString().slice(0, 10),
              });
              setDesc('');
              setTotalAmt('');
              setPaidAmt('0');
              setPurchaseSupplier(null);
              refetch();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3"
          >
            <h3 className="font-bold text-lg">Record Purchase — {purchaseSupplier.name}</h3>
            <input required value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Items Purchased" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" step="0.01" value={totalAmt} onChange={(e) => setTotalAmt(e.target.value)} placeholder="Total Amount" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input type="number" step="0.01" value={paidAmt} onChange={(e) => setPaidAmt(e.target.value)} placeholder="Paid Now" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setPurchaseSupplier(null)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-bold">Save Purchase</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
