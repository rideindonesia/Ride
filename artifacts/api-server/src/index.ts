import http from "http";
import app from "./app";
import { initSocket } from "./socket";
import { logger } from "./lib/logger";
import { db, ensureSchema } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { startUnassignedOrderExpiryScheduler } from "./lib/orderExpiry";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = http.createServer(app);
initSocket(server);

// One-time migration for the approved partner-fee policy.
// Historical completed orders keep their stored fee; new order completions use these rates.
async function migratePartnerFeePolicy() {
  await db.transaction(async (tx) => {
    const marker = await tx.execute(sql`SELECT key FROM system_settings WHERE key = 'ride_partner_fee_policy_v1' LIMIT 1`);
    if (marker.rows.length > 0) return;

    await tx.execute(sql`INSERT INTO system_settings (key, value, label)
      VALUES ('platform_fee_pct', '5', 'Platform Fee Layanan Umum (%)')
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, label = EXCLUDED.label, updated_at = NOW()`);
    await tx.execute(sql`INSERT INTO system_settings (key, value, label)
      VALUES ('platform_fee_pct_trip', '5', 'Platform Fee Layanan Trip (%)')
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, label = EXCLUDED.label, updated_at = NOW()`);
    await tx.execute(sql`INSERT INTO system_settings (key, value, label)
      VALUES ('platform_fee_pct_rental', '15', 'Platform Fee RIDE Rental (%)')
      ON CONFLICT (key) DO NOTHING`);
    await tx.execute(sql`INSERT INTO system_settings (key, value, label)
      VALUES ('ride_partner_fee_policy_v1', 'applied', 'One-time migration: RIDE partner fee policy')
      ON CONFLICT (key) DO NOTHING`);
  });
}


// One-time operational admin bootstrap for a new/empty production database.
// Activated only when both temporary variables are explicitly supplied in Railway.
// Keep SESSION_SECRET unchanged so legacy password hashes remain valid after data import.
async function bootstrapTemporaryAdmin(): Promise<void> {
  const email = process.env.RIDE_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.RIDE_BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !password) return;
  if (password.length < 16) throw new Error("Temporary admin password must be at least 16 characters.");
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required for temporary admin bootstrap.");

  const existing = await db.execute(sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`);
  if (existing.rows.length > 0) {
    logger.info({ email }, "Temporary admin bootstrap skipped; account already exists");
    return;
  }

  const passwordHash = createHash("sha256").update(password + secret).digest("hex");
  await db.execute(sql`
    INSERT INTO users (name, email, password_hash, role, is_admin, is_suspended)
    VALUES ('RIDE Temporary Operations Admin', ${email}, ${passwordHash}, 'pengguna', true, false)
  `);
  logger.info({ email }, "Temporary RIDE operations admin created");
}

async function initializeSchemaWithRetry(): Promise<void> {
  try {
    await ensureSchema();
    await migratePartnerFeePolicy();
    await bootstrapTemporaryAdmin();
  } catch (err) {
    logger.error({ err }, "Schema or partner-fee policy migration failed; retrying in one hour");
    // Do not poll Neon while its Free compute is suspended by quota. Retry
    // initialization infrequently so it can recover after the quota resets.
    const retry = setTimeout(() => {
      void initializeSchemaWithRetry();
    }, 60 * 60 * 1000);
    retry.unref?.();
  }
}

initializeSchemaWithRetry().finally(() => {
  server.listen(port, () => {
    logger.info({ port }, "Server listening (HTTP + Socket.io)");
    startUnassignedOrderExpiryScheduler();
  });
});
