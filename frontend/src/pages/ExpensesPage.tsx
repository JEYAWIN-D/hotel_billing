import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Download, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { exportToExcel } from '../lib/export';

const EXPENSE_CATEGORIES = [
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
];

interface Expense {
  id: string;
  expenseNumber: string;
  category: string;
  description: string;
  amount: number;
  paymentMethod: string;
  expenseDate: string;
  paidTo?: string | null;
}

export function ExpensesPage() {
  const [catFilter, setCatFilter] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [category, setCategory] = useState('VEGETABLES');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [paidTo, setPaidTo] = useState('');

  const { data: expenses = [], refetch } = useQuery({
    queryKey: ['expenses', catFilter],
    queryFn: () => api.get<Expense[]>(`/expenses?category=${catFilter}`),
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/expenses', {
      category,
      description,
      amount: Number(amount),
      paymentMethod,
      expenseDate,
      paidTo: paidTo || null,
    });
    setDescription('');
    setAmount('');
    setPaidTo('');
    setShowModal(false);
    refetch();
  };

  const total = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Expense Management</h1>
          <p className="text-sm text-slate-500">Total Shown: ₹{total.toFixed(2)}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => exportToExcel('expenses', 'Expenses', expenses)}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        </div>
      </div>

      <select
        value={catFilter}
        onChange={(e) => setCatFilter(e.target.value)}
        className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
      >
        <option value="">All Categories</option>
        {EXPENSE_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {c.replace('_', ' ')}
          </option>
        ))}
      </select>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Date</th>
              <th className="p-3.5">Ref #</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Description</th>
              <th className="p-3.5">Method</th>
              <th className="p-3.5 text-right">Amount</th>
              <th className="p-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {expenses.map((ex) => (
              <tr key={ex.id}>
                <td className="p-3.5">{new Date(ex.expenseDate).toLocaleDateString()}</td>
                <td className="p-3.5 font-mono text-xs">{ex.expenseNumber}</td>
                <td className="p-3.5 text-xs font-semibold">{ex.category}</td>
                <td className="p-3.5">{ex.description}</td>
                <td className="p-3.5 text-xs">{ex.paymentMethod}</td>
                <td className="p-3.5 text-right font-bold">₹{ex.amount.toFixed(2)}</td>
                <td className="p-3.5 text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm('Delete this expense?')) return;
                      await api.delete(`/expenses/${ex.id}`);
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
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">Record Expense</h3>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c.replace('_', ' ')}</option>
              ))}
            </select>
            <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" required value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input value={paidTo} onChange={(e) => setPaidTo(e.target.value)} placeholder="Paid To" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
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
