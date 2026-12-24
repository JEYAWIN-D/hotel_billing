import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Printer } from 'lucide-react';
import { api } from '../lib/api';
import { exportToExcel, exportToPdf } from '../lib/export';

export function ReportsPage() {
  const [range, setRange] = useState<'today' | 'week' | 'month' | 'custom'>('month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tab, setTab] = useState<'performance' | 'payments' | 'billing' | 'items' | 'categories' | 'orders'>('performance');

  const { data } = useQuery({
    queryKey: ['analytics', range, from, to],
    queryFn: () =>
      api.get<any>(
        `/reports/analytics?range=${range}${range === 'custom' && from && to ? `&from=${from}&to=${to}` : ''}`
      ),
  });

  const { data: payReport } = useQuery({
    queryKey: ['payment-reports', range, from, to],
    queryFn: () =>
      api.get<any>(
        `/reports/payments?range=${range}${range === 'custom' && from && to ? `&from=${from}&to=${to}` : ''}`
      ),
  });

  const perf = data?.performance;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Reports & Business Analytics</h1>
          <p className="text-sm text-slate-500">
            Clear separation of sales, collections, receivables, advances & actual expenses
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!data) return;
              exportToExcel('restaurant-bills-report', 'Bills', data.billing.bills);
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Excel
          </button>
          <button
            type="button"
            onClick={() => {
              if (!data) return;
              exportToPdf(
                'restaurant-report',
                'Restaurant Sales & Performance Report',
                ['Bill #', 'Date', 'Customer', 'Status', 'Final', 'Paid'],
                data.billing.bills.map((b: any) => [
                  b.billNumber,
                  new Date(b.businessDate).toLocaleDateString(),
                  b.customerName || 'Walk-in',
                  b.status,
                  b.finalAmount.toFixed(2),
                  b.paidAmount.toFixed(2),
                ])
              );
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" /> PDF
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {(['today', 'week', 'month', 'custom'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRange(r)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize ${
              range === r
                ? 'bg-slate-900 dark:bg-amber-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {r}
          </button>
        ))}
        {range === 'custom' && (
          <div className="flex gap-1.5">
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-2 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900" />
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-2 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-900" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(['performance', 'payments', 'billing', 'items', 'categories', 'orders'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize ${
              tab === t ? 'bg-amber-600 text-white' : 'bg-white dark:bg-slate-900'
            }`}
          >
            {t === 'performance'
              ? 'Business Performance'
              : t === 'payments'
              ? 'Payments & Cash Drawer'
              : t === 'items'
              ? 'Item-wise Sales'
              : t === 'categories'
              ? 'Category-wise'
              : t}
          </button>
        ))}
      </div>

      {tab === 'performance' && perf && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            ['Total Revenue (Incl. Tax)', perf.totalRevenue],
            ['Revenue (Excl. Tax)', perf.revenueExclTax],
            ['Gross Collection', perf.grossCollection],
            ['Operating Expenses', perf.totalExpenses],
            ['Wage Expenses', perf.wageExpenses],
            ['Pending Receivables', perf.pendingReceivables],
            ['Outstanding Payables', perf.outstandingPayables],
            ['Est. Operating Profit', perf.estimatedOperatingProfit],
          ].map(([label, val]) => (
            <div key={String(label)} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{label}</div>
              <div className="text-xl font-bold mt-1">₹{Number(val).toFixed(2)}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'payments' && payReport && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              ['Cash Collection', payReport.methodTotals.CASH],
              ['GPay Collection', payReport.methodTotals.GPAY],
              ['PhonePe Collection', payReport.methodTotals.PHONEPE],
              ['UPI Collection', payReport.methodTotals.UPI],
              ['Card Collection', payReport.methodTotals.CARD],
              ['Bank Transfer', payReport.methodTotals.BANK_TRANSFER],
              ['Credit / Pending', payReport.methodTotals.CREDIT_PENDING],
              ['Discounts Given', payReport.discountsGiven],
              ['Round-Off Adj.', payReport.roundOffAdjustments],
              ['Tips & Donations', payReport.tipsAndDonations],
              ['Excess Payments', payReport.excessPaymentsTotal],
              ['Refunds Issued', payReport.refundsTotal],
              ['Cash Received', payReport.cashDrawer.cashReceived],
              ['Cash Returned', payReport.cashDrawer.cashReturned],
              ['Closing Cash Balance', payReport.cashDrawer.closingBalance],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500">{label}</div>
                <div className="text-lg font-bold mt-1">₹{Number(val).toFixed(2)}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
            <h3 className="font-bold mb-2">Split-Payment Bills ({payReport.splitTransactions.count})</h3>
            <div className="space-y-2 text-xs">
              {payReport.splitTransactions.bills.map((sb: any) => (
                <div key={sb.billNumber} className="flex justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <span className="font-bold">{sb.billNumber} (₹{sb.finalAmount.toFixed(2)})</span>
                  <span>{sb.payments.map((p: any) => `${p.method}: ₹${p.amount.toFixed(2)}`).join(' | ')}</span>
                </div>
              ))}
              {payReport.splitTransactions.bills.length === 0 && (
                <p className="text-slate-400">No split-payment bills in this period.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'billing' && data && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Bill #</th>
                <th className="p-3">Date</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Discount</th>
                <th className="p-3 text-right">Tax</th>
                <th className="p-3 text-right">Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.billing.bills.map((b: any) => (
                <tr key={b.id}>
                  <td className="p-3 font-mono text-xs font-bold">{b.billNumber}</td>
                  <td className="p-3">{new Date(b.businessDate).toLocaleDateString()}</td>
                  <td className="p-3">{b.customerName || 'Walk-in'}</td>
                  <td className="p-3 text-xs font-semibold">{b.status}</td>
                  <td className="p-3 text-right">₹{b.discountAmount.toFixed(2)}</td>
                  <td className="p-3 text-right">₹{b.taxAmount.toFixed(2)}</td>
                  <td className="p-3 text-right font-bold">₹{b.finalAmount.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'items' && data && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Dosa Varieties Revenue</div>
              <div className="text-lg font-bold mt-1">
                ₹{(data.billing.dosaSales ?? []).reduce((s: number, i: any) => s + i.revenue, 0).toFixed(2)}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Beverages Revenue</div>
              <div className="text-lg font-bold mt-1">
                ₹{(data.billing.beverageSales ?? []).reduce((s: number, i: any) => s + i.revenue, 0).toFixed(2)}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Best-Selling Item</div>
              <div className="text-sm font-bold mt-1 truncate">
                {data.billing.bestSelling?.[0]?.itemName || '-'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">Peak Hour</div>
              <div className="text-lg font-bold mt-1">
                {data.billing.hourlySales?.length
                  ? `${[...data.billing.hourlySales].sort((a: any, b: any) => b.revenue - a.revenue)[0].hour}:00`
                  : '-'}
              </div>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Item Name</th>
                  <th className="p-3">Category</th>
                  <th className="p-3 text-right">Qty Sold</th>
                  <th className="p-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.billing.itemWise.map((it: any) => (
                  <tr key={it.itemName}>
                    <td className="p-3 font-semibold">{it.itemName}</td>
                    <td className="p-3 text-slate-500">{it.category}</td>
                    <td className="p-3 text-right">{it.quantity}</td>
                    <td className="p-3 text-right font-bold">₹{it.revenue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'categories' && data && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
              <tr>
                <th className="p-3">Category</th>
                <th className="p-3 text-right">Qty Sold</th>
                <th className="p-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.billing.categoryWise.map((c: any) => (
                <tr key={c.category}>
                  <td className="p-3 font-semibold">{c.category}</td>
                  <td className="p-3 text-right">{c.quantity}</td>
                  <td className="p-3 text-right font-bold">₹{c.revenue.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orders' && data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            ['Total Orders', data.orders.total],
            ['Emergency Orders', data.orders.emergency],
            ['Scheduled Orders', data.orders.scheduled],
            ['Completed Orders', data.orders.completed],
            ['Advance Collected', `₹${data.orders.advanceCollection.toFixed(2)}`],
            ['Remaining Balance', `₹${data.orders.remainingBalance.toFixed(2)}`],
          ].map(([k, v]) => (
            <div key={String(k)} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500">{k}</div>
              <div className="text-xl font-bold mt-1">{v}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
