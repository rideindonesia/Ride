import { Router } from "express";
import { db, usersTable, ordersTable, otpCodesTable, mitraApplicationsTable, mitraLocationsTable, systemSettingsTable, vouchersTable, reportsTable, platformFeePaymentsTable, merchantsTable, menuItemsTable, merchantApplicationsTable, chatMessagesTable, userAddressesTable, voucherUsageTable, notificationsTable, pushSubscriptionsTable, loginHistoryTable, travelBookingsTable, travelListingsTable, orderActivityLogsTable } from "@workspace/db";
import { eq, and, or, desc, asc, sql, count, sum, ilike, gte, lte, inArray } from "drizzle-orm";
import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import { sendPushToUsers } from "./push";
import { io } from "../socket";
import { cloudinary } from "../lib/cloudinary";
import { recordOrderActivity } from "../lib/orderActivity";
import { logger } from "../lib/logger";

const router = Router();

function hashPassword(password: string): string {
  const salt = process.env.SESSION_SECRET;
  if (!salt) throw new Error("SESSION_SECRET tidak ditemukan");
  return crypto.createHash("sha256").update(password + salt).digest("hex");
}

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
const TOKEN_VERSION = process.env.ADMIN_TOKEN_VERSION || "1"; // naikkan untuk invalidate semua token

function generateAdminToken(adminId: number): string {
  const secret = process.env.SESSION_SECRET!;
  const payload = `${adminId}:${Date.now()}:v${TOKEN_VERSION}`;
  const hmac = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return Buffer.from(`${payload}:${hmac}`).toString("base64url");
}

function verifyAdminToken(token: string): number | null {
  try {
    const secret = process.env.SESSION_SECRET!;
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const lastColon = decoded.lastIndexOf(":");
    if (lastColon === -1) return null;
    const hmac = decoded.slice(lastColon + 1);
    const payload = decoded.slice(0, lastColon);
    const parts = payload.split(":");
    if (parts.length < 3) return null;
    const adminId = parts[0];
    const ts = parts[1];
    const ver = parts[2];
    if (ver !== `v${TOKEN_VERSION}`) return null;
    const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    if (hmac.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < hmac.length; i++) diff |= hmac.charCodeAt(i) ^ expected.charCodeAt(i);
    if (diff !== 0) return null;
    if (Date.now() - parseInt(ts) > TOKEN_TTL_MS) return null;
    return parseInt(adminId);
  } catch { return null; }
}

function getAdminId(req: Request): number | null {
  const s = req.session as Record<string, unknown>;
  if (s.adminId) return Number(s.adminId);
  const token = req.headers["x-admin-token"] as string | undefined;
  if (token) return verifyAdminToken(token);
  return null;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!getAdminId(req)) {
    res.status(401).json({ error: "Akses ditolak. Login admin diperlukan." });
    return;
  }
  next();
}

const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

// Delete all account-owned and account-linked data across RIDE services.
// Runs inside the caller's transaction so a constraint failure rolls back the
// entire deletion instead of leaving a partially-cleaned account.
async function purgeAccountData(tx: any, user: { id: number; email: string; phone: string | null }) {
  const { id, email, phone } = user;

  // Legacy orders are shared between the customer and the partner. Removing
  // either account removes the linked order and its entire conversation from
  // both sides, preventing orphaned order/chat history.
  await tx.execute(sql`
    DELETE FROM chat_messages
    WHERE sender_id = ${id}
       OR order_id IN (SELECT id FROM orders WHERE pengguna_id = ${id} OR mitra_id = ${id})
  `);
  await tx.execute(sql`
    DELETE FROM reports
    WHERE user_id = ${id}
       OR order_id IN (SELECT id FROM orders WHERE pengguna_id = ${id} OR mitra_id = ${id})
  `);
  await tx.execute(sql`
    DELETE FROM voucher_usage
    WHERE pengguna_id = ${id}
       OR order_id IN (SELECT id FROM orders WHERE pengguna_id = ${id} OR mitra_id = ${id})
  `);
  await tx.execute(sql`DELETE FROM orders WHERE pengguna_id = ${id} OR mitra_id = ${id}`);

  // Travel/Rental: remove bookings first, then their schedules, vehicles and
  // drivers. Booking child records (tickets, location, issues, messages and
  // status events) are removed by their booking foreign-key cascade or by the
  // generic user-reference cleanup below.
  await tx.execute(sql`
    DELETE FROM travel_bookings WHERE customer_id = ${id} OR provider_id = ${id}
  `);
  await tx.execute(sql`DELETE FROM travel_listings WHERE provider_id = ${id}`);
  await tx.execute(sql`DELETE FROM travel_drivers WHERE provider_id = ${id}`);

  // Ride Makan/merchant data owned by this account, including its menu.
  await tx.execute(sql`
    DELETE FROM menu_items
    WHERE merchant_id IN (SELECT id FROM merchants WHERE owner_user_id = ${id})
  `);
  await tx.execute(sql`DELETE FROM merchants WHERE owner_user_id = ${id}`);

  // Registration, OTP and account-specific records.
  await tx.delete(otpCodesTable).where(phone ? eq(otpCodesTable.phone, phone) : sql`false`);
  await tx.delete(mitraApplicationsTable).where(eq(mitraApplicationsTable.email, email));
  await tx.delete(merchantApplicationsTable).where(eq(merchantApplicationsTable.email, email));
  await tx.delete(platformFeePaymentsTable).where(eq(platformFeePaymentsTable.mitraId, id));
  await tx.delete(mitraLocationsTable).where(eq(mitraLocationsTable.userId, id));
  await tx.delete(userAddressesTable).where(eq(userAddressesTable.penggunaId, id));
  await tx.delete(voucherUsageTable).where(eq(voucherUsageTable.penggunaId, id));
  await tx.delete(reportsTable).where(eq(reportsTable.userId, id));
  await tx.delete(notificationsTable).where(eq(notificationsTable.userId, id));
  await tx.delete(pushSubscriptionsTable).where(eq(pushSubscriptionsTable.userId, id));
  await tx.delete(loginHistoryTable).where(eq(loginHistoryTable.userId, id));

  // Safety net for current and future service tables that have a direct FK to
  // users.id. Mandatory owner rows are deleted; optional actor/approver links
  // are nulled so unrelated records are retained without retaining this user.
  const references = await tx.execute(sql`
    SELECT child_ns.nspname AS schema_name,
           child_table.relname AS table_name,
           child_column.attname AS column_name,
           child_column.attnotnull AS not_null
    FROM pg_constraint fk
    JOIN pg_class child_table ON child_table.oid = fk.conrelid
    JOIN pg_namespace child_ns ON child_ns.oid = child_table.relnamespace
    JOIN pg_attribute child_column
      ON child_column.attrelid = child_table.oid
     AND child_column.attnum = fk.conkey[1]
    JOIN pg_class parent_table ON parent_table.oid = fk.confrelid
    JOIN pg_namespace parent_ns ON parent_ns.oid = parent_table.relnamespace
    JOIN pg_attribute parent_column
      ON parent_column.attrelid = parent_table.oid
     AND parent_column.attnum = fk.confkey[1]
    WHERE fk.contype = 'f'
      AND array_length(fk.conkey, 1) = 1
      AND array_length(fk.confkey, 1) = 1
      AND parent_ns.nspname = 'public'
      AND parent_table.relname = 'users'
      AND parent_column.attname = 'id'
      AND child_ns.nspname = 'public'
      AND child_table.relname <> 'users'
  `);

  for (const reference of references.rows as Array<{ schema_name: string; table_name: string; column_name: string; not_null: boolean }>) {
    const table = sql`${sql.identifier(reference.schema_name)}.${sql.identifier(reference.table_name)}`;
    const column = sql.identifier(reference.column_name);
    if (reference.not_null) {
      await tx.execute(sql`DELETE FROM ${table} WHERE ${column} = ${id}`);
    } else {
      await tx.execute(sql`UPDATE ${table} SET ${column} = NULL WHERE ${column} = ${id}`);
    }
  }

  await tx.delete(usersTable).where(eq(usersTable.id, id));
}


// ── Auth ──────────────────────────────────────────────────────────────────────

// POST /api/admin/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) { res.status(400).json({ error: "Email dan password wajib diisi" }); return; }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!user || !user.isAdmin) { res.status(401).json({ error: "Akun admin tidak ditemukan" }); return; }
  if (user.passwordHash !== hashPassword(password)) { res.status(401).json({ error: "Password salah" }); return; }
  (req.session as Record<string, unknown>).adminId = user.id;
  (req.session as Record<string, unknown>).adminName = user.name;
  req.session.save((err) => {
    if (err) { res.status(500).json({ error: "Gagal menyimpan sesi" }); return; }
    res.json({ ok: true, admin: { id: user.id, name: user.name, email: user.email }, token: generateAdminToken(user.id) });
  });
});

// GET /api/admin/me
router.get("/me", requireAdmin, async (req, res) => {
  const adminId = getAdminId(req)!;
  const [user] = await db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email }).from(usersTable).where(eq(usersTable.id, adminId)).limit(1);
  res.json(user ?? { error: "Not found" });
});

// POST /api/admin/logout
router.post("/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// ── Dashboard ─────────────────────────────────────────────────────────────────

// GET /api/admin/dashboard/stats
router.get("/dashboard/stats", requireAdmin, async (_req, res) => {
  const todayStart = new Date(); todayStart.setHours(0,0,0,0);
  const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 6); weekStart.setHours(0,0,0,0);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);

  const [[ordersToday], [ordersWeek], [ordersMonth], [totalOrders],
         [totalPlatformFee], [weekFee], [monthFee], [pendingMitra], [pendingWarung],
         [pendingFeePayments], [unresolvedTickets], [totalMitra], [totalPengguna],
         [newPenggunaWeek], [activeOrders], [onlineMitra]] = await Promise.all([
    db.select({ c: count() }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, todayStart))),
    db.select({ c: count() }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, weekStart))),
    db.select({ c: count() }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, monthStart))),
    db.select({ c: count() }).from(ordersTable).where(eq(ordersTable.status, "done")),
    db.select({ total: sum(ordersTable.platformFee) }).from(ordersTable).where(eq(ordersTable.status, "done")),
    db.select({ total: sum(ordersTable.platformFee) }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, weekStart))),
    db.select({ total: sum(ordersTable.platformFee) }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, monthStart))),
    db.select({ c: count() }).from(mitraApplicationsTable).where(eq(mitraApplicationsTable.status, "pending")),
    db.select({ c: count() }).from(merchantApplicationsTable).where(eq(merchantApplicationsTable.status, "pending")),
    db.select({ c: count() }).from(platformFeePaymentsTable).where(eq(platformFeePaymentsTable.status, "pending")),
    db.select({ c: count() }).from(reportsTable).where(inArray(reportsTable.status, ["open", "in_progress"])),
    db.select({ c: count() }).from(mitraApplicationsTable).where(eq(mitraApplicationsTable.status, "approved")),
    db.select({ c: count() }).from(usersTable).where(and(eq(usersTable.role, "pengguna"), eq(usersTable.isAdmin, false))),
    db.select({ c: count() }).from(usersTable).where(and(eq(usersTable.role, "pengguna"), gte(usersTable.createdAt, weekStart))),
    db.select({ c: count() }).from(ordersTable).where(inArray(ordersTable.status, ["pending", "accepted"])),
    db.select({ c: count() }).from(mitraLocationsTable).where(eq(mitraLocationsTable.isOnline, true)),
  ]);

  res.json({
    ordersToday: Number(ordersToday.c),
    ordersWeek: Number(ordersWeek.c),
    ordersMonth: Number(ordersMonth.c),
    totalOrders: Number(totalOrders.c),
    totalPlatformFee: Number(totalPlatformFee.total ?? 0),
    weekPlatformFee: Number(weekFee.total ?? 0),
    monthPlatformFee: Number(monthFee.total ?? 0),
    pendingMitra: Number(pendingMitra.c),
    pendingWarung: Number(pendingWarung.c),
    pendingFeePayments: Number(pendingFeePayments.c),
    unresolvedTickets: Number(unresolvedTickets.c),
    totalMitra: Number(totalMitra.c),
    onlineMitra: Number(onlineMitra.c),
    totalPengguna: Number(totalPengguna.c),
    newPenggunaWeek: Number(newPenggunaWeek.c),
    activeOrders: Number(activeOrders.c),
  });
});

