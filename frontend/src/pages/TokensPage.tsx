import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Printer, RefreshCw, X, ReceiptText } from 'lucide-react';
import { api } from '../lib/api';
import { buildTokenHtml, openBrowserPrint, printHtmlSnippet, type BusinessPrintSettings, type PrintableBill } from '../lib/print';
import type { TokenStatus } from '@pos/shared';

interface TokenBillItem {
  id?: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  remarks?: string | null;
}

interface TokenRecord {
  id: string;
  tokenNumber: number;
  displayToken: string;
  customerName?: string | null;
  status: TokenStatus;
  itemsSummary: string;
  printedCount: number;
  createdAt: string;
  bill: {
    id: string;
    billNumber: string;
    finalAmount: number;
    items?: TokenBillItem[];
  };
}

const STATUS_BADGE: Record<TokenStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  PREPARING: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200',
  READY: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  DELIVERED: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  CANCELLED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200',
};

export function TokensPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedToken, setSelectedToken] = useState<TokenRecord | null>(null);

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<BusinessPrintSettings>('/settings'),
  });

  const { data: tokens = [], refetch, isFetching } = useQuery({
    queryKey: ['tokens', search, statusFilter],
    queryFn: () =>
      api.get<TokenRecord[]>(
        `/tokens?search=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
      ),
    refetchInterval: 10000,
  });

  const updateStatus = async (id: string, status: TokenStatus) => {
    await api.patch(`/tokens/${id}/status`, { status });
    refetch();
  };

  const handleReprint = async (t: TokenRecord) => {
    const updated = await api.post<TokenRecord>(`/tokens/${t.id}/reprint`);
    if (settings) {
      printHtmlSnippet(
        buildTokenHtml(
          {
            displayToken: updated.displayToken,
            itemsSummary: updated.itemsSummary,
            customerName: updated.customerName,
            createdAt: updated.createdAt,
          },
          t.bill.billNumber,
          settings
        )
      );
    }
    refetch();
  };

  const handlePrintFullBill = async (t: TokenRecord) => {
    if (!settings) return;
    const fullBill = await api.get<PrintableBill>(`/bills/${t.bill.id}`);
    openBrowserPrint(fullBill, settings, false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Token Management</h1>
          <p className="text-sm text-slate-500">Live daily kitchen & counter token queue</p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-semibold text-sm flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by token number, bill #, or customer..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 outline-none"
          />
        </div>
        {(['', 'PENDING', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED'] as const).map((st) => (
          <button
            key={st || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold ${
              statusFilter === st
                ? 'bg-amber-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {st || 'All'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {tokens.map((t) => (
          <div
            key={t.id}
            onClick={() => setSelectedToken(t)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedToken(t);
              }
            }}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 cursor-pointer hover:border-amber-500/70 active:scale-[0.99] transition-colors text-left"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-2xl font-extrabold text-amber-600">{t.displayToken}</span>
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${STATUS_BADGE[t.status]}`}>
                  {t.status}
                </span>
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Bill: {t.bill.billNumber} • {new Date(t.createdAt).toLocaleTimeString()}
                {t.customerName ? ` • ${t.customerName}` : ''}
              </div>
              <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-sm font-medium">
                <div>{t.itemsSummary}</div>
                <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1">
                  Tap token to view full item list ({t.bill.items?.length ?? 0} items)
                </div>
              </div>
            </div>

            <div
              className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800"
              onClick={(e) => e.stopPropagation()}
            >
              {t.status === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => updateStatus(t.id, 'PREPARING')}
                  className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                >
                  Start Preparing
                </button>
              )}
              {t.status === 'PREPARING' && (
                <button
                  type="button"
                  onClick={() => updateStatus(t.id, 'READY')}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Mark Ready
                </button>
              )}
              {t.status === 'READY' && (
                <button
                  type="button"
                  onClick={() => updateStatus(t.id, 'DELIVERED')}
                  className="flex-1 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold"
                >
                  Mark Delivered
                </button>
              )}
              <button
                type="button"
                onClick={() => handlePrintFullBill(t)}
                className="px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Print Bill
              </button>
              <button
                type="button"
                onClick={() => handleReprint(t)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Token ({t.printedCount})
              </button>
            </div>
          </div>
        ))}
        {tokens.length === 0 && (
          <div className="col-span-full text-center py-12 text-slate-400">
            No tokens found for today.
          </div>
        )}
      </div>

      {selectedToken && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedToken(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl font-extrabold text-amber-600">
                    {selectedToken.displayToken}
                  </span>
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${STATUS_BADGE[selectedToken.status]}`}>
                    {selectedToken.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Bill: {selectedToken.bill.billNumber} • {new Date(selectedToken.createdAt).toLocaleTimeString()}
                  {selectedToken.customerName ? ` • ${selectedToken.customerName}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedToken(null)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                aria-label="Close token items"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                <ReceiptText className="w-4 h-4 text-amber-600" />
                Ordered Items ({selectedToken.bill.items?.length ?? 0})
              </div>

              {selectedToken.bill.items && selectedToken.bill.items.length > 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3 text-left w-10">#</th>
                        <th className="py-2.5 px-3 text-left">Item</th>
                        <th className="py-2.5 px-3 text-right">Qty</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedToken.bill.items.map((item, idx) => (
                        <tr key={item.id ?? `${item.itemName}-${idx}`}>
                          <td className="py-2.5 px-3 text-slate-400 font-medium">{idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.itemName}
                            </div>
                            {item.remarks && (
                              <div className="text-xs text-amber-600 dark:text-amber-400">
                                Note: {item.remarks}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">{Number(item.quantity)}</td>
                          <td className="py-2.5 px-3 text-right text-slate-500">
                            ₹{Number(item.unitPrice).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold">
                            ₹{Number(item.totalPrice).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-sm">
                  {selectedToken.itemsSummary}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-500">Bill Total</span>
                <span className="text-lg font-extrabold text-amber-600">
                  ₹{Number(selectedToken.bill.finalAmount ?? 0).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 bg-slate-50/70 dark:bg-slate-900">
              {selectedToken.status === 'PENDING' && (
                <button
                  type="button"
                  onClick={async () => {
                    await updateStatus(selectedToken.id, 'PREPARING');
                    setSelectedToken({ ...selectedToken, status: 'PREPARING' });
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 text-white text-sm font-bold"
                >
                  Start Preparing
                </button>
              )}
              {selectedToken.status === 'PREPARING' && (
                <button
                  type="button"
                  onClick={async () => {
                    await updateStatus(selectedToken.id, 'READY');
                    setSelectedToken({ ...selectedToken, status: 'READY' });
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-sm font-bold"
                >
                  Mark Ready
                </button>
              )}
              {selectedToken.status === 'READY' && (
                <button
                  type="button"
                  onClick={async () => {
                    await updateStatus(selectedToken.id, 'DELIVERED');
                    setSelectedToken({ ...selectedToken, status: 'DELIVERED' });
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 text-white text-sm font-bold"
                >
                  Mark Delivered
                </button>
              )}
              <button
                type="button"
                onClick={() => handlePrintFullBill(selectedToken)}
                className="py-2.5 px-4 rounded-xl bg-amber-600 text-white text-sm font-bold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Print Bill
              </button>
              <button
                type="button"
                onClick={() => handleReprint(selectedToken)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Token ({selectedToken.printedCount})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
