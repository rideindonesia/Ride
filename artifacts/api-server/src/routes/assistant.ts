import { Router, type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import { and, count, eq, gte, sql } from "drizzle-orm";
import {
  db,
  usersTable,
  ordersTable,
  mitraApplicationsTable,
  mitraLocationsTable,
  travelListingsTable,
  travelBookingsTable,
  travelDriversTable,
} from "@workspace/db";

const router = Router();
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 60;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

type RpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };

function constantTimeTokenMatch(candidate: string): boolean {
  const configuredHash = process.env.RIDE_ASSISTANT_API_KEY_SHA256;
  if (!configuredHash || !candidate) return false;
  const candidateHash = crypto.createHash("sha256").update(candidate).digest();
  let expected: Buffer;
  try { expected = Buffer.from(configuredHash, "hex"); } catch { return false; }
  return expected.length === candidateHash.length && crypto.timingSafeEqual(expected, candidateHash);
}

function requireAssistant(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  const authorization = req.headers.authorization ?? "";
  const match = /^Bearer ([A-Za-z0-9._~-]{40,})$/.exec(authorization);
  if (!match || !constantTimeTokenMatch(match[1])) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="RIDE Assistant API"');
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else if (bucket.count >= MAX_REQUESTS_PER_WINDOW) {
    res.status(429).json({ error: "Rate limit exceeded. Try again in one minute." });
    return;
  } else {
    bucket.count += 1;
  }
  if (rateBuckets.size > 5000) {
    for (const [key, value] of rateBuckets) if (value.resetAt <= now) rateBuckets.delete(key);
  }
  next();
}

let auditSchemaReady: Promise<void> | null = null;
async function ensureAuditSchema() {
  if (!auditSchemaReady) {
    auditSchemaReady = db.execute(sql`
      CREATE TABLE IF NOT EXISTS ride_assistant_api_audit (
        id BIGSERIAL PRIMARY KEY,
        action varchar(80) NOT NULL,
        client_ip varchar(80),
        user_agent text,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `).then(() => db.execute(sql`
      CREATE INDEX IF NOT EXISTS ride_assistant_api_audit_created_idx
      ON ride_assistant_api_audit(created_at DESC)
    `).then(() => undefined));
  }
  await auditSchemaReady;
}

async function audit(action: string, req: Request) {
  try {
    await ensureAuditSchema();
    await db.execute(sql`
      INSERT INTO ride_assistant_api_audit(action, client_ip, user_agent)
      VALUES(${action.slice(0, 80)}, ${req.ip ?? null}, ${String(req.headers["user-agent"] ?? "").slice(0, 500)})
    `);
  } catch (error) {
    console.error("[ride-assistant] audit write failed", error);
  }
}

async function healthSnapshot() {
  await db.execute(sql`SELECT 1`);
  return {
    status: "ok",
    service: "ride-assistant-gateway",
    database: "connected",
    authenticatedAccessConfigured: Boolean(process.env.RIDE_ASSISTANT_API_KEY_SHA256),
    accessMode: "read-only",
    checkedAt: new Date().toISOString(),
  };
}

async function userOverview() {
  const [byRole, newUsers, suspended] = await Promise.all([
    db.select({ role: usersTable.role, total: count() }).from(usersTable).groupBy(usersTable.role),
    db.select({ total: count() }).from(usersTable).where(gte(usersTable.createdAt, new Date(Date.now() - 7 * 86400000))),
    db.select({ total: count() }).from(usersTable).where(eq(usersTable.isSuspended, true)),
  ]);
  return {
    usersByRole: byRole.map(row => ({ role: row.role, total: Number(row.total) })),
    newAccountsLast7Days: Number(newUsers[0]?.total ?? 0),
    suspendedAccounts: Number(suspended[0]?.total ?? 0),
  };
}

async function partnerOverview() {
  const [mitraByTypeStatus, mitraUsers, onlineMitra, merchantUsers] = await Promise.all([
    db.select({
      serviceType: mitraApplicationsTable.serviceType,
      status: mitraApplicationsTable.status,
      total: count(),
    }).from(mitraApplicationsTable).groupBy(mitraApplicationsTable.serviceType, mitraApplicationsTable.status),
    db.select({ total: count() }).from(usersTable).where(eq(usersTable.role, "mitra")),
    db.select({ total: count() }).from(mitraLocationsTable).where(eq(mitraLocationsTable.isOnline, true)),
    db.select({ total: count() }).from(usersTable).where(eq(usersTable.role, "merchant")),
  ]);
  return {
    applicationsByServiceAndStatus: mitraByTypeStatus.map(row => ({
      serviceType: row.serviceType,
      status: row.status,
      total: Number(row.total),
    })),
    registeredMitraAccounts: Number(mitraUsers[0]?.total ?? 0),
    onlineMitraLocations: Number(onlineMitra[0]?.total ?? 0),
    registeredMerchantAccounts: Number(merchantUsers[0]?.total ?? 0),
  };
}