// GET /api/admin/dashboard/chart/orders  — 14 hari terakhir
router.get("/dashboard/chart/orders", requireAdmin, async (_req, res) => {
  const days: { date: string; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0,0,0,0);
    const next = new Date(d); next.setDate(d.getDate() + 1);
    const [row] = await db.select({ c: count() }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, d), lte(ordersTable.createdAt, next)));
    days.push({ date: fmtDate(d), count: Number(row.c) });
  }
  res.json(days);
});

// GET /api/admin/dashboard/chart/revenue — 14 hari terakhir
router.get("/dashboard/chart/revenue", requireAdmin, async (_req, res) => {
  const days: { date: string; revenue: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0,0,0,0);
    const next = new Date(d); next.setDate(d.getDate() + 1);
    const [row] = await db.select({ total: sum(ordersTable.platformFee) }).from(ordersTable).where(and(eq(ordersTable.status, "done"), gte(ordersTable.createdAt, d), lte(ordersTable.createdAt, next)));
    days.push({ date: fmtDate(d), revenue: Number(row.total ?? 0) });
  }
  res.json(days);
});

// GET /api/admin/dashboard/chart/by-service
router.get("/dashboard/chart/by-service", requireAdmin, async (_req, res) => {
  const rows = await db.select({ serviceType: ordersTable.serviceType, c: count(), fee: sum(ordersTable.platformFee) })
    .from(ordersTable).where(eq(ordersTable.status, "done"))
    .groupBy(ordersTable.serviceType);
  res.json(rows.map(r => ({ serviceType: r.serviceType, count: Number(r.c), fee: Number(r.fee ?? 0) })));
});

// ── Mitra Management ──────────────────────────────────────────────────────────

// GET /api/admin/mitra?status=&serviceType=&search=&page=&limit=
router.get("/mitra", requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const status = req.query.status as string | undefined;
  const serviceType = req.query.serviceType as string | undefined;
  const search = req.query.search as string | undefined;

  const baseWhere = [];
  if (status && status !== "all") baseWhere.push(eq(mitraApplicationsTable.status, status));
  if (serviceType && serviceType !== "all") {
    const serviceTypes = [...new Set(serviceType.split(",").map(value => value.trim()).filter(Boolean))];
    if (serviceTypes.length === 1) {
      baseWhere.push(eq(mitraApplicationsTable.serviceType, serviceTypes[0]));
    } else if (serviceTypes.length > 1) {
      baseWhere.push(inArray(mitraApplicationsTable.serviceType, serviceTypes as [string, ...string[]]));
    }
  }
  if (search) baseWhere.push(or(ilike(mitraApplicationsTable.name, `%${search}%`), ilike(mitraApplicationsTable.email, `%${search}%`))!);

  const [rows, [totalRow]] = await Promise.all([
    db.select({
      id: mitraApplicationsTable.id,
      name: mitraApplicationsTable.name,
      email: mitraApplicationsTable.email,
      phone: mitraApplicationsTable.phone,
      serviceType: mitraApplicationsTable.serviceType,
      operatingCity: mitraApplicationsTable.operatingCity,
      status: mitraApplicationsTable.status,
      createdAt: mitraApplicationsTable.createdAt,
    }).from(mitraApplicationsTable)
      .where(baseWhere.length > 0 ? and(...baseWhere as [any, ...any[]]) : undefined)
      .orderBy(desc(mitraApplicationsTable.createdAt))
      .limit(limit).offset(offset),
    db.select({ c: count() }).from(mitraApplicationsTable)
      .where(baseWhere.length > 0 ? and(...baseWhere as [any, ...any[]]) : undefined),
  ]);

  // Get order stats, last successful login, online state, and Travel schedule activity.
  const mitraEmails = rows.map(r => r.email);
  let orderCounts: Record<string, number> = {};
  let platformFeeTotals: Record<string, number> = {};
  let avgRatings: Record<string, number | null> = {};
  let lastLoginByEmail: Record<string, Date | null> = {};
  let onlineByEmail: Record<string, { isOnline: boolean; updatedAt: Date } | null> = {};
  let travelSchedulesByEmail: Record<string, { total: number; active: number; lastCreatedAt: Date | null }> = {};
  if (mitraEmails.length > 0) {
    const userRows = await db.select({ id: usersTable.id, email: usersTable.email }).from(usersTable)
      .where(inArray(usersTable.email, mitraEmails));
    const userIdToEmail = Object.fromEntries(userRows.map(u => [u.id, u.email]));
    const userIds = userRows.map(u => u.id);
    if (userIds.length > 0) {
      const [stats, loginRows, locationRows, travelRows] = await Promise.all([
        db.select({
          mitraId: ordersTable.mitraId,
          c: count(),
          totalFee: sum(ordersTable.platformFee),
          avgRating: sql<number>`AVG(${ordersTable.rating})`,
        }).from(ordersTable)
          .where(and(eq(ordersTable.status, "done"), inArray(ordersTable.mitraId, userIds as [number, ...number[]])))
          .groupBy(ordersTable.mitraId),
        db.select({
          userId: loginHistoryTable.userId,
          lastLoginAt: sql<Date | null>`MAX(${loginHistoryTable.createdAt})`,
        }).from(loginHistoryTable)
          .where(and(inArray(loginHistoryTable.userId, userIds as [number, ...number[]]), eq(loginHistoryTable.role, "mitra")))
          .groupBy(loginHistoryTable.userId),
        db.select({
          userId: mitraLocationsTable.userId,
          isOnline: mitraLocationsTable.isOnline,
          updatedAt: mitraLocationsTable.updatedAt,
        }).from(mitraLocationsTable)
          .where(inArray(mitraLocationsTable.userId, userIds as [number, ...number[]]))
          .orderBy(desc(mitraLocationsTable.updatedAt)),
        db.select({
          providerId: travelListingsTable.providerId,
          total: count(),
          active: sql<number>`COUNT(*) FILTER (WHERE ${travelListingsTable.isActive} = true)`,
          lastCreatedAt: sql<Date | null>`MAX(${travelListingsTable.createdAt})`,
        }).from(travelListingsTable)
          .where(and(
            inArray(travelListingsTable.providerId, userIds as [number, ...number[]]),
            inArray(travelListingsTable.category, ["schedule", "charter"]),
          ))
          .groupBy(travelListingsTable.providerId),
      ]);

      for (const s of stats) {
        const email = userIdToEmail[s.mitraId!];
        if (email) {
          orderCounts[email] = Number(s.c);
          platformFeeTotals[email] = Number(s.totalFee ?? 0);
          avgRatings[email] = s.avgRating != null ? Math.round(Number(s.avgRating) * 10) / 10 : null;
        }
      }
      for (const row of loginRows) {
        const email = userIdToEmail[row.userId];
        if (email) lastLoginByEmail[email] = row.lastLoginAt ?? null;
      }
      // Location rows are sorted newest-first; retain the latest status if an older duplicate exists.
      for (const row of locationRows) {
        const email = userIdToEmail[row.userId];
        if (email && onlineByEmail[email] === undefined) {
          onlineByEmail[email] = { isOnline: row.isOnline, updatedAt: row.updatedAt };
        }
      }
      for (const row of travelRows) {
        const email = userIdToEmail[row.providerId];
        if (email) {
          travelSchedulesByEmail[email] = {
            total: Number(row.total ?? 0),
            active: Number(row.active ?? 0),
            lastCreatedAt: row.lastCreatedAt ?? null,
          };
        }
      }
    }
  }

  res.json({
    data: rows.map(r => {
      const online = onlineByEmail[r.email] ?? null;
      const schedules = travelSchedulesByEmail[r.email] ?? { total: 0, active: 0, lastCreatedAt: null };
      return {
        ...r,
        totalOrders: orderCounts[r.email] ?? 0,
        platformFeeTotal: platformFeeTotals[r.email] ?? 0,
        avgRating: avgRatings[r.email] ?? null,
        lastLoginAt: lastLoginByEmail[r.email] ?? null,
        onlineStatusKnown: online !== null,
        isOnline: online?.isOnline ?? false,
        onlineStatusUpdatedAt: online?.updatedAt ?? null,
        travelScheduleCount: schedules.total,
        travelActiveScheduleCount: schedules.active,
        lastTravelScheduleAt: schedules.lastCreatedAt,
      };
    }),
    total: Number(totalRow.c),
    page,
    limit,
  });
});

