import { prisma } from '../config/prisma.js';

export async function recordAuditLog(
  txOrPrisma,
  { userId, userRole, action, entityType, entityId, referenceNumber = null, oldValues = null, newValues = null, ipAddress = null }
) {
  const client = txOrPrisma || prisma;
  return client.auditLog.create({
    data: {
      userId,
      userRole,
      action,
      entityType,
      entityId: String(entityId),
      referenceNumber,
      oldValues,
      newValues,
      ipAddress,
    },
  });
}
