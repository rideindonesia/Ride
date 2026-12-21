import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

// Only prefer the production Neon database when actually running in production
// (e.g. Railway). In development (Replit workspace) we always use the local
// DATABASE_URL so dev work can never touch production data, even if a
// NEON_DATABASE_URL secret is present for read-only inspection.
const dbUrl =
  (process.env.NODE_ENV === "production"
    ? process.env.NEON_DATABASE_URL
    : undefined) || process.env.DATABASE_URL;

if (!dbUrl) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: dbUrl });
export const db = drizzle(pool, { schema });

// Idempotent additive migrations applied at startup so new columns exist on
// every environment (local dev + Railway prod) without a separate migrate step.
export async function ensureSchema(): Promise<void> {
  // express-session store table (connect-pg-simple). Created here because the
  // store's own `createTableIfMissing` reads a bundled table.sql via __dirname,
  // which does not survive the esbuild server bundle.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "session" (
      "sid" varchar NOT NULL COLLATE "default",
      "sess" json NOT NULL,
      "expire" timestamp(6) NOT NULL,
      CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
    )
  `);
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire")`,
  );
  await db.execute(
    sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS notif_prefs jsonb NOT NULL DEFAULT '{}'::jsonb`,
  );
  // Dedicated Travel/Rental mitra application metadata; additive and backward-compatible.
  await db.execute(sql`ALTER TABLE mitra_applications ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb`);
  // Track when a user last used the app (updated, throttled, on authenticated
  // requests) so admins can see a mitra's last activity.
  await db.execute(
    sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at timestamp`,
  );
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS notifications (
      id serial PRIMARY KEY,
      user_id integer NOT NULL,
      title text NOT NULL,
      body text NOT NULL,
      url text,
      category text,
      read boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications (user_id, read)`,
  );
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS login_history (
      id serial PRIMARY KEY,
      user_id integer NOT NULL,
      role text NOT NULL,
      ip_address text,
      user_agent text,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS login_history_user_idx ON login_history (user_id, created_at)`,
  );
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_addresses (
      id serial PRIMARY KEY,
      pengguna_id integer NOT NULL,
      label text NOT NULL,
      address text NOT NULL,
      lat double precision,
      lng double precision,
      is_default boolean NOT NULL DEFAULT false,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS user_addresses_pengguna_idx ON user_addresses (pengguna_id)`,
  );
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS voucher_usage (
      id serial PRIMARY KEY,
      pengguna_id integer NOT NULL,
      voucher_id integer,
      code text NOT NULL,
      order_id integer,
      order_no text,
      discount integer NOT NULL DEFAULT 0,
      used_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS voucher_usage_pengguna_idx ON voucher_usage (pengguna_id, used_at)`,
  );
  // Persist per-order mitra rejections so the same mitra does not receive an order it rejected.
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS rejected_mitra_ids jsonb NOT NULL DEFAULT '[]'::jsonb`);
  // New Gojek-style verticals (transport/courier/food): extra order fields.
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS trip_distance_km double precision`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS recipient_name varchar(120)`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS recipient_phone varchar(30)`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS item_note text`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS merchant_id integer`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_items json`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS merchants (
      id serial PRIMARY KEY,
      owner_user_id integer,
      name varchar(160) NOT NULL,
      category varchar(30) NOT NULL DEFAULT 'food',
      description text,
      address text,
      lat double precision,
      lng double precision,
      photo_path text,
      is_open boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS menu_items (
      id serial PRIMARY KEY,
      merchant_id integer NOT NULL,
      name varchar(160) NOT NULL,
      description text,
      price integer NOT NULL DEFAULT 0,
      photo_path text,
      category varchar(60),
      is_available boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS menu_items_merchant_idx ON menu_items (merchant_id)`,
  );
  // Merchant/Warung role (Ride Makan). Add enum value + supporting tables/columns.
  // ALTER TYPE ... ADD VALUE cannot run inside a transaction; db.execute issues
  // each statement standalone so this is safe at startup.
  await db.execute(sql`ALTER TYPE role ADD VALUE IF NOT EXISTS 'merchant'`);
  await db.execute(sql`ALTER TABLE merchants ADD COLUMN IF NOT EXISTS status varchar(20) NOT NULL DEFAULT 'approved'`);
  await db.execute(sql`ALTER TABLE merchants ADD COLUMN IF NOT EXISTS phone varchar(30)`);
  await db.execute(sql`ALTER TABLE merchants ADD COLUMN IF NOT EXISTS operating_city text`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS food_total integer`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS merchant_status varchar(20)`);
  await db.execute(sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS merchant_ready_at timestamp`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS merchant_applications (
      id serial PRIMARY KEY,
      owner_name text NOT NULL,
      phone text NOT NULL,
      email text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      shop_name text NOT NULL,
      category text NOT NULL DEFAULT 'food',
      description text,
      address text NOT NULL,
      lat double precision,
      lng double precision,
      operating_city text NOT NULL,
      ktp_path text,
      shop_photo_path text,
      status varchar(20) NOT NULL DEFAULT 'pending',
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  // Native RIDE Travel and Rental tables. Additive only; existing RIDE tables remain untouched.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS travel_listings (
      id serial PRIMARY KEY, provider_id integer NOT NULL REFERENCES users(id),
      category varchar(20) NOT NULL CHECK (category IN ('schedule','charter','rental')),
      vehicle_type varchar(20), rental_mode varchar(20), title varchar(160) NOT NULL,
      description text, origin text, destination text, departure_at timestamp,
      seats integer NOT NULL DEFAULT 1, price integer NOT NULL CHECK (price > 0),
      city varchar(100), is_active boolean NOT NULL DEFAULT true, created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS travel_bookings (
      id serial PRIMARY KEY, booking_code varchar(32) NOT NULL UNIQUE, listing_id integer NOT NULL REFERENCES travel_listings(id),
      customer_id integer NOT NULL REFERENCES users(id), provider_id integer NOT NULL REFERENCES users(id),
      quantity integer NOT NULL DEFAULT 1, start_date timestamp, end_date timestamp,
      total_amount integer NOT NULL, payment_method varchar(20) NOT NULL DEFAULT 'transfer', payment_status varchar(24) NOT NULL DEFAULT 'unpaid', payment_proof_url text, status varchar(24) NOT NULL DEFAULT 'pending',
      notes text, created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS travel_listings_category_idx ON travel_listings(category,is_active,created_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS travel_bookings_customer_idx ON travel_bookings(customer_id,created_at)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS travel_bookings_provider_idx ON travel_bookings(provider_id,status,created_at)`);
  await db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS booking_code varchar(32)`);
  await db.execute(sql`UPDATE travel_bookings SET booking_code = 'RVT' || id::text WHERE booking_code IS NULL`);
  await db.execute(sql`ALTER TABLE travel_bookings ALTER COLUMN booking_code SET NOT NULL`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS travel_bookings_code_idx ON travel_bookings(booking_code)`);
  await db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS payment_method varchar(20) NOT NULL DEFAULT 'transfer'`);
  await db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS payment_status varchar(24) NOT NULL DEFAULT 'unpaid'`);
  await db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS payment_proof_url text`);

  // Driver and vehicle profiles for RIDE Travel/Rental. Additive migration only.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS travel_drivers (
      id serial PRIMARY KEY,
      provider_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name varchar(160) NOT NULL,
      photo_url text,
      vehicle_type varchar(20) NOT NULL,
      vehicle_brand varchar(100) NOT NULL,
      vehicle_model varchar(100) NOT NULL,
      vehicle_color varchar(60),
      plate_number varchar(20) NOT NULL,
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS travel_drivers_provider_idx ON travel_drivers(provider_id,is_active)`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS travel_listing_drivers (
      listing_id integer NOT NULL REFERENCES travel_listings(id) ON DELETE CASCADE,
      driver_id integer NOT NULL REFERENCES travel_drivers(id) ON DELETE CASCADE,
      PRIMARY KEY(listing_id,driver_id)
    )
  `);
  await db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS driver_id integer REFERENCES travel_drivers(id)`);
  await db.execute(sql`ALTER TABLE travel_drivers ADD COLUMN IF NOT EXISTS vehicle_photo_url text`);
  await db.execute(sql`ALTER TABLE travel_drivers ADD COLUMN IF NOT EXISTS sim_document_url text`);
  await db.execute(sql`ALTER TABLE travel_drivers ADD COLUMN IF NOT EXISTS stnk_document_url text`);
  await db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS offline_seats integer NOT NULL DEFAULT 0`);

  // Append-only audit history for meaningful actions on shared RIDE orders.
  // Actor names are snapshotted so history remains readable if an account is later removed.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS order_activity_logs (
      id serial PRIMARY KEY,
      order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      actor_id integer REFERENCES users(id) ON DELETE SET NULL,
      actor_role varchar(24) NOT NULL,
      actor_name varchar(160),
      action varchar(60) NOT NULL,
      from_value text,
      to_value text,
      message text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamp NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS order_activity_logs_order_created_idx
    ON order_activity_logs (order_id, created_at, id)
  `);


  // WhatsApp Cloud API inbox tables. Additive only; does not touch RIDE accounts or OTP.
  await db.execute(sql\`
    CREATE TABLE IF NOT EXISTS whatsapp_contacts (
      wa_id varchar(32) PRIMARY KEY,
      display_name varchar(160),
      last_message_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  \`);
  await db.execute(sql\`
    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id bigserial PRIMARY KEY,
      wa_message_id varchar(255) NOT NULL UNIQUE,
      wa_id varchar(32) NOT NULL,
      direction varchar(12) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
      message_type varchar(40) NOT NULL DEFAULT 'unknown',
      body text,
      media_id text,
      message_timestamp timestamptz NOT NULL,
      status varchar(24) NOT NULL DEFAULT 'received',
      status_updated_at timestamptz,
      context_message_id varchar(255),
      read_at timestamptz,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  \`);
  await db.execute(sql\`CREATE INDEX IF NOT EXISTS whatsapp_messages_contact_time_idx ON whatsapp_messages (wa_id, message_timestamp DESC, id DESC)\`);
  await db.execute(sql\`CREATE INDEX IF NOT EXISTS whatsapp_messages_unread_idx ON whatsapp_messages (wa_id, read_at) WHERE direction = 'inbound' AND read_at IS NULL\`);


}

export * from "./schema";