// GET /api/admin/mitra/:email — detail by email
router.get("/mitra/:email", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(req.params.email);
  const [app] = await db.select().from(mitraApplicationsTable).where(eq(mitraApplicationsTable.email, email)).limit(1);
  if (!app) { res.status(404).json({ error: "Mitra tidak ditemukan" }); return; }
  const [user] = await db.select({ id: usersTable.id, isSuspended: usersTable.isSuspended, lastActiveAt: usersTable.lastActiveAt }).from(usersTable).where(eq(usersTable.email, email)).limit(1);
  let orders: any[] = [];
  let platformFeeTotal = 0;
  let totalOrders = 0;
  let lastLoginAt: Date | null = null;
  let onlineStatusKnown = false;
  let isOnline = false;
  let onlineStatusUpdatedAt: Date | null = null;
  let travelScheduleCount = 0;
  let travelActiveScheduleCount = 0;
  let lastTravelScheduleAt: Date | null = null;
  if (user) {
    const [loginRows, locationRows, travelRows] = await Promise.all([
      db.select({ lastLoginAt: sql<Date | null>`MAX(${loginHistoryTable.createdAt})` })
        .from(loginHistoryTable)
        .where(and(eq(loginHistoryTable.userId, user.id), eq(loginHistoryTable.role, "mitra"))),
      db.select({ isOnline: mitraLocationsTable.isOnline, updatedAt: mitraLocationsTable.updatedAt })
        .from(mitraLocationsTable).where(eq(mitraLocationsTable.userId, user.id))
        .orderBy(desc(mitraLocationsTable.updatedAt)).limit(1),
      db.select({
        total: count(),
        active: sql<number>`COUNT(*) FILTER (WHERE ${travelListingsTable.isActive} = true)`,
        lastCreatedAt: sql<Date | null>`MAX(${travelListingsTable.createdAt})`,
      }).from(travelListingsTable)
        .where(and(eq(travelListingsTable.providerId, user.id), inArray(travelListingsTable.category, ["schedule", "charter"]))),
    ]);
    lastLoginAt = loginRows[0]?.lastLoginAt ?? null;
    onlineStatusKnown = locationRows.length > 0;
    isOnline = locationRows[0]?.isOnline ?? false;
    onlineStatusUpdatedAt = locationRows[0]?.updatedAt ?? null;
    travelScheduleCount = Number(travelRows[0]?.total ?? 0);
    travelActiveScheduleCount = Number(travelRows[0]?.active ?? 0);
    lastTravelScheduleAt = travelRows[0]?.lastCreatedAt ?? null;
    orders = await db.select({ id: ordersTable.id, orderNo: ordersTable.orderNo, serviceType: ordersTable.serviceType, status: ordersTable.status, totalAmount: ordersTable.totalAmount, platformFee: ordersTable.platformFee, createdAt: ordersTable.createdAt })
      .from(ordersTable).where(eq(ordersTable.mitraId, user.id)).orderBy(desc(ordersTable.createdAt)).limit(20);
    const [feeRow] = await db.select({ total: sum(ordersTable.platformFee), cnt: count() }).from(ordersTable).where(and(eq(ordersTable.mitraId, user.id), eq(ordersTable.status, "done")));
    platformFeeTotal = Number(feeRow.total ?? 0);
    totalOrders = Number(feeRow.cnt ?? 0);
  }
  const { passwordHash: _passwordHash, ...safeApplication } = app;
  res.json({
    ...safeApplication,
    userId: user?.id,
    isSuspended: user?.isSuspended ?? false,
    lastActiveAt: user?.lastActiveAt ?? null,
    lastLoginAt,
    onlineStatusKnown,
    isOnline,
    onlineStatusUpdatedAt,
    travelScheduleCount,
    travelActiveScheduleCount,
    lastTravelScheduleAt,
    orders,
    platformFeeTotal,
    totalOrders,
  });
});

// PATCH /api/admin/mitra/:email/status
router.patch("/mitra/:email/status", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(req.params.email);
  const { status } = req.body; // "approved" | "rejected" | "suspended" | "active"
  if (!["approved", "rejected", "pending"].includes(status)) { res.status(400).json({ error: "Status tidak valid" }); return; }

  const [application] = await db.select().from(mitraApplicationsTable)
    .where(eq(mitraApplicationsTable.email, email)).limit(1);
  if (!application) { res.status(404).json({ error: "Lamaran mitra tidak ditemukan" }); return; }

  if (status === "approved") {
    if (application.serviceType === "travel" && !application.certPath) {
      res.status(400).json({ error: "STNK kendaraan wajib tersedia sebelum mitra Travel disetujui." });
      return;
    }
    if (["travel", "rental"].includes(application.serviceType) && !(application.details as any)?.vehiclePhotoPath) {
      res.status(400).json({ error: "Foto kendaraan wajib tersedia sebelum mitra Travel atau Rental disetujui." });
      return;
    }
    if (application.serviceType === "gocar" && !(application.details as any)?.vehiclePhotoPath) {
      res.status(400).json({ error: "Foto mobil tampak depan wajib tersedia sebelum mitra Ride Mobil disetujui." });
      return;
    }
    if (application.serviceType === "ojol" && !(application.details as any)?.vehiclePhotoPath) {
      res.status(400).json({ error: "Foto motor tampak depan wajib tersedia sebelum mitra Ride Ojol disetujui." });
      return;
    }
    // Email unik di tabel users — pastikan tidak bentrok dengan akun non-mitra
    const [existingUser] = await db.select({ id: usersTable.id, role: usersTable.role }).from(usersTable)
      .where(eq(usersTable.email, application.email)).limit(1);
    if (existingUser && existingUser.role !== "mitra") {
      res.status(409).json({ error: "Email sudah dipakai akun non-mitra, tidak bisa disetujui sebagai mitra" });
      return;
    }

    // Atomik: buat akun login mitra (jika belum ada) + ubah status lamaran bersamaan
    try {
      await db.transaction(async (tx) => {
        if (!existingUser) {
          await tx.insert(usersTable).values({
            name: application.name,
            email: application.email,
            phone: application.phone,
            passwordHash: application.passwordHash,
            profilePhotoPath: application.selfieKtpPath ?? null,
            role: "mitra",
          });
        }
        await tx.update(mitraApplicationsTable).set({ status }).where(eq(mitraApplicationsTable.email, email));
      });
    } catch (err) {
      req.log.error({ err, email }, "Gagal membuat akun mitra saat approve");
      res.status(409).json({ error: "Gagal membuat akun mitra — email mungkin sudah dipakai" });
      return;
    }

    // Notifikasi dalam aplikasi (lonceng + push) — pengganti WhatsApp Fonnte.
    const [mitraUser] = await db.select({ id: usersTable.id }).from(usersTable)
      .where(and(eq(usersTable.email, application.email), eq(usersTable.role, "mitra"))).limit(1);
    if (mitraUser) {
      void sendPushToUsers([mitraUser.id], {
        title: "Pendaftaran Mitra Disetujui",
        body: "Selamat! Pendaftaran Mitra RIDE Anda telah disetujui. Anda sekarang dapat mulai menerima pesanan.",
        url: "/dashboard/mitra",
      });
    }
  } else {
    await db.update(mitraApplicationsTable).set({ status }).where(eq(mitraApplicationsTable.email, email));
    // Mitra yang ditolak/pending belum punya akun untuk login, sehingga status
    // pendaftaran ditampilkan ketika mereka mencoba login (lihat auth.ts).
  }

  res.json({ ok: true });
});

// PATCH /api/admin/mitra/:email/suspend
router.patch("/mitra/:email/suspend", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(req.params.email);
  const suspended = req.body?.suspended;

  const [user] = await db.select({ id: usersTable.id, isSuspended: usersTable.isSuspended })
    .from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (!user) { res.status(404).json({ error: "Mitra tidak ditemukan" }); return; }

  const newState = suspended === undefined ? !user.isSuspended : !!suspended;
  await db.update(usersTable).set({ isSuspended: newState }).where(eq(usersTable.id, user.id));

  sendPushToUsers([user.id], newState
    ? { title: "🔒 Akun Disuspend", body: "Akun Anda telah disuspend oleh admin. Hubungi RIDE untuk info lebih lanjut.", url: "/" }
    : { title: "✅ Akun Aktif Kembali", body: "Akun Anda telah diaktifkan kembali oleh admin. Selamat bekerja!", url: "/" }
  );

  res.json({ ok: true, isSuspended: newState });
});

// DELETE /api/admin/mitra/:email — hapus permanen akun mitra.
// Riwayat order pengguna DIPERTAHANKAN (orders.mitraId di-set null), tapi lokasi,
// tagihan platform fee, chat, & aplikasi mitra ikut dihapus. Aksi tidak bisa dibatalkan.
router.delete("/mitra/:email", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(req.params.email);
  const [application] = await db.select().from(mitraApplicationsTable)
    .where(eq(mitraApplicationsTable.email, email)).limit(1);
  if (!application) { res.status(404).json({ error: "Pendaftaran mitra tidak ditemukan" }); return; }

  const [user] = await db.select({
    id: usersTable.id,
    email: usersTable.email,
    phone: usersTable.phone,
    isAdmin: usersTable.isAdmin,
    role: usersTable.role,
  }).from(usersTable).where(eq(usersTable.email, email)).limit(1);

  if (user?.isAdmin) {
    res.status(400).json({ error: "Akun admin tidak dapat dihapus dari menu mitra." });
    return;
  }

  // An existing passenger account may legitimately share this email when a
  // partner application was submitted by mistake. Delete only the application
  // and its uploaded documents; never delete the passenger account or its data.
  if (!user || user.role !== "mitra") {
    const documentUrls = [
      application.ktpPath,
      application.selfieKtpPath,
      application.simPath,
      application.certPath,
      typeof application.details?.vehiclePhotoPath === "string" ? application.details.vehiclePhotoPath : null,
    ].filter((url): url is string => typeof url === "string" && url.startsWith("https://"));

    await db.transaction(async (tx) => {
      await tx.delete(mitraApplicationsTable).where(eq(mitraApplicationsTable.id, application.id));
    });

    // Cloudinary cleanup is best-effort; account data deletion must not touch
    // the separate pengguna account with the same email.
    await Promise.all(documentUrls.map(async (url) => {
      try {
        const publicId = cloudinary.utils.extractPublicId(url);
        if (publicId) await cloudinary.uploader.destroy(publicId, { resource_type: "image", invalidate: true });
      } catch (error) {
        console.error("[admin] Gagal menghapus dokumen pendaftaran mitra dari Cloudinary:", error);
      }
    }));

    res.json({ ok: true, deleted: "mitra_application_only", preservedUserAccount: !!user });
    return;
  }

  await db.transaction(async (tx) => {
    await purgeAccountData(tx, { id: user.id, email: user.email, phone: user.phone });
  });
  res.json({ ok: true, deleted: "mitra_account" });
});

// ── Merchant / Warung Management ──────────────────────────────────────────────

// GET /api/admin/merchant-applications?status=
router.get("/merchant-applications", requireAdmin, async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const where = status && ["pending", "approved", "rejected"].includes(status)
    ? eq(merchantApplicationsTable.status, status as "pending" | "approved" | "rejected")
    : undefined;
  const apps = await db.select().from(merchantApplicationsTable)
    .where(where)
    .orderBy(desc(merchantApplicationsTable.createdAt));
  const safe = apps.map(({ passwordHash, ...rest }) => rest);
  res.json({ applications: safe });
});

