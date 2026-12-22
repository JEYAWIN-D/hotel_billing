import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Printer, RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { buildTokenHtml, printHtmlSnippet, type BusinessPrintSettings } from '../lib/print';
import type { TokenStatus } from '@pos/shared';

interface TokenRecord {
  id: string;
  tokenNumber: number;
  displayToken: string;
  customerName?: string | null;
  status: TokenStatus;
  itemsSummary: string;
  printedCount: number;
  createdAt: string;
  bill: { id: string; billNumber: string; finalAmount: number };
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
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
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
                {t.itemsSummary}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                onClick={() => handleReprint(t)}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
              >
                <Printer className="w-3.5 h-3.5" /> Print ({t.printedCount})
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
    </div>
  );
}
