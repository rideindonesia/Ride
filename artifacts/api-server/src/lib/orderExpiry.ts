import { and, eq, isNull, lte, ne } from "drizzle-orm";
import { db, ordersTable } from "@workspace/db";
import { io } from "../socket";
import { recordOrderActivity } from "./orderActivity";
import { logger } from "./logger";
import { sendPushToUsers } from "../routes/push";

export const UNASSIGNED_ORDER_TIMEOUT_MS = 10 * 60 * 1000;
const ORDER_EXPIRY_CHECK_INTERVAL_MS = 15 * 1000;

let expiryCheckRunning = false;
let expirySchedulerStarted = false;

/**
 * Automatically cancel regular service orders that have remained pending
 * without an assigned mitra for 10 minutes.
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
        cancelReason: "Pesanan otomatis dibatalkan karena belum mendapatkan mitra dalam 10 menit.",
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
      const cancelReason = "Pesanan otomatis dibatalkan karena belum mendapatkan mitra dalam 10 menit.";

      await recordOrderActivity({
        orderId: order.id,
        actorRole: "system",
        action: "order_auto_cancelled_no_mitra",
        fromValue: "pending",
        toValue: "cancelled",
        message: cancelReason,
        metadata: {
          orderNo: order.orderNo,
          timeoutMinutes: 10,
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
        body: "Belum ada mitra yang menerima pesanan Anda dalam 10 menit. Silakan buat pesanan baru.",
        url: "/",
      }, "pesanan");
    }));

    if (expiredOrders.length > 0) {
      logger.info({
        count: expiredOrders.length,
        orderIds: expiredOrders.map(order => order.id),
        timeoutMinutes: 10,
      }, "Order tanpa mitra otomatis dibatalkan");
    }

    return expiredOrders.length;
  } finally {
    expiryCheckRunning = false;
  }
}

/** Start one in-process checker; its UPDATE remains safe across multiple replicas. */
export function startUnassignedOrderExpiryScheduler(): void {
  if (expirySchedulerStarted) return;
  expirySchedulerStarted = true;

  const runCheck = () => {
    void expireUnassignedPendingOrders().catch((error) => {
      logger.error({ err: error }, "Pemeriksaan pembatalan otomatis order gagal");
    });
  };

  // Run once on startup so existing overdue orders are cleared immediately.
  runCheck();

  const timer = setInterval(runCheck, ORDER_EXPIRY_CHECK_INTERVAL_MS);
  timer.unref?.();
}