// GET /api/admin/merchant-applications/:email
router.get("/merchant-applications/:email", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email));
  const [app] = await db.select().from(merchantApplicationsTable)
    .where(eq(merchantApplicationsTable.email, email)).limit(1);
  if (!app) { res.status(404).json({ error: "Lamaran warung tidak ditemukan" }); return; }
  const [user] = await db.select({ id: usersTable.id, isSuspended: usersTable.isSuspended })
    .from(usersTable).where(eq(usersTable.email, email)).limit(1);
  let merchant = null;
  if (user) {
    [merchant] = await db.select().from(merchantsTable)
      .where(eq(merchantsTable.ownerUserId, user.id)).limit(1);
  }
  const { passwordHash, ...appSafe } = app;
  res.json({ ...appSafe, userId: user?.id, isSuspended: user?.isSuspended ?? false, merchant: merchant ?? null });
});

// PATCH /api/admin/merchant-applications/:email/status
router.patch("/merchant-applications/:email/status", requireAdmin, async (req, res) => {
  const email = decodeURIComponent(String(req.params.email));
  const { status } = req.body; // "approved" | "rejected" | "pending"
  if (!["approved", "rejected", "pending"].includes(status)) { res.status(400).json({ error: "Status tidak valid" }); return; }

  const [application] = await db.select().from(merchantApplicationsTable)
    .where(eq(merchantApplicationsTable.email, email)).limit(1);
  if (!application) { res.status(404).json({ error: "Lamaran warung tidak ditemukan" }); return; }

  if (status === "approved") {
    const [existingUser] = await db.select({ id: usersTable.id, role: usersTable.role }).from(usersTable)
      .where(eq(usersTable.email, application.email)).limit(1);
    if (existingUser && existingUser.role !== "merchant") {
      res.status(409).json({ error: "Email sudah dipakai akun non-warung, tidak bisa disetujui sebagai warung" });
      return;
    }

    // Atomik: buat akun login warung + baris merchants (toko) + ubah status lamaran.
    try {
      await db.transaction(async (tx) => {
        let ownerUserId = existingUser?.id;
        if (!ownerUserId) {
          const [newUser] = await tx.insert(usersTable).values({
            name: application.ownerName,
            email: application.email,
            phone: application.phone,
            passwordHash: application.passwordHash,
            role: "merchant",
          }).returning({ id: usersTable.id });
          ownerUserId = newUser.id;
        }
        const [existingMerchant] = await tx.select({ id: merchantsTable.id }).from(merchantsTable)
          .where(eq(merchantsTable.ownerUserId, ownerUserId)).limit(1);
        if (!existingMerchant) {
          await tx.insert(merchantsTable).values({
            ownerUserId,
            name: application.shopName,
            category: application.category,
            description: application.description,
            address: application.address,
            phone: application.phone,
            lat: application.lat,
            lng: application.lng,
            photoPath: application.shopPhotoPath,
            operatingCity: application.operatingCity,
            status: "approved",
            isOpen: true,
          });
        } else {
          await tx.update(merchantsTable).set({ status: "approved" }).where(eq(merchantsTable.id, existingMerchant.id));
        }
        await tx.update(merchantApplicationsTable).set({ status }).where(eq(merchantApplicationsTable.email, email));
      });
    } catch (err) {
      req.log.error({ err, email }, "Gagal membuat akun warung saat approve");
      res.status(409).json({ error: "Gagal membuat akun warung — email mungkin sudah dipakai" });
      return;
    }

    // Notifikasi dalam aplikasi (lonceng + push) — pengganti WhatsApp Fonnte.
    const [merchantUser] = await db.select({ id: usersTable.id }).from(usersTable)
      .where(and(eq(usersTable.email, application.email), eq(usersTable.role, "merchant"))).limit(1);
    if (merchantUser) {
      void sendPushToUsers([merchantUser.id], {
        title: "Pendaftaran Warung Disetujui",
        body: `Selamat! Warung "${application.shopName}" telah disetujui. Anda sekarang dapat mulai menambahkan menu dan berjualan.`,
        url: "/dashboard/merchant",
      });
    }
  } else {
    await db.update(merchantApplicationsTable).set({ status }).where(eq(merchantApplicationsTable.email, email));
    // Warung yang ditolak/pending belum punya akun untuk login, sehingga status
    // pendaftaran ditampilkan ketika mereka mencoba login (lihat auth.ts).
  }

  res.json({ ok: true });
});

// ── Pengguna Management ───────────────────────────────────────────────────────

// GET /api/admin/pengguna?search=&page=&limit=
router.get("/pengguna", requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const search = req.query.search as string | undefined;

  const whereClause = [eq(usersTable.role, "pengguna"), eq(usersTable.isAdmin, false)];
  if (search) whereClause.push(or(ilike(usersTable.name, `%${search}%`), ilike(usersTable.email, `%${search}%`))! as any);

  const [rows, [totalRow]] = await Promise.all([
    db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email, phone: usersTable.phone, isSuspended: usersTable.isSuspended, createdAt: usersTable.createdAt })
      .from(usersTable).where(and(...whereClause as [any, ...any[]])).orderBy(desc(usersTable.createdAt)).limit(limit).offset(offset),
    db.select({ c: count() }).from(usersTable).where(and(...whereClause as [any, ...any[]])),
  ]);

  // Count both standard service orders and dedicated Travel/Rental bookings.
  const userIds = rows.map(r => r.id);
  let orderCounts: Record<number, number> = {};
  if (userIds.length > 0) {
    const [counts, travelCounts] = await Promise.all([
      db.select({ penggunaId: ordersTable.penggunaId, c: count() })
        .from(ordersTable).where(inArray(ordersTable.penggunaId, userIds as [number, ...number[]])).groupBy(ordersTable.penggunaId),
      db.select({ penggunaId: travelBookingsTable.customerId, c: count() })
        .from(travelBookingsTable).where(inArray(travelBookingsTable.customerId, userIds as [number, ...number[]])).groupBy(travelBookingsTable.customerId),
    ]);
    for (const c of counts) orderCounts[c.penggunaId] = Number(c.c);
    for (const c of travelCounts) orderCounts[c.penggunaId] = (orderCounts[c.penggunaId] ?? 0) + Number(c.c);
  }

  const lastLoginRows = userIds.length > 0
    ? await db.select({
        userId: loginHistoryTable.userId,
        lastLoginAt: sql<Date | null>`MAX(${loginHistoryTable.createdAt})`,
      }).from(loginHistoryTable)
        .where(and(inArray(loginHistoryTable.userId, userIds as [number, ...number[]]), eq(loginHistoryTable.role, "pengguna")))
        .groupBy(loginHistoryTable.userId)
    : [];
  const lastLoginByUserId = Object.fromEntries(lastLoginRows.map(row => [row.userId, row.lastLoginAt ?? null]));

  res.json({
    data: rows.map(r => ({
      ...r,
      totalOrders: orderCounts[r.id] ?? 0,
      lastLoginAt: lastLoginByUserId[r.id] ?? null,
    })),
    total: Number(totalRow.c),
    page,
    limit,
  });
});

// GET /api/admin/pengguna/:id
router.get("/pengguna/:id", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "ID pengguna tidak valid" }); return; }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!user) { res.status(404).json({ error: "Pengguna tidak ditemukan" }); return; }

  const [serviceOrders, travelBookings] = await Promise.all([
    db.select({
      id: ordersTable.id,
      orderNo: ordersTable.orderNo,
      serviceType: ordersTable.serviceType,
      status: ordersTable.status,
      totalAmount: ordersTable.totalAmount,
      createdAt: ordersTable.createdAt,
      mitraName: usersTable.name,
      mitraEmail: usersTable.email,
      mitraPhone: usersTable.phone,
      merchantName: merchantsTable.name,
    })
      .from(ordersTable)
      .leftJoin(usersTable, eq(ordersTable.mitraId, usersTable.id))
      .leftJoin(merchantsTable, eq(ordersTable.merchantId, merchantsTable.id))
      .where(eq(ordersTable.penggunaId, id))
      .orderBy(desc(ordersTable.createdAt))
      .limit(20),
    db.select({
      id: travelBookingsTable.id,
      orderNo: travelBookingsTable.bookingCode,
      serviceType: travelListingsTable.category,
      status: travelBookingsTable.status,
      totalAmount: travelBookingsTable.totalAmount,
      createdAt: travelBookingsTable.createdAt,
      mitraName: usersTable.name,
      mitraEmail: usersTable.email,
      mitraPhone: usersTable.phone,
      merchantName: sql<string | null>`NULL`,
    })
      .from(travelBookingsTable)
      .innerJoin(travelListingsTable, eq(travelBookingsTable.listingId, travelListingsTable.id))
      .leftJoin(usersTable, eq(travelBookingsTable.providerId, usersTable.id))
      .where(eq(travelBookingsTable.customerId, id))
      .orderBy(desc(travelBookingsTable.createdAt))
      .limit(20),
  ]);
  const orders = [...serviceOrders, ...travelBookings]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 20);

  const [loginRow] = await db.select({
    lastLoginAt: sql<Date | null>`MAX(${loginHistoryTable.createdAt})`,
  }).from(loginHistoryTable)
    .where(and(eq(loginHistoryTable.userId, id), eq(loginHistoryTable.role, "pengguna")));

  res.json({ ...user, passwordHash: undefined, lastLoginAt: loginRow?.lastLoginAt ?? null, orders });
});

// PATCH /api/admin/pengguna/:id/suspend
router.patch("/pengguna/:id/suspend", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const suspended = req.body?.suspended;
  if (suspended === undefined) {
    const [user] = await db.select({ isSuspended: usersTable.isSuspended }).from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) { res.status(404).json({ error: "Pengguna tidak ditemukan" }); return; }
    await db.update(usersTable).set({ isSuspended: !user.isSuspended }).where(eq(usersTable.id, id));
    res.json({ ok: true, isSuspended: !user.isSuspended });
    return;
  }
  await db.update(usersTable).set({ isSuspended: !!suspended }).where(eq(usersTable.id, id));
  res.json({ ok: true, isSuspended: !!suspended });
});

// DELETE /api/admin/pengguna/:id — hapus permanen akun pengguna + seluruh datanya.
// PERINGATAN: orders.penggunaId adalah FK notNull, jadi menghapus pengguna WAJIB
// menghapus seluruh riwayat order mereka (tidak bisa disisakan). Aksi tidak bisa dibatalkan.
router.delete("/pengguna/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const [user] = await db.select({ id: usersTable.id, email: usersTable.email, phone: usersTable.phone, isAdmin: usersTable.isAdmin, role: usersTable.role })
    .from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!user) { res.status(404).json({ error: "Pengguna tidak ditemukan" }); return; }
  if (user.isAdmin) { res.status(400).json({ error: "Akun admin tidak dapat dihapus dari sini" }); return; }
  if (user.role !== "pengguna") { res.status(400).json({ error: "Akun ini bukan pengguna. Gunakan menu yang sesuai." }); return; }

  await db.transaction(async (tx) => {
    await purgeAccountData(tx, { id: user.id, email: user.email, phone: user.phone });
  });
  res.json({ ok: true });
});

