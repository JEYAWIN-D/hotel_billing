import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Save, DatabaseBackup, ShieldCheck, Download, Keyboard, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { useShortcuts } from '../context/ShortcutContext';

export function SettingsPage() {
  const { reloadShortcuts } = useShortcuts();
  const { data: settings, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get<any>('/settings'),
  });

  const { data: backups = [], refetch: refetchBackups } = useQuery({
    queryKey: ['backups'],
    queryFn: () => api.get<any[]>('/settings/backups'),
  });

  const { data: shortcutsList = [], refetch: refetchShortcuts } = useQuery({
    queryKey: ['shortcuts-config'],
    queryFn: () => api.get<any[]>('/settings/shortcuts'),
  });

  const [form, setForm] = useState<any>({});
  const [shortcutEdits, setShortcutEdits] = useState<any[]>([]);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  useEffect(() => {
    if (shortcutsList.length > 0) setShortcutEdits(shortcutsList);
  }, [shortcutsList]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.put('/settings', {
      restaurantName: form.restaurantName,
      address: form.address,
      mobile: form.mobile,
      gstNumber: form.gstNumber || null,
      gstEnabled: Boolean(form.gstEnabled),
      gstRatePercent: Number(form.gstRatePercent) || 5,
      currencySymbol: form.currencySymbol,
      billPrefix: form.billPrefix,
      tokenPrefix: form.tokenPrefix,
      tokenEnabled: Boolean(form.tokenEnabled),
      paperSize: form.paperSize,
      printerName: form.printerName,
      printBridgeUrl: form.printBridgeUrl || null,
      silentPrintEnabled: Boolean(form.silentPrintEnabled),
      receiptFooter: form.receiptFooter,
      backupSchedule: form.backupSchedule,
      roundingMode: form.roundingMode,
      maxCashierDiscountPct: Number(form.maxCashierDiscountPct) || 15,
      maxCashierDiscountAmt: Number(form.maxCashierDiscountAmt) || 200,
      openingCashBalance: Number(form.openingCashBalance) || 0,
    });
    setSavedMsg('Settings saved successfully.');
    refetch();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold">Application Settings & Backup</h1>
        <p className="text-sm text-slate-500">Configure restaurant profile, GST, thermal printers & encrypted backups</p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold">
          {savedMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="font-bold text-lg">Restaurant & Receipt Configuration</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold">Restaurant Name</label>
            <input value={form.restaurantName || ''} onChange={(e) => setForm({ ...form, restaurantName: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">Mobile Number</label>
            <input value={form.mobile || ''} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-semibold">Address</label>
            <input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">Paper Size</label>
            <select value={form.paperSize || 'THERMAL_80'} onChange={(e) => setForm({ ...form, paperSize: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="THERMAL_58">58mm Thermal</option>
              <option value="THERMAL_80">80mm Thermal</option>
              <option value="A5">A5</option>
              <option value="A4">A4</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold">Local Print Bridge URL (Optional Silent Print)</label>
            <input value={form.printBridgeUrl || ''} onChange={(e) => setForm({ ...form, printBridgeUrl: e.target.value })} placeholder="http://localhost:9100/print" className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">GST Number (Optional)</label>
            <input value={form.gstNumber || ''} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">GST Rate (%)</label>
            <input type="number" step="0.1" value={form.gstRatePercent ?? 5} onChange={(e) => setForm({ ...form, gstRatePercent: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">Default Rounding Mode</label>
            <select value={form.roundingMode || 'NEAREST'} onChange={(e) => setForm({ ...form, roundingMode: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="NEAREST">Nearest Rupee</option>
              <option value="ROUND_UP">Round Up</option>
              <option value="ROUND_DOWN">Round Down</option>
              <option value="NONE">No Rounding</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold">Max Cashier Discount (%)</label>
            <input type="number" step="0.5" value={form.maxCashierDiscountPct ?? 15} onChange={(e) => setForm({ ...form, maxCashierDiscountPct: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">Max Cashier Discount (₹)</label>
            <input type="number" step="10" value={form.maxCashierDiscountAmt ?? 200} onChange={(e) => setForm({ ...form, maxCashierDiscountAmt: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div>
            <label className="text-xs font-semibold">Opening Cash Balance (₹)</label>
            <input type="number" step="10" value={form.openingCashBalance ?? 0} onChange={(e) => setForm({ ...form, openingCashBalance: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
          <div className="md:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-600">
              GST Applicable?
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="radio"
                  name="gstApplicable"
                  checked={Boolean(form.gstEnabled)}
                  onChange={() => setForm({ ...form, gstEnabled: true })}
                  className="accent-amber-600"
                />
                Yes — Enable GST
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="radio"
                  name="gstApplicable"
                  checked={!form.gstEnabled}
                  onChange={() => setForm({ ...form, gstEnabled: false })}
                  className="accent-amber-600"
                />
                No — GST Not Applicable
              </label>
            </div>
          </div>
          <div className="md:col-span-2 flex flex-wrap gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={Boolean(form.tokenEnabled)} onChange={(e) => setForm({ ...form, tokenEnabled: e.target.checked })} />
              Enable Token Generation
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={Boolean(form.silentPrintEnabled)} onChange={(e) => setForm({ ...form, silentPrintEnabled: e.target.checked })} />
              Use Silent Print Bridge (when configured)
            </label>
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-semibold">Receipt Footer Message</label>
            <input value={form.receiptFooter || ''} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          </div>
        </div>

        <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-2">
          <Save className="w-4 h-4" /> Save Settings
        </button>
      </form>

      {/* Configurable Keyboard Shortcuts */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-lg flex items-center gap-2">
              <Keyboard className="w-5 h-5 text-amber-600" /> Keyboard Shortcuts Configuration
            </h2>
            <p className="text-xs text-slate-500">Customize global, payment &amp; item shortcuts or reset to defaults</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await api.post('/settings/shortcuts/reset');
                await refetchShortcuts();
                await reloadShortcuts();
                setSavedMsg('Shortcuts reset to defaults.');
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
            <button
              type="button"
              onClick={async () => {
                await api.put('/settings/shortcuts', shortcutEdits);
                await reloadShortcuts();
                setSavedMsg('Keyboard shortcuts saved.');
              }}
              className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" /> Save Shortcuts
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs max-h-80 overflow-y-auto pr-1">
          {shortcutEdits.map((sc, idx) => (
            <div key={sc.action} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="font-medium truncate">{sc.label}</span>
              <input
                type="text"
                value={sc.keys}
                onChange={(e) => {
                  const val = e.target.value;
                  setShortcutEdits((prev) => prev.map((item, i) => (i === idx ? { ...item, keys: val } : item)));
                }}
                className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-center font-bold"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Encrypted Backup & Integrity Verification */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-lg">Encrypted Database Backup & Restore</h2>
            <p className="text-xs text-slate-500">AES-256-GCM encrypted snapshots with SHA-256 integrity verification</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await api.post('/settings/backups/create');
              refetchBackups();
            }}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <DatabaseBackup className="w-4 h-4" /> Create Backup Now
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          {backups.map((b) => (
            <div key={b.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-bold">{b.filename}</div>
                <div className="text-xs text-slate-500">
                  {(b.sizeBytes / 1024).toFixed(1)} KB • {new Date(b.createdAt).toLocaleString()}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await api.post<any>(`/settings/backups/${b.id}/verify`);
                    alert(`Integrity Verified! Checksum: ${res.checksum.slice(0, 16)}...`);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold flex items-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Verify
                </button>
                <a
                  href={`/api/settings/backups/${b.id}/download`}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </a>
              </div>
            </div>
          ))}
          {backups.length === 0 && <p className="text-xs text-slate-400 py-4">No backups created yet.</p>}
        </div>
      </div>
    </div>
  );
}
