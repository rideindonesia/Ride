import { and, eq, isNull, lte, ne } from "drizzle-orm";
import { db, ordersTable } from "@workspace/db";
import { io } from "../socket";
import { recordOrderActivity } from "./orderActivity";
import { logger } from "./logger";
import { sendPushToUsers } from "../routes/push";

export const UNASSIGNED_ORDER_TIMEOUT_MS = 5 * 60 * 1000;
let expiryCheckRunning = false;
const expiryTimers = new Map<number, ReturnType<typeof setTimeout>>();
let expirySchedulerStarted = false;

/**
 * Automatically cancel regular service orders that have remained pending
 * without an assigned mitra for 5 minutes.
 *
 * Merchant orders and dedicated RIDE Travel bookings are deliberately excluded.
 * The conditional UPDATE makes the operation safe if more than one API replica
 * runs the scheduler: only the replica that changes the row emits notifications.
 */
export async function expireUnassignedPendingOrders(now = new Date()): Promise<number> {
  if (expiryCheckRunning) return 0;
  expiryCheckRunning = true;

  try {
    const cutoff = new Date(now.getTime() - UNASSIGNED_ORDER_TIMEOUT_MS);
    const expiredOrders = await db.update(ordersTable)
      .set({
        status: "cancelled",
        canceledBy: "system",
        cancelReason: "Pesanan otomatis dibatalkan karena belum mendapatkan mitra dalam 5 menit.",
        updatedAt: now,
      })
      .where(and(
        eq(ordersTable.status, "pending"),
        ne(ordersTable.serviceType, "travel"),
        isNull(ordersTable.mitraId),
        isNull(ordersTable.merchantId),
        lte(ordersTable.createdAt, cutoff),
      ))
      .returning({
        id: ordersTable.id,
        orderNo: ordersTable.orderNo,
        penggunaId: ordersTable.penggunaId,
        serviceType: ordersTable.serviceType,
      });

    await Promise.all(expiredOrders.map(async (order) => {
      const cancelReason = "Pesanan otomatis dibatalkan karena belum mendapatkan mitra dalam 5 menit.";

      await recordOrderActivity({
        orderId: order.id,
        actorRole: "system",
        action: "order_auto_cancelled_no_mitra",
        fromValue: "pending",
        toValue: "cancelled",
        message: cancelReason,
        metadata: {
          orderNo: order.orderNo,
          timeoutMinutes: 5,
          reason: "no_mitra_found",
        },
      });

      const payload = {
        orderId: order.id,
        canceledBy: "system",
        cancelReason,
      };

      try {
        io?.to(`order:${order.id}`).emit("order:cancelled", payload);
        io?.to(`user:${order.penggunaId}`).emit("order:cancelled", payload);
        io?.to(`service:${order.serviceType}`).emit("order:cancelled", payload);
        io?.to("room:admin").emit("admin:order_update", {
          type: "cancelled",
          orderId: order.id,
          reason: "auto_cancelled_no_mitra",
        });
      } catch (error) {
        logger.error({ err: error, orderId: order.id }, "Gagal mengirim event pembatalan order otomatis");
      }

      await sendPushToUsers([order.penggunaId], {
        title: "Pesanan Otomatis Dibatalkan",
        body: "Belum ada mitra yang menerima pesanan Anda dalam 5 menit. Silakan buat pesanan baru.",
        url: "/",
      }, "pesanan");
    }));

    if (expiredOrders.length > 0) {
      logger.info({
        count: expiredOrders.length,
        orderIds: expiredOrders.map(order => order.id),
        timeoutMinutes: 5,
      }, "Order tanpa mitra otomatis dibatalkan");
    }

    return expiredOrders.length;
  } finally {
    expiryCheckRunning = false;
  }
}

/**
 * Schedule one timeout per newly created order instead of polling PostgreSQL.
 * A timer does not keep Neon compute awake; the database is queried only when
 * this order reaches its five-minute deadline.
 */
export function scheduleUnassignedOrderExpiry(orderId: number, createdAt = new Date()): void {
  if (!Number.isInteger(orderId) || orderId <= 0) return;
  const existing = expiryTimers.get(orderId);
  if (existing) clearTimeout(existing);

  const dueAt = createdAt.getTime() + UNASSIGNED_ORDER_TIMEOUT_MS;
  const timer = setTimeout(() => {
    expiryTimers.delete(orderId);
    void expireUnassignedPendingOrders().catch((error) => {
      logger.error({ err: error, orderId }, "Pembatalan terjadwal order gagal");
    });
  }, Math.max(0, dueAt - Date.now()));

  timer.unref?.();
  expiryTimers.set(orderId, timer);
}

/**
 * Recover pending-order deadlines once at API startup. No recurring database
 * poll is started; new orders schedule their own timeout after insertion.
 */
export function startUnassignedOrderExpiryScheduler(): void {
  if (expirySchedulerStarted) return;
  expirySchedulerStarted = true;

  const restorePendingDeadlines = () => {
    void db.select({
      id: ordersTable.id,
      createdAt: ordersTable.createdAt,
    }).from(ordersTable).where(and(
      eq(ordersTable.status, "pending"),
      ne(ordersTable.serviceType, "travel"),
      isNull(ordersTable.mitraId),
      isNull(ordersTable.merchantId),
    )).then((pendingOrders) => {
      for (const order of pendingOrders) {
        scheduleUnassignedOrderExpiry(order.id, new Date(order.createdAt));
      }
    }).catch((error) => {
      logger.error({ err: error }, "Gagal memulihkan jadwal pembatalan order tertunda");
      // Neon Free may be suspended until its next monthly quota reset. Retry
      // recovery infrequently; never poll the database continuously.
      const retry = setTimeout(restorePendingDeadlines, 60 * 60 * 1000);
      retry.unref?.();
    });
  };

  restorePendingDeadlines();
}