// ── Orders Monitoring ─────────────────────────────────────────────────────────

// GET /api/admin/orders/live — HARUS sebelum /orders/:id agar tidak ditangkap params
router.get("/orders/live", requireAdmin, async (_req, res) => {
  const rows = await db.select({
    id: ordersTable.id,
    orderNo: ordersTable.orderNo,
    serviceType: ordersTable.serviceType,
    status: ordersTable.status,
    totalAmount: ordersTable.totalAmount,
    createdAt: ordersTable.createdAt,
    updatedAt: ordersTable.updatedAt,
    penggunaId: ordersTable.penggunaId,
    mitraId: ordersTable.mitraId,
    pickupAddress: ordersTable.pickupAddress,
  }).from(ordersTable)
    .where(inArray(ordersTable.status, ["pending", "accepted"] as [string, ...string[]]))
    .orderBy(desc(ordersTable.createdAt))
    .limit(50);

  const penggunaIds = [...new Set(rows.map(r => r.penggunaId).filter(Boolean))];
  const mitraIds = [...new Set(rows.map(r => r.mitraId).filter(Boolean))] as number[];

  const [penggunaList, mitraList] = await Promise.all([
    penggunaIds.length > 0 ? db.select({ id: usersTable.id, name: usersTable.name, phone: usersTable.phone }).from(usersTable).where(inArray(usersTable.id, penggunaIds as number[])) : [],
    mitraIds.length > 0 ? db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, mitraIds)) : [],
  ]);

  const penggunaMap = Object.fromEntries(penggunaList.map(u => [u.id, u]));
  const mitraMap = Object.fromEntries(mitraList.map(u => [u.id, u]));

  res.json(rows.map(r => ({
    ...r,
    pengguna: r.penggunaId ? penggunaMap[r.penggunaId] ?? null : null,
    mitra: r.mitraId ? mitraMap[r.mitraId] ?? null : null,
  })));
});

// GET /api/admin/orders/export — HARUS sebelum /orders/:id agar tidak ditangkap params
router.get("/orders/export", requireAdmin, async (req, res) => {
  const { status = "all", serviceType = "all", from, to } = req.query as Record<string, string>;
  const conditions: any[] = [];
  if (status !== "all") conditions.push(eq(ordersTable.status, status));
  if (serviceType !== "all") conditions.push(eq(ordersTable.serviceType, serviceType));
  if (from) conditions.push(gte(ordersTable.createdAt, new Date(from)));
  if (to) conditions.push(lte(ordersTable.createdAt, new Date(to)));

  const rows = await db
    .select({
      id: ordersTable.id, orderNo: ordersTable.orderNo,
      serviceType: ordersTable.serviceType, status: ordersTable.status,
      totalAmount: ordersTable.totalAmount, platformFee: ordersTable.platformFee,
      isPlatformFeePaid: ordersTable.isPlatformFeePaid,
      pickupAddress: ordersTable.pickupAddress,
      penggunaName: usersTable.name,
      createdAt: ordersTable.createdAt, updatedAt: ordersTable.updatedAt,
    })
    .from(ordersTable)
    .leftJoin(usersTable, eq(ordersTable.penggunaId, usersTable.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(ordersTable.createdAt))
    .limit(5000);

  res.json(rows);
});

// GET /api/admin/orders?status=&serviceType=&search=&page=&limit=
router.get("/orders", requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;
  const status = req.query.status as string | undefined;
  const serviceType = req.query.serviceType as string | undefined;

  const where: any[] = [];
  if (status && status !== "all") where.push(eq(ordersTable.status, status));
  if (serviceType && serviceType !== "all") where.push(eq(ordersTable.serviceType, serviceType));

  const [rows, [totalRow]] = await Promise.all([
    db.select({
      id: ordersTable.id, orderNo: ordersTable.orderNo, serviceType: ordersTable.serviceType,
      status: ordersTable.status, totalAmount: ordersTable.totalAmount, platformFee: ordersTable.platformFee,
      pickupAddress: ordersTable.pickupAddress, createdAt: ordersTable.createdAt, updatedAt: ordersTable.updatedAt,
      trackingPhase: ordersTable.trackingPhase, penggunaConfirmed: ordersTable.penggunaConfirmed,
      paymentConfirmedAt: ordersTable.paymentConfirmedAt, rating: ordersTable.rating,
      penggunaId: ordersTable.penggunaId, mitraId: ordersTable.mitraId,
    }).from(ordersTable).where(where.length > 0 ? and(...where as [any, ...any[]]) : undefined)
      .orderBy(desc(ordersTable.createdAt)).limit(limit).offset(offset),
    db.select({ c: count() }).from(ordersTable).where(where.length > 0 ? and(...where as [any, ...any[]]) : undefined),
  ]);

  // Get pengguna + mitra names
  const userIds = [...new Set([...rows.map(r => r.penggunaId), ...rows.filter(r => r.mitraId).map(r => r.mitraId!)])];
  let userMap: Record<number, { name: string; phone: string | null }> = {};
  if (userIds.length > 0) {
    const users = await db.select({ id: usersTable.id, name: usersTable.name, phone: usersTable.phone }).from(usersTable).where(inArray(usersTable.id, userIds as [number, ...number[]]));
    userMap = Object.fromEntries(users.map(u => [u.id, { name: u.name, phone: u.phone }]));
  }

  res.json({
    data: rows.map(r => ({
      ...r,
      penggunaName: userMap[r.penggunaId]?.name ?? "-",
      penggunaPhone: userMap[r.penggunaId]?.phone ?? null,
      mitraName: r.mitraId ? userMap[r.mitraId]?.name ?? "-" : "-",
      mitraPhone: r.mitraId ? userMap[r.mitraId]?.phone ?? null : null,
    })),
    total: Number(totalRow.c), page, limit,
  });
});

// GET /api/admin/orders/:id
router.get("/orders/:id", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id)).limit(1);
  if (!order) { res.status(404).json({ error: "Order tidak ditemukan" }); return; }

  const activityLog = await db.select({
    id: orderActivityLogsTable.id,
    actorRole: orderActivityLogsTable.actorRole,
    actorName: orderActivityLogsTable.actorName,
    action: orderActivityLogsTable.action,
    fromValue: orderActivityLogsTable.fromValue,
    toValue: orderActivityLogsTable.toValue,
    message: orderActivityLogsTable.message,
    metadata: orderActivityLogsTable.metadata,
    createdAt: orderActivityLogsTable.createdAt,
  }).from(orderActivityLogsTable)
    .where(eq(orderActivityLogsTable.orderId, id))
    .orderBy(asc(orderActivityLogsTable.createdAt), asc(orderActivityLogsTable.id));

  const ids = [order.penggunaId, ...(order.mitraId ? [order.mitraId] : [])];
  const users = await db.select({
    id: usersTable.id, name: usersTable.name, email: usersTable.email,
    phone: usersTable.phone,
  }).from(usersTable).where(inArray(usersTable.id, ids as [number, ...number[]]));
  const userMap = Object.fromEntries(users.map(u => [u.id, u]));

  let mitraApp = null;
  if (order.mitraId) {
    const mitraUser = userMap[order.mitraId];
    if (mitraUser?.email) {
      const [app] = await db.select({
        serviceType: mitraApplicationsTable.serviceType,
        operatingCity: mitraApplicationsTable.operatingCity,
        status: mitraApplicationsTable.status,
      }).from(mitraApplicationsTable).where(eq(mitraApplicationsTable.email, mitraUser.email)).limit(1);
      mitraApp = app ?? null;
    }
  }

  const pengguna = userMap[order.penggunaId] ?? null;
  const mitraUser = order.mitraId ? userMap[order.mitraId] ?? null : null;

  res.json({
    ...order,
    pengguna: pengguna ? { ...pengguna } : null,
    mitra: mitraUser ? { ...mitraUser, serviceType: mitraApp?.serviceType, operatingCity: mitraApp?.operatingCity, mitraStatus: mitraApp?.status } : null,
    activityLog,
  });
});

// PATCH /api/admin/orders/:id/cancel
router.patch("/orders/:id/cancel", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const cancelReason: string | undefined = req.body?.cancelReason;
  const [cancelled] = await db.update(ordersTable)
    .set({
      status: "cancelled",
      canceledBy: "admin",
      cancelReason: cancelReason ?? "Dibatalkan oleh admin",
      updatedAt: new Date(),
    })
    .where(and(eq(ordersTable.id, id), inArray(ordersTable.status, ["pending", "accepted"] as [string, ...string[]])))
    .returning({ id: ordersTable.id, penggunaId: ordersTable.penggunaId, mitraId: ordersTable.mitraId, serviceType: ordersTable.serviceType });

  // Notify both parties in real-time so their apps don't stay stuck on an active order.
  if (cancelled) {
    await recordOrderActivity({
      orderId: cancelled.id,
      actorId: getAdminId(req),
      actorRole: "admin",
      action: "order_cancelled",
      fromValue: "aktif",
      toValue: "cancelled",
      message: "Admin membatalkan pesanan",
      metadata: { cancelReason: cancelReason ?? "Dibatalkan oleh admin" },
    });

    try {
      const payload = { orderId: cancelled.id, canceledBy: "admin", cancelReason };
      io?.to(`order:${cancelled.id}`).emit("order:cancelled", payload);
      io?.to(`user:${cancelled.penggunaId}`).emit("order:cancelled", payload);
      if (cancelled.mitraId) io?.to(`user:${cancelled.mitraId}`).emit("order:cancelled", payload);
      else if (cancelled.serviceType) io?.to(`service:${cancelled.serviceType}`).emit("order:cancelled", payload);
      io?.to("room:admin").emit("admin:order_update", { type: "cancelled", orderId: cancelled.id });
      const targets = [cancelled.penggunaId, ...(cancelled.mitraId ? [cancelled.mitraId] : [])];
      sendPushToUsers(targets, {
        title: "❌ Pesanan Dibatalkan",
        body: cancelReason ? `Alasan: ${cancelReason}` : "Pesanan dibatalkan oleh admin.",
        url: "/",
      }, "pesanan");
    } catch { /* ignore */ }
  }

  res.json({ ok: !!cancelled });
});

// ── Keuangan ──────────────────────────────────────────────────────────────────

