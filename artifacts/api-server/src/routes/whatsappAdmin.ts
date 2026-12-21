import { Router, type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const TOKEN_VERSION = process.env.ADMIN_TOKEN_VERSION || "1";

function verifyAdminToken(token: string): number | null {
  try {
    const secret = process.env.SESSION_SECRET;
    if (!secret) return null;
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const lastColon = decoded.lastIndexOf(":");
    if (lastColon < 0) return null;
    const payload = decoded.slice(0, lastColon);
    const supplied = decoded.slice(lastColon + 1);
    const parts = payload.split(":");
    if (parts.length < 3 || parts[2] !== `v${TOKEN_VERSION}`) return null;
    const timestamp = Number(parts[1]);
    const adminId = Number(parts[0]);
    if (!Number.isFinite(adminId) || !Number.isFinite(timestamp) || Date.now() - timestamp > TOKEN_TTL_MS) return null;
    const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    if (supplied.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < supplied.length; i++) diff |= supplied.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0 ? adminId : null;
  } catch {
    return null;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const sessionAdminId = Number((req.session as Record<string, unknown> | undefined)?.adminId ?? 0);
  const token = req.header("x-admin-token");
  if (sessionAdminId > 0 || (token && verifyAdminToken(token))) {
    next();
    return;
  }
  res.status(401).json({ error: "Akses ditolak. Login admin diperlukan." });
}

function configStatus() {
  return {
    webhookVerifyToken: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
    appSecret: Boolean(process.env.WHATSAPP_APP_SECRET),
    accessToken: Boolean(process.env.WHATSAPP_ACCESS_TOKEN),
    phoneNumberId: Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID),
    graphApiVersion: Boolean(process.env.WHATSAPP_GRAPH_API_VERSION),
  };
}

router.get("/status", requireAdmin, async (_req, res) => {
  const config = configStatus();
  res.json({
    configured: Object.values(config).every(Boolean),
    config,
    coexistence: "pending_meta_embedded_signup",
    note: "Nomor belum diaktifkan sampai proses Coexistence di Meta Embedded Signup selesai.",
  });
});

router.get("/chats", requireAdmin, async (_req, res) => {
  const result = await db.execute(sql`
    SELECT
      c.wa_id AS "waId",
      c.display_name AS "displayName",
      c.last_message_at AS "lastMessageAt",
      latest.body AS "lastMessage",
      latest.message_type AS "lastMessageType",
      latest.direction AS "lastDirection",
      latest.status AS "lastStatus",
      COALESCE(unread.total, 0)::int AS "unreadCount"
    FROM whatsapp_contacts c
    LEFT JOIN LATERAL (
      SELECT body, message_type, direction, status
      FROM whatsapp_messages
      WHERE wa_id = c.wa_id
      ORDER BY message_timestamp DESC, id DESC
      LIMIT 1
    ) latest ON true
    LEFT JOIN LATERAL (
      SELECT COUNT(*) AS total
      FROM whatsapp_messages
      WHERE wa_id = c.wa_id AND direction = 'inbound' AND read_at IS NULL
    ) unread ON true
    ORDER BY c.last_message_at DESC NULLS LAST, c.updated_at DESC
    LIMIT 200
  `);
  res.json({ chats: result.rows });
});

router.get("/chats/:waId/messages", requireAdmin, async (req, res) => {
  const waId = String(req.params.waId ?? "").replace(/\D/g, "");
  if (waId.length < 8 || waId.length > 16) {
    res.status(400).json({ error: "Nomor WhatsApp tidak valid" });
    return;
  }

  await db.execute(sql`
    UPDATE whatsapp_messages
    SET read_at = COALESCE(read_at, now())
    WHERE wa_id = ${waId} AND direction = 'inbound' AND read_at IS NULL
  `);

  const result = await db.execute(sql`
    SELECT
      id,
      wa_message_id AS "waMessageId",
      direction,
      message_type AS "messageType",
      body,
      media_id AS "mediaId",
      message_timestamp AS "timestamp",
      status,
      context_message_id AS "contextMessageId",
      read_at AS "readAt"
    FROM whatsapp_messages
    WHERE wa_id = ${waId}
    ORDER BY message_timestamp DESC, id DESC
    LIMIT 100
  `);
  res.json({ messages: [...result.rows].reverse() });
});

router.post("/send", requireAdmin, async (req, res) => {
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
    FROM whatsapp_messages
    WHERE wa_id = ${to} AND direction = 'inbound'
  `);
  const lastInboundAt = (lastInbound.rows[0] as any)?.lastInboundAt
    ? new Date((lastInbound.rows[0] as any).lastInboundAt)
    : null;
  if (!lastInboundAt || Date.now() - lastInboundAt.getTime() > 24 * 60 * 60 * 1000) {
    res.status(409).json({
      error: "Jendela layanan 24 jam belum terbuka atau sudah berakhir. Untuk memulai percakapan, gunakan template pesan yang telah disetujui Meta.",
      code: "WHATSAPP_TEMPLATE_REQUIRED",
    });
    return;
  }

  try {
    const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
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
        INSERT INTO whatsapp_contacts (wa_id, updated_at)
        VALUES (${to}, now())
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