async function adminOverview() {
  const since = new Date(Date.now() - 7 * 86400000);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [ordersByStatus, ordersByService, last7Days, todayOrders, completedOrders] = await Promise.all([
    db.select({ status: ordersTable.status, total: count() }).from(ordersTable).groupBy(ordersTable.status),
    db.select({ serviceType: ordersTable.serviceType, total: count() }).from(ordersTable).groupBy(ordersTable.serviceType),
    db.select({ total: count() }).from(ordersTable).where(gte(ordersTable.createdAt, since)),
    db.select({ total: count() }).from(ordersTable).where(gte(ordersTable.createdAt, today)),
    db.select({ total: count() }).from(ordersTable).where(eq(ordersTable.status, "done")),
  ]);
  return {
    ordersByStatus: ordersByStatus.map(row => ({ status: row.status, total: Number(row.total) })),
    ordersByService: ordersByService.map(row => ({ serviceType: row.serviceType, total: Number(row.total) })),
    ordersCreatedLast7Days: Number(last7Days[0]?.total ?? 0),
    ordersCreatedToday: Number(todayOrders[0]?.total ?? 0),
    completedOrdersTotal: Number(completedOrders[0]?.total ?? 0),
  };
}

async function travelRentalOverview() {
  const [listings, bookings, activeDrivers, providers] = await Promise.all([
    db.select({
      category: travelListingsTable.category,
      active: travelListingsTable.isActive,
      total: count(),
    }).from(travelListingsTable).groupBy(travelListingsTable.category, travelListingsTable.isActive),
    db.select({
      status: travelBookingsTable.status,
      paymentStatus: travelBookingsTable.paymentStatus,
      total: count(),
    }).from(travelBookingsTable).groupBy(travelBookingsTable.status, travelBookingsTable.paymentStatus),
    db.select({ total: count() }).from(travelDriversTable).where(eq(travelDriversTable.isActive, true)),
    db.select({ total: sql<number>`count(distinct ${travelListingsTable.providerId})` }).from(travelListingsTable),
  ]);
  return {
    listingsByCategoryAndAvailability: listings.map(row => ({
      category: row.category,
      active: row.active,
      total: Number(row.total),
    })),
    bookingsByStatusAndPayment: bookings.map(row => ({
      status: row.status,
      paymentStatus: row.paymentStatus,
      total: Number(row.total),
    })),
    activeDrivers: Number(activeDrivers[0]?.total ?? 0),
    providersWithTravelOrRentalListings: Number(providers[0]?.total ?? 0),
  };
}

async function recentOrdersSummary(limit = 10) {
  const safeLimit = Math.max(1, Math.min(20, Number.isFinite(limit) ? Math.floor(limit) : 10));
  const rows = await db.select({
    id: ordersTable.id,
    orderNo: ordersTable.orderNo,
    serviceType: ordersTable.serviceType,
    status: ordersTable.status,
    createdAt: ordersTable.createdAt,
  }).from(ordersTable).orderBy(sql`${ordersTable.createdAt} DESC`).limit(safeLimit);
  return {
    orders: rows.map(row => ({
      id: row.id,
      orderNo: row.orderNo,
      serviceType: row.serviceType,
      status: row.status,
      createdAt: row.createdAt,
    })),
    note: "Nama, nomor telepon, alamat, isi chat, dan data pembayaran personal tidak disertakan.",
  };
}