// GET /api/admin/keuangan/summary
router.get("/keuangan/summary", requireAdmin, async (_req, res) => {
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0,0,0,0);
  const lastMonthStart = new Date(monthStart); lastMonthStart.setMonth(lastMonthStart.getMonth() - 1);

  // Semua pembayaran (cash/transfer/QRIS) masuk ke mitra dulu.
  // Platform fee harus disetorkan mitra ke RIDE.
  // isPlatformFeePaid = true → sudah disetorkan/lunas
  // isPlatformFeePaid = false → masih terutang (belum dibayar ke RIDE)
  const done = eq(ordersTable.status, "done");
  const unpaid = eq(ordersTable.isPlatformFeePaid, false);
  const paid = eq(ordersTable.isPlatformFeePaid, true);

  const [[allTime], [thisMonth], [lastMonth], [unpaidAll], [unpaidMonth], [paidAll]] = await Promise.all([
    db.select({ total: sum(ordersTable.platformFee), c: count() }).from(ordersTable).where(done),
    db.select({ total: sum(ordersTable.platformFee), c: count() }).from(ordersTable).where(and(done, gte(ordersTable.createdAt, monthStart))),
    db.select({ total: sum(ordersTable.platformFee), c: count() }).from(ordersTable).where(and(done, gte(ordersTable.createdAt, lastMonthStart), lte(ordersTable.createdAt, monthStart))),
    db.select({ total: sum(ordersTable.platformFee), c: count() }).from(ordersTable).where(and(done, unpaid)),
    db.select({ total: sum(ordersTable.platformFee), c: count() }).from(ordersTable).where(and(done, unpaid, gte(ordersTable.createdAt, monthStart))),
    db.select({ total: sum(ordersTable.platformFee), c: count() }).from(ordersTable).where(and(done, paid)),
  ]);
  res.json({
    allTimeTotal: Number(allTime.total ?? 0), allTimeOrders: Number(allTime.c),
    thisMonthTotal: Number(thisMonth.total ?? 0), thisMonthOrders: Number(thisMonth.c),
    lastMonthTotal: Number(lastMonth.total ?? 0), lastMonthOrders: Number(lastMonth.c),
    unpaidTotal: Number(unpaidAll.total ?? 0), unpaidOrders: Number(unpaidAll.c),
    unpaidThisMonth: Number(unpaidMonth.total ?? 0), unpaidThisMonthOrders: Number(unpaidMonth.c),
    paidTotal: Number(paidAll.total ?? 0), paidOrders: Number(paidAll.c),
  });
});

// GET /api/admin/keuangan/fee-per-mitra?page=&limit=
router.get("/keuangan/fee-per-mitra", requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page as string) || 1);
  const limit = Math.min(50, parseInt(req.query.limit as string) || 20);
  const offset = (page - 1) * limit;

  const doneMitra = and(eq(ordersTable.status, "done"), sql`${ordersTable.mitraId} IS NOT NULL`);

  // Total platform fee per mitra
  const rows = await db.select({
    mitraId: ordersTable.mitraId,
    total: sum(ordersTable.platformFee),
    c: count(),
  }).from(ordersTable).where(doneMitra)
    .groupBy(ordersTable.mitraId)
    .orderBy(desc(sum(ordersTable.platformFee)))
    .limit(limit).offset(offset);

  const mitraIds = rows.filter(r => r.mitraId).map(r => r.mitraId!);
  let nameMap: Record<number, { name: string; email: string }> = {};
  if (mitraIds.length > 0) {
    const users = await db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email })
      .from(usersTable).where(inArray(usersTable.id, mitraIds as [number, ...number[]]));
    nameMap = Object.fromEntries(users.map(u => [u.id, { name: u.name, email: u.email }]));
  }

  // Fee belum dibayar ke RIDE (isPlatformFeePaid = false)
  let unpaidMap: Record<number, number> = {};
  let unpaidCountMap: Record<number, number> = {};
  if (mitraIds.length > 0) {
    const unpaidRows = await db.select({
      mitraId: ordersTable.mitraId,
      unpaid: sum(ordersTable.platformFee),
      uc: count(),
    }).from(ordersTable)
      .where(and(
        eq(ordersTable.status, "done"),
        eq(ordersTable.isPlatformFeePaid, false),
        sql`${ordersTable.mitraId} IS NOT NULL`,
        inArray(ordersTable.mitraId, mitraIds as [number, ...number[]]),
      ))
      .groupBy(ordersTable.mitraId);
    for (const r of unpaidRows) {
      if (r.mitraId) {
        unpaidMap[r.mitraId] = Number(r.unpaid ?? 0);
        unpaidCountMap[r.mitraId] = Number(r.uc);
      }
    }
  }

  res.json(rows.map(r => ({
    mitraId: r.mitraId,
    mitraName: r.mitraId ? (nameMap[r.mitraId]?.name ?? "-") : "-",
    mitraEmail: r.mitraId ? (nameMap[r.mitraId]?.email ?? "-") : "-",
    totalFee: Number(r.total ?? 0),
    totalOrders: Number(r.c),
    unpaidFee: r.mitraId ? (unpaidMap[r.mitraId] ?? 0) : 0,
    unpaidOrders: r.mitraId ? (unpaidCountMap[r.mitraId] ?? 0) : 0,
  })));
});

// PATCH /api/admin/keuangan/mark-paid/:mitraId — tandai semua fee mitra sebagai lunas
router.patch("/keuangan/mark-paid/:mitraId", requireAdmin, async (req, res) => {
  const mitraId = parseInt(req.params.mitraId);
  const now = new Date();
  const result = await db.update(ordersTable)
    .set({ isPlatformFeePaid: true, platformFeePaidAt: now, updatedAt: now })
    .where(and(
      eq(ordersTable.status, "done"),
      eq(ordersTable.isPlatformFeePaid, false),
      eq(ordersTable.mitraId, mitraId),
    ));
  res.json({ ok: true, paidAt: now });
});

// GET /api/admin/keuangan/fee-payments — daftar kiriman bukti pembayaran mitra
router.get("/keuangan/fee-payments", requireAdmin, async (req, res) => {
  const { status = "all" } = req.query as { status: string };
  const conds: any[] = [];
  if (status !== "all") conds.push(eq(platformFeePaymentsTable.status, status));

  const payments = await db.select({
    id: platformFeePaymentsTable.id,
    mitraId: platformFeePaymentsTable.mitraId,
    amountClaimed: platformFeePaymentsTable.amountClaimed,
    amountVerified: platformFeePaymentsTable.amountVerified,
    proofPhotoPath: platformFeePaymentsTable.proofPhotoPath,
    status: platformFeePaymentsTable.status,
    notes: platformFeePaymentsTable.notes,
    createdAt: platformFeePaymentsTable.createdAt,
    verifiedAt: platformFeePaymentsTable.verifiedAt,
    mitraName: usersTable.name,
    mitraEmail: usersTable.email,
  }).from(platformFeePaymentsTable)
    .innerJoin(usersTable, eq(usersTable.id, platformFeePaymentsTable.mitraId))
    .where(conds.length > 0 ? and(...conds) : undefined)
    .orderBy(desc(platformFeePaymentsTable.createdAt))
    .limit(100);

  res.json(payments);
});

// PATCH /api/admin/keuangan/fee-payments/:id/verify — verifikasi bukti pembayaran
router.patch("/keuangan/fee-payments/:id/verify", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const adminId = getAdminId(req);
  const { amountVerified, notes } = req.body;
  const amt = parseInt(amountVerified);
  if (isNaN(amt) || amt <= 0) {
    res.status(400).json({ error: "Jumlah verifikasi harus lebih dari 0" }); return;
  }
  const [existing] = await db.select().from(platformFeePaymentsTable).where(eq(platformFeePaymentsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Pembayaran fee tidak ditemukan" }); return; }
  const isTravelFee = String(existing.notes ?? "").startsWith("RIDE_TRAVEL|");
  const preservedNotes = isTravelFee
    ? `${existing.notes}|admin_note=${String(notes ?? "").replace(/\|/g, " ")}`
    : (notes ?? null);
  await db.update(platformFeePaymentsTable)
    .set({ status: "verified", amountVerified: amt, notes: preservedNotes, verifiedAt: new Date(), verifiedById: adminId ?? undefined })
    .where(eq(platformFeePaymentsTable.id, id));

  const [payment] = await db.select().from(platformFeePaymentsTable).where(eq(platformFeePaymentsTable.id, id));
  if (payment && isTravelFee) {
    const [[feeRow], [paidRow]] = await Promise.all([
      db.execute(sql`SELECT COALESCE(SUM(fee),0)::int AS total FROM (
        SELECT CASE WHEN l.category='schedule' THEN ROUND(l.price*0.05)::int*b.quantity
                    ELSE ROUND(b.total_amount*0.05)::int END AS fee
        FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id
        WHERE b.provider_id=${payment.mitraId} AND b.status IN ('accepted','completed')
      ) travel_fees`),
      db.execute(sql`SELECT COALESCE(SUM(amount_verified),0)::int AS total
        FROM platform_fee_payments WHERE mitra_id=${payment.mitraId}
        AND status='verified' AND notes LIKE 'RIDE_TRAVEL|%'`),
    ]);
    const pending = Math.max(0, Number(feeRow?.total ?? 0) - Number(paidRow?.total ?? 0));
    sendPushToUsers([payment.mitraId], {
      title: "✅ Pembayaran Platform Fee Travel Diverifikasi",
      body: pending === 0
        ? "Pembayaran platform fee Travel Anda telah lunas."
        : `Pembayaran fee Travel diterima. Sisa tagihan: Rp ${pending.toLocaleString("id-ID")}.`,
      url: "/mitra/travel",
    });
  } else if (payment) {
    const [[allFeeRow], verifiedRows] = await Promise.all([
      db.select({ fee: sum(ordersTable.platformFee) }).from(ordersTable)
        .where(and(eq(ordersTable.mitraId, payment.mitraId), eq(ordersTable.status, "done"))),
      db.select({ total: sum(platformFeePaymentsTable.amountVerified) }).from(platformFeePaymentsTable)
        .where(and(eq(platformFeePaymentsTable.mitraId, payment.mitraId), eq(platformFeePaymentsTable.status, "verified"), sql`${platformFeePaymentsTable.notes} NOT LIKE 'RIDE_TRAVEL|%'`)),
    ]);
    const pending = Math.max(0, Number(allFeeRow?.fee ?? 0) - Number(verifiedRows[0]?.total ?? 0));
    if (pending === 0) {
      await db.update(usersTable).set({ isSuspended: false }).where(eq(usersTable.id, payment.mitraId));
      sendPushToUsers([payment.mitraId], {
        title: "✅ Pembayaran Fee Diterima",
        body: "Pembayaran platform fee Anda telah diverifikasi. Akun aktif kembali.",
        url: "/",
      });
    } else {
      sendPushToUsers([payment.mitraId], {
        title: "✅ Bukti Pembayaran Diterima",
        body: `Pembayaran fee Anda telah diverifikasi. Sisa tagihan: Rp ${pending.toLocaleString("id-ID")}.`,
        url: "/",
      });
    }
  }

  res.json({ ok: true });
});

// PATCH /api/admin/keuangan/fee-payments/:id/reject — tolak bukti pembayaran
router.patch("/keuangan/fee-payments/:id/reject", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const { notes } = req.body;
  const [existing] = await db.select().from(platformFeePaymentsTable).where(eq(platformFeePaymentsTable.id, id));
  const isTravelFee = String(existing?.notes ?? "").startsWith("RIDE_TRAVEL|");
  const preservedNotes = isTravelFee
    ? `${existing?.notes}|admin_reject_note=${String(notes ?? "").replace(/\|/g, " ")}`
    : (notes ?? null);
  const [updated] = await db.update(platformFeePaymentsTable)
    .set({ status: "rejected", notes: preservedNotes })
    .where(eq(platformFeePaymentsTable.id, id))
    .returning({ mitraId: platformFeePaymentsTable.mitraId });
  if (updated?.mitraId) {
    sendPushToUsers([updated.mitraId], {
      title: "❌ Bukti Pembayaran Ditolak",
      body: notes ? `Alasan: ${notes}` : "Bukti pembayaran fee Anda ditolak admin. Silakan kirim ulang.",
      url: isTravelFee ? "/mitra/travel" : "/",
    });
  }
  res.json({ ok: true });
});

