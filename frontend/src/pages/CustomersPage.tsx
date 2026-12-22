import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { api } from '../lib/api';

interface Customer {
  id: string;
  name: string;
  mobile: string;
  address?: string | null;
  customerType: string;
  notes?: string | null;
  previousOrdersCount: number;
  totalPurchaseValue: number;
  pendingBalance: number;
}

export function CustomersPage() {
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [customerType, setCustomerType] = useState('REGULAR');
  const [notes, setNotes] = useState('');

  const { data: customers = [], refetch } = useQuery({
    queryKey: ['customers', search],
    queryFn: () => api.get<Customer[]>(`/customers?search=${encodeURIComponent(search)}`),
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/customers', {
      name: name.trim(),
      mobile: mobile.trim(),
      address: address.trim() || null,
      customerType,
      notes: notes.trim() || null,
    });
    setName('');
    setMobile('');
    setAddress('');
    setNotes('');
    setShowModal(false);
    refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Customer Management</h1>
          <p className="text-sm text-slate-500">Track regular, corporate & catering customers</p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Customer
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or mobile number..."
          className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Name</th>
              <th className="p-3.5">Mobile</th>
              <th className="p-3.5">Type</th>
              <th className="p-3.5 text-right">Orders</th>
              <th className="p-3.5 text-right">Total Purchase</th>
              <th className="p-3.5 text-right">Pending Due</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {customers.map((c) => (
              <tr key={c.id}>
                <td className="p-3.5 font-semibold">{c.name}</td>
                <td className="p-3.5">{c.mobile}</td>
                <td className="p-3.5 text-xs">{c.customerType}</td>
                <td className="p-3.5 text-right">{c.previousOrdersCount}</td>
                <td className="p-3.5 text-right font-semibold">₹{c.totalPurchaseValue.toFixed(2)}</td>
                <td className="p-3.5 text-right font-bold text-rose-600">
                  {c.pendingBalance > 0 ? `₹${c.pendingBalance.toFixed(2)}` : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">Add Customer</h3>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile Number" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <select value={customerType} onChange={(e) => setCustomerType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="REGULAR">Regular</option>
              <option value="CORPORATE">Corporate</option>
              <option value="CATERING">Catering</option>
              <option value="WALK_IN">Walk-In</option>
            </select>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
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
