import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission, signToken } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { loginSchema } from '@pos/shared';
import { recordAudit } from '../lib/audit.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res, next) => {
  try {
    const { username, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { username },
      include: { role: { include: { permissions: true } } },
    });

    if (!user || !user.isActive) {
      throw new AppError('Invalid username or password', 401);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid username or password', 401);
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = signToken(user.id);
    res.cookie('pos_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 14 * 24 * 60 * 60 * 1000,
    });

    await recordAudit({
      userId: user.id,
      action: 'LOGIN',
      entity: 'User',
      entityId: user.id,
      ipAddress: req.ip,
    });

    const permissions: Record<string, unknown> = {};
    for (const p of user.role.permissions) {
      permissions[p.module] = {
        canCreate: p.canCreate,
        canRead: p.canRead,
        canUpdate: p.canUpdate,
        canDelete: p.canDelete,
        canPrint: p.canPrint,
        canExport: p.canExport,
        canApprove: p.canApprove,
      };
    }

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role.name,
        permissions,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req, res) => {
  res.clearCookie('pos_token');
  await recordAudit({
    userId: req.user?.id,
    action: 'LOGOUT',
    entity: 'User',
    entityId: req.user?.id,
    ipAddress: req.ip,
  });
  res.json({ ok: true });
});

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

authRouter.get('/users', authenticate, requirePermission('users', 'read'), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        fullName: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json(users);
  } catch (err) {
    next(err);
  }
});

const createUserSchema = z.object({
  username: z.string().min(3).max(50),
  fullName: z.string().min(2).max(120),
  password: z.string().min(6).max(100),
  roleName: z.enum(['SUPER_ADMIN', 'ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'PARCEL', 'INVENTORY', 'STAFF']),
});

authRouter.post('/users', authenticate, requirePermission('users', 'create'), async (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const role = await prisma.role.findUniqueOrThrow({ where: { name: data.roleName } });
    const passwordHash = await bcrypt.hash(data.password, 10);
    const created = await prisma.user.create({
      data: {
        username: data.username,
        fullName: data.fullName,
        passwordHash,
        roleId: role.id,
      },
      select: { id: true, username: true, fullName: true, isActive: true, role: { select: { name: true } } },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'CREATE_USER',
      entity: 'User',
      entityId: created.id,
      newData: { username: created.username, role: data.roleName },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

authRouter.patch('/users/:id/toggle', authenticate, requirePermission('users', 'update'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    if (id === req.user?.id) {
      throw new AppError('Cannot deactivate your own account', 400);
    }
    const existing = await prisma.user.findUniqueOrThrow({ where: { id } });
    const updated = await prisma.user.update({
      where: { id },
      data: { isActive: !existing.isActive },
      select: { id: true, username: true, isActive: true },
    });
    await recordAudit({
      userId: req.user?.id,
      action: 'TOGGLE_USER_STATUS',
      entity: 'User',
      entityId: id,
      oldData: { isActive: existing.isActive },
      newData: { isActive: updated.isActive },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/roles', authenticate, requirePermission('users', 'read'), async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      include: { permissions: { orderBy: { module: 'asc' } } },
      orderBy: { name: 'asc' },
    });
    res.json(roles);
  } catch (err) {
    next(err);
  }
});

const updatePermissionsSchema = z.object({
  permissions: z.array(
    z.object({
      module: z.string(),
      canCreate: z.boolean(),
      canRead: z.boolean(),
      canUpdate: z.boolean(),
      canDelete: z.boolean(),
      canPrint: z.boolean(),
      canExport: z.boolean(),
      canApprove: z.boolean(),
    })
  ),
});

authRouter.put('/roles/:roleId/permissions', authenticate, requirePermission('users', 'update'), async (req, res, next) => {
  try {
    const roleId = String(req.params.roleId);
    const { permissions } = updatePermissionsSchema.parse(req.body);
    await prisma.$transaction(
      permissions.map((p) =>
        prisma.permission.upsert({
          where: { roleId_module: { roleId, module: p.module } },
          update: {
            canCreate: p.canCreate,
            canRead: p.canRead,
            canUpdate: p.canUpdate,
            canDelete: p.canDelete,
            canPrint: p.canPrint,
            canExport: p.canExport,
            canApprove: p.canApprove,
          },
          create: {
            roleId,
            module: p.module,
            canCreate: p.canCreate,
            canRead: p.canRead,
            canUpdate: p.canUpdate,
            canDelete: p.canDelete,
            canPrint: p.canPrint,
            canExport: p.canExport,
            canApprove: p.canApprove,
          },
        })
      )
    );
    await recordAudit({
      userId: req.user?.id,
      action: 'UPDATE_PERMISSIONS',
      entity: 'Role',
      entityId: roleId,
      newData: permissions,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