// ── Tiket / Laporan Pengguna ───────────────────────────────────────────────────

// GET /api/admin/reports — semua laporan dari pengguna
router.get("/reports", requireAdmin, async (req, res) => {
  const { status = "all", page = "1", limit = "20" } = req.query as Record<string, string>;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const conditions: any[] = [];
  if (status !== "all") conditions.push(eq(reportsTable.status, status));

  const [rows, [{ total }]] = await Promise.all([
    db.select({
      id: reportsTable.id,
      title: reportsTable.title,
      type: reportsTable.type,
      message: reportsTable.message,
      status: reportsTable.status,
      createdAt: reportsTable.createdAt,
      userId: reportsTable.userId,
      orderId: reportsTable.orderId,
      orderNo: reportsTable.orderNo,
      adminNote: reportsTable.adminNote,
      userName: usersTable.name,
      userEmail: usersTable.email,
      userPhone: usersTable.phone,
    }).from(reportsTable)
      .innerJoin(usersTable, eq(usersTable.id, reportsTable.userId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(reportsTable.createdAt))
      .limit(parseInt(limit))
      .offset(offset),
    db.select({ total: count() }).from(reportsTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined),
  ]);

  res.json({ rows, total, page: parseInt(page), limit: parseInt(limit) });
});

// PATCH /api/admin/reports/:id/status — update status & catatan admin tiket
router.patch("/reports/:id/status", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const { status, adminNote } = req.body as { status: string; adminNote?: string };
  if (!["open", "in_progress", "resolved"].includes(status)) {
    res.status(400).json({ error: "Status tidak valid" }); return;
  }
  const updateData: any = { status };
  if (adminNote !== undefined) updateData.adminNote = adminNote.trim() || null;
  await db.update(reportsTable).set(updateData).where(eq(reportsTable.id, id));
  res.json({ ok: true });
});

// ── Vouchers ──────────────────────────────────────────────────────────────────

// GET /api/admin/vouchers
router.get("/vouchers", requireAdmin, async (_req, res) => {
  const rows = await db.select().from(vouchersTable).orderBy(desc(vouchersTable.createdAt));
  res.json(rows);
});

// POST /api/admin/vouchers
router.post("/vouchers", requireAdmin, async (req, res) => {
  const { code, discountType, discountValue, minOrder, maxDiscount, usageLimit, expiresAt, description } = req.body;
  if (!code || !discountType || !discountValue) { res.status(400).json({ error: "Data tidak lengkap" }); return; }
  const [v] = await db.insert(vouchersTable).values({
    code: code.toUpperCase().trim(),
    discountType,
    discountValue: Number(discountValue),
    minOrder: Number(minOrder) || 0,
    maxDiscount: maxDiscount ? Number(maxDiscount) : null,
    usageLimit: usageLimit ? Number(usageLimit) : null,
    expiresAt: expiresAt ? new Date(expiresAt) : null,
    description,
  }).returning();
  res.json(v);
});

// PATCH /api/admin/vouchers/:id
router.patch("/vouchers/:id", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const { code, discountType, discountValue, minOrder, maxDiscount, usageLimit, expiresAt, description, isActive } = req.body;
  const updates: any = {};
  if (code !== undefined) updates.code = code.toUpperCase().trim();
  if (discountType !== undefined) updates.discountType = discountType;
  if (discountValue !== undefined) updates.discountValue = Number(discountValue);
  if (minOrder !== undefined) updates.minOrder = Number(minOrder);
  if (maxDiscount !== undefined) updates.maxDiscount = maxDiscount ? Number(maxDiscount) : null;
  if (usageLimit !== undefined) updates.usageLimit = usageLimit ? Number(usageLimit) : null;
  if (expiresAt !== undefined) updates.expiresAt = expiresAt ? new Date(expiresAt) : null;
  if (description !== undefined) updates.description = description;
  if (isActive !== undefined) updates.isActive = !!isActive;
  await db.update(vouchersTable).set(updates).where(eq(vouchersTable.id, id));
  res.json({ ok: true });
});

// DELETE /api/admin/vouchers/:id
router.delete("/vouchers/:id", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  await db.delete(vouchersTable).where(eq(vouchersTable.id, id));
  res.json({ ok: true });
});

// ── Laporan & Analitik ────────────────────────────────────────────────────────

// GET /api/admin/laporan/by-service
router.get("/laporan/by-service", requireAdmin, async (_req, res) => {
  const rows = await db.select({ serviceType: ordersTable.serviceType, c: count(), fee: sum(ordersTable.platformFee), avg: sql<number>`AVG(${ordersTable.totalAmount})` })
    .from(ordersTable).where(eq(ordersTable.status, "done")).groupBy(ordersTable.serviceType).orderBy(desc(count()));
  res.json(rows.map(r => ({ serviceType: r.serviceType, count: Number(r.c), fee: Number(r.fee ?? 0), avgTotal: Math.round(Number(r.avg ?? 0)) })));
});

// GET /api/admin/laporan/by-city
router.get("/laporan/by-city", requireAdmin, async (_req, res) => {
  const rows = await db.select({ city: mitraApplicationsTable.operatingCity, c: count(), fee: sum(ordersTable.platformFee) })
    .from(ordersTable)
    .innerJoin(usersTable, eq(ordersTable.mitraId, usersTable.id))
    .innerJoin(mitraApplicationsTable, eq(usersTable.email, mitraApplicationsTable.email))
    .where(eq(ordersTable.status, "done"))
    .groupBy(mitraApplicationsTable.operatingCity).orderBy(desc(count()));
  res.json(rows.map(r => ({ city: r.city, count: Number(r.c), fee: Number(r.fee ?? 0) })));
});

// GET /api/admin/laporan/top-mitra
router.get("/laporan/top-mitra", requireAdmin, async (_req, res) => {
  const rows = await db.select({ mitraId: ordersTable.mitraId, c: count(), fee: sum(ordersTable.platformFee), avgRating: sql<number>`AVG(${ordersTable.rating})` })
    .from(ordersTable).where(and(eq(ordersTable.status, "done"), sql`${ordersTable.mitraId} IS NOT NULL`))
    .groupBy(ordersTable.mitraId).orderBy(desc(count())).limit(10);

  const mitraIds = rows.filter(r => r.mitraId).map(r => r.mitraId!);
  let nameMap: Record<number, string> = {};
  if (mitraIds.length > 0) {
    const users = await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, mitraIds as [number, ...number[]]));
    nameMap = Object.fromEntries(users.map(u => [u.id, u.name]));
  }
  res.json(rows.map(r => ({ mitraId: r.mitraId, mitraName: r.mitraId ? (nameMap[r.mitraId] ?? "-") : "-", totalOrders: Number(r.c), totalFee: Number(r.fee ?? 0), avgRating: r.avgRating ? Number(r.avgRating.toFixed(1)) : null })));
});

// ── System Settings ───────────────────────────────────────────────────────────

// GET /api/admin/settings
router.get("/settings", requireAdmin, async (_req, res) => {
  const rows = await db.select().from(systemSettingsTable).orderBy(asc(systemSettingsTable.key));
  res.json(Object.fromEntries(rows.map(r => [r.key, { value: r.value, label: r.label }])));
});

// PATCH /api/admin/settings
router.patch("/settings", requireAdmin, async (req, res) => {
  const updates = req.body as Record<string, string>;
  for (const [key, value] of Object.entries(updates)) {
    await db.insert(systemSettingsTable)
      .values({ key, value: String(value), label: key, updatedAt: new Date() })
      .onConflictDoUpdate({ target: systemSettingsTable.key, set: { value: String(value), updatedAt: new Date() } });
  }
  res.json({ ok: true });
});

// ── Admin Accounts ────────────────────────────────────────────────────────────

// POST /api/admin/accounts — buat admin baru
router.post("/accounts", requireAdmin, async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) { res.status(400).json({ error: "Data tidak lengkap" }); return; }
  const existing = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, email)).limit(1);
  if (existing.length > 0) { res.status(409).json({ error: "Email sudah terdaftar" }); return; }
  const [user] = await db.insert(usersTable).values({ name, email, passwordHash: hashPassword(password), role: "pengguna", isAdmin: true }).returning({ id: usersTable.id, name: usersTable.name, email: usersTable.email });
  res.json(user);
});

// GET /api/admin/accounts — list admin
router.get("/accounts", requireAdmin, async (_req, res) => {
  const rows = await db.select({ id: usersTable.id, name: usersTable.name, email: usersTable.email, createdAt: usersTable.createdAt }).from(usersTable).where(eq(usersTable.isAdmin, true)).orderBy(desc(usersTable.createdAt));
  res.json(rows);
});

// PATCH /api/admin/accounts/:id/password
router.patch("/accounts/:id/password", requireAdmin, async (req, res) => {
  const id = parseInt(req.params.id);
  const { password } = req.body;
  if (!password || password.length < 6) { res.status(400).json({ error: "Password minimal 6 karakter" }); return; }
  await db.update(usersTable).set({ passwordHash: hashPassword(password) }).where(and(eq(usersTable.id, id), eq(usersTable.isAdmin, true)));
  res.json({ ok: true });
});


