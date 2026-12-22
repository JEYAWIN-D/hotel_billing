import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';

interface OutstandingItem {
  id: string;
  referenceNumber: string;
  type: string;
  personName: string;
  mobile?: string | null;
  originalAmount: number;
  amountPaid: number;
  remainingAmount: number;
  dueDate?: string | null;
  status: string;
  isOverdue: boolean;
  payments: Array<{ id: string; amount: number; method: string; paidAt: string }>;
}

export function PendingPage() {
  const [typeFilter, setTypeFilter] = useState('');
  const [payModal, setPayModal] = useState<OutstandingItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');

  const [showAdd, setShowAdd] = useState(false);
  const [newType, setNewType] = useState('CUSTOMER_RECEIVABLE');
  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');

  const { data: list = [], refetch } = useQuery({
    queryKey: ['pending', typeFilter],
    queryFn: () => api.get<OutstandingItem[]>(`/pending?type=${typeFilter}`),
  });

  const recordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    await api.post(`/pending/${payModal.id}/payments`, {
      amount: Number(payAmount),
      method: payMethod,
    });
    setPayModal(null);
    refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pending Payment Management</h1>
          <p className="text-sm text-slate-500">Full transaction history preserved for partial & full settlements</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Pending Entry
        </button>
      </div>

      <select
        value={typeFilter}
        onChange={(e) => setTypeFilter(e.target.value)}
        className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
      >
        <option value="">All Types</option>
        <option value="CUSTOMER_RECEIVABLE">Customer Receivables</option>
        <option value="SUPPLIER_PAYABLE">Supplier Payables</option>
        <option value="EMPLOYEE_WAGE_PAYABLE">Employee Pending Wages</option>
        <option value="OTHER_RECEIVABLE">Other Receivables</option>
        <option value="OTHER_PAYABLE">Other Payables</option>
      </select>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Ref #</th>
              <th className="p-3.5">Person / Company</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5 text-right">Original</th>
              <th className="p-3.5 text-right">Paid</th>
              <th className="p-3.5 text-right">Remaining</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.map((item) => (
              <tr key={item.id}>
                <td className="p-3.5 font-mono text-xs">{item.referenceNumber}</td>
                <td className="p-3.5 font-semibold">
                  {item.personName}
                  {item.isOverdue && (
                    <span className="ml-2 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                      <AlertCircle className="w-3 h-3" /> OVERDUE
                    </span>
                  )}
                </td>
                <td className="p-3.5 text-xs">{item.type.replace(/_/g, ' ')}</td>
                <td className="p-3.5 text-right">₹{item.originalAmount.toFixed(2)}</td>
                <td className="p-3.5 text-right text-emerald-600">₹{item.amountPaid.toFixed(2)}</td>
                <td className="p-3.5 text-right font-bold text-rose-600">₹{item.remainingAmount.toFixed(2)}</td>
                <td className="p-3.5 text-xs font-semibold">{item.status}</td>
                <td className="p-3.5 text-right">
                  {item.status !== 'SETTLED' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayModal(item);
                        setPayAmount(String(item.remainingAmount));
                      }}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                    >
                      Record Payment
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {payModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={recordPayment} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-sm space-y-3">
            <h3 className="font-bold text-lg">Record Payment — {payModal.personName}</h3>
            <p className="text-xs text-slate-500">Remaining: ₹{payModal.remainingAmount.toFixed(2)}</p>
            <input required type="number" step="0.01" max={payModal.remainingAmount} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent font-bold" />
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setPayModal(null)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Save Payment</button>
            </div>
          </form>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.post('/pending', {
                type: newType,
                personName,
                originalAmount: Number(amount),
                dueDate: dueDate || null,
              });
              setPersonName('');
              setAmount('');
              setShowAdd(false);
              refetch();
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3"
          >
            <h3 className="font-bold text-lg">Add Pending Entry</h3>
            <select value={newType} onChange={(e) => setNewType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="CUSTOMER_RECEIVABLE">Customer Receivable</option>
              <option value="SUPPLIER_PAYABLE">Supplier Payable</option>
              <option value="OTHER_RECEIVABLE">Other Receivable</option>
              <option value="OTHER_PAYABLE">Other Payable</option>
            </select>
            <input required value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="Person / Company Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
