import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Keyboard } from 'lucide-react';
import { DEFAULT_SHORTCUTS, type ShortcutBinding } from '@pos/shared';
import { api } from '../lib/api';

interface ShortcutContextValue {
  shortcuts: ShortcutBinding[];
  showHelp: boolean;
  setShowHelp: (v: boolean) => void;
  reloadShortcuts: () => Promise<void>;
  getKeyForAction: (action: string) => string;
  registerActionHandler: (fn: ((action: string, event: KeyboardEvent) => boolean) | null) => void;
}

const ShortcutContext = createContext<ShortcutContextValue | null>(null);

function normalizeEventCombo(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && e.key.length > 1 && !e.key.startsWith('F')) parts.push('Shift');

  let key = e.key;
  if (key.length === 1) key = key.toUpperCase();
  if (key === ' ') key = 'Space';
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return '';

  parts.push(key);
  return parts.join('+');
}

export function ShortcutProvider({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(DEFAULT_SHORTCUTS);
  const [showHelp, setShowHelp] = useState(false);
  const handlerRef = useRef<((action: string, event: KeyboardEvent) => boolean) | null>(null);

  const reloadShortcuts = async () => {
    try {
      const list = await api.get<ShortcutBinding[]>('/settings/shortcuts');
      if (Array.isArray(list) && list.length > 0) setShortcuts(list);
    } catch {
      // keep defaults when unauthenticated
    }
  };

  useEffect(() => {
    reloadShortcuts();
  }, []);

  const getKeyForAction = (action: string): string => {
    return shortcuts.find((s) => s.action === action)?.keys || '';
  };

  const registerActionHandler = (fn: ((action: string, event: KeyboardEvent) => boolean) | null) => {
    handlerRef.current = fn;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      const combo = normalizeEventCombo(e);
      if (!combo) return;

      // Allow Ctrl+/ or ? (outside inputs) for Shortcut Help, and Escape to close
      if ((e.ctrlKey && e.key === '/') || (!isTyping && e.key === '?')) {
        e.preventDefault();
        setShowHelp((v) => !v);
        return;
      }
      if (e.key === 'Escape' && showHelp) {
        e.preventDefault();
        setShowHelp(false);
        return;
      }

      // Avoid hijacking normal typing in input fields unless it's a Function key, Ctrl+, Alt+, or Escape
      const isModifierOrFn =
        e.ctrlKey || e.altKey || /^F([1-9]|1[0-2])$/.test(e.key) || e.key === 'Escape';
      if (isTyping && !isModifierOrFn) {
        return;
      }

      const matched = shortcuts.find(
        (s) => s.keys.toLowerCase() === combo.toLowerCase()
      );
      if (!matched) return;

      // Let page-specific handler consume first (e.g. BillingPage)
      if (handlerRef.current && handlerRef.current(matched.action, e)) {
        return;
      }

      // Global navigation & app-wide shortcuts
      switch (matched.action) {
        case 'SHORTCUT_HELP':
          e.preventDefault();
          setShowHelp((v) => !v);
          break;
        case 'NEW_BILL':
        case 'NEW_BILL_ALT':
        case 'SEARCH_GLOBAL':
          e.preventDefault();
          navigate('/billing');
          break;
        case 'OPEN_REPORTS':
        case 'NAV_REPORTS':
          e.preventDefault();
          navigate('/reports');
          break;
        case 'NAV_DASHBOARD':
          e.preventDefault();
          navigate('/dashboard');
          break;
        case 'NAV_EXPENSES':
          e.preventDefault();
          navigate('/expenses');
          break;
        case 'NAV_WAGES':
          e.preventDefault();
          navigate('/employees');
          break;
        case 'NAV_ADVANCES':
          e.preventDefault();
          navigate('/advances');
          break;
        case 'NAV_ORDERS':
          e.preventDefault();
          navigate('/orders');
          break;
        case 'NAV_ITEMS':
          e.preventDefault();
          navigate('/items');
          break;
        case 'NAV_PENDING':
          e.preventDefault();
          navigate('/pending');
          break;
        case 'FULL_SCREEN':
          e.preventDefault();
          if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
          else document.exitFullscreen().catch(() => {});
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcuts, showHelp, navigate]);

  return (
    <ShortcutContext.Provider
      value={{ shortcuts, showHelp, setShowHelp, reloadShortcuts, getKeyForAction, registerActionHandler }}
    >
      {children}

      {showHelp && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-3xl space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Keyboard className="w-5 h-5 text-amber-600" /> Keyboard Shortcuts (Ctrl+/ or ?)
              </h3>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Close (Esc)
              </button>
            </div>

            {(['GLOBAL', 'PAYMENT', 'ITEM'] as const).map((scope) => (
              <div key={scope} className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  {scope} Shortcuts
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {shortcuts
                    .filter((s) => (s.scope || 'GLOBAL') === scope)
                    .map((s) => (
                      <div
                        key={s.action}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      >
                        <span className="font-medium truncate mr-2">{s.label}</span>
                        <kbd className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 font-mono font-bold shrink-0">
                          {s.keys}
                        </kbd>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ShortcutContext.Provider>
  );
}

export function useShortcuts() {
  const ctx = useContext(ShortcutContext);
  if (!ctx) throw new Error('useShortcuts must be used inside ShortcutProvider');
  return ctx;
}
