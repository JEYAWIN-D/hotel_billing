import { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

export interface AuditInput {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  reason?: string | null;
  oldData?: unknown;
  newData?: unknown;
  ipAddress?: string | null;
}

export async function recordAudit(
  input: AuditInput,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const db = tx ?? prisma;
  await db.auditLog.create({
    data: {
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      reason: input.reason ?? null,
      oldData: input.oldData ? (input.oldData as Prisma.InputJsonValue) : undefined,
      newData: input.newData ? (input.newData as Prisma.InputJsonValue) : undefined,
      ipAddress: input.ipAddress ?? null,
    },
  });
}