const toolList = [
  { name: "ride_health_check", description: "Use this first to confirm RIDE production API and database availability. Returns service health only.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: "ride_get_user_side_overview", description: "Read aggregate metrics for the RIDE customer/user side: account counts by role, new accounts, and suspended account totals. Never returns personal profile fields.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: "ride_get_partner_side_overview", description: "Read aggregate partner metrics for mitra and merchant sides: application status counts, registered partner account counts, and online mitra count. Does not return KTP, SIM, STNK, phone, email, or names.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: "ride_get_admin_side_overview", description: "Read aggregate admin operational metrics: order status counts, service type counts, orders created today and in the last seven days, and completed-order count. Does not expose customer or partner identities.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: "ride_get_travel_rental_overview", description: "Read aggregate RIDE Travel and Rental listings, booking/payment states, active drivers, and providers with listings. Does not return personal customer or driver documents.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: "ride_get_recent_orders_summary", description: "Read a small, redacted list of recent orders (maximum 20): internal ID, order number, service type, status, and creation time only. Never returns names, phones, addresses, notes, chat, or payment details.", inputSchema: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20, description: "Maximum number of recent orders; default 10." } }, additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
];

async function runTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "ride_health_check": return healthSnapshot();
    case "ride_get_user_side_overview": return userOverview();
    case "ride_get_partner_side_overview": return partnerOverview();
    case "ride_get_admin_side_overview": return adminOverview();
    case "ride_get_travel_rental_overview": return travelRentalOverview();
    case "ride_get_recent_orders_summary": {
      const limit = args?.limit === undefined ? 10 : Number(args.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error("limit must be an integer from 1 to 20");
      return recentOrdersSummary(limit);
    }
    default: throw new Error("Unknown RIDE read-only tool");
  }
}

function rpcResult(id: string | number | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}
function rpcError(id: string | number | null, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

// Public readiness check intentionally reveals no account or business data.
router.get("/health", async (_req, res) => {
  try { res.json(await healthSnapshot()); }
  catch { res.status(503).json({ status: "degraded", service: "ride-assistant-gateway", database: "unavailable" }); }
});

// Authenticated REST overview endpoint for trusted integrations that do not speak MCP.
router.get("/v1/overview/:area", requireAssistant, async (req, res) => {
  try {
    const actions: Record<string, () => Promise<unknown>> = {
      users: userOverview,
      partners: partnerOverview,
      admin: adminOverview,
      travel: travelRentalOverview,
      recent_orders: () => recentOrdersSummary(Number(req.query.limit ?? 10)),
    };
    const action = actions[String(req.params.area)];
    if (!action) { res.status(404).json({ error: "Unknown overview area" }); return; }
    const result = await action();
    await audit(`rest.overview.${String(req.params.area)}`, req);
    res.json({ source: "RIDE production", readOnly: true, area: req.params.area, data: result, generatedAt: new Date().toISOString() });
  } catch (error) {
    console.error("[ride-assistant] REST overview failed", error);
    res.status(500).json({ error: "Unable to read RIDE overview" });
  }
});

// MCP Streamable HTTP (stateless JSON response mode). All tool calls require a dedicated bearer key.
router.post("/mcp", requireAssistant, async (req, res) => {
  const body = req.body as RpcRequest;
  if (!body || Array.isArray(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    res.status(400).json(rpcError(body?.id ?? null, -32600, "Invalid JSON-RPC request"));
    return;
  }
  const id = body.id ?? null;
  if (body.method === "notifications/initialized" || body.method.startsWith("notifications/")) {
    res.status(202).end();
    return;
  }
  if (body.method === "initialize") {
    const requested = String(body.params?.protocolVersion ?? "2025-11-25");
    const supported = new Set(["2025-11-25", "2024-11-05"]);
    res.json(rpcResult(id, {
      protocolVersion: supported.has(requested) ? requested : "2025-11-25",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "ride-production-assistant", version: "1.0.0" },
      instructions: "RIDE production read-only inspector. Use ride_health_check first, then the relevant user, partner, admin, Travel/Rental, or redacted recent-order summary tool. Never infer personal details; this server deliberately excludes them.",
    }));
    return;
  }
  if (body.method === "ping") {
    res.json(rpcResult(id, {}));
    return;
  }
  if (body.method === "tools/list") {
    res.json(rpcResult(id, { tools: toolList }));
    return;
  }
  if (body.method === "tools/call") {
    const name = String(body.params?.name ?? "");
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
    try {
      const data = await runTool(name, args);
      await audit(`mcp.tool.${name}`, req);
      res.json(rpcResult(id, {
        content: [{ type: "text", text: JSON.stringify(data) }],
        structuredContent: data,
        isError: false,
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Tool execution failed";
      res.json(rpcResult(id, {
        content: [{ type: "text", text: message }],
        isError: true,
      }));
    }
    return;
  }
  res.status(200).json(rpcError(id, -32601, "Method not found"));
});

router.get("/mcp", (_req, res) => {
  res.setHeader("Allow", "POST");
  res.status(405).json({ error: "Use POST for MCP Streamable HTTP requests." });
});

export default router;
