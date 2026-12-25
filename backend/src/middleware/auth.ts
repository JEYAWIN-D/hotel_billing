import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import type { PermissionAction, PermissionModule, RoleName } from '@pos/shared';

export interface AuthUser {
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

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '14d' });
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cookieToken = req.cookies?.pos_token;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const token = cookieToken || bearerToken;

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decoded = jwt.verify(token, JWT_SECRET) as { sub?: string };
    if (!decoded.sub) {
      res.status(401).json({ error: 'Invalid authentication token' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        role: {
          include: { permissions: true },
        },
      },
    });

    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Account inactive or not found' });
      return;
    }

    const permissions: AuthUser['permissions'] = {};
    for (const perm of user.role.permissions) {
      permissions[perm.module] = {
        canCreate: perm.canCreate,
        canRead: perm.canRead,
        canUpdate: perm.canUpdate,
        canDelete: perm.canDelete,
        canPrint: perm.canPrint,
        canExport: perm.canExport,
        canApprove: perm.canApprove,
      };
    }

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role.name as RoleName,
      permissions,
    };

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

const ACTION_FIELD_MAP: Record<PermissionAction, keyof AuthUser['permissions'][string]> = {
  create: 'canCreate',
  read: 'canRead',
  update: 'canUpdate',
  delete: 'canDelete',
  print: 'canPrint',
  export: 'canExport',
  approve: 'canApprove',
};

export function requirePermission(module: PermissionModule, action: PermissionAction) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN') {
      next();
      return;
    }
    const modPerm = req.user.permissions[module];
    const field = ACTION_FIELD_MAP[action];
    if (!modPerm || !modPerm[field]) {
      res.status(403).json({ error: `Permission denied: ${module}.${action}` });
      return;
    }
    next();
  };
}
