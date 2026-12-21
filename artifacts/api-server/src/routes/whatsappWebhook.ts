import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { logger } from "../lib/logger";

const router = Router();

function verifySignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret || !signatureHeader?.startsWith("sha256=")) return false;
  const supplied = signatureHeader.slice("sha256=".length);
  const expected = crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  if (supplied.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(supplied, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

function asIsoTimestamp(value: unknown): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return new Date().toISOString();
  return new Date(numeric * 1000).toISOString();
}

function extractText(message: any): string | null {
  if (typeof message?.text?.body === "string") return message.text.body;
  if (typeof message?.button?.text === "string") return message.button.text;
  if (typeof message?.interactive?.button_reply?.title === "string") return message.interactive.button_reply.title;
  if (typeof message?.interactive?.list_reply?.title === "string") return message.interactive.list_reply.title;
  if (typeof message?.image?.caption === "string") return message.image.caption;
  if (typeof message?.video?.caption === "string") return message.video.caption;
  if (typeof message?.document?.caption === "string") return message.document.caption;
  return null;
}

async function upsertContact(waId: string, displayName?: string | null): Promise<void> {
  await db.execute(sql`
    INSERT INTO whatsapp_contacts (wa_id, display_name, updated_at)
    VALUES (${waId}, ${displayName ?? null}, now())
    ON CONFLICT (wa_id) DO UPDATE SET
      display_name = COALESCE(EXCLUDED.display_name, whatsapp_contacts.display_name),
      updated_at = now()
  `);
}

async function storeMessage(message: any, direction: "inbound" | "outbound", displayName?: string | null): Promise<void> {
  const waId = direction === "outbound"
    ? String(message?.to ?? message?.from ?? "")
    : String(message?.from ?? message?.wa_id ?? "");
  const messageId = String(message?.id ?? "");
  if (!waId || !messageId) return;

  await upsertContact(waId, displayName);
  const messageType = String(message?.type ?? "unknown").slice(0, 40);
  const contextId = message?.context?.id ? String(message.context.id) : null;
  const textBody = extractText(message);
  const mediaId =
    message?.image?.id ??
    message?.video?.id ??
    message?.audio?.id ??
    message?.document?.id ??
    message?.sticker?.id ??
    null;

  await db.execute(sql`
    INSERT INTO whatsapp_messages
      (wa_message_id, wa_id, direction, message_type, body, media_id, message_timestamp, status, context_message_id, metadata)
    VALUES
      (${messageId}, ${waId}, ${direction}, ${messageType}, ${textBody}, ${mediaId ? String(mediaId) : null},
       ${asIsoTimestamp(message?.timestamp)}, ${direction === "inbound" ? "received" : "sent"},
       ${contextId}, ${JSON.stringify(message)}::jsonb)
    ON CONFLICT (wa_message_id) DO NOTHING
  `);

  await db.execute(sql`
    UPDATE whatsapp_contacts
    SET last_message_at = GREATEST(COALESCE(last_message_at, ${asIsoTimestamp(message?.timestamp)}::timestamptz),
                                   ${asIsoTimestamp(message?.timestamp)}::timestamptz),
        updated_at = now()
    WHERE wa_id = ${waId}
  `);
}

async function updateMessageStatus(status: any): Promise<void> {
  const messageId = String(status?.id ?? "");
  if (!messageId) return;
  await db.execute(sql`
    UPDATE whatsapp_messages
    SET status = ${String(status?.status ?? "unknown").slice(0, 24)},
        status_updated_at = ${asIsoTimestamp(status?.timestamp)},
        metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({ status })}::jsonb
    WHERE wa_message_id = ${messageId}
  `);
}

// Meta calls this GET endpoint when validating the webhook subscription.
router.get("/", (req: Request, res: Response) => {
  const mode = String(req.query["hub.mode"] ?? "");
  const token = String(req.query["hub.verify_token"] ?? "");
  const challenge = String(req.query["hub.challenge"] ?? "");
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode === "subscribe" && expectedToken && token === expectedToken && challenge) {
    res.status(200).type("text/plain").send(challenge);
    return;
  }
  res.status(403).json({ error: "Webhook verification failed" });
});

// The app mounts express.raw() before its global express.json() middleware.
router.post("/", async (req: Request, res: Response) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : null;
  if (!rawBody) {
    res.status(400).json({ error: "Raw webhook body is required" });
    return;
  }
  if (!verifySignature(rawBody, req.header("x-hub-signature-256"))) {
    res.status(401).json({ error: "Invalid webhook signature" });
    return;
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    res.status(400).json({ error: "Invalid JSON payload" });
    return;
  }

  try {
    for (const entry of Array.isArray(payload?.entry) ? payload.entry : []) {
      for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
        const field = String(change?.field ?? "");
        const value = change?.value ?? {};
        const contacts = new Map<string, string>();
        for (const contact of Array.isArray(value?.contacts) ? value.contacts : []) {
          const waId = String(contact?.wa_id ?? "");
          const name = contact?.profile?.name ? String(contact.profile.name) : "";
          if (waId) contacts.set(waId, name);
        }

        const direction = field === "smb_message_echoes" ? "outbound" : "inbound";
        for (const message of Array.isArray(value?.messages) ? value.messages : []) {
          const contactId = direction === "outbound"
            ? String(message?.to ?? message?.from ?? "")
            : String(message?.from ?? "");
          await storeMessage(message, direction, contacts.get(contactId) ?? null);
        }
        for (const status of Array.isArray(value?.statuses) ? value.statuses : []) {
          await updateMessageStatus(status);
        }
      }
    }
  } catch (error) {
    logger.error({ err: error }, "WhatsApp webhook processing failed");
    res.status(500).json({ error: "Webhook processing failed" });
    return;
  }
  res.sendStatus(200);
});

export default router;
