import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import crypto from "crypto";
import multer from "multer";
import { uploadBufferToCloudinary } from "../lib/cloudinary";
const router = Router();
const proofUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => file.mimetype.startsWith("image/") ? cb(null, true) : cb(new Error("Bukti pembayaran harus berupa gambar.")) });
const getId = (req: any, key: "penggunaId" | "mitraId" | "adminId"): number | null => req.session?.[key] ? Number(req.session[key]) : null;

function getAdminId(req: any): number | null {
 const sessionId = req.session?.adminId;
 if (sessionId) return Number(sessionId);
 const token = req.headers["x-admin-token"];
 const secret = process.env.SESSION_SECRET;
 if (typeof token !== "string" || !secret) return null;
 try {
  const decoded = Buffer.from(token, "base64url").toString("utf8");
  const split = decoded.lastIndexOf(":");
  if (split < 0) return null;
  const payload = decoded.slice(0, split), signature = decoded.slice(split + 1);
  const parts = payload.split(":");
  if (parts.length < 3 || parts[2] !== `v${process.env.ADMIN_TOKEN_VERSION || "1"}`) return null;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  if (Date.now() - Number(parts[1]) > 7 * 24 * 60 * 60 * 1000) return null;
  return Number(parts[0]) || null;
 } catch { return null; }
}
const categories = new Set(["schedule", "charter", "rental"]);
const statuses = new Set(["accepted", "rejected", "completed", "cancelled"]);
router.get("/catalog", async (req, res) => {
 const category = String(req.query.category ?? "");
 const rows = await db.execute(sql`SELECT l.*, u.name AS provider_name FROM travel_listings l JOIN users u ON u.id=l.provider_id WHERE l.is_active=true AND (${category}='' OR l.category=${category}) AND (l.category <> 'schedule' OR l.departure_at > now()) ORDER BY l.created_at DESC LIMIT 100`);
 res.json({listings:rows.rows});
});
router.post("/listings", async (req,res) => {
 const providerId=getId(req,"mitraId"); if(!providerId) return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 const b=req.body??{}; if(!categories.has(b.category)||!String(b.title??"").trim()||!Number.isInteger(Number(b.price))||Number(b.price)<=0) return res.status(400).json({error:"Kategori, nama layanan, dan harga wajib diisi dengan benar."});
 if(b.category==="rental"&&(!["car","motorcycle"].includes(b.vehicleType)||!["self_drive","with_driver"].includes(b.rentalMode))) return res.status(400).json({error:"Pilih jenis kendaraan dan metode rental."});
 if((b.category==="schedule"||b.category==="charter")&&(!b.origin||!b.destination)) return res.status(400).json({error:"Kota asal dan tujuan wajib diisi."});if(b.category==="schedule"&&!b.departureAt)return res.status(400).json({error:"Tanggal dan waktu keberangkatan wajib diisi."});
 const result=await db.execute(sql`INSERT INTO travel_listings(provider_id,category,vehicle_type,rental_mode,title,description,origin,destination,departure_at,seats,price,city) VALUES(${providerId},${b.category},${b.vehicleType??null},${b.rentalMode??null},${String(b.title).trim()},${b.description??null},${b.origin??null},${b.destination??null},${b.departureAt?new Date(b.departureAt):null},${Math.max(1,Number(b.seats)||1)},${Number(b.price)},${b.city??null}) RETURNING *`);
 res.status(201).json({listing:result.rows[0]});
});
router.get("/provider/listings",async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const rows=await db.execute(sql`SELECT * FROM travel_listings WHERE provider_id=${id} ORDER BY created_at DESC`);res.json({listings:rows.rows});});
router.post("/bookings",async(req,res)=>{
 const customerId=getId(req,"penggunaId");if(!customerId)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 const listingId=Number(req.body?.listingId),quantity=Math.max(1,Math.min(20,Number(req.body?.quantity)||1)),{startDate,endDate,notes}=req.body??{};const paymentMethod=String(req.body?.paymentMethod??"");if(!["qris","transfer","ewallet"].includes(paymentMethod))return res.status(400).json({error:"Pilih metode pembayaran."});
 const result=await db.transaction(async tx=>{
  const found=await tx.execute(sql`SELECT * FROM travel_listings WHERE id=${listingId} AND is_active=true FOR UPDATE`);const l:any=found.rows[0];if(!l)return{error:"Layanan tidak tersedia."};
  let units=l.category==="charter"?1:quantity;if(l.category==="rental"){if(!startDate||!endDate||new Date(endDate)<=new Date(startDate))return{error:"Tanggal rental tidak valid."};units=Math.max(1,Math.ceil((new Date(endDate).getTime()-new Date(startDate).getTime())/86400000));}
  if(l.category==="schedule"||l.category==="charter"){const used=await tx.execute(sql`SELECT COALESCE(SUM(quantity),0)::int AS used FROM travel_bookings WHERE listing_id=${listingId} AND status <> ${"rejected"} AND status <> ${"cancelled"}`);if(Number(used.rows[0]?.used??0)+quantity>Number(l.seats))return{error:"Kapasitas layanan tidak mencukupi."};}if(l.category==="rental"){const conflict=await tx.execute(sql`SELECT COUNT(*)::int AS total FROM travel_bookings WHERE listing_id=${listingId} AND status <> ${"rejected"} AND status <> ${"cancelled"} AND start_date < ${new Date(endDate)} AND end_date > ${new Date(startDate)}`);if(Number(conflict.rows[0]?.total??0)>0)return{error:"Kendaraan sudah dipesan pada rentang tanggal tersebut."};}
  const bookingCode=`RVT${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2,6).toUpperCase()}`;const booking=await tx.execute(sql`INSERT INTO travel_bookings(booking_code,listing_id,customer_id,provider_id,quantity,start_date,end_date,total_amount,payment_method,payment_status,notes) VALUES(${bookingCode},${listingId},${customerId},${Number(l.provider_id)},${quantity},${startDate?new Date(startDate):null},${endDate?new Date(endDate):null},${Number(l.price)*units},${paymentMethod},${"unpaid"},${notes??null}) RETURNING *`);return{booking:booking.rows[0]};
 });
 if("error"in result)return res.status(400).json(result);res.status(201).json(result);
});
router.get("/bookings/mine",async(req,res)=>{const id=getId(req,"penggunaId");if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});const rows=await db.execute(sql`SELECT b.*,l.title,l.category,l.origin,l.destination,l.vehicle_type,l.rental_mode,u.name AS provider_name FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users u ON u.id=b.provider_id WHERE b.customer_id=${id} ORDER BY b.created_at DESC`);res.json({bookings:rows.rows});});
router.get("/provider/bookings",async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const rows=await db.execute(sql`SELECT b.*,l.title,l.category,u.name AS customer_name FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users u ON u.id=b.customer_id WHERE b.provider_id=${id} ORDER BY b.created_at DESC`);res.json({bookings:rows.rows});});
router.patch("/provider/bookings/:id",async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const status=String(req.body?.status??"");if(!statuses.has(status))return res.status(400).json({error:"Status tidak valid."});if(status==="accepted"){const paid=await db.execute(sql`SELECT id FROM travel_bookings WHERE id=${Number(req.params.id)} AND provider_id=${id} AND payment_status=${"paid"} AND status=${"pending"}`);if(!paid.rows.length)return res.status(409).json({error:"Pembayaran belum diverifikasi admin."});}const r=await db.execute(sql`UPDATE travel_bookings SET status=${status} WHERE id=${Number(req.params.id)} AND provider_id=${id} AND status='pending' RETURNING *`);if(!r.rows.length)return res.status(404).json({error:"Pesanan tidak ditemukan atau sudah diproses."});res.json({booking:r.rows[0]});});
router.get("/admin/overview",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const [l,b]=await Promise.all([db.execute(sql`SELECT COUNT(*)::int AS total FROM travel_listings`),db.execute(sql`SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='pending')::int AS pending FROM travel_bookings`)]);const recent=await db.execute(sql`SELECT b.*,l.title,l.category,c.name AS customer_name,p.name AS provider_name FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users c ON c.id=b.customer_id JOIN users p ON p.id=b.provider_id ORDER BY b.created_at DESC LIMIT 100`);res.json({totalListings:l.rows[0]?.total??0,totalBookings:b.rows[0]?.total??0,pendingBookings:b.rows[0]?.pending??0,bookings:recent.rows});});

