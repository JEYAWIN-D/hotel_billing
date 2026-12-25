import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Receipt,
  Ticket,
  UtensilsCrossed,
  CalendarClock,
  Users,
  Wallet,
  UserCheck,
  ArrowLeftRight,
  Clock,
  Truck,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Maximize2,
  Keyboard,
  Package,
  Landmark,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useShortcuts } from '../context/ShortcutContext';
import { useLanguage } from '../context/LanguageContext';
import type { PermissionModule, RoleName } from '@pos/shared';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ReactNode;
  module?: PermissionModule;
  roles?: RoleName[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/billing', labelKey: 'nav_billing', icon: <Receipt className="w-5 h-5" />, module: 'billing' },
  { to: '/tokens', labelKey: 'nav_tokens', icon: <Ticket className="w-5 h-5" />, module: 'tokens' },
  {
    to: '/dashboard',
    labelKey: 'nav_dashboard',
    icon: <LayoutDashboard className="w-5 h-5" />,
    roles: ['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER'],
  },
  { to: '/orders', labelKey: 'nav_orders', icon: <CalendarClock className="w-5 h-5" />, module: 'orders' },
  { to: '/items', labelKey: 'nav_items', icon: <UtensilsCrossed className="w-5 h-5" />, module: 'items' },
  { to: '/packaging', labelKey: 'nav_packaging', icon: <Package className="w-5 h-5" />, module: 'items' },
  { to: '/customers', labelKey: 'nav_customers', icon: <Users className="w-5 h-5" />, module: 'customers' },
  { to: '/expenses', labelKey: 'nav_expenses', icon: <Wallet className="w-5 h-5" />, module: 'expenses' },
  { to: '/employees', labelKey: 'nav_employees', icon: <UserCheck className="w-5 h-5" />, module: 'employees' },
  { to: '/advances', labelKey: 'nav_advances', icon: <ArrowLeftRight className="w-5 h-5" />, module: 'advances' },
  { to: '/pending', labelKey: 'nav_pending', icon: <Clock className="w-5 h-5" />, module: 'pending' },
  { to: '/suppliers', labelKey: 'nav_suppliers', icon: <Truck className="w-5 h-5" />, module: 'suppliers' },
  { to: '/cash-bank', labelKey: 'nav_cash_bank', icon: <Landmark className="w-5 h-5" />, module: 'cash_bank' },
  { to: '/reports', labelKey: 'nav_reports', icon: <BarChart3 className="w-5 h-5" />, module: 'reports' },
  { to: '/settings', labelKey: 'nav_settings', icon: <Settings className="w-5 h-5" />, module: 'settings' },
];

export function Layout() {
  const { user, logout, can } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { setShowHelp } = useShortcuts();
  const { lang, setLang, t } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const visibleNav = NAV_ITEMS.filter(
    (n) => (!n.module || can(n.module, 'read')) && (!n.roles || (user && n.roles.includes(user.role)))
  );

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile/Tablet drawer backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-60 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <span className="font-bold text-lg tracking-tight text-amber-600 dark:text-amber-400">
            RestoPOS
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {visibleNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium text-sm transition-colors ${
                  isActive
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`
              }
            >
              {item.icon}
              <span>{t(item.labelKey)}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {/* Language Switcher */}
          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-[11px] font-bold">
            {(
              [
                { id: 'ta', label: 'தமிழ்' },
                { id: 'both', label: 'த+EN' },
                { id: 'en', label: 'EN' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={`py-1.5 rounded-lg transition ${
                  lang === opt.id
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400">
            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
              {user?.fullName}
            </div>
            <div>Role: {user?.role}</div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
              title="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              title="Keyboard Shortcuts (Ctrl+/)"
            >
              <Keyboard className="w-4 h-4 text-amber-600" />
            </button>
            <button
              type="button"
              onClick={handleFullscreen}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
              title="Full Screen (F11)"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="h-12 lg:hidden px-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Menu className="w-6 h-6" />
          </button>
          <span className="font-bold text-amber-600">RestoPOS</span>
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[10px] font-bold">
            {(
              [
                { id: 'ta', label: 'தமிழ்' },
                { id: 'both', label: 'த+EN' },
                { id: 'en', label: 'EN' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={`px-2 py-1 rounded-md ${
                  lang === opt.id ? 'bg-amber-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden overflow-y-auto p-2 sm:p-3 md:p-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
