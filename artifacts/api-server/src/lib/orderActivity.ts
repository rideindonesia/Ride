import { db, orderActivityLogsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export type OrderActivityRole = "pengguna" | "mitra" | "merchant" | "admin" | "system";

type RecordOrderActivityInput = {
  orderId: number;
  actorId?: number | null;
  actorRole: OrderActivityRole;
  action: string;
  fromValue?: string | null;
  toValue?: string | null;
  message: string;
  metadata?: Record<string, unknown>;
};

/**
 * Best-effort append-only order audit trail.
 * Audit failures must never block an order action that has already succeeded.
 */
export async function recordOrderActivity(input: RecordOrderActivityInput): Promise<void> {
  try {
    let actorName: string | null = null;
    if (input.actorId != null) {
      const [actor] = await db
        .select({ name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, input.actorId))
        .limit(1);
      actorName = actor?.name ?? null;
    }

    await db.insert(orderActivityLogsTable).values({
      orderId: input.orderId,
      actorId: input.actorId ?? null,
      actorRole: input.actorRole,
      actorName,
      action: input.action,
      fromValue: input.fromValue ?? null,
      toValue: input.toValue ?? null,
      message: input.message,
      metadata: input.metadata ?? {},
    });
  } catch (error) {
    console.error("[order-activity] Gagal menyimpan riwayat order:", error);
  }
}
