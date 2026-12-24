// v2 — fix: fetchIncoming clears card when order cancelled
import { Router } from "express";
import { db, usersTable, otpCodesTable, mitraLocationsTable, mitraApplicationsTable, ordersTable, vouchersTable, reportsTable, chatMessagesTable, loginHistoryTable, userAddressesTable, voucherUsageTable, merchantsTable, menuItemsTable } from "@workspace/db";
import { eq, and, gt, sql, avg, count, or, desc, asc, aliasedTable, isNull, lt, inArray, SQL } from "drizzle-orm";
import { RegisterPenggunaBody, VerifyOtpPenggunaBody, ResendOtpPenggunaBody } from "@workspace/api-zod";
import crypto from "crypto";
import multer from "multer";
import { io } from "../socket";
import { sendPushToUsers } from "./push";
import { uploadBufferToCloudinary } from "../lib/cloudinary";
import { sendOtp, verifyOtp } from "../lib/fazpass";
import { normalizePhone, isValidPhone, isPhoneRegistered } from "../lib/phone";
import { recordOrderActivity } from "../lib/orderActivity";
import { scheduleUnassignedOrderExpiry } from "../lib/orderExpiry";

// All photos use memory storage and upload to Cloudinary
const memStorage = multer.memoryStorage();
const uploadPhoto = multer({ storage: memStorage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  if (file.mimetype.startsWith("image/")) cb(null, true); else cb(new Error("Hanya file gambar yang diperbolehkan"));
}});
const uploadOrderPhoto = multer({ storage: memStorage, limits: { fileSize: 8 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  if (file.mimetype.startsWith("image/")) cb(null, true); else cb(new Error("Hanya file gambar yang diperbolehkan"));
}});

const router = Router();

const OTP_RESEND_COOLDOWN_MS = 60_000;

/** Read pengguna userId from session penggunaId key */
function getPenggunaId(req: any): number | null {
  const fromSession = req.session?.penggunaId;
  if (fromSession) return fromSession as number;
  return null;
}

function hashPassword(password: string): string {
  const salt = process.env.SESSION_SECRET;
  if (!salt) throw new Error("SESSION_SECRET tidak ditemukan");
  return crypto.createHash("sha256").update(password + salt).digest("hex");
}

router.post("/register", async (req, res) => {
  const parsed = RegisterPenggunaBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }

  const { name, phone: rawPhone, email, password, confirmPassword, agreeTerms } = parsed.data;
  const phone = normalizePhone(rawPhone);

  if (!agreeTerms) {
    res.status(400).json({ error: "Anda harus menyetujui syarat dan ketentuan" });
    return;
  }

  if (password !== confirmPassword) {
    res.status(400).json({ error: "Password dan konfirmasi password tidak cocok" });
    return;
  }

  if (password.length < 8) {
    res.status(400).json({ error: "Password minimal 8 karakter" });
    return;
  }

  if (!isValidPhone(phone)) {
    res.status(400).json({ error: "Nomor HP tidak valid. Contoh: 0812xxxxxxx" });
    return;
  }

  const existingEmail = await db.select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (existingEmail.length > 0) {
    res.status(409).json({ error: "Email sudah terdaftar" });
    return;
  }

  if (await isPhoneRegistered(phone)) {
    res.status(409).json({ error: "Nomor HP sudah terdaftar. Satu nomor hanya untuk satu akun." });
    return;
  }

  const sent = await sendOtp(phone);
  if (!sent.ok) {
    res.status(502).json({ error: sent.error });
    return;
  }

  // OTP.id yang menyimpan & mengelola kodenya; kita simpan otp_id (di kolom code)
  // + data pending pendaftaran agar bisa membuat akun setelah verifikasi.
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await db.insert(otpCodesTable).values({
    phone,
    code: sent.otpId,
    pendingData: { name, phone, email, passwordHash: hashPassword(password) },
    expiresAt,
    used: false,
  });

  res.json({
    message: "Kode OTP telah dikirim ke WhatsApp Anda",
    phone,
    resendAvailableAt: new Date(Date.now() + OTP_RESEND_COOLDOWN_MS).toISOString(),
  });
});

router.post("/verify-otp", async (req, res) => {
  const parsed = VerifyOtpPenggunaBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }

  const { otp } = parsed.data;
  const phone = normalizePhone(parsed.data.phone);
  const now = new Date();

  // Ambil permintaan OTP terakhir untuk nomor ini (belum dipakai & belum kadaluarsa).
  const [otpRecord] = await db.select()
    .from(otpCodesTable)
    .where(
      and(
        eq(otpCodesTable.phone, phone),
        eq(otpCodesTable.used, false),
        gt(otpCodesTable.expiresAt, now),
      )
    )
    .orderBy(desc(otpCodesTable.createdAt))
    .limit(1);

  if (!otpRecord) {
    res.status(400).json({ error: "Tidak ada permintaan OTP aktif atau sudah kadaluarsa" });
    return;
  }

  // Verifikasi kode ke Fazpass menggunakan otp_id yang tersimpan (kolom code).
  const check = await verifyOtp(otpRecord.code, otp);
  if (!check.ok) {
    res.status(400).json({ error: check.error ?? "Kode OTP tidak valid atau sudah kadaluarsa" });
    return;
  }

  const pending = otpRecord.pendingData as {
    name: string;
    phone: string;
    email: string;
    passwordHash: string;
  };

  // Tegakkan "1 nomor HP = 1 akun" tepat sebelum membuat akun — mencegah
  // duplikat bila ada dua permintaan OTP untuk nomor yang sama.
  if (await isPhoneRegistered(pending.phone)) {
    res.status(409).json({ error: "Nomor HP sudah terdaftar. Satu nomor hanya untuk satu akun." });
    return;
  }

  await db.update(otpCodesTable)
    .set({ used: true })
    .where(eq(otpCodesTable.id, otpRecord.id));

  try {
    const [user] = await db.insert(usersTable).values({
      name: pending.name,
      email: pending.email,
      phone: pending.phone,
      passwordHash: pending.passwordHash,
      role: "pengguna",
    }).returning({
      id: usersTable.id,
      name: usersTable.name,
      email: usersTable.email,
      phone: usersTable.phone,
      role: usersTable.role,
    });

    (req.session as Record<string, unknown>).penggunaId = user.id;

    res.status(201).json({
      user,
      message: "Pendaftaran berhasil",
    });
  } catch (err: any) {
    // 23505 = unique_violation (nomor HP / email sudah dipakai — jaring pengaman
    // untuk kondisi balapan yang lolos dari pengecekan di atas).
    if (err?.code === "23505") {
      res.status(409).json({ error: "Nomor HP atau email sudah terdaftar." });
      return;
    }
    throw err;
  }
});

