import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Boxes,
  Lock,
  Package,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  User,
  UserCog,
  Utensils,
} from 'lucide-react';
import { getRoleHomePath, useAuth } from '../context/AuthContext';
import type { RoleName } from '@pos/shared';

export type PortalRoleKey = 'SUPER_ADMIN' | 'ADMIN' | 'MANAGER' | 'CASHIER' | 'PARCEL' | 'INVENTORY';

interface RolePortalMeta {
  role: PortalRoleKey;
  slug: string;
  title: string;
  subtitle: string;
  defaultUsername: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  icon: React.ReactNode;
  sharedModules: string[];
}

export const ROLE_PORTALS: RolePortalMeta[] = [
  {
    role: 'SUPER_ADMIN',
    slug: '/login/super-admin',
    title: 'Super Admin',
    subtitle: 'Full system, security, users, backups & all branches',
    defaultUsername: 'superadmin',
    accentBg: 'bg-purple-600',
    accentText: 'text-purple-600 dark:text-purple-400',
    accentBorder: 'border-purple-500/40',
    icon: <ShieldAlert className="w-6 h-6" />,
    sharedModules: ['All Modules', 'User & Role Access', 'System Settings', 'Backups & Audit Logs'],
  },
  {
    role: 'ADMIN',
    slug: '/login/admin',
    title: 'Admin',
    subtitle: 'Full restaurant operations, pricing, finance & settings',
    defaultUsername: 'admin',
    accentBg: 'bg-amber-600',
    accentText: 'text-amber-600 dark:text-amber-400',
    accentBorder: 'border-amber-500/40',
    icon: <ShieldCheck className="w-6 h-6" />,
    sharedModules: ['Dashboard', 'POS Billing', 'Cash & Bank', 'Wages, Expenses & Reports'],
  },
  {
    role: 'MANAGER',
    slug: '/login/manager',
    title: 'Manager',
    subtitle: 'Daily operations, shift verification, staff & approvals',
    defaultUsername: 'manager',
    accentBg: 'bg-blue-600',
    accentText: 'text-blue-600 dark:text-blue-400',
    accentBorder: 'border-blue-500/40',
    icon: <UserCog className="w-6 h-6" />,
    sharedModules: ['Dashboard & Reports', 'Shift Closing Verify', 'Expenses & Wages', 'Orders & Customers'],
  },
  {
    role: 'CASHIER',
    slug: '/login/cashier',
    title: 'Cashier',
    subtitle: 'Fast POS billing, split payments, tokens & cash counter',
    defaultUsername: 'cashier',
    accentBg: 'bg-emerald-600',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    accentBorder: 'border-emerald-500/40',
    icon: <Receipt className="w-6 h-6" />,
    sharedModules: ['POS Billing', 'Kitchen Tokens', 'Customers & Pending Dues', 'Shift Cash Counter'],
  },
  {
    role: 'PARCEL',
    slug: '/login/parcel',
    title: 'Parcel Desk',
    subtitle: 'Takeaway & parcel billing, scheduled orders & packaging',
    defaultUsername: 'parcel',
    accentBg: 'bg-orange-600',
    accentText: 'text-orange-600 dark:text-orange-400',
    accentBorder: 'border-orange-500/40',
    icon: <Package className="w-6 h-6" />,
    sharedModules: ['Parcel & Scheduled Orders', 'POS Parcel Billing', 'Tokens Queue', 'Packaging & Customers'],
  },
  {
    role: 'INVENTORY',
    slug: '/login/inventory',
    title: 'Inventory',
    subtitle: 'Menu items, packaging stock, suppliers & purchase bills',
    defaultUsername: 'inventory',
    accentBg: 'bg-cyan-600',
    accentText: 'text-cyan-600 dark:text-cyan-400',
    accentBorder: 'border-cyan-500/40',
    icon: <Boxes className="w-6 h-6" />,
    sharedModules: ['Menu Items Master', 'Packaging & Stock', 'Suppliers & Payables', 'Purchase Expenses'],
  },
];

export function LoginPage({ roleKey }: { roleKey?: PortalRoleKey }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const portal = roleKey ? ROLE_PORTALS.find((p) => p.role === roleKey) : undefined;

  const [username, setUsername] = useState(portal?.defaultUsername ?? 'admin');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setUsername(portal?.defaultUsername ?? 'admin');
    setPassword('password123');
    setError('');
  }, [portal?.role, portal?.defaultUsername]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const loggedIn = await login(username.trim(), password);
      navigate(getRoleHomePath(loggedIn.role as RoleName));
    } catch (err: any) {
      setError(err?.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (portal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-7 space-y-5">
          <div className="flex items-center justify-between">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" /> All Role Portals
            </Link>
            <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white ${portal.accentBg}`}>
              {portal.role}
            </span>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className={`w-14 h-14 rounded-2xl ${portal.accentBg} text-white flex items-center justify-center mb-3 shadow-md`}>
              {portal.icon}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {portal.title} Login
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{portal.subtitle}</p>
          </div>

          <div className={`p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border ${portal.accentBorder}`}>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Shared Modules &amp; Data
            </div>
            <div className="flex flex-wrap gap-1.5">
              {portal.sharedModules.map((m) => (
                <span
                  key={m}
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  {m}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Username</label>
              <div className="relative">
                <User className="w-5 h-5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-amber-500 outline-none text-base"
                  placeholder="Enter username"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-5 h-5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-amber-500 outline-none text-base"
                  placeholder="Enter password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full py-3.5 rounded-xl ${portal.accentBg} hover:opacity-95 active:scale-[0.99] text-white font-bold text-base shadow-md disabled:opacity-60 transition`}
            >
              {submitting ? 'Signing in...' : `Sign In as ${portal.title}`}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-[11px] font-semibold text-slate-500 mb-2">Switch Role Login:</div>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_PORTALS.filter((p) => p.role !== portal.role).map((p) => (
                <Link
                  key={p.role}
                  to={p.slug}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
                >
                  {p.title}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-4">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-md">
              <Utensils className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                RestoPOS — Role-Based Login Portals
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select your department to open its dedicated login page &amp; workspace
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ROLE_PORTALS.map((p) => (
              <Link
                key={p.role}
                to={p.slug}
                className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:border-amber-500/70 hover:bg-white dark:hover:bg-slate-800 transition flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-10 h-10 rounded-xl ${p.accentBg} text-white flex items-center justify-center shrink-0`}>
                      {p.icon}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400">
                        {p.title}
                      </div>
                      <div className="text-[11px] text-slate-500">User: {p.defaultUsername}</div>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {p.subtitle}
                </p>
                <div className="flex flex-wrap gap-1">
                  {p.sharedModules.slice(0, 3).map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-semibold text-slate-600 dark:text-slate-300"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-center">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Quick Sign In</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Or tap any role card on the left for its dedicated login screen
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Username</label>
              <div className="relative">
                <User className="w-5 h-5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-amber-500 outline-none text-base"
                  placeholder="Enter username"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-5 h-5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:ring-2 focus:ring-amber-500 outline-none text-base"
                  placeholder="Enter password"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white font-bold text-base shadow-md disabled:opacity-60 transition"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Default password for seeded accounts: <span className="font-mono font-bold">password123</span>
          </div>
        </div>
      </div>
    </div>
  );
}
