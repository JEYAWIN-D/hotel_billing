import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../lib/api';

interface Advance {
  id: string;
  advanceNumber: string;
  personName: string;
  mobile?: string | null;
  category: string;
  direction: 'GIVEN' | 'RECEIVED';
  amount: number;
  adjustedAmount: number;
  remainingAmount: number;
  date: string;
  paymentMethod: string;
  status: string;
}

export function AdvancesPage() {
  const [catFilter, setCatFilter] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [personName, setPersonName] = useState('');
  const [mobile, setMobile] = useState('');
  const [category, setCategory] = useState('EMPLOYEE_ADVANCE');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [remarks, setRemarks] = useState('');

  const { data: advances = [], refetch } = useQuery({
    queryKey: ['advances', catFilter],
    queryFn: () => api.get<Advance[]>(`/advances?category=${catFilter}`),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/advances', {
      personName,
      mobile: mobile || null,
      category,
      amount: Number(amount),
      date: new Date().toISOString().slice(0, 10),
      paymentMethod,
      remarks: remarks || null,
    });
    setPersonName('');
    setAmount('');
    setRemarks('');
    setShowModal(false);
    refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Advance Management</h1>
          <p className="text-sm text-slate-500">Customer, Employee, Supplier & Other Advances</p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Record Advance
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['', 'CUSTOMER_ADVANCE', 'EMPLOYEE_ADVANCE', 'SUPPLIER_ADVANCE', 'OTHER_ADVANCE'] as const).map((c) => (
          <button
            key={c || 'ALL'}
            type="button"
            onClick={() => setCatFilter(c)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold ${
              catFilter === c
                ? 'bg-amber-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {c ? c.replace('_', ' ') : 'All Advances'}
          </button>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Ref #</th>
              <th className="p-3.5">Date</th>
              <th className="p-3.5">Person</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5 text-right">Amount</th>
              <th className="p-3.5 text-right">Remaining</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {advances.map((a) => (
              <tr key={a.id}>
                <td className="p-3.5 font-mono text-xs">{a.advanceNumber}</td>
                <td className="p-3.5">{new Date(a.date).toLocaleDateString()}</td>
                <td className="p-3.5 font-semibold">{a.personName}</td>
                <td className="p-3.5 text-xs">
                  {a.category.replace('_', ' ')} ({a.direction})
                </td>
                <td className="p-3.5 text-right">₹{a.amount.toFixed(2)}</td>
                <td className="p-3.5 text-right font-bold text-amber-600">₹{a.remainingAmount.toFixed(2)}</td>
                <td className="p-3.5 text-xs font-semibold">{a.status}</td>
                <td className="p-3.5 text-right">
                  {a.remainingAmount > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const val = prompt(`Enter adjustment amount (max ${a.remainingAmount}):`, String(a.remainingAmount));
                        if (!val) return;
                        await api.post(`/advances/${a.id}/adjust`, { amount: Number(val) });
                        refetch();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-bold"
                    >
                      Adjust
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">Record Advance</h3>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="CUSTOMER_ADVANCE">Customer Advance (Received)</option>
              <option value="EMPLOYEE_ADVANCE">Employee Advance (Given)</option>
              <option value="SUPPLIER_ADVANCE">Supplier Advance (Given)</option>
              <option value="OTHER_ADVANCE">Other Advance</option>
            </select>
            <input required value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="Person Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile (Optional)" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank</option>
              </select>
            </div>
            <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
