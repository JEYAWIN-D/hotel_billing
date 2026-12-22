import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

interface DashboardResponse {
  kpis: {
    totalSales: number;
    totalBills: number;
    cashCollections: number;
    upiCollections: number;
    cardCollections: number;
    otherCollections: number;
    pendingPaymentAmount: number;
    totalExpenses: number;
    employeeWages: number;
    advancesGiven: number;
    advancesReceived: number;
    netCollection: number;
    cancelledBills: number;
    emergencyOrders: number;
    upcomingScheduledOrders: number;
  };
  charts: {
    dailySales: Array<{ date: string; sales: number }>;
    paymentBreakdown: Array<{ name: string; value: number }>;
    expenseByCategory: Array<{ category: string; amount: number }>;
  };
}

export function DashboardPage() {
  const [range, setRange] = useState<'today' | 'yesterday' | 'week' | 'month' | 'custom'>('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data } = useQuery({
    queryKey: ['dashboard', range, from, to],
    queryFn: () =>
      api.get<DashboardResponse>(
        `/reports/dashboard?range=${range}${range === 'custom' && from && to ? `&from=${from}&to=${to}` : ''}`
      ),
  });

  const kpis = data?.kpis;
  const maxSale = Math.max(1, ...(data?.charts.dailySales.map((d) => d.sales) || [1]));
  const totalPay = Math.max(1, ...(data?.charts.paymentBreakdown.map((p) => p.value) || [0]).reduce((a, b) => a + b, 0) ? [data!.charts.paymentBreakdown.reduce((a, b) => a + b.value, 0)] : [1]);

  const cards = kpis
    ? [
        { label: "Today's Total Sales", value: `₹${kpis.totalSales.toFixed(2)}`, accent: 'text-amber-600' },
        { label: 'Total Bills', value: String(kpis.totalBills), accent: 'text-slate-900 dark:text-white' },
        { label: 'Cash Collections', value: `₹${kpis.cashCollections.toFixed(2)}`, accent: 'text-emerald-600' },
        { label: 'UPI Collections', value: `₹${kpis.upiCollections.toFixed(2)}`, accent: 'text-blue-600' },
        { label: 'Card Collections', value: `₹${kpis.cardCollections.toFixed(2)}`, accent: 'text-indigo-600' },
        { label: 'Other Collections', value: `₹${kpis.otherCollections.toFixed(2)}`, accent: 'text-slate-600' },
        { label: 'Pending Receivables', value: `₹${kpis.pendingPaymentAmount.toFixed(2)}`, accent: 'text-rose-600' },
        { label: 'Total Expenses', value: `₹${kpis.totalExpenses.toFixed(2)}`, accent: 'text-rose-600' },
        { label: 'Employee Wages', value: `₹${kpis.employeeWages.toFixed(2)}`, accent: 'text-orange-600' },
        { label: 'Advances Given', value: `₹${kpis.advancesGiven.toFixed(2)}`, accent: 'text-amber-700' },
        { label: 'Advances Received', value: `₹${kpis.advancesReceived.toFixed(2)}`, accent: 'text-emerald-600' },
        { label: 'Net Collection', value: `₹${kpis.netCollection.toFixed(2)}`, accent: 'text-emerald-700 font-extrabold' },
        { label: 'Cancelled Bills', value: String(kpis.cancelledBills), accent: 'text-rose-500' },
        { label: 'Emergency Orders', value: String(kpis.emergencyOrders), accent: 'text-rose-600' },
        { label: 'Upcoming Scheduled', value: String(kpis.upcomingScheduledOrders), accent: 'text-blue-600' },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Business Dashboard</h1>
          <p className="text-sm text-slate-500">Live sales, collections, expenses & order summary</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['today', 'yesterday', 'week', 'month', 'custom'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize ${
                range === r
                  ? 'bg-amber-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {r === 'week' ? 'This Week' : r === 'month' ? 'This Month' : r}
            </button>
          ))}
          {range === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-2 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900" />
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-2 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900" />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</div>
            <div className={`text-xl font-bold mt-1 ${c.accent}`}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Visual Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-bold">Payment Method Collection</h3>
          <div className="space-y-2.5">
            {(data?.charts.paymentBreakdown || []).map((p) => {
              const pct = Math.round((p.value / totalPay) * 100);
              return (
                <div key={p.name} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{p.name}</span>
                    <span>₹{p.value.toFixed(2)} ({pct}%)</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-amber-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-bold">Daily Sales Trend</h3>
          <div className="space-y-2">
            {(data?.charts.dailySales || []).length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">No completed sales in selected range.</p>
            ) : (
              data?.charts.dailySales.map((d) => {
                const pct = Math.round((d.sales / maxSale) * 100);
                return (
                  <div key={d.date} className="flex items-center gap-3 text-xs">
                    <span className="w-24 font-mono">{d.date}</span>
                    <div className="flex-1 h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-24 text-right font-bold">₹{d.sales.toFixed(0)}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
