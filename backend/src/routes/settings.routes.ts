import { Router } from 'express';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { recordAudit } from '../lib/audit.js';
import { DEFAULT_SHORTCUTS } from '@pos/shared';
import { AppError } from '../middleware/errorHandler.js';

export const settingsRouter = Router();

const BACKUP_DIR = path.resolve(process.cwd(), 'backups');

function getEncryptionKey(): Buffer {
  const raw = process.env.BACKUP_ENCRYPTION_KEY || 'default-dev-backup-key-32-chars!!';
  return crypto.createHash('sha256').update(raw).digest();
}

function encryptBuffer(data: Buffer): Buffer {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

function decryptBuffer(payload: Buffer): Buffer {
  const key = getEncryptionKey();
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

settingsRouter.get('/', authenticate, async (_req, res, next) => {
  try {
    const setting = await prisma.businessSetting.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
    res.json({
      ...setting,
      gstRatePercent: Number(setting.gstRatePercent),
      maxCashierDiscountPct: Number(setting.maxCashierDiscountPct),
      maxCashierDiscountAmt: Number(setting.maxCashierDiscountAmt),
      openingCashBalance: Number(setting.openingCashBalance),
    });
  } catch (err) {
    next(err);
  }
});

const updateSettingsSchema = z.object({
  restaurantName: z.string().min(1).optional(),
  logoUrl: z.string().optional().nullable(),
  address: z.string().optional(),
  mobile: z.string().optional(),
  gstNumber: z.string().optional().nullable(),
  gstEnabled: z.boolean().optional(),
  gstRatePercent: z.number().min(0).max(50).optional(),
  currencySymbol: z.string().max(10).optional(),
  billPrefix: z.string().max(10).optional(),
  tokenPrefix: z.string().max(10).optional(),
  tokenEnabled: z.boolean().optional(),
  paperSize: z.enum(['THERMAL_58', 'THERMAL_80', 'A4', 'A5']).optional(),
  printerName: z.string().optional(),
  printBridgeUrl: z.string().optional().nullable(),
  silentPrintEnabled: z.boolean().optional(),
  defaultPaymentMethod: z.enum(['CASH', 'GPAY', 'UPI', 'PHONEPE', 'PAYTM', 'CARD', 'BANK_TRANSFER', 'CREDIT_PENDING', 'OTHER']).optional(),
  autoRoundOff: z.boolean().optional(),
  roundingMode: z.enum(['NEAREST', 'ROUND_UP', 'ROUND_DOWN', 'NONE']).optional(),
  maxCashierDiscountPct: z.number().min(0).max(100).optional(),
  maxCashierDiscountAmt: z.number().min(0).optional(),
  openingCashBalance: z.number().min(0).optional(),
  openingTime: z.string().optional(),
  closingTime: z.string().optional(),
  financialYear: z.string().optional(),
  dateFormat: z.string().optional(),
  theme: z.enum(['light', 'dark']).optional(),
  shortcutsJson: z.any().optional(),
  receiptFooter: z.string().optional(),
  backupSchedule: z.enum(['MANUAL', 'DAILY', 'WEEKLY']).optional(),
});

settingsRouter.put('/', authenticate, requirePermission('settings', 'update'), async (req, res, next) => {
  try {
    const data = updateSettingsSchema.parse(req.body);
    const existing = await prisma.businessSetting.findUnique({ where: { id: 'default' } });
    const updated = await prisma.businessSetting.update({
      where: { id: 'default' },
      data,
    });
    if (
      existing &&
      ((data.gstEnabled !== undefined && data.gstEnabled !== existing.gstEnabled) ||
        (data.gstRatePercent !== undefined && data.gstRatePercent !== Number(existing.gstRatePercent)))
    ) {
      await recordAudit({
        userId: req.user?.id,
        action: 'UPDATE_GST_SETTING',
        entity: 'BusinessSetting',
        entityId: 'default',
        oldData: {
          gstEnabled: existing.gstEnabled,
          gstRatePercent: Number(existing.gstRatePercent),
        },
        newData: {
          gstEnabled: updated.gstEnabled,
          gstRatePercent: Number(updated.gstRatePercent),
          changedBy: req.user?.username,
          changedAt: new Date().toISOString(),
        },
      });
    } else {
      await recordAudit({
        userId: req.user?.id,
        action: 'UPDATE_SETTINGS',
        entity: 'BusinessSetting',
        entityId: 'default',
        newData: data,
      });
    }
    res.json({
      ...updated,
      gstRatePercent: Number(updated.gstRatePercent),
      maxCashierDiscountPct: Number(updated.maxCashierDiscountPct),
      maxCashierDiscountAmt: Number(updated.maxCashierDiscountAmt),
      openingCashBalance: Number(updated.openingCashBalance),
    });
  } catch (err) {
    next(err);
  }
});

const execFileAsync = promisify(execFile);

settingsRouter.get('/printers', authenticate, async (_req, res) => {
  if (process.platform !== 'win32') {
    res.json({ printers: [] });
    return;
  }
  try {
    const { stdout } = await execFileAsync('powershell', [
      '-NoProfile',
      '-Command',
      'Get-Printer | Select-Object Name, PrinterStatus, PortName | ConvertTo-Json -Compress',
    ]);
    const parsed = stdout.trim() ? JSON.parse(stdout) : [];
    const list = (Array.isArray(parsed) ? parsed : [parsed]).filter(
      (p: any) =>
        p?.Name &&
        !/Microsoft Print to PDF|Microsoft XPS Document Writer|Fax|OneNote/i.test(p.Name)
    );
    res.json({ printers: list });
  } catch {
    res.json({ printers: [] });
  }
});

settingsRouter.get('/payment-methods', authenticate, async (_req, res, next) => {
  try {
    const methods = await prisma.paymentMethodConfig.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(methods);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/shortcuts', authenticate, async (_req, res, next) => {
  try {
    const rows = await prisma.shortcutConfiguration.findMany({
      orderBy: [{ scope: 'asc' }, { action: 'asc' }],
    });
    res.json(rows.length > 0 ? rows : DEFAULT_SHORTCUTS);
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/shortcuts', authenticate, requirePermission('settings', 'update'), async (req, res, next) => {
  try {
    const list = z
      .array(
        z.object({
          action: z.string(),
          label: z.string(),
          keys: z.string(),
          scope: z.enum(['GLOBAL', 'PAYMENT', 'ITEM']).default('GLOBAL'),
          isEnabled: z.boolean().default(true),
        })
      )
      .parse(req.body);

    await prisma.$transaction(
      list.map((s) =>
        prisma.shortcutConfiguration.upsert({
          where: { action: s.action },
          update: { label: s.label, keys: s.keys, scope: s.scope, isEnabled: s.isEnabled },
          create: s,
        })
      )
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/shortcuts/reset', authenticate, requirePermission('settings', 'update'), async (_req, res, next) => {
  try {
    await prisma.$transaction(
      DEFAULT_SHORTCUTS.map((s) =>
        prisma.shortcutConfiguration.upsert({
          where: { action: s.action },
          update: { label: s.label, keys: s.keys, scope: s.scope, isEnabled: true },
          create: { action: s.action, label: s.label, keys: s.keys, scope: s.scope, isEnabled: true },
        })
      )
    );
    res.json(DEFAULT_SHORTCUTS);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/audit-logs', authenticate, requirePermission('settings', 'read'), async (_req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      include: { user: { select: { username: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/backups', authenticate, requirePermission('backup', 'read'), async (_req, res, next) => {
  try {
    const records = await prisma.backupRecord.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(records);
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/backups/create', authenticate, requirePermission('backup', 'create'), async (req, res, next) => {
  try {
    await fs.mkdir(BACKUP_DIR, { recursive: true });

    const [
      categories,
      items,
      customers,
      bills,
      billItems,
      payments,
      tokens,
      orders,
      orderItems,
      expenses,
      employees,
      attendance,
      wagePayments,
      advances,
      outstanding,
      suppliers,
      settings,
    ] = await Promise.all([
      prisma.category.findMany(),
      prisma.item.findMany(),
      prisma.customer.findMany(),
      prisma.bill.findMany(),
      prisma.billItem.findMany(),
      prisma.payment.findMany(),
      prisma.token.findMany(),
      prisma.order.findMany(),
      prisma.orderItem.findMany(),
      prisma.expense.findMany(),
      prisma.employee.findMany(),
      prisma.attendance.findMany(),
      prisma.wagePayment.findMany(),
      prisma.advance.findMany(),
      prisma.outstandingTransaction.findMany(),
      prisma.supplier.findMany(),
      prisma.businessSetting.findMany(),
    ]);

    const snapshot = {
      version: '1.0',
      createdAt: new Date().toISOString(),
      data: {
        categories,
        items,
        customers,
        bills,
        billItems,
        payments,
        tokens,
        orders,
        orderItems,
        expenses,
        employees,
        attendance,
        wagePayments,
        advances,
        outstanding,
        suppliers,
        settings,
      },
    };

    const jsonBuf = Buffer.from(JSON.stringify(snapshot), 'utf8');
    const checksum = crypto.createHash('sha256').update(jsonBuf).digest('hex');
    const encrypted = encryptBuffer(jsonBuf);

    const filename = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.posbak`;
    await fs.writeFile(path.join(BACKUP_DIR, filename), encrypted);

    const record = await prisma.backupRecord.create({
      data: {
        filename,
        sizeBytes: encrypted.length,
        checksum,
        encrypted: true,
        type: 'MANUAL',
        status: 'COMPLETED',
      },
    });

    await recordAudit({
      userId: req.user?.id,
      action: 'CREATE_BACKUP',
      entity: 'BackupRecord',
      entityId: record.id,
      newData: { filename, checksum },
    });

    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/backups/:id/download', authenticate, requirePermission('backup', 'export'), async (req, res, next) => {
  try {
    const rec = await prisma.backupRecord.findUniqueOrThrow({ where: { id: String(req.params.id) } });
    const filePath = path.join(BACKUP_DIR, rec.filename);
    res.download(filePath, rec.filename);
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/backups/:id/verify', authenticate, requirePermission('backup', 'read'), async (req, res, next) => {
  try {
    const rec = await prisma.backupRecord.findUniqueOrThrow({ where: { id: String(req.params.id) } });
    const filePath = path.join(BACKUP_DIR, rec.filename);
    const enc = await fs.readFile(filePath);
    const dec = decryptBuffer(enc);
    const actualChecksum = crypto.createHash('sha256').update(dec).digest('hex');
    if (actualChecksum !== rec.checksum) {
      throw new AppError('Backup integrity verification failed: checksum mismatch', 400);
    }
    const parsed = JSON.parse(dec.toString('utf8'));
    res.json({
      verified: true,
      checksum: actualChecksum,
      createdAt: parsed.createdAt,
      counts: Object.fromEntries(Object.entries(parsed.data).map(([k, v]: [string, any]) => [k, v.length])),
    });
  } catch (err) {
    next(err);
  }
});