router.patch("/provider/listings/:id",async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const active=Boolean(req.body?.isActive);const r=await db.execute(sql`UPDATE travel_listings SET is_active=${active} WHERE id=${Number(req.params.id)} AND provider_id=${id} RETURNING *`);if(!r.rows.length)return res.status(404).json({error:"Layanan tidak ditemukan."});res.json({listing:r.rows[0]});});
router.patch("/admin/listings/:id",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const active=Boolean(req.body?.isActive);const r=await db.execute(sql`UPDATE travel_listings SET is_active=${active} WHERE id=${Number(req.params.id)} RETURNING *`);if(!r.rows.length)return res.status(404).json({error:"Layanan tidak ditemukan."});res.json({listing:r.rows[0]});});
router.patch("/admin/bookings/:id",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const status=String(req.body?.status??"");if(!statuses.has(status))return res.status(400).json({error:"Status tidak valid."});if(status==="accepted"){const paid=await db.execute(sql`SELECT id FROM travel_bookings WHERE id=${Number(req.params.id)} AND payment_status=${"paid"}`);if(!paid.rows.length)return res.status(409).json({error:"Pembayaran belum diverifikasi admin."});}const r=await db.execute(sql`UPDATE travel_bookings SET status=${status} WHERE id=${Number(req.params.id)} RETURNING *`);if(!r.rows.length)return res.status(404).json({error:"Pesanan tidak ditemukan."});res.json({booking:r.rows[0]});});

