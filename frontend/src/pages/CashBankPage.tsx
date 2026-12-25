import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Landmark,
  ArrowLeftRight,
  Calculator,
  CheckCircle2,
  Lock,
  Unlock,
  Plus,
  Printer,
  Download,
  Search,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { exportToExcel, exportToPdf } from '../lib/export';
import { printHtmlSnippet, type BusinessPrintSettings } from '../lib/print';

type Shift = 'FULL_DAY' | 'MORNING' | 'AFTERNOON' | 'NIGHT';

const DENOMINATIONS = [
  { denomination: 500, label: '₹500' },
  { denomination: 200, label: '₹200' },
  { denomination: 100, label: '₹100' },
  { denomination: 50, label: '₹50' },
  { denomination: 20, label: '₹20' },
  { denomination: 10, label: '₹10' },
  { denomination: 5, label: '₹5' },
  { denomination: 1, label: 'Coins (₹1)' },
];

export function CashBankPage() {
  const { user } = useAuth();
  const isAdminOrOwner = user?.role === 'ADMIN' || user?.role === 'OWNER';
  const isManagerPlus = isAdminOrOwner || user?.role === 'MANAGER';

  const [tab, setTab] = useState<'dashboard' | 'opening' | 'transactions' | 'transfers' | 'closing' | 'reports'>('dashboard');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [shift, setShift] = useState<Shift>('FULL_DAY');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Opening form
  const [openAccId, setOpenAccId] = useState('');
  const [openAmt, setOpenAmt] = useState('');
  const [openRemarks, setOpenRemarks] = useState('');

  // Manual transaction modal
  const [showTxnModal, setShowTxnModal] = useState(false);
  const [txnDir, setTxnDir] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [txnMode, setTxnMode] = useState('CASH');
  const [txnCategory, setTxnCategory] = useState('OTHER_INCOME');
  const [txnAmt, setTxnAmt] = useState('');
  const [txnDesc, setTxnDesc] = useState('');
  const [txnSearch, setTxnSearch] = useState('');
  const [txnModeFilter, setTxnModeFilter] = useState('');

  // Transfer form
  const [fromAcc, setFromAcc] = useState('');
  const [toAcc, setToAcc] = useState('');
  const [trfAmt, setTrfAmt] = useState('');
  const [trfRef, setTrfRef] = useState('');
  const [trfRemarks, setTrfRemarks] = useState('');

  // Denomination counts & actuals
  const [denomQty, setDenomQty] = useState<Record<number, number>>({});
  const [actualsByAcc, setActualsByAcc] = useState<Record<string, string>>({});
  const [closingRemarks, setClosingRemarks] = useState('');

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<BusinessPrintSettings>('/settings'),
  });

  const { data: accounts = [], refetch: refetchAccounts } = useQuery({
    queryKey: ['cb-accounts'],
    queryFn: () => api.get<any[]>('/cash-bank/accounts'),
  });

  const { data: recon, refetch: refetchRecon } = useQuery({
    queryKey: ['cb-recon', date, shift],
    queryFn: () => api.get<any>(`/cash-bank/reconciliation?date=${date}&shift=${shift}`),
  });

  const { data: openings = [], refetch: refetchOpenings } = useQuery({
    queryKey: ['cb-openings', date, shift],
    queryFn: () => api.get<any[]>(`/cash-bank/opening-balances?date=${date}&shift=${shift}`),
  });

  const { data: txns = [], refetch: refetchTxns } = useQuery({
    queryKey: ['cb-txns', date, txnSearch, txnModeFilter],
    queryFn: () =>
      api.get<any[]>(
        `/cash-bank/transactions?from=${date}&to=${date}&search=${encodeURIComponent(txnSearch)}&paymentMode=${txnModeFilter}`
      ),
  });

  const { data: transfers = [], refetch: refetchTransfers } = useQuery({
    queryKey: ['cb-transfers'],
    queryFn: () => api.get<any[]>('/cash-bank/transfers'),
  });

  const { data: reports } = useQuery({
    queryKey: ['cb-reports', date],
    queryFn: () => api.get<any>(`/cash-bank/reports?from=${date.slice(0, 7)}-01&to=${date}`),
  });

  const cashDenomTotal = useMemo(() => {
    return DENOMINATIONS.reduce((s, d) => s + d.denomination * (denomQty[d.denomination] || 0), 0);
  }, [denomQty]);

  const refreshAll = () => {
    refetchAccounts();
    refetchRecon();
    refetchOpenings();
    refetchTxns();
    refetchTransfers();
  };

  const handleCarryForward = async () => {
    try {
      await api.post('/cash-bank/opening-balances/carry-forward', { businessDate: date, shift });
      setMsg({ type: 'ok', text: 'Opening balances carried forward from previous approved closing.' });
      refreshAll();
    } catch (e: any) {
      setMsg({ type: 'err', text: e?.message || 'Carry-forward failed' });
    }
  };

  const handleSubmitClosing = async () => {
    if (!confirm(`Submit ${shift} closing for ${date}?`)) return;
    try {
      const actuals: Record<string, number> = {};
      for (const [k, v] of Object.entries(actualsByAcc)) {
        if (v !== '') actuals[k] = Number(v);
      }
      await api.post('/cash-bank/closing/submit', {
        businessDate: date,
        shift,
        denominations: DENOMINATIONS.map((d) => ({
          denomination: d.denomination,
          label: d.label,
          quantity: denomQty[d.denomination] || 0,
        })),
        actualsByAccount: actuals,
        remarks: closingRemarks || null,
      });
      setMsg({ type: 'ok', text: 'Shift closing submitted successfully.' });
      refreshAll();
    } catch (e: any) {
      setMsg({ type: 'err', text: e?.message || 'Failed to submit closing' });
    }
  };

  const handlePrintDailySalesClosing = () => {
    if (!recon) return;
    const c = recon.cards;
    const modeRows = (recon.reconciliation ?? [])
      .map(
        (r: any) => `
      <tr>
        <td>${r.name}</td>
        <td style="text-align:right;">₹${r.opening.toFixed(2)}</td>
        <td style="text-align:right;">₹${r.received.toFixed(2)}</td>
        <td style="text-align:right;">₹${r.paid.toFixed(2)}</td>
        <td style="text-align:right;">₹${r.expectedClosing.toFixed(2)}</td>
        <td style="text-align:right;">₹${r.actualClosing.toFixed(2)}</td>
        <td style="text-align:right;">₹${r.difference.toFixed(2)}</td>
      </tr>`
      )
      .join('');

    const denomRows = DENOMINATIONS.map((d) => {
      const q = denomQty[d.denomination] || 0;
      return `<tr><td>${d.label}</td><td style="text-align:right;">${q}</td><td style="text-align:right;">₹${(
        d.denomination * q
      ).toFixed(2)}</td></tr>`;
    }).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Daily Sales & Closing - ${date}</title>
    <style>@page{size:A4;margin:12mm;}body{font-family:system-ui,sans-serif;font-size:12px;color:#111;}h1,h2{margin:0;}table{width:100%;border-collapse:collapse;margin-top:8px;}th,td{border:1px solid #cbd5e1;padding:6px;}th{background:#f1f5f9;text-align:left;}</style>
    </head><body>
      <div style="text-align:center;margin-bottom:12px;">
        <h1>${settings?.restaurantName || 'Restaurant'}</h1>
        <div>${settings?.address || ''} | Ph: ${settings?.mobile || ''}</div>
        <h2 style="margin-top:8px;">DAILY SALES &amp; SHIFT CLOSING REPORT</h2>
        <div>Date: <strong>${date}</strong> | Shift: <strong>${shift}</strong> | Status: <strong>${recon.shiftStatus}</strong></div>
      </div>
      <table>
        <tr><td><strong>Today's Total Sales</strong></td><td style="text-align:right;font-weight:700;">₹${c.todaySales.toFixed(2)}</td><td><strong>Total Opening Balance</strong></td><td style="text-align:right;">₹${c.totalOpening.toFixed(2)}</td></tr>
        <tr><td><strong>Cash Received</strong></td><td style="text-align:right;">₹${c.totalCashReceived.toFixed(2)}</td><td><strong>UPI Received</strong></td><td style="text-align:right;">₹${c.totalUpiReceived.toFixed(2)}</td></tr>
        <tr><td><strong>Bank Received</strong></td><td style="text-align:right;">₹${c.totalBankReceived.toFixed(2)}</td><td><strong>Total Expenses &amp; Outflows</strong></td><td style="text-align:right;">₹${c.totalPayments.toFixed(2)}</td></tr>
        <tr><td><strong>Expected Closing</strong></td><td style="text-align:right;font-weight:700;">₹${c.expectedClosing.toFixed(2)}</td><td><strong>Actual Closing (Short/Excess)</strong></td><td style="text-align:right;font-weight:700;">₹${c.actualClosing.toFixed(2)} (${c.totalDifference >= 0 ? '+' : ''}₹${c.totalDifference.toFixed(2)})</td></tr>
      </table>
      <h3 style="margin-top:14px;">Payment-Mode-Wise Reconciliation</h3>
      <table><thead><tr><th>Account / Mode</th><th style="text-align:right;">Opening</th><th style="text-align:right;">Received</th><th style="text-align:right;">Paid</th><th style="text-align:right;">Expected</th><th style="text-align:right;">Actual</th><th style="text-align:right;">Diff</th></tr></thead><tbody>${modeRows}</tbody></table>
      <h3 style="margin-top:14px;">Cash Denomination Count (Total: ₹${cashDenomTotal.toFixed(2)})</h3>
      <table><thead><tr><th>Denomination</th><th style="text-align:right;">Qty</th><th style="text-align:right;">Amount</th></tr></thead><tbody>${denomRows}</tbody></table>
      <div style="display:flex;justify-content:space-between;margin-top:40px;">
        <div>Cashier Signature: ___________________</div>
        <div>Manager / Owner Verification: ___________________</div>
      </div>
    </body></html>`;
    printHtmlSnippet(html);
  };

  const cards = recon?.cards;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Landmark className="w-6 h-6 text-amber-600" /> Cash &amp; Bank Reconciliation
          </h1>
          <p className="text-sm text-slate-500">
            Opening balance, daily ledger, internal transfers &amp; shift closing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <select
            value={shift}
            onChange={(e) => setShift(e.target.value as Shift)}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold"
          >
            <option value="FULL_DAY">Full Day</option>
            <option value="MORNING">Morning Shift</option>
            <option value="AFTERNOON">Afternoon Shift</option>
            <option value="NIGHT">Night Shift</option>
          </select>
          <span
            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
              recon?.shiftStatus === 'VERIFIED'
                ? 'bg-emerald-100 text-emerald-800'
                : recon?.shiftStatus === 'SUBMITTED'
                ? 'bg-blue-100 text-blue-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {recon?.shiftStatus || 'OPEN'}
          </span>
          <button
            type="button"
            onClick={refreshAll}
            className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl text-sm font-semibold flex justify-between ${
            msg.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)} className="underline text-xs">Dismiss</button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(
          [
            ['dashboard', 'Reconciliation Dashboard'],
            ['opening', 'Opening Balance'],
            ['transactions', 'Daily Ledger'],
            ['transfers', 'Cash & Bank Transfers'],
            ['closing', 'Shift Closing & Cash Count'],
            ['reports', 'Cash/Bank Reports'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold ${
              tab === id ? 'bg-amber-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: RECONCILIATION DASHBOARD */}
      {tab === 'dashboard' && cards && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              ['Total Opening', `₹${cards.totalOpening.toFixed(2)}`, 'text-slate-700 dark:text-slate-200'],
              ["Today's Sales", `₹${cards.todaySales.toFixed(2)}`, 'text-amber-600'],
              ['Cash Received', `₹${cards.totalCashReceived.toFixed(2)}`, 'text-emerald-600'],
              ['UPI Received', `₹${cards.totalUpiReceived.toFixed(2)}`, 'text-blue-600'],
              ['Bank Received', `₹${cards.totalBankReceived.toFixed(2)}`, 'text-indigo-600'],
              ['Total Expenses', `₹${cards.totalExpenses.toFixed(2)}`, 'text-rose-600'],
              ['Total Outflows', `₹${cards.totalPayments.toFixed(2)}`, 'text-rose-700'],
              ['Expected Closing', `₹${cards.expectedClosing.toFixed(2)}`, 'text-slate-900 dark:text-white'],
              ['Actual Closing', `₹${cards.actualClosing.toFixed(2)}`, 'text-emerald-700'],
              [
                'Shortage / Excess',
                `${cards.totalDifference >= 0 ? '+' : ''}₹${cards.totalDifference.toFixed(2)}`,
                cards.totalDifference < 0 ? 'text-rose-600' : cards.totalDifference > 0 ? 'text-blue-600' : 'text-emerald-600',
              ],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500">{label}</div>
                <div className={`text-lg font-extrabold mt-1 ${cls}`}>{val}</div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3.5">Payment Mode / Account</th>
                  <th className="p-3.5 text-right">Opening</th>
                  <th className="p-3.5 text-right">Received</th>
                  <th className="p-3.5 text-right">Paid</th>
                  <th className="p-3.5 text-right">Expected Closing</th>
                  <th className="p-3.5 text-right">Actual Closing</th>
                  <th className="p-3.5 text-right">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(recon?.reconciliation ?? []).map((r: any) => (
                  <tr key={r.accountId}>
                    <td className="p-3.5 font-semibold">{r.name}</td>
                    <td className="p-3.5 text-right">₹{r.opening.toFixed(2)}</td>
                    <td className="p-3.5 text-right text-emerald-600 font-semibold">+₹{r.received.toFixed(2)}</td>
                    <td className="p-3.5 text-right text-rose-600 font-semibold">-₹{r.paid.toFixed(2)}</td>
                    <td className="p-3.5 text-right font-bold">₹{r.expectedClosing.toFixed(2)}</td>
                    <td className="p-3.5 text-right font-bold">₹{r.actualClosing.toFixed(2)}</td>
                    <td className={`p-3.5 text-right font-extrabold ${r.difference < 0 ? 'text-rose-600' : r.difference > 0 ? 'text-blue-600' : 'text-emerald-600'}`}>
                      {r.difference >= 0 ? `+₹${r.difference.toFixed(2)}` : `-₹${Math.abs(r.difference).toFixed(2)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: OPENING BALANCE */}
      {tab === 'opening' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 justify-between items-center bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold">Daily / Shift Opening Balance ({date} • {shift})</h3>
              <p className="text-xs text-slate-500">Carry forward from previous approved closing or set initial balance (Admin/Manager)</p>
            </div>
            <button
              type="button"
              onClick={handleCarryForward}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs sm:text-sm"
            >
              Auto Carry-Forward Opening Balances
            </button>
          </div>

          {isManagerPlus && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/cash-bank/opening-balances', {
                    businessDate: date,
                    shift,
                    accountId: openAccId || accounts[0]?.id,
                    openingAmount: Number(openAmt),
                    remarks: openRemarks || null,
                  });
                  setOpenAmt('');
                  setOpenRemarks('');
                  setMsg({ type: 'ok', text: 'Initial opening balance saved.' });
                  refreshAll();
                } catch (err: any) {
                  setMsg({ type: 'err', text: err?.message || 'Failed' });
                }
              }}
              className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2"
            >
              <select value={openAccId || accounts[0]?.id || ''} onChange={(e) => setOpenAccId(e.target.value)} className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm">
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <input required type="number" min={0} step="0.01" value={openAmt} onChange={(e) => setOpenAmt(e.target.value)} placeholder="Opening Amount ₹" className="px-3 py-2 rounded-xl border bg-transparent text-sm" />
              <input value={openRemarks} onChange={(e) => setOpenRemarks(e.target.value)} placeholder="Remarks" className="px-3 py-2 rounded-xl border bg-transparent text-sm" />
              <button type="submit" className="py-2 rounded-xl bg-amber-600 text-white font-bold text-sm">Set Initial Balance</button>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3.5">Account</th>
                  <th className="p-3.5">Mode</th>
                  <th className="p-3.5 text-right">Opening Amount</th>
                  <th className="p-3.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {openings.map((o) => (
                  <tr key={o.id}>
                    <td className="p-3.5 font-semibold">{o.account?.name}</td>
                    <td className="p-3.5 text-xs">{o.paymentMode}</td>
                    <td className="p-3.5 text-right font-bold">₹{o.openingAmount.toFixed(2)}</td>
                    <td className="p-3.5 text-xs text-slate-500">{o.remarks || '-'}</td>
                  </tr>
                ))}
                {openings.length === 0 && (
                  <tr><td colSpan={4} className="p-6 text-center text-slate-400">No opening balances recorded for {date} ({shift}). Click Auto Carry-Forward above.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: DAILY TRANSACTIONS LEDGER */}
      {tab === 'transactions' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 justify-between">
            <div className="flex flex-wrap gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input value={txnSearch} onChange={(e) => setTxnSearch(e.target.value)} placeholder="Search txn #, bill #, party..." className="w-full pl-9 pr-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-sm" />
              </div>
              <select value={txnModeFilter} onChange={(e) => setTxnModeFilter(e.target.value)} className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-sm">
                <option value="">All Modes</option>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="GPAY">GPay</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <button type="button" onClick={() => setShowTxnModal(true)} className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Record Entry
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Txn #</th>
                  <th className="p-3">Account / Mode</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Description</th>
                  <th className="p-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {txns.map((t) => (
                  <tr key={t.id}>
                    <td className="p-3 font-mono text-xs">{t.transactionNumber}</td>
                    <td className="p-3 text-xs font-semibold">{t.account?.name} ({t.paymentMode})</td>
                    <td className="p-3 text-xs">{t.category}</td>
                    <td className="p-3 text-sm">{t.description}</td>
                    <td className={`p-3 text-right font-bold ${t.direction === 'CREDIT' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {t.direction === 'CREDIT' ? '+' : '-'}₹{t.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: INTERNAL CASH & BANK TRANSFERS */}
      {tab === 'transfers' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/cash-bank/transfers', {
                  idempotencyKey: crypto.randomUUID(),
                  businessDate: date,
                  shift,
                  fromAccountId: fromAcc || accounts[0]?.id,
                  toAccountId: toAcc || accounts[1]?.id,
                  amount: Number(trfAmt),
                  referenceNumber: trfRef || null,
                  remarks: trfRemarks || null,
                });
                setTrfAmt('');
                setTrfRef('');
                setTrfRemarks('');
                setMsg({ type: 'ok', text: 'Internal account transfer completed.' });
                refreshAll();
              } catch (err: any) {
                setMsg({ type: 'err', text: err?.message || 'Transfer failed' });
              }
            }}
            className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2"
          >
            <select value={fromAcc || accounts[0]?.id || ''} onChange={(e) => setFromAcc(e.target.value)} className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm">
              {accounts.map((a) => <option key={a.id} value={a.id}>From: {a.name}</option>)}
            </select>
            <select value={toAcc || accounts[1]?.id || ''} onChange={(e) => setToAcc(e.target.value)} className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm">
              {accounts.map((a) => <option key={a.id} value={a.id}>To: {a.name}</option>)}
            </select>
            <input required type="number" min={1} step="0.01" value={trfAmt} onChange={(e) => setTrfAmt(e.target.value)} placeholder="Amount ₹" className="px-3 py-2 rounded-xl border bg-transparent text-sm" />
            <input value={trfRemarks} onChange={(e) => setTrfRemarks(e.target.value)} placeholder="Remarks (e.g. Cash Deposit)" className="px-3 py-2 rounded-xl border bg-transparent text-sm" />
            <button type="submit" className="py-2 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center gap-1">
              <ArrowLeftRight className="w-4 h-4" /> Transfer
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Transfer #</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">From</th>
                  <th className="p-3">To</th>
                  <th className="p-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transfers.map((tr) => (
                  <tr key={tr.id}>
                    <td className="p-3 font-mono text-xs">{tr.transferNumber}</td>
                    <td className="p-3">{new Date(tr.businessDate).toLocaleDateString()}</td>
                    <td className="p-3">{tr.fromAccount?.name}</td>
                    <td className="p-3">{tr.toAccount?.name}</td>
                    <td className="p-3 text-right font-bold">₹{tr.amount.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SHIFT CLOSING & CASH DENOMINATION COUNTING */}
      {tab === 'closing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-bold flex items-center gap-2">
              <Calculator className="w-5 h-5 text-amber-600" /> Cash Denomination Counting
            </h3>
            <div className="space-y-2">
              {DENOMINATIONS.map((d) => {
                const qty = denomQty[d.denomination] || 0;
                return (
                  <div key={d.denomination} className="grid grid-cols-3 gap-2 items-center text-sm">
                    <span className="font-bold">{d.label}</span>
                    <input
                      type="number"
                      min={0}
                      value={qty || ''}
                      onChange={(e) =>
                        setDenomQty((prev) => ({
                          ...prev,
                          [d.denomination]: Math.max(0, parseInt(e.target.value, 10) || 0),
                        }))
                      }
                      placeholder="0"
                      className="px-3 py-1.5 rounded-xl border bg-transparent text-center font-bold"
                    />
                    <span className="text-right font-semibold">₹{(d.denomination * qty).toFixed(2)}</span>
                  </div>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-extrabold text-base">
              <span>Actual Cash Counted:</span>
              <span className="text-amber-600">₹{cashDenomTotal.toFixed(2)}</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-bold">Other Account Actuals &amp; Shift Actions</h3>
            {(recon?.reconciliation ?? [])
              .filter((r: any) => r.paymentMode !== 'CASH')
              .map((r: any) => (
                <div key={r.accountId} className="grid grid-cols-3 gap-2 items-center text-xs">
                  <span className="font-semibold">{r.name}</span>
                  <span className="text-slate-500">Exp: ₹{r.expectedClosing.toFixed(2)}</span>
                  <input
                    type="number"
                    step="0.01"
                    value={actualsByAcc[r.accountId] ?? ''}
                    onChange={(e) => setActualsByAcc((prev) => ({ ...prev, [r.accountId]: e.target.value }))}
                    placeholder={String(r.expectedClosing)}
                    className="px-2.5 py-1.5 rounded-xl border bg-transparent text-right font-bold"
                  />
                </div>
              ))}

            <input
              value={closingRemarks}
              onChange={(e) => setClosingRemarks(e.target.value)}
              placeholder="Closing remarks..."
              className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm"
            />

            <div className="flex flex-wrap gap-2 pt-2">
              {recon?.shiftStatus !== 'VERIFIED' && (
                <button
                  type="button"
                  onClick={handleSubmitClosing}
                  className="flex-1 py-3 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> Submit Shift Closing
                </button>
              )}

              {isManagerPlus && recon?.shiftClosingId && recon?.shiftStatus === 'SUBMITTED' && (
                <button
                  type="button"
                  onClick={async () => {
                    await api.post(`/cash-bank/closing/${recon.shiftClosingId}/verify`);
                    setMsg({ type: 'ok', text: 'Shift closing verified and locked.' });
                    refreshAll();
                  }}
                  className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <Lock className="w-4 h-4" /> Verify &amp; Lock
                </button>
              )}

              {isAdminOrOwner && recon?.shiftClosingId && recon?.shiftStatus === 'VERIFIED' && (
                <button
                  type="button"
                  onClick={async () => {
                    const reason = prompt('Enter mandatory reason to reopen shift:');
                    if (!reason || reason.trim().length < 3) return;
                    await api.post(`/cash-bank/closing/${recon.shiftClosingId}/reopen`, { reason: reason.trim() });
                    setMsg({ type: 'ok', text: 'Shift reopened with audit log.' });
                    refreshAll();
                  }}
                  className="px-4 py-3 rounded-xl bg-rose-600 text-white font-bold text-sm flex items-center gap-1.5"
                >
                  <Unlock className="w-4 h-4" /> Reopen Shift
                </button>
              )}

              <button
                type="button"
                onClick={handlePrintDailySalesClosing}
                className="px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print Daily Sales &amp; Closing (A4)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: CASH / BANK REPORTS */}
      {tab === 'reports' && reports && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => exportToExcel('cash-book', 'CashBook', reports.cashBook)}
              className="px-4 py-2 rounded-xl border bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Export Cash Book (Excel)
            </button>
            <button
              type="button"
              onClick={() =>
                exportToPdf(
                  'shift-closings-report',
                  'Shift & Daily Closing Report',
                  ['Date', 'Shift', 'Status', 'Opening', 'Credits', 'Debits', 'Expected', 'Actual', 'Diff'],
                  reports.closings.map((c: any) => [
                    new Date(c.businessDate).toLocaleDateString(),
                    c.shift,
                    c.status,
                    c.totalOpening.toFixed(2),
                    c.totalCredits.toFixed(2),
                    c.totalDebits.toFixed(2),
                    c.totalExpected.toFixed(2),
                    c.totalActual.toFixed(2),
                    c.totalDifference.toFixed(2),
                  ])
                )
              }
              className="px-4 py-2 rounded-xl border bg-white dark:bg-slate-900 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Export Closings (PDF)
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Shift</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Expected</th>
                  <th className="p-3 text-right">Actual</th>
                  <th className="p-3 text-right">Difference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reports.closings.map((c: any) => (
                  <tr key={c.id}>
                    <td className="p-3">{new Date(c.businessDate).toLocaleDateString()}</td>
                    <td className="p-3 text-xs font-bold">{c.shift}</td>
                    <td className="p-3 text-xs">{c.status}</td>
                    <td className="p-3 text-right">₹{c.totalExpected.toFixed(2)}</td>
                    <td className="p-3 text-right font-bold">₹{c.totalActual.toFixed(2)}</td>
                    <td className={`p-3 text-right font-bold ${c.totalDifference < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      ₹{c.totalDifference.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Income / Expense / Petty Cash Modal */}
      {showTxnModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.post('/cash-bank/transactions', {
                  idempotencyKey: crypto.randomUUID(),
                  businessDate: date,
                  shift,
                  paymentMode: txnMode,
                  direction: txnDir,
                  category: txnCategory,
                  amount: Number(txnAmt),
                  description: txnDesc,
                });
                setTxnAmt('');
                setTxnDesc('');
                setShowTxnModal(false);
                refreshAll();
              } catch (err: any) {
                setMsg({ type: 'err', text: err?.message || 'Failed' });
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3"
          >
            <h3 className="font-bold text-lg">Record Cash / Bank Transaction</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={txnDir} onChange={(e) => setTxnDir(e.target.value as any)} className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm">
                <option value="CREDIT">Money In (Credit)</option>
                <option value="DEBIT">Money Out (Debit)</option>
              </select>
              <select value={txnMode} onChange={(e) => setTxnMode(e.target.value)} className="px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm">
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Card</option>
              </select>
            </div>
            <input required value={txnCategory} onChange={(e) => setTxnCategory(e.target.value)} placeholder="Category (e.g. OTHER_INCOME, PETTY_CASH)" className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm" />
            <input required type="number" min={1} step="0.01" value={txnAmt} onChange={(e) => setTxnAmt(e.target.value)} placeholder="Amount ₹" className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm" />
            <input required value={txnDesc} onChange={(e) => setTxnDesc(e.target.value)} placeholder="Description" className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowTxnModal(false)} className="flex-1 py-2.5 rounded-xl border">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