router.post("/resend-otp", async (req, res) => {
  const parsed = ResendOtpPenggunaBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Data tidak valid" });
    return;
  }

  const phone = normalizePhone(parsed.data.phone);

  // Lock per nomor agar dua request bersamaan tidak bisa melewati cooldown.
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${phone}))`);

    const [lastOtp] = await tx.select()
      .from(otpCodesTable)
      .where(and(eq(otpCodesTable.phone, phone), eq(otpCodesTable.used, false)))
      .orderBy(desc(otpCodesTable.createdAt))
      .limit(1);

    if (!lastOtp || !lastOtp.pendingData) {
      return { kind: "missing" as const };
    }

    const elapsedMs = Date.now() - lastOtp.createdAt.getTime();
    const remainingMs = OTP_RESEND_COOLDOWN_MS - elapsedMs;
    if (remainingMs > 0) {
      return {
        kind: "cooldown" as const,
        retryAfterSeconds: Math.ceil(remainingMs / 1000),
      };
    }

    const sent = await sendOtp(phone);
    if (!sent.ok) {
      return { kind: "failed" as const, error: sent.error };
    }

    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await tx.insert(otpCodesTable).values({
      phone,
      code: sent.otpId,
      pendingData: lastOtp.pendingData,
      expiresAt,
      used: false,
    });

    return {
      kind: "success" as const,
      resendAvailableAt: new Date(Date.now() + OTP_RESEND_COOLDOWN_MS).toISOString(),
    };
  });

  if (result.kind === "missing") {
    res.status(400).json({ error: "Tidak ada pendaftaran aktif untuk nomor ini" });
    return;
  }
  if (result.kind === "cooldown") {
    res.status(429).json({
      error: `Mohon tunggu ${result.retryAfterSeconds} detik sebelum meminta OTP lagi.`,
      retryAfterSeconds: result.retryAfterSeconds,
    });
    return;
  }
  if (result.kind === "failed") {
    res.status(502).json({ error: result.error });
    return;
  }

  res.json({
    message: "Kode OTP baru telah dikirim ke WhatsApp Anda",
    phone,
    resendAvailableAt: result.resendAvailableAt,
  });
});

// GET /api/pengguna/mitra-online?lat=X&lng=Y&serviceType=bengkel
router.get("/mitra-online", async (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lng = parseFloat(req.query.lng as string);
  const serviceType = (req.query.serviceType as string) || null;

  const base = {
    id: mitraLocationsTable.id,
    userId: mitraLocationsTable.userId,
    name: usersTable.name,
    lat: mitraLocationsTable.lat,
    lng: mitraLocationsTable.lng,
    serviceType: mitraLocationsTable.serviceType,
  };

  const conditions: SQL[] = [eq(mitraLocationsTable.isOnline, true)];
  if (serviceType) {
    conditions.push(
      isOjolOrderType(serviceType)
        ? inArray(mitraLocationsTable.serviceType, OJOL_CAPABLE_MITRA)
        : eq(mitraLocationsTable.serviceType, serviceType),
    );
  }

  let rows;
  if (isNaN(lat) || isNaN(lng)) {
    rows = await db.select(base)
      .from(mitraLocationsTable)
      .innerJoin(usersTable, eq(usersTable.id, mitraLocationsTable.userId))
      .where(and(...conditions));
  } else {
    const latDelta = 0.18, lngDelta = 0.22;
    rows = await db.select(base)
      .from(mitraLocationsTable)
      .innerJoin(usersTable, eq(usersTable.id, mitraLocationsTable.userId))
      .where(and(
        ...conditions,
        sql`${mitraLocationsTable.lat} BETWEEN ${lat - latDelta} AND ${lat + latDelta}`,
        sql`${mitraLocationsTable.lng} BETWEEN ${lng - lngDelta} AND ${lng + lngDelta}`,
      ));
  }

  // Enrich each mitra with real rating + total orders
  const mitra = await Promise.all(rows.map(async m => {
    const [stats] = await db.select({
      rating: avg(ordersTable.rating),
      totalOrders: count(ordersTable.id),
    }).from(ordersTable).where(and(eq(ordersTable.mitraId, m.userId), eq(ordersTable.status, "done")));
    return {
      ...m,
      rating: stats?.rating != null ? parseFloat(Number(stats.rating).toFixed(1)) : null,
      totalOrders: Number(stats?.totalOrders) || 0,
    };
  }));

  res.json({ mitra });
});

// Trip-based verticals (transport/courier/food): fare over pickup→destination.
const TRIP_SERVICES = new Set(["goride", "gocar", "gosend", "goshop", "gofood"]);

// Ojol umbrella: satu mitra motor menerima order antar penumpang + kirim + belanja + makan.
const OJOL_ORDER_TYPES = ["goride", "gosend", "goshop", "gofood"];
const OJOL_CAPABLE_MITRA = ["ojol", "goride", "gosend", "goshop", "gofood"];
function normSvc(s: string): string { return s.toLowerCase().replace(/[\s_-]+/g, ""); }
function isOjolOrderType(s: string): boolean { return OJOL_ORDER_TYPES.includes(normSvc(s)); }
// Radius maksimal (km) antara titik jemput order dan lokasi mitra agar order bisa
// disebar/diterima. Mengunci order ke wilayahnya: mitra luar kota tidak kebagian.
const ORDER_RADIUS_KM = 25;
// Mitra hanya ditawari order jika lokasi GPS diperbarui dalam 2 menit terakhir.
const MAX_MITRA_LOCATION_AGE_MS = 2 * 60 * 1000;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Faktor "belok-belokan" jalan. Dipakai HANYA sebagai jaring pengaman saat OSRM benar-benar
// gagal — supaya jarak (dan biaya driver) tidak pernah memakai garis lurus mentah yang lebih
// pendek dari jalan sebenarnya (merugikan driver). Estimasi jalan = garis lurus × faktor.
const ROAD_DETOUR_FACTOR = 1.4;

// Jarak mengikuti jalan (OSRM), dengan sekali percobaan ulang bila gagal. Kalau OSRM tetap
// tidak bisa dihubungi, pakai estimasi jalan (garis lurus × faktor belok) — TIDAK PERNAH
// garis lurus mentah.
async function roadDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number, log?: any): Promise<number> {
  const url = `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=false`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) {
        const data: any = await res.json();
        const meters = data?.routes?.[0]?.distance;
        if (typeof meters === "number" && meters > 0) return meters / 1000;
      }
    } catch (err) {
      if (attempt === 1) log?.warn?.({ err }, "OSRM gagal setelah retry — pakai estimasi jalan (garis lurus × faktor belok)");
    } finally {
      clearTimeout(timer);
    }
  }
  return haversineKm(lat1, lng1, lat2, lng2) * ROAD_DETOUR_FACTOR;
}

// POST /api/pengguna/orders — buat order baru (multipart/form-data, foto opsional)
router.post("/orders", (req, res, next) => {
  uploadOrderPhoto.single("foto")(req, res, (err) => {
    if (err) { res.status(400).json({ error: err.message }); return; }
    next();
  });
}, async (req: any, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const { vehicleType, vehicleModel, vehicleYear, damageCategories, description,
    pickupAddress, detailAlamat, pickupLat, pickupLng, serviceType,
    destLat, destLng, destAddress,
    recipientName, recipientPhone, itemNote, merchantId, orderItems } = req.body;

  const svcType = serviceType ?? "bengkel";
  const isTrip = TRIP_SERVICES.has(svcType.toLowerCase().replace(/[\s_-]+/g, ""));

  if (!pickupAddress) {
    res.status(400).json({ error: "Alamat jemput wajib diisi" }); return;
  }
  // On-site services (bengkel/cuci/dll) butuh data kendaraan; trip services tidak.
  if (!isTrip && !vehicleModel) {
    res.status(400).json({ error: "Data tidak lengkap" }); return;
  }

  const orderNo = `ORD${Date.now().toString().slice(-8)}${Math.random().toString(36).slice(2,6).toUpperCase()}`;

  // Foto kendaraan pengguna (opsional) — upload ke Cloudinary
  let penggunaPhotoPath: string | null = null;
  if (req.file) {
    try {
      penggunaPhotoPath = await uploadBufferToCloudinary(req.file.buffer, { folder: "ride/order-photos" });
    } catch (err) {
      req.log?.error({ err }, "Gagal upload foto order ke Cloudinary");
    }
  }

  // damageCategories bisa string (FormData) atau array (JSON)
  let dmgCats: string[] = [];
  if (Array.isArray(damageCategories)) dmgCats = damageCategories;
  else if (typeof damageCategories === "string") { try { dmgCats = JSON.parse(damageCategories); } catch { dmgCats = []; } }

  // orderItems (GoFood/GoShop) bisa string (FormData) atau array (JSON)
  let items: { id?: number; name: string; qty: number; price: number; note?: string }[] | null = null;
  if (Array.isArray(orderItems)) items = orderItems;
  else if (typeof orderItems === "string") { try { items = JSON.parse(orderItems); } catch { items = null; } }

  const pLat = typeof pickupLat === "number" ? pickupLat : (pickupLat ? parseFloat(pickupLat) : null);
  const pLng = typeof pickupLng === "number" ? pickupLng : (pickupLng ? parseFloat(pickupLng) : null);
  const dLat = typeof destLat === "number" ? destLat : (destLat ? parseFloat(destLat) : null);
  const dLng = typeof destLng === "number" ? destLng : (destLng ? parseFloat(destLng) : null);
  const merchantIdNum = merchantId != null && merchantId !== "" ? parseInt(String(merchantId)) : null;

  // GoFood: hitung total harga makanan (talangan) dari harga menu saat order dibuat,
  // dan set status warung awal 'menunggu'. Warung akan konfirmasi & masak.
  const isGofood = svcType.toLowerCase().replace(/[\s_-]+/g, "") === "gofood";
  let foodTotal: number | null = null;
  let merchantStatusInit: string | null = null;
  if (isGofood) {
    // GoFood WAJIB punya warung + minimal 1 item — jangan biarkan order pangan
    // dibuat tanpa warung/keranjang (akan merusak alur masak & talangan).
    if (merchantIdNum == null || !items || items.length === 0) {
      res.status(400).json({ error: "Pesanan makanan harus menyertakan warung dan minimal 1 item menu" });
      return;
    }
    // Warung harus ada, sudah disetujui, dan sedang buka (samakan dgn filter daftar warung).
    const [mch] = await db.select({ status: merchantsTable.status, isOpen: merchantsTable.isOpen })
      .from(merchantsTable).where(eq(merchantsTable.id, merchantIdNum)).limit(1);
    if (!mch || mch.status !== "approved" || !mch.isOpen) {
      res.status(400).json({ error: "Warung tidak tersedia atau sedang tutup" });
      return;
    }
    // Harga makanan (talangan) HARUS otoritatif dari DB — abaikan harga dari klien
    // agar tidak bisa dimanipulasi. Cocokkan tiap item ke menu_items milik merchant.
    const menuRows = await db.select({ id: menuItemsTable.id, name: menuItemsTable.name, price: menuItemsTable.price, isAvailable: menuItemsTable.isAvailable })
      .from(menuItemsTable).where(eq(menuItemsTable.merchantId, merchantIdNum));
    const byId = new Map(menuRows.map(m => [m.id, m]));
    const byName = new Map(menuRows.map(m => [m.name.trim().toLowerCase(), m]));
    const authItems: { id?: number; name: string; qty: number; price: number; note?: string }[] = [];
    for (const it of items) {
      const qty = Math.max(1, Math.floor(Number(it.qty) || 0));
      const menu = (it.id != null && byId.has(Number(it.id)))
        ? byId.get(Number(it.id))
        : byName.get(String(it.name ?? "").trim().toLowerCase());
      if (!menu || !menu.isAvailable) {
        res.status(400).json({ error: `Menu "${it.name ?? it.id}" tidak tersedia` });
        return;
      }
      authItems.push({ id: menu.id, name: menu.name, qty, price: menu.price, note: it.note });
    }
    items = authItems;
    foodTotal = authItems.reduce((sum, it) => sum + it.price * it.qty, 0);
    merchantStatusInit = "menunggu";
  }

  // Trip verticals: precompute pickup→destination distance for the fare (mengikuti jalan via OSRM).
  let tripDistanceKm: number | null = null;
  if (isTrip && pLat != null && pLng != null && dLat != null && dLng != null) {
    tripDistanceKm = await roadDistanceKm(pLat, pLng, dLat, dLng, req.log);
  }

  const [order] = await db.insert(ordersTable).values({
    orderNo,
    penggunaId,
    serviceType: svcType,
    vehicleType,
    vehicleModel,
    vehicleYear,
    damageCategories: dmgCats,
    description,
    pickupAddress,
    detailAlamat,
    pickupLat: pLat,
    pickupLng: pLng,
    destLat: dLat,
    destLng: dLng,
    destAddress: destAddress ?? null,
    tripDistanceKm,
    recipientName: recipientName ?? null,
    recipientPhone: recipientPhone ?? null,
    itemNote: itemNote ?? null,
    merchantId: merchantIdNum,
    orderItems: items,
    foodTotal,
    merchantStatus: merchantStatusInit,
    status: "pending",
    penggunaPhotoPath,
  }).returning({ id: ordersTable.id, orderNo: ordersTable.orderNo });

  scheduleUnassignedOrderExpiry(order.id);

  await recordOrderActivity({
    orderId: order.id,
    actorId: penggunaId,
    actorRole: "pengguna",
    action: "order_created",
    toValue: "pending",
    message: "Pengguna membuat pesanan",
    metadata: { serviceType: svcType, orderNo: order.orderNo },
  });

  // Notify only available (online + no active order) mitra of this service type
  try {
    const [pengguna] = await db.select({ name: usersTable.name, profilePhotoPath: usersTable.profilePhotoPath }).from(usersTable).where(eq(usersTable.id, penggunaId)).limit(1);

    // Get all online mitra for this service type
    const onlineMitra = await db.select({
      userId: mitraLocationsTable.userId,
      lat: mitraLocationsTable.lat,
      lng: mitraLocationsTable.lng,
      serviceType: mitraLocationsTable.serviceType,
      locationUpdatedAt: mitraLocationsTable.locationUpdatedAt,
    })
      .from(mitraLocationsTable)
      .where(and(
        eq(mitraLocationsTable.isOnline, true),
        isOjolOrderType(svcType)
          ? inArray(mitraLocationsTable.serviceType, OJOL_CAPABLE_MITRA)
          : eq(mitraLocationsTable.serviceType, svcType),
      ));

    // Filter out mitra who already have an active order
    const busyMitra = await db.select({ mitraId: ordersTable.mitraId })
      .from(ordersTable)
      .where(and(
        inArray(ordersTable.status, ["accepted", "menuju", "tiba", "pengerjaan"]),
        inArray(ordersTable.mitraId, onlineMitra.map(m => m.userId).filter((id): id is number => id !== null))
      ));
    const busyIds = new Set(busyMitra.map(b => b.mitraId));

    const locationCheckAt = Date.now();
    const availableMitra = onlineMitra.filter(m => {
      if (m.userId === null || busyIds.has(m.userId)) return false;

      const mitraServiceKey = (m.serviceType ?? "").toLowerCase().replace(/[\s_-]+/g, "");
      const isOnDemandMitra = mitraServiceKey !== "travel" && mitraServiceKey !== "rental";

      if (isOnDemandMitra) {
        // Jangan tawarkan order on-demand memakai lokasi yang sudah usang atau tidak valid.
        const locationAgeMs = m.locationUpdatedAt
          ? locationCheckAt - m.locationUpdatedAt.getTime()
          : Number.POSITIVE_INFINITY;
        if (!Number.isFinite(locationAgeMs) || locationAgeMs < 0 ||
            locationAgeMs > MAX_MITRA_LOCATION_AGE_MS) return false;
        if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng) ||
            m.lat < -90 || m.lat > 90 || m.lng < -180 || m.lng > 180 ||
            (m.lat === 0 && m.lng === 0)) return false;
      }

      // Kunci wilayah tetap mengikuti aturan radius sebelumnya.
      if (pLat == null || pLng == null) return true;
      return haversineKm(pLat, pLng, m.lat, m.lng) <= ORDER_RADIUS_KM;
    });

    const payload = {
      id: order.id,
      orderNo: order.orderNo,
      serviceType: svcType,
      vehicleType,
      vehicleModel,
      vehicleYear,
      damageCategories: dmgCats,
      description: description ?? null,
      pickupAddress,
      pickupLat: pLat,
      pickupLng: pLng,
      destLat: dLat,
      destLng: dLng,
      destAddress: destAddress ?? null,
      tripDistanceKm,
      recipientName: recipientName ?? null,
      recipientPhone: recipientPhone ?? null,
      itemNote: itemNote ?? null,
      merchantId: merchantIdNum,
      orderItems: items,
      penggunaName: pengguna?.name ?? "",
      penggunaProfilePhoto: pengguna?.profilePhotoPath ?? null,
      penggunaPhotoPath,
      totalAmount: 0,
      platformFee: 0,
      createdAt: new Date().toISOString(),
    };

    // Emit individually to each available mitra
    for (const m of availableMitra) {
      io?.to(`user:${m.userId}`).emit("order:new", payload);
    }
    io?.to("room:admin").emit("admin:order_update", { type: "new", orderId: order.id });

    // GoFood: beri tahu warung tujuan (real-time + push) agar segera konfirmasi & masak.
    if (isGofood && merchantIdNum != null) {
      const [mch] = await db.select({ ownerUserId: merchantsTable.ownerUserId })
        .from(merchantsTable).where(eq(merchantsTable.id, merchantIdNum)).limit(1);
      if (mch?.ownerUserId) {
        io?.to(`user:${mch.ownerUserId}`).emit("merchant:order:new", {
          orderId: order.id,
          orderNo: order.orderNo,
          orderItems: items,
          foodTotal,
          penggunaName: pengguna?.name ?? "",
        });
        sendPushToUsers([mch.ownerUserId], {
          title: "🍽️ Pesanan Makanan Masuk!",
          body: `${pengguna?.name ?? "Konsumen"} memesan menu Anda. Konfirmasi sekarang!`,
          url: "/",
        }, "pesanan");
      }
    }

    // Push notification ke semua mitra yang tersedia (walau browser ditutup)
    const mitraIds = availableMitra.map(m => m.userId).filter((id): id is number => id !== null);
    if (mitraIds.length > 0) {
      sendPushToUsers(mitraIds, {
        title: "🔔 Pesanan Masuk!",
        body: `${pengguna?.name ?? "Konsumen"} membutuhkan layanan ${svcType}. Cek sekarang!`,
        url: "/",
      }, "pesanan");
    }
  } catch {}

  res.json({ orderId: order.id, orderNo: order.orderNo });
});

// GET /api/pengguna/orders/:id — poll status order
router.get("/orders/:id", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.id);
  if (isNaN(orderId)) { res.status(400).json({ error: "ID tidak valid" }); return; }

  const [order] = await db.select().from(ordersTable)
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.penggunaId, penggunaId)))
    .limit(1);

  if (!order) { res.status(404).json({ error: "Order tidak ditemukan" }); return; }

  // If accepted, fetch mitra info
  let mitraInfo = null;
  if (order.mitraId) {
    const [mitraUser] = await db.select({ name: usersTable.name, email: usersTable.email, profilePhotoPath: usersTable.profilePhotoPath })
      .from(usersTable).where(eq(usersTable.id, order.mitraId));
    const [mitraLoc] = await db.select({ lat: mitraLocationsTable.lat, lng: mitraLocationsTable.lng, speedKmh: mitraLocationsTable.speedKmh, serviceType: mitraLocationsTable.serviceType })
      .from(mitraLocationsTable).where(eq(mitraLocationsTable.userId, order.mitraId));
    const [stats] = await db.select({ rating: avg(ordersTable.rating), totalOrders: count(ordersTable.id) })
      .from(ordersTable).where(and(eq(ordersTable.mitraId, order.mitraId), eq(ordersTable.status, "done")));

    let vehicleDetails: Record<string, string | null> = {};
    const orderUsesMotorOrCar = order.serviceType === "gocar" || ["goride", "gosend", "goshop", "gofood"].includes(normSvc(order.serviceType));
    if (orderUsesMotorOrCar && mitraUser?.email) {
      const [mitraApplication] = await db.select({ details: mitraApplicationsTable.details })
        .from(mitraApplicationsTable)
        .where(eq(mitraApplicationsTable.email, mitraUser.email))
        .limit(1);
      const details = (mitraApplication?.details ?? {}) as Record<string, unknown>;
      vehicleDetails = {
        vehicleType: typeof details.vehicleType === "string" ? details.vehicleType : null,
        vehicleBrand: typeof details.vehicleBrand === "string" ? details.vehicleBrand : null,
        vehicleModel: typeof details.vehicleModel === "string" ? details.vehicleModel : null,
        vehicleColor: typeof details.vehicleColor === "string" ? details.vehicleColor : null,
        plateNumber: typeof details.plateNumber === "string" ? details.plateNumber : null,
        vehiclePhotoPath: typeof details.vehiclePhotoPath === "string" ? details.vehiclePhotoPath : null,
      };
    }

    mitraInfo = {
      id: order.mitraId,
      name: mitraUser?.name ?? "",
      profilePhotoPath: mitraUser?.profilePhotoPath ?? null,
      ...vehicleDetails,
      lat: mitraLoc?.lat ?? 0,
      lng: mitraLoc?.lng ?? 0,
      speedKmh: mitraLoc?.speedKmh ?? 0,
      serviceType: mitraLoc?.serviceType ?? "",
      rating: stats?.rating != null ? parseFloat(Number(stats.rating).toFixed(1)) : null,
      totalOrders: Number(stats?.totalOrders) || 0,
    };
  }

  res.json({
    id: order.id,
    orderNo: order.orderNo,
    serviceType: order.serviceType,
    status: order.status,
    trackingPhase: order.trackingPhase ?? "menuju",
    paymentData: order.paymentData ?? null,
    penggunaConfirmed: order.penggunaConfirmed ?? false,
    paymentConfirmedAt: order.paymentConfirmedAt ?? null,
    merchantStatus: order.merchantStatus ?? null,
    foodTotal: order.foodTotal ?? null,
    orderItems: order.orderItems ?? null,
    pickupLat: order.pickupLat,
    pickupLng: order.pickupLng,
    pickupAddress: order.pickupAddress,
    vehicleType: order.vehicleType,
    vehicleModel: order.vehicleModel,
    vehicleYear: order.vehicleYear,
    damageCategories: order.damageCategories,
    description: order.description,
    totalAmount: order.totalAmount,
    platformFee: order.platformFee,
    rating: order.rating ?? null,
    reviewComment: order.reviewComment ?? null,
    createdAt: order.createdAt,
    mitra: mitraInfo,
  });
});

// GET /api/pengguna/active-order — get current active order (pending/accepted)
router.get("/active-order", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  // Hanya tampilkan order yang:
  // 1. status accepted AND diupdate dalam 8 jam terakhir (menghindari order terbengkalai)
  // 2. ATAU status accepted AND phase selesai (menunggu pembayaran, perlu tetap tampil)
  const eightHoursAgo = new Date(Date.now() - 8 * 60 * 60 * 1000);
  const [order] = await db.select()
    .from(ordersTable)
    .where(and(
      eq(ordersTable.penggunaId, penggunaId),
      eq(ordersTable.status, "accepted"),
      or(
        gt(ordersTable.updatedAt, eightHoursAgo),
        eq(ordersTable.trackingPhase, "selesai")
      )
    ))
    .orderBy(desc(ordersTable.updatedAt))
    .limit(1);

  if (!order) { res.json({ order: null }); return; }

  let mitraName: string | null = null;
  if (order.mitraId) {
    const [mitraUser] = await db.select({ name: usersTable.name })
      .from(usersTable).where(eq(usersTable.id, order.mitraId));
    mitraName = mitraUser?.name ?? null;
  }

  let mitraLoc = null;
  if (order.mitraId) {
    const [ml] = await db.select({ lat: mitraLocationsTable.lat, lng: mitraLocationsTable.lng, speedKmh: mitraLocationsTable.speedKmh })
      .from(mitraLocationsTable).where(eq(mitraLocationsTable.userId, order.mitraId));
    mitraLoc = ml ?? null;
  }

  res.json({
    order: {
      id: order.id,
      orderNo: order.orderNo,
      serviceType: order.serviceType,
      status: order.status,
      trackingPhase: order.trackingPhase ?? "menuju",
      paymentData: order.paymentData ?? null,
      penggunaConfirmed: order.penggunaConfirmed ?? false,
      merchantStatus: order.merchantStatus ?? null,
      foodTotal: order.foodTotal ?? null,
      orderItems: order.orderItems ?? null,
      vehicleType: order.vehicleType,
      vehicleModel: order.vehicleModel,
      vehicleYear: order.vehicleYear,
      damageCategories: order.damageCategories,
      description: order.description,
      pickupAddress: order.pickupAddress,
      pickupLat: order.pickupLat,
      pickupLng: order.pickupLng,
      totalAmount: order.totalAmount,
      platformFee: order.platformFee,
      mitraId: order.mitraId,
      mitraName,
      mitraLat: mitraLoc?.lat ?? null,
      mitraLng: mitraLoc?.lng ?? null,
      mitraSpeedKmh: mitraLoc?.speedKmh ?? 0,
      createdAt: order.createdAt,
    }
  });
});

// PATCH /api/pengguna/orders/:id/confirm — pengguna setuju & panggil mitra
router.patch("/orders/:id/confirm", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.id);
  if (isNaN(orderId)) { res.status(400).json({ error: "ID tidak valid" }); return; }

  const [order] = await db.update(ordersTable)
    .set({ penggunaConfirmed: true, updatedAt: new Date() })
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.penggunaId, penggunaId), eq(ordersTable.status, "accepted")))
    .returning({ mitraId: ordersTable.mitraId });

  if (!order) { res.status(404).json({ error: "Order tidak ditemukan" }); return; }

  await recordOrderActivity({
    orderId,
    actorId: penggunaId,
    actorRole: "pengguna",
    action: "user_confirmed_order",
    fromValue: "belum dikonfirmasi",
    toValue: "dikonfirmasi",
    message: "Pengguna mengonfirmasi pesanan dan memanggil mitra",
  });

  try {
    if (order.mitraId) {
      io?.to(`user:${order.mitraId}`).emit("order:confirmed", { orderId });
      // Push ke mitra (walau browser ditutup)
      sendPushToUsers([order.mitraId], {
        title: "🚀 Konsumen Siap!",
        body: "Konsumen telah mengkonfirmasi. Segera menuju lokasi!",
        url: "/",
      }, "pesanan");
    }
  } catch {}

  res.json({ ok: true });
});

// POST /api/pengguna/orders/:id/confirm-payment — konfirmasi pembayaran oleh pengguna
router.post("/orders/:id/confirm-payment", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.id);
  if (isNaN(orderId)) { res.status(400).json({ error: "ID tidak valid" }); return; }

  const { paymentMethod, voucherCode } = req.body as { paymentMethod: string; voucherCode?: string | null };
  if (!paymentMethod) { res.status(400).json({ error: "paymentMethod wajib diisi" }); return; }

  const [order] = await db.select({
    id: ordersTable.id,
    status: ordersTable.status,
    penggunaId: ordersTable.penggunaId,
    paymentData: ordersTable.paymentData,
    paymentConfirmedAt: ordersTable.paymentConfirmedAt,
  }).from(ordersTable)
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.penggunaId, penggunaId)))
    .limit(1);

  if (!order) { res.status(404).json({ error: "Order tidak ditemukan" }); return; }
  if (!order.paymentData) { res.status(400).json({ error: "Data pembayaran belum tersedia" }); return; }
  if (order.paymentConfirmedAt) { res.json({ ok: true, alreadyConfirmed: true }); return; }

  let total: number = (order.paymentData as any).total ?? 0;
  let discount = 0;

  // Terapkan voucher jika ada
  if (voucherCode) {
    const now = new Date();
    const [voucher] = await db.select().from(vouchersTable)
      .where(and(
        eq(vouchersTable.code, voucherCode.toUpperCase()),
        eq(vouchersTable.isActive, true),
        or(isNull(vouchersTable.expiresAt), gt(vouchersTable.expiresAt, now))
      )).limit(1);

    if (voucher) {
      const withinUsageLimit = !voucher.usageLimit || voucher.usageCount < voucher.usageLimit;
      if (withinUsageLimit && total >= voucher.minOrder) {
        if (voucher.discountType === "percent") {
          discount = Math.round((total * voucher.discountValue) / 100);
          if (voucher.maxDiscount) discount = Math.min(discount, voucher.maxDiscount);
        } else {
          discount = Math.min(voucher.discountValue, total);
        }
        await db.update(vouchersTable)
          .set({ usageCount: sql`${vouchersTable.usageCount} + 1` })
          .where(eq(vouchersTable.id, voucher.id));
        // Catat pemakaian voucher untuk riwayat pengguna
        try {
          await db.insert(voucherUsageTable).values({
            penggunaId,
            voucherId: voucher.id,
            code: voucher.code,
            orderId,
            discount,
          });
        } catch { /* jangan blok konfirmasi bayar */ }
      }
    }
  }

  const finalTotal = Math.max(0, total - discount);

  // Simpan metode pembayaran + waktu konfirmasi + penggunaConfirmed (status TETAP accepted, tunggu mitra konfirmasi)
  const updatedPaymentData = { ...(order.paymentData as any), paymentMethod, discount, finalTotal };
  const [updated] = await db.update(ordersTable)
    .set({
      paymentData: updatedPaymentData,
      paymentConfirmedAt: new Date(),
      penggunaConfirmed: true,
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, orderId))
    .returning({ mitraId: ordersTable.mitraId, penggunaId: ordersTable.penggunaId });

  if (updated) {
    await recordOrderActivity({
      orderId,
      actorId: penggunaId,
      actorRole: "pengguna",
      action: "payment_confirmed_by_pengguna",
      fromValue: "belum dikonfirmasi",
      toValue: "dikonfirmasi",
      message: "Pengguna mengonfirmasi pembayaran",
      metadata: { paymentMethod, discount, finalTotal },
    });
  }

  // Notifikasi mitra: konsumen sudah konfirmasi bayar — mitra yang klik selesai
  if (updated?.mitraId) {
    io?.to(`user:${updated.mitraId}`).emit("order:payment_confirmed", {
      orderId, discount, finalTotal, paymentMethod,
    });
    sendPushToUsers([updated.mitraId], {
      title: "💰 Konsumen Konfirmasi Bayar!",
      body: `Konsumen sudah konfirmasi bayar via ${paymentMethod === "cash" ? "tunai" : paymentMethod}. Harap konfirmasi terima pembayaran.`,
      url: "/",
    }, "pesanan");
  }

  res.json({ ok: true, discount, finalTotal });
});

// POST /api/pengguna/orders/:id/review — kirim ulasan & rating
router.post("/orders/:id/review", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.id);
  const { rating, comment } = req.body as { rating: number; comment?: string };

  if (!rating || rating < 1 || rating > 5) {
    res.status(400).json({ error: "Rating harus antara 1-5" }); return;
  }

  // Cek apakah order ada dan milik pengguna ini
  const [existing] = await db.select({ id: ordersTable.id, status: ordersTable.status, rating: ordersTable.rating })
    .from(ordersTable)
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.penggunaId, penggunaId)))
    .limit(1);

  if (!existing) { res.status(404).json({ error: "Order tidak ditemukan" }); return; }
  if (existing.status !== "done") { res.status(400).json({ error: "Hanya bisa memberi rating untuk order yang sudah selesai" }); return; }
  if (existing.rating !== null) { res.status(409).json({ error: "Rating sudah pernah diberikan untuk order ini" }); return; }

  await db.update(ordersTable)
    .set({ rating, reviewComment: comment?.trim() || null, updatedAt: new Date() })
    .where(eq(ordersTable.id, orderId));

  await recordOrderActivity({
    orderId,
    actorId: penggunaId,
    actorRole: "pengguna",
    action: "review_submitted",
    toValue: String(rating),
    message: "Pengguna mengirim penilaian",
    metadata: { rating, comment: comment?.trim() || null },
  });

  // Notify mitra bahwa ada rating baru
  const [order] = await db.select({ mitraId: ordersTable.mitraId }).from(ordersTable).where(eq(ordersTable.id, orderId)).limit(1);
  if (order?.mitraId) {
    io?.to(`user:${order.mitraId}`).emit("order:rated", { orderId, rating, comment: comment?.trim() || null });
    const stars = "⭐".repeat(Math.min(rating, 5));
    sendPushToUsers([order.mitraId], {
      title: `${stars} Ulasan Baru dari Konsumen`,
      body: comment?.trim() ? `"${comment.trim().slice(0, 70)}"` : `Konsumen memberi rating ${rating} bintang.`,
      url: "/",
    }, "pesanan");
  }

  res.json({ ok: true });
});

// GET /api/pengguna/orders/:id/receipt — data untuk struk
router.get("/orders/:id/receipt", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.id);
  const [order] = await db.select().from(ordersTable)
    .where(and(eq(ordersTable.id, orderId), eq(ordersTable.penggunaId, penggunaId)))
    .limit(1);

  if (!order) { res.status(404).json({ error: "Order tidak ditemukan" }); return; }

  let mitraName: string | null = null;
  if (order.mitraId) {
    const [m] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, order.mitraId));
    mitraName = m?.name ?? null;
  }
  const [pengguna] = await db.select({ name: usersTable.name }).from(usersTable).where(eq(usersTable.id, penggunaId));

  res.json({
    orderNo: order.orderNo,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    penggunaName: pengguna?.name ?? null,
    mitraName,
    vehicleModel: order.vehicleModel,
    vehicleYear: order.vehicleYear,
    damageCategories: order.damageCategories,
    pickupAddress: order.pickupAddress,
    paymentData: order.paymentData,
    totalAmount: order.totalAmount,
    rating: order.rating,
    reviewComment: order.reviewComment,
  });
});

// DELETE /api/pengguna/orders/:id — batalkan order
// GET /api/pengguna/order-history — riwayat order selesai & dibatalkan milik pengguna
router.get("/chat-history", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const mitraUsers = aliasedTable(usersTable, "chat_mitra_users");
  const conversations = await db.select({
    id: ordersTable.id,
    orderNo: ordersTable.orderNo,
    serviceType: ordersTable.serviceType,
    vehicleModel: ordersTable.vehicleModel,
    createdAt: ordersTable.createdAt,
    status: ordersTable.status,
    mitraName: mitraUsers.name,
    lastMessage: sql<string | null>`(select cm.message from chat_messages cm where cm.order_id = ${ordersTable.id} order by cm.created_at desc limit 1)`,
    lastAt: sql<string | null>`(select cm.created_at from chat_messages cm where cm.order_id = ${ordersTable.id} order by cm.created_at desc limit 1)`,
  }).from(ordersTable)
    .leftJoin(mitraUsers, eq(ordersTable.mitraId, mitraUsers.id))
    .where(and(
      eq(ordersTable.penggunaId, penggunaId),
      inArray(ordersTable.status, ["done", "cancelled", "rejected"]),
      sql`exists (select 1 from chat_messages cm where cm.order_id = ${ordersTable.id})`,
    ))
    .orderBy(desc(sql`(select cm.created_at from chat_messages cm where cm.order_id = ${ordersTable.id} order by cm.created_at desc limit 1)`))
    .limit(50);

  res.json({ conversations });
});

router.get("/order-history", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const mitraUsers = aliasedTable(usersTable, "mitra_users");

  const orders = await db.select({
    id: ordersTable.id,
    orderNo: ordersTable.orderNo,
    serviceType: ordersTable.serviceType,
    vehicleModel: ordersTable.vehicleModel,
    vehicleYear: ordersTable.vehicleYear,
    damageCategories: ordersTable.damageCategories,
    pickupAddress: ordersTable.pickupAddress,
    totalAmount: ordersTable.totalAmount,
    paymentData: ordersTable.paymentData,
    createdAt: ordersTable.createdAt,
    status: ordersTable.status,
    rating: ordersTable.rating,
    reviewComment: ordersTable.reviewComment,
    cancelReason: ordersTable.cancelReason,
    canceledBy: ordersTable.canceledBy,
    mitraName: mitraUsers.name,
  }).from(ordersTable)
    .leftJoin(mitraUsers, eq(ordersTable.mitraId, mitraUsers.id))
    .where(and(eq(ordersTable.penggunaId, penggunaId), inArray(ordersTable.status, ["done", "cancelled", "rejected"])))
    .orderBy(desc(ordersTable.createdAt))
    .limit(30);

  res.json({ orders });
});

router.delete("/orders/:id", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.id);
  const cancelReason: string | undefined = req.body?.cancelReason;

  const [cancelled] = await db.update(ordersTable)
    .set({
      status: "cancelled",
      canceledBy: "pengguna",
      cancelReason: cancelReason ?? null,
      updatedAt: new Date(),
    })
    .where(and(
      eq(ordersTable.id, orderId),
      eq(ordersTable.penggunaId, penggunaId),
      or(eq(ordersTable.status, "pending"), eq(ordersTable.status, "accepted")) as any,
    ))
    .returning({ id: ordersTable.id, mitraId: ordersTable.mitraId, serviceType: ordersTable.serviceType });

  if (cancelled) {
    await recordOrderActivity({
      orderId: cancelled.id,
      actorId: penggunaId,
      actorRole: "pengguna",
      action: "order_cancelled",
      fromValue: "aktif",
      toValue: "cancelled",
      message: "Pengguna membatalkan pesanan",
      metadata: { cancelReason: cancelReason ?? null },
    });

    try {
      io?.to(`order:${cancelled.id}`).emit("order:cancelled", { orderId: cancelled.id, canceledBy: "pengguna", cancelReason });
      if (cancelled.mitraId) {
        // Order sudah diterima mitra — notifikasi langsung ke mitra.
        // Mitra socket bergabung di room `user:<id>` (lihat socket.ts), bukan `mitra:<id>`.
        io?.to(`user:${cancelled.mitraId}`).emit("order:cancelled", { orderId: cancelled.id, canceledBy: "pengguna", cancelReason });
        sendPushToUsers([cancelled.mitraId], {
          title: "❌ Pesanan Dibatalkan",
          body: cancelReason ? `Konsumen membatalkan. Alasan: ${cancelReason}` : "Konsumen membatalkan pesanan.",
          url: "/",
        }, "pesanan");
      } else if (cancelled.serviceType) {
        // Order masih pending — broadcast ke semua mitra service type ini agar segera refresh
        io?.to(`service:${cancelled.serviceType}`).emit("order:cancelled", { orderId: cancelled.id, canceledBy: "pengguna", cancelReason });
      }
      io?.to("room:admin").emit("admin:order_update", { type: "cancelled", orderId: cancelled.id });
    } catch { /* ignore */ }
  }

  res.json({ ok: !!cancelled });
});

// GET /api/pengguna/profile — profil lengkap pengguna
router.get("/profile", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const [user] = await db.select({
    id: usersTable.id, name: usersTable.name, email: usersTable.email,
    phone: usersTable.phone, createdAt: usersTable.createdAt,
    profilePhotoPath: usersTable.profilePhotoPath,
  }).from(usersTable).where(eq(usersTable.id, penggunaId)).limit(1);
  if (!user) { res.status(404).json({ error: "User tidak ditemukan" }); return; }
  res.json(user);
});

// PUT /api/pengguna/profile — update nama
router.put("/profile", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { name } = req.body as { name?: string };
  if (!name?.trim()) { res.status(400).json({ error: "Nama tidak boleh kosong" }); return; }
  await db.update(usersTable).set({ name: name.trim() }).where(eq(usersTable.id, penggunaId));
  res.json({ ok: true, name: name.trim() });
});

// PUT /api/pengguna/change-password
router.put("/change-password", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  if (!currentPassword || !newPassword) { res.status(400).json({ error: "Semua field wajib diisi" }); return; }
  if (newPassword.length < 8) { res.status(400).json({ error: "Password baru minimal 8 karakter" }); return; }
  const [user] = await db.select({ passwordHash: usersTable.passwordHash })
    .from(usersTable).where(eq(usersTable.id, penggunaId)).limit(1);
  if (!user) { res.status(404).json({ error: "User tidak ditemukan" }); return; }
  if (user.passwordHash !== hashPassword(currentPassword)) {
    res.status(400).json({ error: "Password lama tidak sesuai" }); return;
  }
  await db.update(usersTable).set({ passwordHash: hashPassword(newPassword) })
    .where(eq(usersTable.id, penggunaId));
  res.json({ ok: true });
});

// POST /api/pengguna/upload-photo — upload foto profil
router.post("/upload-photo", (req, res, next) => {
  uploadPhoto.single("photo")(req, res, (err) => {
    if (err) { res.status(400).json({ error: err.message }); return; }
    next();
  });
}, async (req: any, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  if (!req.file) { res.status(400).json({ error: "Tidak ada file yang diunggah" }); return; }
  let photoUrl: string;
  try {
    photoUrl = await uploadBufferToCloudinary(req.file.buffer, { folder: "ride/profile" });
  } catch (err) {
    console.error("Gagal upload foto profil ke Cloudinary:", err);
    res.status(500).json({ error: "Gagal upload foto, coba lagi" }); return;
  }
  await db.update(usersTable).set({ profilePhotoPath: photoUrl }).where(eq(usersTable.id, penggunaId));
  res.json({ ok: true, photoUrl });
});

// POST /api/pengguna/request-profile-otp — minta OTP untuk ganti HP/email
router.post("/request-profile-otp", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { field, value } = req.body as { field: "phone" | "email"; value: string };
  if (!field || !value) { res.status(400).json({ error: "Field dan value wajib diisi" }); return; }
  if (field !== "phone" && field !== "email") { res.status(400).json({ error: "Field tidak valid" }); return; }
  if (field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    res.status(400).json({ error: "Format email tidak valid" }); return;
  }
  if (field === "phone" && !isValidPhone(value)) {
    res.status(400).json({ error: "Nomor HP tidak valid. Contoh: 0812xxxxxxx" }); return;
  }

  // Nilai final yang akan disimpan (nomor dinormalisasi ke E.164). Uniqueness &
  // penyimpanan HARUS memakai bentuk yang sama agar duplikat tidak lolos.
  const finalValue = field === "phone" ? normalizePhone(value) : value;

  // Check uniqueness
  const existing = await db.select({ id: usersTable.id })
    .from(usersTable)
    .where(
      field === "email" ? eq(usersTable.email, finalValue) : eq(usersTable.phone, finalValue),
    ).limit(1);
  if (existing.length > 0 && existing[0].id !== penggunaId) {
    res.status(409).json({ error: `${field === "email" ? "Email" : "Nomor HP"} sudah digunakan akun lain` }); return;
  }

  // Ganti HP: kirim OTP ke nomor BARU (bukti kepemilikan). Ganti email: kirim OTP
  // ke nomor HP pengguna saat ini (OTP.id mengirim via WhatsApp/SMS, bukan email).
  let destination = finalValue;
  if (field === "email") {
    const [me] = await db.select({ phone: usersTable.phone }).from(usersTable).where(eq(usersTable.id, penggunaId)).limit(1);
    if (!me?.phone) { res.status(400).json({ error: "Nomor HP akun belum diatur, tidak bisa mengirim OTP" }); return; }
    destination = me.phone;
  }

  const sent = await sendOtp(destination);
  if (!sent.ok) { res.status(502).json({ error: sent.error }); return; }

  (req.session as any).profileOtp = {
    otpId: sent.otpId,
    field,
    value: finalValue,
    userId: penggunaId,
    expiresAt: Date.now() + 10 * 60 * 1000,
  };
  res.json({ ok: true, message: `Kode OTP telah dikirim ke ${destination}` });
});

// POST /api/pengguna/verify-profile-otp — verifikasi OTP dan simpan perubahan
router.post("/verify-profile-otp", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { otp } = req.body as { otp: string };
  if (!otp) { res.status(400).json({ error: "Kode OTP wajib diisi" }); return; }
  const pending = (req.session as any).profileOtp as { otpId: string; field: string; value: string; userId: number; expiresAt: number } | undefined;
  if (!pending) { res.status(400).json({ error: "Tidak ada permintaan OTP aktif" }); return; }
  if (pending.userId !== penggunaId) { res.status(403).json({ error: "OTP bukan milik Anda" }); return; }
  if (Date.now() > pending.expiresAt) {
    delete (req.session as any).profileOtp;
    res.status(400).json({ error: "Kode OTP sudah kadaluarsa" }); return;
  }
  const check = await verifyOtp(pending.otpId, otp.trim());
  if (!check.ok) { res.status(400).json({ error: check.error ?? "Kode OTP tidak valid" }); return; }
  const update: Record<string, string> = {};
  update[pending.field === "phone" ? "phone" : "email"] = pending.value;
  try {
    await db.update(usersTable).set(update as any).where(eq(usersTable.id, penggunaId));
  } catch (err: any) {
    // Balapan: nilai bisa terpakai akun lain antara precheck dan update ini.
    if (err?.code === "23505" || /unique|duplicate/i.test(String(err?.message))) {
      res.status(409).json({ error: `${pending.field === "email" ? "Email" : "Nomor HP"} sudah digunakan akun lain` });
      return;
    }
    throw err;
  }
  delete (req.session as any).profileOtp;
  res.json({ ok: true, field: pending.field, value: pending.value });
});

// GET /api/pengguna/login-history — riwayat login (perangkat + waktu)
router.get("/login-history", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const rows = await db.select({
    id: loginHistoryTable.id,
    ipAddress: loginHistoryTable.ipAddress,
    userAgent: loginHistoryTable.userAgent,
    createdAt: loginHistoryTable.createdAt,
  }).from(loginHistoryTable)
    .where(and(eq(loginHistoryTable.userId, penggunaId), eq(loginHistoryTable.role, "pengguna")))
    .orderBy(desc(loginHistoryTable.createdAt))
    .limit(20);
  res.json({ history: rows });
});

// GET /api/pengguna/addresses — daftar alamat tersimpan
router.get("/addresses", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const rows = await db.select().from(userAddressesTable)
    .where(eq(userAddressesTable.penggunaId, penggunaId))
    .orderBy(desc(userAddressesTable.isDefault), desc(userAddressesTable.createdAt));
  res.json({ addresses: rows });
});

// POST /api/pengguna/addresses — tambah alamat
router.post("/addresses", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { label, address, lat, lng, isDefault } = req.body as {
    label?: string; address?: string; lat?: number; lng?: number; isDefault?: boolean;
  };
  if (!label?.trim() || !address?.trim()) {
    res.status(400).json({ error: "Label dan alamat wajib diisi" }); return;
  }
  if (isDefault) {
    await db.update(userAddressesTable).set({ isDefault: false })
      .where(eq(userAddressesTable.penggunaId, penggunaId));
  }
  const [row] = await db.insert(userAddressesTable).values({
    penggunaId, label: label.trim(), address: address.trim(),
    lat: lat ?? null, lng: lng ?? null, isDefault: !!isDefault,
  }).returning();
  res.status(201).json({ address: row });
});

// PUT /api/pengguna/addresses/:id — ubah alamat
router.put("/addresses/:id", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID tidak valid" }); return; }
  const { label, address, lat, lng, isDefault } = req.body as {
    label?: string; address?: string; lat?: number; lng?: number; isDefault?: boolean;
  };
  if (isDefault) {
    await db.update(userAddressesTable).set({ isDefault: false })
      .where(eq(userAddressesTable.penggunaId, penggunaId));
  }
  const set: Record<string, unknown> = {};
  if (label != null) set.label = label.trim();
  if (address != null) set.address = address.trim();
  if (lat !== undefined) set.lat = lat;
  if (lng !== undefined) set.lng = lng;
  if (isDefault !== undefined) set.isDefault = !!isDefault;
  const [row] = await db.update(userAddressesTable).set(set)
    .where(and(eq(userAddressesTable.id, id), eq(userAddressesTable.penggunaId, penggunaId)))
    .returning();
  if (!row) { res.status(404).json({ error: "Alamat tidak ditemukan" }); return; }
  res.json({ address: row });
});

// DELETE /api/pengguna/addresses/:id — hapus alamat
router.delete("/addresses/:id", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID tidak valid" }); return; }
  const [row] = await db.delete(userAddressesTable)
    .where(and(eq(userAddressesTable.id, id), eq(userAddressesTable.penggunaId, penggunaId)))
    .returning({ id: userAddressesTable.id });
  if (!row) { res.status(404).json({ error: "Alamat tidak ditemukan" }); return; }
  res.json({ ok: true });
});

// GET /api/pengguna/voucher-history — riwayat pemakaian voucher
router.get("/voucher-history", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const rows = await db.select({
    id: voucherUsageTable.id,
    code: voucherUsageTable.code,
    discount: voucherUsageTable.discount,
    orderId: voucherUsageTable.orderId,
    usedAt: voucherUsageTable.usedAt,
    orderNo: ordersTable.orderNo,
  }).from(voucherUsageTable)
    .leftJoin(ordersTable, eq(voucherUsageTable.orderId, ordersTable.id))
    .where(eq(voucherUsageTable.penggunaId, penggunaId))
    .orderBy(desc(voucherUsageTable.usedAt))
    .limit(30);
  res.json({ history: rows });
});

// GET /api/pengguna/vouchers/active — ambil voucher yang masih aktif & belum habis
router.get("/vouchers/active", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const now = new Date();
  const rows = await db
    .select({
      id: vouchersTable.id,
      code: vouchersTable.code,
      discountType: vouchersTable.discountType,
      discountValue: vouchersTable.discountValue,
      minOrder: vouchersTable.minOrder,
      maxDiscount: vouchersTable.maxDiscount,
      description: vouchersTable.description,
      expiresAt: vouchersTable.expiresAt,
      usageLimit: vouchersTable.usageLimit,
      usageCount: vouchersTable.usageCount,
    })
    .from(vouchersTable)
    .where(
      and(
        eq(vouchersTable.isActive, true),
        or(isNull(vouchersTable.expiresAt), gt(vouchersTable.expiresAt, now)),
        or(isNull(vouchersTable.usageLimit), lt(vouchersTable.usageCount, vouchersTable.usageLimit))
      )
    )
    .orderBy(desc(vouchersTable.createdAt))
    .limit(10);
  res.json({ vouchers: rows });
});

// GET /api/pengguna/vouchers/check?code=RIDE10&total=50000 — validasi voucher & hitung diskon
router.get("/vouchers/check", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const code = String(req.query.code ?? "").toUpperCase().trim();
  const total = parseInt(String(req.query.total ?? "0")) || 0;

  if (!code) { res.status(400).json({ error: "Kode voucher wajib diisi" }); return; }

  const now = new Date();
  const [voucher] = await db.select().from(vouchersTable)
    .where(and(
      eq(vouchersTable.code, code),
      eq(vouchersTable.isActive, true),
      or(isNull(vouchersTable.expiresAt), gt(vouchersTable.expiresAt, now))
    )).limit(1);

  if (!voucher) { res.json({ valid: false, error: "Kode voucher tidak valid atau sudah kadaluarsa" }); return; }

  const withinUsageLimit = !voucher.usageLimit || voucher.usageCount < voucher.usageLimit;
  if (!withinUsageLimit) { res.json({ valid: false, error: "Voucher sudah mencapai batas penggunaan" }); return; }

  if (total < voucher.minOrder) {
    res.json({ valid: false, error: `Minimum order Rp ${voucher.minOrder.toLocaleString("id-ID")} untuk voucher ini` }); return;
  }

  let discount = 0;
  if (voucher.discountType === "percent") {
    discount = Math.round((total * voucher.discountValue) / 100);
    if (voucher.maxDiscount) discount = Math.min(discount, voucher.maxDiscount);
  } else {
    discount = Math.min(voucher.discountValue, total);
  }

  res.json({
    valid: true,
    code: voucher.code,
    discount,
    finalTotal: Math.max(0, total - discount),
    description: voucher.description ?? "",
    discountType: voucher.discountType,
    discountValue: voucher.discountValue,
  });
});

// GET /api/pengguna/reports — ambil laporan milik user ini
router.get("/reports", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const rows = await db
    .select()
    .from(reportsTable)
    .where(eq(reportsTable.userId, penggunaId))
    .orderBy(desc(reportsTable.createdAt))
    .limit(50);
  res.json({ reports: rows });
});

// POST /api/pengguna/reports — kirim laporan baru
router.post("/reports", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { type, title, message, orderId, orderNo } = req.body as { type?: string; title: string; message: string; orderId?: number; orderNo?: string };
  if (!title?.trim() || !message?.trim()) {
    res.status(400).json({ error: "Judul dan isi laporan wajib diisi" }); return;
  }
  const [inserted] = await db.insert(reportsTable).values({
    userId: penggunaId,
    orderId: orderId ?? null,
    orderNo: orderNo ?? null,
    type: type ?? "general",
    title: title.trim(),
    message: message.trim(),
    status: "open",
  }).returning();
  res.json({ ok: true, report: inserted });
});

// GET /api/pengguna/tarif — ambil konfigurasi tarif dari sistem settings (public untuk pengguna login)
router.get("/tarif", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }
  const { systemSettingsTable } = await import("@workspace/db/schema");
  const rows = await db.select().from(systemSettingsTable);
  const cfg: Record<string, string> = {};
  rows.forEach(r => { cfg[r.key] = r.value; });
  res.json({ tarif: cfg });
});

// POST /api/pengguna/chat/:orderId — send chat as PENGGUNA (session-enforced, no ambiguity)
router.post("/chat/:orderId", async (req, res) => {
  const penggunaId = getPenggunaId(req);
  if (!penggunaId) { res.status(401).json({ error: "Belum login" }); return; }

  const orderId = parseInt(req.params.orderId);
  const { message } = req.body;
  if (isNaN(orderId) || !message?.trim()) { res.status(400).json({ error: "Data tidak valid" }); return; }

  const [order] = await db.select({ penggunaId: ordersTable.penggunaId, mitraId: ordersTable.mitraId, status: ordersTable.status })
    .from(ordersTable).where(eq(ordersTable.id, orderId)).limit(1);
  if (!order || order.penggunaId !== penggunaId) { res.status(403).json({ error: "Akses ditolak" }); return; }
  if (["done", "cancelled", "rejected"].includes(String(order.status))) { res.status(409).json({ error: "Pesanan sudah selesai, ditolak, atau dibatalkan. Chat hanya dapat dibaca." }); return; }

  const [msg] = await db.insert(chatMessagesTable).values({
    orderId, senderId: penggunaId, senderRole: "pengguna", message: message.trim(),
  }).returning({ id: chatMessagesTable.id, createdAt: chatMessagesTable.createdAt });

  try {
    io?.to(`order:${orderId}`).emit("chat:message", {
      id: msg.id, orderId, senderId: penggunaId, senderRole: "pengguna",
      message: message.trim(), createdAt: msg.createdAt,
    });
    if (order.mitraId) {
      sendPushToUsers([order.mitraId], { title: "💬 Pesan dari Konsumen", body: message.trim().slice(0, 80), url: "/" }, "chat");
    }
  } catch {}
  res.json({ ok: true, messageId: msg.id, senderRole: "pengguna" });
});

// GET /api/pengguna/merchants — daftar merchant (GoFood/GoShop)
router.get("/merchants", async (req, res) => {
  const category = typeof req.query.category === "string" ? req.query.category : undefined;
  const conds = [eq(merchantsTable.isOpen, true), eq(merchantsTable.status, "approved")];
  if (category) conds.push(eq(merchantsTable.category, category));
  const merchants = await db.select().from(merchantsTable).where(and(...conds)).orderBy(asc(merchantsTable.name));
  res.json({ merchants });
});

// GET /api/pengguna/merchants/:id — detail merchant + menu tersedia
router.get("/merchants/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "ID tidak valid" }); return; }
  const [merchant] = await db.select().from(merchantsTable).where(eq(merchantsTable.id, id)).limit(1);
  if (!merchant) { res.status(404).json({ error: "Merchant tidak ditemukan" }); return; }
  const menu = await db.select().from(menuItemsTable)
    .where(and(eq(menuItemsTable.merchantId, id), eq(menuItemsTable.isAvailable, true)))
    .orderBy(asc(menuItemsTable.category), asc(menuItemsTable.name));
  res.json({ merchant, menu });
});

export default router;