// POST /api/admin/broadcast — kirim push notification ke semua user/mitra/pengguna
router.post("/broadcast", requireAdmin, async (req, res) => {
  const { title, body, target = "all" } = req.body;
  if (!title || !body) { res.status(400).json({ error: "title dan body wajib diisi" }); return; }

  const roleCondition = target === "mitra" ? eq(usersTable.role, "mitra")
    : target === "merchant" ? eq(usersTable.role, "merchant")
    : target === "pengguna" ? eq(usersTable.role, "pengguna") : null;
  const whereClause = roleCondition
    ? and(eq(usersTable.isSuspended, false), roleCondition)
    : eq(usersTable.isSuspended, false);

  const allUsers = await db.select({ id: usersTable.id }).from(usersTable).where(whereClause);
  const userIds = allUsers.map(u => u.id);
  if (userIds.length === 0) { res.json({ sent: 0 }); return; }

  await sendPushToUsers(userIds, { title, body, url: "/" }, "promo");
  res.json({ sent: userIds.length });
});

// ─────────────────── Merchants & Menu (GoFood/GoShop) ───────────────────
// GET /api/admin/merchants — semua merchant
router.get("/merchants", requireAdmin, async (_req, res) => {
  const merchants = await db.select().from(merchantsTable).orderBy(desc(merchantsTable.createdAt));
  res.json({ merchants });
});

// POST /api/admin/merchants — buat merchant
router.post("/merchants", requireAdmin, async (req, res) => {
  const { name, category, description, address, lat, lng, photoPath, isOpen, ownerUserId } = req.body;
  if (!name) { res.status(400).json({ error: "Nama merchant wajib diisi" }); return; }
  const [merchant] = await db.insert(merchantsTable).values({
    name,
    category: category ?? "food",
    description: description ?? null,
    address: address ?? null,
    lat: lat != null && lat !== "" ? Number(lat) : null,
    lng: lng != null && lng !== "" ? Number(lng) : null,
    photoPath: photoPath ?? null,
    isOpen: isOpen !== false,
    ownerUserId: ownerUserId != null && ownerUserId !== "" ? Number(ownerUserId) : null,
  }).returning();
  res.json({ merchant });
});

// PATCH /api/admin/merchants/:id — ubah merchant
router.patch("/merchants/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const { name, category, description, address, lat, lng, photoPath, isOpen } = req.body;
  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name;
  if (category !== undefined) patch.category = category;
  if (description !== undefined) patch.description = description;
  if (address !== undefined) patch.address = address;
  if (lat !== undefined) patch.lat = lat != null && lat !== "" ? Number(lat) : null;
  if (lng !== undefined) patch.lng = lng != null && lng !== "" ? Number(lng) : null;
  if (photoPath !== undefined) patch.photoPath = photoPath;
  if (isOpen !== undefined) patch.isOpen = !!isOpen;
  if (Object.keys(patch).length === 0) { res.status(400).json({ error: "Tidak ada perubahan" }); return; }
  const [merchant] = await db.update(merchantsTable).set(patch).where(eq(merchantsTable.id, id)).returning();
  if (!merchant) { res.status(404).json({ error: "Merchant tidak ditemukan" }); return; }
  res.json({ merchant });
});

// DELETE /api/admin/merchants/:id — hapus merchant + menunya
router.delete("/merchants/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(menuItemsTable).where(eq(menuItemsTable.merchantId, id));
  await db.delete(merchantsTable).where(eq(merchantsTable.id, id));
  res.json({ ok: true });
});

// GET /api/admin/merchants/:id/menu — daftar menu merchant
router.get("/merchants/:id/menu", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const menu = await db.select().from(menuItemsTable).where(eq(menuItemsTable.merchantId, id)).orderBy(asc(menuItemsTable.name));
  res.json({ menu });
});

// POST /api/admin/merchants/:id/menu — tambah menu
router.post("/merchants/:id/menu", requireAdmin, async (req, res) => {
  const merchantId = parseInt(String(req.params.id));
  const { name, description, price, photoPath, category, isAvailable } = req.body;
  if (!name) { res.status(400).json({ error: "Nama menu wajib diisi" }); return; }
  const [menuItem] = await db.insert(menuItemsTable).values({
    merchantId,
    name,
    description: description ?? null,
    price: price != null ? Math.max(0, parseInt(String(price)) || 0) : 0,
    photoPath: photoPath ?? null,
    category: category ?? null,
    isAvailable: isAvailable !== false,
  }).returning();
  res.json({ menuItem });
});

// PATCH /api/admin/menu-items/:id — ubah menu
router.patch("/menu-items/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  const { name, description, price, photoPath, category, isAvailable } = req.body;
  const patch: Record<string, unknown> = {};
  if (name !== undefined) patch.name = name;
  if (description !== undefined) patch.description = description;
  if (price !== undefined) patch.price = Math.max(0, parseInt(String(price)) || 0);
  if (photoPath !== undefined) patch.photoPath = photoPath;
  if (category !== undefined) patch.category = category;
  if (isAvailable !== undefined) patch.isAvailable = !!isAvailable;
  if (Object.keys(patch).length === 0) { res.status(400).json({ error: "Tidak ada perubahan" }); return; }
  const [menuItem] = await db.update(menuItemsTable).set(patch).where(eq(menuItemsTable.id, id)).returning();
  if (!menuItem) { res.status(404).json({ error: "Menu tidak ditemukan" }); return; }
  res.json({ menuItem });
});

// DELETE /api/admin/menu-items/:id — hapus menu
router.delete("/menu-items/:id", requireAdmin, async (req, res) => {
  const id = parseInt(String(req.params.id));
  await db.delete(menuItemsTable).where(eq(menuItemsTable.id, id));
  res.json({ ok: true });
});


/* ── WhatsApp Business Cloud API inbox ─────────────────────────────────────── */
router.get("/whatsapp/status", requireAdmin, async (_req, res) => {
  const config = {
    webhookVerifyToken: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
    appSecret: Boolean(process.env.WHATSAPP_APP_SECRET),
    accessToken: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    phoneNumberId: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),
    graphApiVersion: Boolean(process.env.WHATSAPP_GRAPH_API_VERSION),
  };
  res.json({
    configured: Object.values(config).every(Boolean),
    config,
    coexistence: "pending_meta_embedded_signup",
    note: "Nomor belum aktif sampai proses Coexistence di Meta Embedded Signup selesai.",
  });
});

router.get("/whatsapp/chats", requireAdmin, async (_req, res) => {
  const result = await db.execute(sql`
    SELECT c.wa_id AS "waId", c.display_name AS "displayName",
      c.last_message_at AS "lastMessageAt", latest.body AS "lastMessage",
      latest.message_type AS "lastMessageType", latest.direction AS "lastDirection",
      latest.status AS "lastStatus", COALESCE(unread.total, 0)::int AS "unreadCount"
    FROM whatsapp_contacts c
    LEFT JOIN LATERAL (
      SELECT body, message_type, direction, status FROM whatsapp_messages
      WHERE wa_id = c.wa_id ORDER BY message_timestamp DESC, id DESC LIMIT 1
    ) latest ON true
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS total FROM whatsapp_messages
      WHERE wa_id = c.wa_id AND direction = 'inbound' AND read_at IS NULL
    ) unread ON true
    ORDER BY c.last_message_at DESC NULLS LAST, c.updated_at DESC LIMIT 200
  `);
  res.json({ chats: result.rows });
});

router.get("/whatsapp/chats/:waId/messages", requireAdmin, async (req, res) => {
  const waId = String(req.params.waId ?? "").replace(/\D/g, "");
  if (waId.length < 8 || waId.length > 16) {
    res.status(400).json({ error: "Nomor WhatsApp tidak valid" });
    return;
  }
  await db.execute(sql`
    UPDATE whatsapp_messages SET read_at = COALESCE(read_at, now())
    WHERE wa_id = ${waId} AND direction = 'inbound' AND read_at IS NULL
  `);
  const result = await db.execute(sql`
    SELECT id, wa_message_id AS "waMessageId", direction,
      message_type AS "messageType", body, media_id AS "mediaId",
      message_timestamp AS "timestamp", status,
      context_message_id AS "contextMessageId", read_at AS "readAt"
    FROM whatsapp_messages WHERE wa_id = ${waId}
    ORDER BY message_timestamp DESC, id DESC LIMIT 100
  `);
  res.json({ messages: [...result.rows].reverse() });
});

router.post("/whatsapp/send", requireAdmin, async (req, res) => {
  const to = String(req.body?.to ?? "").replace(/\D/g, "");
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (to.length < 8 || to.length > 16 || !text || text.length > 4096) {
    res.status(400).json({ error: "Nomor tujuan atau isi pesan tidak valid (maksimal 4096 karakter)." });
    return;
  }
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!accessToken || !phoneNumberId || !apiVersion) {
    res.status(503).json({ error: "WhatsApp Cloud API belum dikonfigurasi di server RIDE." });
    return;
  }
  const lastInbound = await db.execute(sql`
    SELECT MAX(message_timestamp) AS "lastInboundAt"
    FROM whatsapp_messages WHERE wa_id = ${to} AND direction = 'inbound'
  `);
  const lastInboundAt = (lastInbound.rows[0] as any)?.lastInboundAt
    ? new Date((lastInbound.rows[0] as any).lastInboundAt) : null;
  if (!lastInboundAt || Date.now() - lastInboundAt.getTime() > 24 * 60 * 60 * 1000) {
    res.status(409).json({
      error: "Jendela layanan 24 jam belum terbuka atau sudah berakhir. Untuk memulai percakapan, gunakan template pesan yang telah disetujui Meta.",
      code: "WHATSAPP_TEMPLATE_REQUIRED",
    });
    return;
  }
  try {
    const response = await fetch("https://graph.facebook.com/" + apiVersion + "/" + phoneNumberId + "/messages", {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", recipient_type: "individual", to, type: "text",
        text: { preview_url: false, body: text },
      }),
    });
    const data = await response.json().catch(() => ({})) as any;
    if (!response.ok) {
      logger.error({ status: response.status, errorCode: data?.error?.code }, "WhatsApp Cloud API send failed");
      res.status(502).json({ error: data?.error?.message ?? "Meta menolak pengiriman pesan." });
      return;
    }
    const messageId = String(data?.messages?.[0]?.id ?? "");
    if (messageId) {
      await db.execute(sql`
        INSERT INTO whatsapp_contacts (wa_id, updated_at) VALUES (${to}, now())
        ON CONFLICT (wa_id) DO UPDATE SET updated_at = now()
      `);
      await db.execute(sql`
        INSERT INTO whatsapp_messages
          (wa_message_id, wa_id, direction, message_type, body, message_timestamp, status, metadata)
        VALUES
          (${messageId}, ${to}, 'outbound', 'text', ${text}, now(), 'sent', ${JSON.stringify({ source: "ride_admin" })}::jsonb)
        ON CONFLICT (wa_message_id) DO NOTHING
      `);
    }
    res.json({ ok: true, messageId });
  } catch (error) {
    logger.error({ err: error }, "WhatsApp Cloud API request error");
    res.status(502).json({ error: "Tidak dapat menghubungi WhatsApp Cloud API." });
  }
});

export default router;
