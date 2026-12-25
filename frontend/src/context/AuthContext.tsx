import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { PermissionAction, PermissionModule, RoleName } from '@pos/shared';

export interface UserSession {
  id: string;
  username: string;
  fullName: string;
  role: RoleName;
  permissions: Record<
    string,
    {
      canCreate: boolean;
      canRead: boolean;
      canUpdate: boolean;
      canDelete: boolean;
      canPrint: boolean;
      canExport: boolean;
      canApprove: boolean;
    }
  >;
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<UserSession>;
  logout: () => Promise<void>;
  can: (module: PermissionModule, action: PermissionAction) => boolean;
}

export function getRoleHomePath(role: RoleName): string {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
    case 'OWNER':
    case 'MANAGER':
      return '/dashboard';
    case 'CASHIER':
      return '/billing';
    case 'PARCEL':
      return '/orders';
    case 'INVENTORY':
      return '/items';
    case 'STAFF':
      return '/tokens';
    default:
      return '/billing';
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACTION_MAP: Record<PermissionAction, string> = {
  create: 'canCreate',
  read: 'canRead',
  update: 'canUpdate',
  delete: 'canDelete',
  print: 'canPrint',
  export: 'canExport',
  approve: 'canApprove',
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ user: UserSession }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        localStorage.removeItem('pos_token');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string): Promise<UserSession> => {
    const res = await api.post<{ token: string; user: UserSession }>('/auth/login', {
      username,
      password,
    });
    localStorage.setItem('pos_token', res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    localStorage.removeItem('pos_token');
    setUser(null);
  };

  const can = (module: PermissionModule, action: PermissionAction): boolean => {
    if (!user) return false;
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;
    const mod = user.permissions[module] as Record<string, boolean> | undefined;
    if (!mod) return false;
    return Boolean(mod[ACTION_MAP[action]]);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, can }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
