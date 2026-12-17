import { auditLogs, type DbClient } from "@/db";

export type AuditAction = "create" | "update" | "soft_delete" | "void";

export type AuditEntityType =
  | "site"
  | "category"
  | "donor"
  | "pledge"
  | "payment";

export interface WriteAuditLogInput {
  userId: number;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: number;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

type DbOrTransaction = Pick<DbClient, "insert">;

/**
 * Records an immutable audit entry for every create, update, soft-delete, or void.
 * Pass the active Drizzle transaction (`tx`) so the audit entry commits atomically
 * with the underlying change.
 */
export async function writeAuditLog(
  dbClient: DbOrTransaction,
  input: WriteAuditLogInput
): Promise<void> {
  await dbClient.insert(auditLogs).values({
    userId: input.userId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    before: input.before ?? null,
    after: input.after ?? null,
  });
}