router.get("/bookings/:id/ticket",async(req,res)=>{const id=getId(req,"penggunaId");if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});const r=await db.execute(sql`SELECT b.booking_code,b.status,b.total_amount,b.quantity,b.start_date,b.end_date,l.title,l.category,l.origin,l.destination,l.vehicle_type,l.rental_mode,u.name AS provider_name FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users u ON u.id=b.provider_id WHERE b.id=${Number(req.params.id)} AND b.customer_id=${id}`);if(!r.rows.length)return res.status(404).json({error:"Tiket tidak ditemukan."});if(!["accepted","completed"].includes(String(r.rows[0].status)))return res.status(409).json({error:"Tiket tersedia setelah mitra mengonfirmasi pesanan."});res.json({ticket:r.rows[0]});});
router.patch("/bookings/:id/cancel",async(req,res)=>{const id=getId(req,"penggunaId");if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});const r=await db.execute(sql`UPDATE travel_bookings SET status=${"cancelled"} WHERE id=${Number(req.params.id)} AND customer_id=${id} AND status=${"pending"} RETURNING *`);if(!r.rows.length)return res.status(409).json({error:"Pesanan tidak dapat dibatalkan dari status saat ini."});res.json({booking:r.rows[0]});});
router.get("/payment-instructions",async(_req,res)=>{res.json({bankName:process.env.TRAVEL_BANK_NAME??"",bankAccount:process.env.TRAVEL_BANK_ACCOUNT??"",bankHolder:process.env.TRAVEL_BANK_HOLDER??"",qrisImageUrl:process.env.TRAVEL_QRIS_IMAGE_URL??"",ewalletNumber:process.env.TRAVEL_EWALLET_NUMBER??""});});
router.post("/bookings/:id/payment-proof",proofUpload.single("proof"),async(req,res)=>{const id=getId(req,"penggunaId");if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});if(!req.file)return res.status(400).json({error:"Pilih gambar bukti pembayaran."});const found=await db.execute(sql`SELECT id,payment_status,status FROM travel_bookings WHERE id=${Number(req.params.id)} AND customer_id=${id}`);const booking:any=found.rows[0];if(!booking)return res.status(404).json({error:"Pesanan tidak ditemukan."});if(booking.status!=="pending"||!["unpaid","rejected"].includes(booking.payment_status))return res.status(409).json({error:"Bukti pembayaran tidak dapat diunggah pada status ini."});const url=await uploadBufferToCloudinary(req.file.buffer,{folder:"ride/travel/payment-proofs"});const updated=await db.execute(sql`UPDATE travel_bookings SET payment_proof_url=${url},payment_status=${"pending_verification"} WHERE id=${Number(req.params.id)} AND customer_id=${id} RETURNING id,payment_status,payment_proof_url`);res.json({payment:updated.rows[0]});});
router.patch("/admin/bookings/:id/payment",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const approved=req.body?.approved===true;const r=await db.execute(sql`UPDATE travel_bookings SET payment_status=${approved?"paid":"rejected"} WHERE id=${Number(req.params.id)} AND payment_status=${"pending_verification"} RETURNING id,payment_status`);if(!r.rows.length)return res.status(409).json({error:"Bukti pembayaran belum ada atau sudah diproses."});res.json({payment:r.rows[0]});});
export default router;
