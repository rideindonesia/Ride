import { Router } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import crypto from "crypto";
import multer from "multer";
import { uploadBufferToCloudinary, cloudinary } from "../lib/cloudinary";
import { sendPushToUsers } from "./push";
const router = Router();
// Driver profile, listing assignment, and customer selection are managed by the Travel API.
const driverPhotoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => file.mimetype.startsWith("image/") ? cb(null, true) : cb(new Error("File harus berupa gambar.")) });

let travelVehicleSchemaReady: Promise<unknown> | null = null;
async function ensureTravelVehicleSchema() {
 if (!travelVehicleSchemaReady) {
  travelVehicleSchemaReady = db.execute(sql`CREATE TABLE IF NOT EXISTS travel_vehicles (
   id SERIAL PRIMARY KEY,
   provider_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   vehicle_type VARCHAR(20) NOT NULL,
   vehicle_brand VARCHAR(100) NOT NULL,
   vehicle_model VARCHAR(100) NOT NULL,
   vehicle_color VARCHAR(60),
   plate_number VARCHAR(20) NOT NULL,
   vehicle_photo_url TEXT NOT NULL,
   stnk_document_url TEXT NOT NULL,
   created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
   UNIQUE(provider_id, plate_number)
  )`)
   .then(() => db.execute(sql`ALTER TABLE travel_vehicles ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'pending'`))
   .then(() => db.execute(sql`ALTER TABLE travel_vehicles ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ`))
   .then(() => db.execute(sql`ALTER TABLE travel_vehicles ADD COLUMN IF NOT EXISTS reviewed_by INTEGER REFERENCES users(id)`))
   .then(() => db.execute(sql`ALTER TABLE travel_vehicles ADD COLUMN IF NOT EXISTS review_note TEXT`))
   .catch((error) => { travelVehicleSchemaReady = null; throw error; });
 }
 await travelVehicleSchemaReady;
}
function signedTravelStnkUrl(url: string | null | undefined): string | null {
 if (!url) return null;
 try {
  const parsed = new URL(url);
  const index = parsed.pathname.indexOf('/upload/');
  if (index < 0) return null;
  let asset = parsed.pathname.slice(index + 8).replace(/^v\d+\//, '');
  const slash = asset.lastIndexOf('/'), dot = asset.lastIndexOf('.');
  const format = dot > slash ? asset.slice(dot + 1) : undefined;
  const publicId = dot > slash ? asset.slice(0, dot) : asset;
  return cloudinary.url(publicId, { secure: true, type: 'authenticated', sign_url: true, resource_type: 'image', ...(format ? { format } : {}) });
 } catch { return null; }
}
let travelListingVehicleSchemaReady: Promise<unknown> | null = null;
async function ensureTravelListingVehicleSchema() {
 if (!travelListingVehicleSchemaReady) {
  travelListingVehicleSchemaReady = Promise.all([
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_key TEXT`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_type VARCHAR(20)`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_brand VARCHAR(100)`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_model VARCHAR(100)`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_color VARCHAR(60)`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_plate VARCHAR(20)`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS selected_vehicle_photo_url TEXT`),
  ]).catch((error) => { travelListingVehicleSchemaReady = null; throw error; });
 }
 await travelListingVehicleSchemaReady;
}
const vehicleUpload = multer({
 storage: multer.memoryStorage(),
 limits: { fileSize: 8 * 1024 * 1024 },
 fileFilter: (_req, file, cb) => {
  const allowed = file.fieldname === "vehiclePhoto"
   ? file.mimetype.startsWith("image/")
   : ["image/jpeg","image/jpg","image/png","image/webp","application/pdf"].includes(file.mimetype);
  cb(allowed ? null : new Error(file.fieldname === "vehiclePhoto" ? "Foto kendaraan harus berupa gambar." : "STNK harus berupa gambar atau PDF."), allowed);
 }
});
router.get("/provider/vehicles",async(req,res)=>{
 const id=getId(req,"mitraId");
 if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 const access=await db.execute(sql`SELECT 1 FROM users u JOIN mitra_applications ma ON lower(ma.email)=lower(u.email) WHERE u.id=${id} AND lower(ma.service_type)=${"travel"} LIMIT 1`);
 if(!access.rows.length)return res.status(403).json({error:"Fitur kendaraan ini hanya untuk mitra Travel."});
 await ensureTravelVehicleSchema();
 const [initial,additional]=await Promise.all([
  db.execute(sql`SELECT ma.id,ma.details->>'vehicleType' AS vehicle_type,ma.details->>'vehicleBrand' AS vehicle_brand,ma.details->>'vehicleModel' AS vehicle_model,ma.details->>'plateNumber' AS plate_number,ma.details->>'vehiclePhotoPath' AS vehicle_photo_url,(ma.cert_path IS NOT NULL) AS has_stnk,ma.created_at FROM mitra_applications ma JOIN users u ON lower(u.email)=lower(ma.email) WHERE u.id=${id} AND lower(ma.service_type)='travel' ORDER BY ma.created_at DESC LIMIT 1`),
  db.execute(sql`SELECT id,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number,vehicle_photo_url,status,review_note,reviewed_at,(stnk_document_url IS NOT NULL) AS has_stnk,created_at FROM travel_vehicles WHERE provider_id=${id} ORDER BY created_at DESC`)
 ]);
 const first=initial.rows[0] as any;
 const initialVehicle=first && (first.vehicle_photo_url||first.plate_number) ? {
  id:"initial-"+first.id,initial:true,vehicle_type:first.vehicle_type,vehicle_brand:first.vehicle_brand,
  vehicle_model:first.vehicle_model,vehicle_color:null,plate_number:first.plate_number,
  vehicle_photo_url:first.vehicle_photo_url,has_stnk:Boolean(first.has_stnk),created_at:first.created_at
 } : null;
 res.json({initialVehicle,vehicles:additional.rows});
});
router.post("/provider/vehicles",vehicleUpload.fields([{name:"vehiclePhoto",maxCount:1},{name:"stnkDocument",maxCount:1}]),async(req,res)=>{
 const id=getId(req,"mitraId");
 if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 const access=await db.execute(sql`SELECT 1 FROM users u JOIN mitra_applications ma ON lower(ma.email)=lower(u.email) WHERE u.id=${id} AND lower(ma.service_type)=${"travel"} LIMIT 1`);
 if(!access.rows.length)return res.status(403).json({error:"Fitur kendaraan ini hanya untuk mitra Travel."});
 const body=req.body??{},files=req.files as Record<string,Express.Multer.File[]>;
 const vehiclePhoto=files?.vehiclePhoto?.[0],stnk=files?.stnkDocument?.[0];
 const vehicleType=String(body.vehicleType??"").trim();
 const brand=String(body.vehicleBrand??"").trim(),model=String(body.vehicleModel??"").trim();
 const plate=String(body.plateNumber??"").trim().toUpperCase();
 if(!vehiclePhoto||!stnk||!["car","motorcycle"].includes(vehicleType)||!brand||!model||!plate)
  return res.status(400).json({error:"Jenis, merek, model, nomor polisi, foto tampak depan kendaraan, dan STNK wajib diisi."});
 await ensureTravelVehicleSchema();
 const duplicate=await db.execute(sql`SELECT id FROM travel_vehicles WHERE provider_id=${id} AND upper(plate_number)=${plate} UNION ALL SELECT ma.id FROM mitra_applications ma JOIN users u ON lower(u.email)=lower(ma.email) WHERE u.id=${id} AND upper(COALESCE(ma.details->>'plateNumber',''))=${plate} LIMIT 1`);
 if(duplicate.rows.length)return res.status(409).json({error:"Kendaraan dengan nomor polisi tersebut sudah terdaftar."});
 try{
  const [vehiclePhotoUrl,stnkUrl]=await Promise.all([
   uploadBufferToCloudinary(vehiclePhoto.buffer,{folder:"ride/travel/vehicles"}),
   uploadBufferToCloudinary(stnk.buffer,{folder:"ride/private/travel-vehicle-stnk",access_mode:"authenticated"})
  ]);
  const saved=await db.execute(sql`INSERT INTO travel_vehicles(provider_id,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number,vehicle_photo_url,stnk_document_url,status) VALUES(${id},${vehicleType},${brand},${model},${String(body.vehicleColor??"").trim()||null},${plate},${vehiclePhotoUrl},${stnkUrl},'pending') RETURNING id,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number,vehicle_photo_url,status,review_note,reviewed_at,(stnk_document_url IS NOT NULL) AS has_stnk,created_at`);
  res.status(201).json({ok:true,vehicle:saved.rows[0]});
 }catch(error){
  console.error("Gagal menyimpan kendaraan Travel:",error);
  res.status(500).json({error:"Kendaraan gagal disimpan. Periksa file dan coba kembali."});
 }
});
router.get("/provider/drivers",async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const rows=await db.execute(sql`SELECT id,provider_id,name,photo_url,vehicle_photo_url,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number,is_active,(sim_document_url IS NOT NULL) AS has_sim_document,(stnk_document_url IS NOT NULL) AS has_stnk_document,created_at FROM travel_drivers WHERE provider_id=${id} ORDER BY created_at DESC`);res.json({drivers:rows.rows});});
router.post("/provider/drivers",driverPhotoUpload.fields([{name:"photo",maxCount:1},{name:"vehiclePhoto",maxCount:1},{name:"simDocument",maxCount:1},{name:"stnkDocument",maxCount:1}]),async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const b=req.body??{},files=req.files as Record<string,Express.Multer.File[]>;const photo=files?.photo?.[0],vehiclePhoto=files?.vehiclePhoto?.[0],sim=files?.simDocument?.[0],stnk=files?.stnkDocument?.[0];if(!photo||!vehiclePhoto||!sim||!stnk||!String(b.name??"").trim()||!["car","motorcycle"].includes(String(b.vehicleType))||!String(b.vehicleBrand??"").trim()||!String(b.vehicleModel??"").trim()||!String(b.plateNumber??"").trim())return res.status(400).json({error:"Foto driver, foto kendaraan, SIM, STNK, nama, jenis, merek, model, dan plat nomor wajib diisi."});const [photoUrl,vehiclePhotoUrl,simUrl,stnkUrl]=await Promise.all([uploadBufferToCloudinary(photo.buffer,{folder:"ride/travel/driver-profiles"}),uploadBufferToCloudinary(vehiclePhoto.buffer,{folder:"ride/travel/vehicle-photos"}),uploadBufferToCloudinary(sim.buffer,{folder:"ride/private/driver-sim",access_mode:"authenticated"}),uploadBufferToCloudinary(stnk.buffer,{folder:"ride/private/vehicle-stnk",access_mode:"authenticated"})]);const r=await db.execute(sql`INSERT INTO travel_drivers(provider_id,name,photo_url,vehicle_photo_url,sim_document_url,stnk_document_url,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number) VALUES(${id},${String(b.name).trim()},${photoUrl},${vehiclePhotoUrl},${simUrl},${stnkUrl},${String(b.vehicleType)},${String(b.vehicleBrand).trim()},${String(b.vehicleModel).trim()},${b.vehicleColor||null},${String(b.plateNumber).trim().toUpperCase()}) RETURNING id,name,photo_url,vehicle_photo_url,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number,is_active`);res.status(201).json({driver:r.rows[0]});});
router.patch("/provider/drivers/:id",async(req,res)=>{const id=getId(req,"mitraId");if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});const active=req.body?.isActive===true;const r=await db.execute(sql`UPDATE travel_drivers SET is_active=${active} WHERE id=${Number(req.params.id)} AND provider_id=${id} RETURNING id,is_active`);if(!r.rows.length)return res.status(404).json({error:"Driver tidak ditemukan."});res.json({driver:r.rows[0]});});
const proofUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_req, file, cb) => file.mimetype.startsWith("image/") ? cb(null, true) : cb(new Error("Bukti pembayaran harus berupa gambar.")) });
const getId = (req: any, key: "penggunaId" | "mitraId" | "adminId"): number | null => req.session?.[key] ? Number(req.session[key]) : null;

type CachedTravelRoadRoute = { generatedAtMs:number; driverLat:number; driverLng:number; targetLat:number; targetLng:number; targetType:"pickup"|"destination"; payload:{coordinates:[number,number][];distanceMeters:number;durationSeconds:number;generatedAt:string;targetType:"pickup"|"destination";targetAddress:string} };
const liveTravelRoadRouteCache = new Map<number,CachedTravelRoadRoute>();
const providerBookingRoadRouteCache = new Map<number,{
 generatedAtMs:number;
 pickupLat:number;
 pickupLng:number;
 destinationLat:number;
 destinationLng:number;
 payload:{coordinates:[number,number][];distanceMeters:number;durationSeconds:number;generatedAt:string};
}>();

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
let travelBookingLocationSchemaReady: Promise<unknown> | null = null;
// Create the initial Travel driver profile from the already-approved mitra registration.
// Travel partners should not have to re-enter the same driver/vehicle data for every schedule.
const initialTravelDriverTasks = new Map<number, Promise<void>>();
async function ensureInitialTravelDriverForProvider(providerId:number) {
 const running=initialTravelDriverTasks.get(providerId);
 if(running){await running;return;}
 const task=db.execute(sql`
  INSERT INTO travel_drivers(
   provider_id,name,photo_url,vehicle_photo_url,sim_document_url,stnk_document_url,
   vehicle_type,vehicle_brand,vehicle_model,plate_number,is_active
  )
  SELECT u.id,ma.name,COALESCE(ma.selfie_ktp_path,u.profile_photo_path),
   ma.details->>'vehiclePhotoPath',ma.sim_path,ma.cert_path,
   ma.details->>'vehicleType',ma.details->>'vehicleBrand',ma.details->>'vehicleModel',
   UPPER(TRIM(ma.details->>'plateNumber')),true
  FROM users u
  JOIN LATERAL(
   SELECT * FROM mitra_applications
   WHERE lower(email)=lower(u.email)
    AND lower(service_type)='travel'
    AND status='approved'
   ORDER BY created_at DESC
   LIMIT 1
  ) ma ON true
  WHERE u.id=${providerId}
   AND COALESCE(TRIM(ma.details->>'vehicleType'),'')<>''
   AND COALESCE(TRIM(ma.details->>'vehicleBrand'),'')<>''
   AND COALESCE(TRIM(ma.details->>'vehicleModel'),'')<>''
   AND COALESCE(TRIM(ma.details->>'plateNumber'),'')<>''
   AND COALESCE(TRIM(ma.details->>'vehiclePhotoPath'),'')<>''
   AND NOT EXISTS(
    SELECT 1 FROM travel_drivers td
    WHERE td.provider_id=u.id
     AND UPPER(TRIM(td.plate_number))=UPPER(TRIM(ma.details->>'plateNumber'))
   )
 `).then(()=>undefined).finally(()=>{initialTravelDriverTasks.delete(providerId);});
 initialTravelDriverTasks.set(providerId,task);
 await task;
}
async function attachProviderDriversToTravelListings(providerId:number,listingId?:number) {
 await db.execute(sql`
  INSERT INTO travel_listing_drivers(listing_id,driver_id)
  SELECT l.id,d.id
  FROM travel_listings l
  JOIN travel_drivers d ON d.provider_id=l.provider_id AND d.is_active=true
  WHERE l.provider_id=${providerId}
   AND l.category IN ('schedule','charter')
   AND l.is_active=true
   AND (${listingId??0}=0 OR l.id=${listingId??0})
  ON CONFLICT(listing_id,driver_id) DO NOTHING
 `);
}
async function ensureTravelBookingLocationSchema() {
 if (!travelBookingLocationSchemaReady) {
  travelBookingLocationSchemaReady = Promise.all([
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS pickup_address TEXT`),
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION`),
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION`),
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS destination_address TEXT`),
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS destination_lat DOUBLE PRECISION`),
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS destination_lng DOUBLE PRECISION`)
  ]).catch((error) => { travelBookingLocationSchemaReady = null; throw error; });
 }
 await travelBookingLocationSchemaReady;
}
const categories = new Set(["schedule", "charter", "rental"]);
let travelCharterAvailabilitySchemaReady: Promise<unknown> | null = null;
async function ensureTravelCharterAvailabilitySchema() {
 if (!travelCharterAvailabilitySchemaReady) {
  travelCharterAvailabilitySchemaReady = Promise.all([
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS charter_date DATE`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS charter_availability_mode VARCHAR(20) NOT NULL DEFAULT '24_hours'`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS charter_start_time TIME`),
   db.execute(sql`ALTER TABLE travel_listings ADD COLUMN IF NOT EXISTS charter_end_time TIME`),
   db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS requested_departure_time VARCHAR(5)`)
  ]).then(async () => {
   await db.execute(sql`UPDATE travel_listings SET charter_date=departure_at::date, charter_availability_mode='24_hours' WHERE category='charter' AND charter_date IS NULL AND departure_at IS NOT NULL`);
  }).catch((error) => { travelCharterAvailabilitySchemaReady = null; throw error; });
 }
 await travelCharterAvailabilitySchemaReady;
}
const statuses = new Set(["accepted", "pickup_started", "pickup_arrived", "picked_up", "in_transit", "awaiting_customer_confirmation", "issue_reported", "no_show", "rejected", "completed", "cancelled"]);
let travelAcceptedAtSchemaReady: Promise<unknown> | null = null;
async function ensureTravelAcceptedAtSchema() {
 if (!travelAcceptedAtSchemaReady) {
  travelAcceptedAtSchemaReady = db.execute(sql`ALTER TABLE travel_bookings ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ`)
   .then(() => db.execute(sql`UPDATE travel_bookings SET accepted_at=created_at WHERE accepted_at IS NULL AND status IN ('accepted','completed')`))
   .catch((error) => { travelAcceptedAtSchemaReady = null; throw error; });
 }
 await travelAcceptedAtSchemaReady;
}

let travelTripSafetySchemaReady: Promise<unknown> | null = null;
async function ensureTravelTripSafetySchema() {
 if (!travelTripSafetySchemaReady) {
  travelTripSafetySchemaReady = db.execute(sql`ALTER TABLE travel_bookings ALTER COLUMN status TYPE VARCHAR(48)`)
   .then(() => db.execute(sql`CREATE TABLE IF NOT EXISTS travel_booking_status_events (id SERIAL PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES travel_bookings(id) ON DELETE CASCADE, from_status VARCHAR(48), to_status VARCHAR(48) NOT NULL, actor_role VARCHAR(16) NOT NULL, actor_id INTEGER, note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`))
   .then(() => db.execute(sql`CREATE INDEX IF NOT EXISTS travel_booking_status_events_booking_idx ON travel_booking_status_events(booking_id, created_at)`))
   .then(() => db.execute(sql`CREATE TABLE IF NOT EXISTS travel_booking_issues (id SERIAL PRIMARY KEY, booking_id INTEGER NOT NULL REFERENCES travel_bookings(id) ON DELETE CASCADE, customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, reason VARCHAR(100) NOT NULL, description TEXT NOT NULL, status VARCHAR(20) NOT NULL, resolution_note TEXT, resolved_by INTEGER REFERENCES users(id), resolved_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`))
   .then(() => db.execute(sql`CREATE INDEX IF NOT EXISTS travel_booking_issues_booking_idx ON travel_booking_issues(booking_id, created_at)`))
   .then(() => db.execute(sql`CREATE INDEX IF NOT EXISTS travel_booking_issues_status_idx ON travel_booking_issues(status, created_at)`))
   .then(() => db.execute(sql`CREATE TABLE IF NOT EXISTS travel_booking_live_locations (
    booking_id INTEGER PRIMARY KEY REFERENCES travel_bookings(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    accuracy DOUBLE PRECISION,
    heading DOUBLE PRECISION,
    speed DOUBLE PRECISION,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`))
   .then(() => db.execute(sql`CREATE INDEX IF NOT EXISTS travel_booking_live_locations_provider_idx ON travel_booking_live_locations(provider_id, updated_at)`)
   )
   .then(() => db.execute(sql`CREATE TABLE IF NOT EXISTS travel_schedule_trips (
    listing_id INTEGER PRIMARY KEY REFERENCES travel_listings(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(24) NOT NULL DEFAULT 'boarding',
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   )`))
   .then(() => db.execute(sql`
    INSERT INTO travel_schedule_trips(listing_id,provider_id,status,started_at,completed_at)
    SELECT l.id,l.provider_id,
     CASE WHEN NOT EXISTS (
      SELECT 1 FROM travel_bookings active
      WHERE active.listing_id=l.id
       AND active.payment_status IN ('paid','pending_verification')
       AND active.status IN ('accepted','pickup_started','pickup_arrived','in_transit','picked_up','awaiting_customer_confirmation','issue_reported')
     ) THEN 'completed' ELSE 'in_transit' END,
     COALESCE(MIN(b.created_at),NOW()),
     CASE WHEN NOT EXISTS (
      SELECT 1 FROM travel_bookings active
      WHERE active.listing_id=l.id
       AND active.payment_status IN ('paid','pending_verification')
       AND active.status IN ('accepted','pickup_started','pickup_arrived','in_transit','picked_up','awaiting_customer_confirmation','issue_reported')
     ) THEN NOW() ELSE NULL END
    FROM travel_listings l
    JOIN travel_bookings b ON b.listing_id=l.id
    WHERE l.category IN ('schedule','charter')
     AND b.status IN ('in_transit','awaiting_customer_confirmation','issue_reported','completed')
    GROUP BY l.id,l.provider_id
    ON CONFLICT(listing_id) DO NOTHING
   `))
   .then(() => db.execute(sql`
    UPDATE travel_schedule_trips t
    SET status=CASE
      WHEN EXISTS (
       SELECT 1 FROM travel_bookings b
       WHERE b.listing_id=t.listing_id
        AND b.status IN ('in_transit','awaiting_customer_confirmation','issue_reported')
      ) THEN CASE WHEN EXISTS (
       SELECT 1 FROM travel_bookings b
       WHERE b.listing_id=t.listing_id
        AND b.payment_status IN ('paid','pending_verification')
        AND b.status IN ('accepted','pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation','issue_reported')
      ) THEN 'in_transit' ELSE 'completed' END
      WHEN EXISTS (
       SELECT 1 FROM travel_bookings b
       WHERE b.listing_id=t.listing_id
        AND b.payment_status IN ('paid','pending_verification')
        AND b.status IN ('accepted','pickup_started','pickup_arrived','picked_up')
      ) THEN 'boarding'
      ELSE 'completed'
     END,
     started_at=CASE
      WHEN EXISTS (SELECT 1 FROM travel_bookings b WHERE b.listing_id=t.listing_id AND b.status IN ('in_transit','awaiting_customer_confirmation','issue_reported'))
      THEN COALESCE(t.started_at,NOW()) ELSE NULL END,
     completed_at=CASE
      WHEN NOT EXISTS (
       SELECT 1 FROM travel_bookings b WHERE b.listing_id=t.listing_id
        AND b.payment_status IN ('paid','pending_verification')
        AND b.status IN ('accepted','pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation','issue_reported')
      ) THEN COALESCE(t.completed_at,NOW()) ELSE NULL END,
     updated_at=NOW()
   `)).catch((error) => { travelTripSafetySchemaReady = null; throw error; });
 }
 await travelTripSafetySchemaReady;
}
const travelAutoCompletionTimers = new Map<number, ReturnType<typeof setTimeout>>();
const TRAVEL_AUTO_COMPLETION_DELAY_MS = 3 * 60 * 60 * 1000;

function scheduleTravelAutoCompletion(bookingId:number, requestedAt=new Date()) {
 const existing=travelAutoCompletionTimers.get(bookingId);
 if(existing)clearTimeout(existing);
 const dueAt=requestedAt.getTime()+TRAVEL_AUTO_COMPLETION_DELAY_MS+1000;
 const timer=setTimeout(()=>{
  travelAutoCompletionTimers.delete(bookingId);
  void autoCompleteExpiredTravelBookings().catch(err=>console.error("[travel] Auto-complete perjalanan gagal:",err));
 },Math.max(0,dueAt-Date.now()));
 timer.unref?.();
 travelAutoCompletionTimers.set(bookingId,timer);
}

async function recordTravelStatusEvent(bookingId:number,fromStatus:string|null,toStatus:string,actorRole:string,actorId:number,note:string) {
 await db.execute(sql`INSERT INTO travel_booking_status_events(booking_id,from_status,to_status,actor_role,actor_id,note) VALUES(${bookingId},${fromStatus},${toStatus},${actorRole},${actorId},${note})`);
 if(toStatus==="awaiting_customer_confirmation") {
  scheduleTravelAutoCompletion(bookingId);
 } else {
  const timer=travelAutoCompletionTimers.get(bookingId);
  if(timer)clearTimeout(timer);
  travelAutoCompletionTimers.delete(bookingId);
 }
}
async function notifyTravelTripUser(userId:number,title:string,body:string,url:string) {
 try { await sendPushToUsers([userId],{title,body,url}); } catch {}
}
async function maybeCompleteTravelScheduleTrip(listingId:number) {
 await db.execute(sql`
  UPDATE travel_schedule_trips t
  SET status='completed',completed_at=COALESCE(t.completed_at,NOW()),updated_at=NOW()
  WHERE t.listing_id=${listingId}
   AND t.status='in_transit'
   AND NOT EXISTS (
    SELECT 1 FROM travel_bookings b
    WHERE b.listing_id=t.listing_id
     AND b.payment_status IN ('paid','pending_verification')
     AND b.status IN ('accepted','pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation','issue_reported')
   )
  RETURNING listing_id
 `);
 await db.execute(sql`
  UPDATE travel_listings l SET is_active=false
  WHERE l.id=${listingId}
   AND l.category IN ('schedule','charter')
   AND EXISTS(SELECT 1 FROM travel_schedule_trips t WHERE t.listing_id=l.id AND t.status='completed')
 `);
}
async function deactivateTravelListingForBooking(bookingId:number) {
 await db.execute(sql`UPDATE travel_listings SET is_active=false WHERE id=(SELECT listing_id FROM travel_bookings WHERE id=${bookingId})`);
}
async function autoCompleteExpiredTravelBookings() {
 await ensureTravelTripSafetySchema();
 const result=await db.execute(sql`
  WITH expired AS (
   SELECT b.id,b.provider_id,b.customer_id,b.booking_code,b.listing_id
   FROM travel_bookings b
   JOIN travel_listings l ON l.id=b.listing_id
   JOIN LATERAL (
    SELECT created_at FROM travel_booking_status_events
    WHERE booking_id=b.id AND to_status='awaiting_customer_confirmation'
    ORDER BY created_at DESC LIMIT 1
   ) requested ON requested.created_at<=NOW()-INTERVAL '3 hours'
   WHERE l.category IN ('schedule','charter')
    AND b.status='awaiting_customer_confirmation'
    AND NOT EXISTS (
     SELECT 1 FROM travel_booking_issues i
     WHERE i.booking_id=b.id AND i.status='open'
    )
   FOR UPDATE OF b SKIP LOCKED
  ),
  completed AS (
   UPDATE travel_bookings b SET status='completed'
   FROM expired e
   WHERE b.id=e.id AND b.status='awaiting_customer_confirmation'
   RETURNING b.id,b.provider_id,b.customer_id,b.booking_code,b.listing_id
  ),
  logged AS (
   INSERT INTO travel_booking_status_events(booking_id,from_status,to_status,actor_role,actor_id,note)
   SELECT id,'awaiting_customer_confirmation','completed','system',NULL,
    'Otomatis selesai setelah 3 jam tanpa konfirmasi atau laporan masalah.'
   FROM completed
   RETURNING booking_id
  )
  SELECT c.id,c.provider_id,c.customer_id,c.booking_code,c.listing_id
  FROM completed c
  JOIN logged e ON e.booking_id=c.id
 `);
 for(const booking of result.rows as any[]) {
  await maybeCompleteTravelScheduleTrip(Number(booking.listing_id));
  await notifyTravelTripUser(Number(booking.customer_id),
   "Perjalanan Travel otomatis diselesaikan",
   "Pesanan "+booking.booking_code+" otomatis masuk ke Riwayat Pesanan setelah 3 jam tanpa konfirmasi atau laporan masalah.",
   "/travel");
  await notifyTravelTripUser(Number(booking.provider_id),
   "Pesanan Travel selesai",
   "Pesanan "+booking.booking_code+" otomatis masuk ke Riwayat Pesanan.",
   "/mitra/travel");
 }
}
async function schedulePendingTravelAutoCompletions() {
 await ensureTravelTripSafetySchema();
 const pending=await db.execute(sql`
  SELECT b.id,requested.created_at AS requested_at
  FROM travel_bookings b
  JOIN travel_listings l ON l.id=b.listing_id
  JOIN LATERAL (
   SELECT created_at FROM travel_booking_status_events
   WHERE booking_id=b.id AND to_status='awaiting_customer_confirmation'
   ORDER BY created_at DESC LIMIT 1
  ) requested ON TRUE
  WHERE l.category IN ('schedule','charter')
   AND b.status='awaiting_customer_confirmation'
   AND NOT EXISTS (
    SELECT 1 FROM travel_booking_issues i
    WHERE i.booking_id=b.id AND i.status='open'
   )
 `);
 for(const booking of pending.rows as any[]) {
  scheduleTravelAutoCompletion(Number(booking.id),new Date(booking.requested_at));
 }
}

let travelAutoCompletionStartupStarted=false;
function startTravelAutoCompletionTimer() {
 if(travelAutoCompletionStartupStarted)return;
 travelAutoCompletionStartupStarted=true;
 // Restore outstanding deadlines on startup. If Neon is quota-suspended,
 // retry hourly so the reset is detected without frequent database polling.
 const restorePendingDeadlines=()=>{
  void schedulePendingTravelAutoCompletions().catch(err=>{
   console.error("[travel] Gagal memulihkan jadwal auto-complete:",err);
   const retry=setTimeout(restorePendingDeadlines,60*60*1000);
   retry.unref?.();
  });
 };
 restorePendingDeadlines();
}
startTravelAutoCompletionTimer();
router.get("/catalog", async (req, res) => {
 await ensureTravelTripSafetySchema();
 await ensureTravelCharterAvailabilitySchema();
 const category = String(req.query.category ?? "");
 // Backfill the registration driver and automatically make registered active
 // drivers selectable on existing and new Travel schedules.
 const travelProviders=await db.execute(sql`
  SELECT DISTINCT provider_id FROM travel_listings
  WHERE is_active=true
   AND category IN ('schedule','charter')
   AND (${category}='' OR category=${category})
   AND (departure_at IS NULL OR departure_at>now())
 `);
 for(const row of travelProviders.rows as any[]){
  const providerId=Number(row.provider_id);
  await ensureInitialTravelDriverForProvider(providerId);
  await attachProviderDriversToTravelListings(providerId);
 }

 const rows = await db.execute(sql`SELECT l.*, u.name AS provider_name, COALESCE((SELECT ma.selfie_ktp_path FROM mitra_applications ma WHERE lower(ma.email)=lower(u.email) AND lower(ma.service_type)='travel' ORDER BY ma.created_at DESC LIMIT 1),u.profile_photo_path) AS provider_profile_photo,
 COALESCE((SELECT ROUND(AVG(o.rating)::numeric,1) FROM orders o WHERE o.mitra_id=u.id AND o.status='done' AND o.rating IS NOT NULL),0)::numeric(3,1) AS provider_rating,
 (SELECT COUNT(*)::int FROM orders o WHERE o.mitra_id=u.id AND o.status='done' AND o.rating IS NOT NULL) AS provider_rating_count,
 GREATEST((CASE WHEN l.category='charter' THEN 1 ELSE l.seats END)-l.offline_seats-COALESCE((SELECT SUM(b.quantity) FROM travel_bookings b WHERE b.listing_id=l.id AND b.status NOT IN ('rejected','cancelled','no_show')),0),0)::int AS available_seats,
 COALESCE((SELECT json_agg(json_build_object('id',d.id,'name',d.name,'photo_url',d.photo_url,'vehicle_photo_url',d.vehicle_photo_url,'vehicle_type',d.vehicle_type,'vehicle_brand',d.vehicle_brand,'vehicle_model',d.vehicle_model,'vehicle_color',d.vehicle_color,'plate_number',d.plate_number) ORDER BY d.name) FROM travel_listing_drivers ld JOIN travel_drivers d ON d.id=ld.driver_id WHERE ld.listing_id=l.id AND d.is_active=true), '[]'::json) AS drivers
 FROM travel_listings l JOIN users u ON u.id=l.provider_id
 WHERE l.is_active=true AND (${category}='' OR l.category=${category})
 AND NOT EXISTS (SELECT 1 FROM travel_schedule_trips t WHERE t.listing_id=l.id AND t.status IN ('in_transit','completed'))
 AND (l.departure_at IS NULL OR l.departure_at > now())
 AND (l.category <> 'charter' OR l.charter_date >= CURRENT_DATE)
 AND (l.category='rental' OR (CASE WHEN l.category='charter' THEN 1 ELSE l.seats END)-l.offline_seats-COALESCE((SELECT SUM(b.quantity) FROM travel_bookings b WHERE b.listing_id=l.id AND b.status NOT IN ('rejected','cancelled','no_show')),0)>0)
 ORDER BY l.departure_at ASC NULLS LAST,l.created_at DESC LIMIT 100`);
 res.json({listings:rows.rows});
});
router.post("/listings", async (req,res) => {
 const providerId=getId(req,"mitraId");
 if(!providerId)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelCharterAvailabilitySchema();
 const b=req.body??{};
 if(!categories.has(b.category)||!String(b.title??"").trim()||!Number.isInteger(Number(b.price))||Number(b.price)<=0)return res.status(400).json({error:"Kategori, rute, dan harga wajib diisi dengan benar."});
 if(b.category==="rental"&&(!["car","motorcycle"].includes(b.vehicleType)||!["self_drive","with_driver"].includes(b.rentalMode)))return res.status(400).json({error:"Pilih jenis kendaraan dan metode rental."});
 if((b.category==="schedule"||b.category==="charter")&&(!b.origin||!b.destination))return res.status(400).json({error:"Kota asal dan tujuan wajib diisi."});
 if(b.category==="schedule"&&!b.departureAt)return res.status(400).json({error:"Tanggal dan waktu keberangkatan wajib diisi."});
 if(b.category==="charter"){
  const mode=String(b.charterAvailabilityMode??"24_hours");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(b.charterDate??"")))return res.status(400).json({error:"Tanggal ketersediaan Carter wajib diisi."});
  if(!["24_hours","specific_hours"].includes(mode))return res.status(400).json({error:"Pilih jam operasional Carter."});
  if(mode==="specific_hours"){
   const start=String(b.charterStartTime??""),end=String(b.charterEndTime??"");
   if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)||start>=end)return res.status(400).json({error:"Jam operasional Carter tidak valid. Jam akhir harus setelah jam mulai."});
  }
 }
 let selectedVehicle:any=null;
 const service=await db.execute(sql`SELECT lower(service_type) AS service_type FROM mitra_applications ma JOIN users u ON lower(u.email)=lower(ma.email) WHERE u.id=${providerId} ORDER BY ma.created_at DESC LIMIT 1`);
 if(service.rows[0]?.service_type==="travel"&&(b.category==="schedule"||b.category==="charter")){
  await ensureTravelVehicleSchema();
  await ensureTravelListingVehicleSchema();
  const vehicleKey=String(b.vehicleSelectionId??"");
  const initialMatch=vehicleKey.match(/^initial-(\d+)$/);
  const additionalMatch=vehicleKey.match(/^additional-(\d+)$/);
  if(initialMatch){
   const appId=Number(initialMatch[1]);
   const found=await db.execute(sql`SELECT ma.id,ma.details->>'vehicleType' AS vehicle_type,ma.details->>'vehicleBrand' AS vehicle_brand,ma.details->>'vehicleModel' AS vehicle_model,ma.details->>'plateNumber' AS plate_number,ma.details->>'vehiclePhotoPath' AS vehicle_photo_url FROM mitra_applications ma JOIN users u ON lower(u.email)=lower(ma.email) WHERE u.id=${providerId} AND ma.id=${appId} AND lower(ma.service_type)='travel' LIMIT 1`);
   const v:any=found.rows[0];
   if(v&&(v.plate_number||v.vehicle_photo_url))selectedVehicle={key:vehicleKey,type:v.vehicle_type,brand:v.vehicle_brand,model:v.vehicle_model,color:null,plate:v.plate_number,photo:v.vehicle_photo_url};
  } else if(additionalMatch){
   const found=await db.execute(sql`SELECT id,vehicle_type,vehicle_brand,vehicle_model,vehicle_color,plate_number,vehicle_photo_url FROM travel_vehicles WHERE id=${Number(additionalMatch[1])} AND provider_id=${providerId} AND status='approved' LIMIT 1`);
   const v:any=found.rows[0];
   if(v)selectedVehicle={key:vehicleKey,type:v.vehicle_type,brand:v.vehicle_brand,model:v.vehicle_model,color:v.vehicle_color,plate:v.plate_number,photo:v.vehicle_photo_url};
  }
  if(!selectedVehicle)return res.status(400).json({error:"Pilih kendaraan milik Anda yang sudah terdaftar dan disetujui admin."});
  const recent=await db.execute(sql`SELECT * FROM travel_listings WHERE provider_id=${providerId} AND category=${b.category} AND origin=${b.origin??null} AND destination=${b.destination??null} AND departure_at IS NOT DISTINCT FROM ${b.category==="schedule"&&b.departureAt?new Date(b.departureAt):null} AND charter_date IS NOT DISTINCT FROM ${b.category==="charter"?String(b.charterDate):null}::date AND charter_availability_mode=${b.category==="charter"?String(b.charterAvailabilityMode??"24_hours"):"24_hours"} AND charter_start_time IS NOT DISTINCT FROM ${b.category==="charter"&&b.charterAvailabilityMode==="specific_hours"?String(b.charterStartTime):null}::time AND charter_end_time IS NOT DISTINCT FROM ${b.category==="charter"&&b.charterAvailabilityMode==="specific_hours"?String(b.charterEndTime):null}::time AND selected_vehicle_key=${selectedVehicle.key} AND price=${Number(b.price)} AND seats=${b.category==="charter"?1:Math.max(1,Number(b.seats)||1)} AND created_at>now()-interval '2 minutes' ORDER BY created_at DESC LIMIT 1`);
  if(recent.rows[0])return res.status(200).json({listing:recent.rows[0],duplicate:true});
 }
 const result=await db.execute(sql`INSERT INTO travel_listings(provider_id,category,vehicle_type,rental_mode,title,description,origin,destination,departure_at,charter_date,charter_availability_mode,charter_start_time,charter_end_time,seats,price,city,selected_vehicle_key,selected_vehicle_type,selected_vehicle_brand,selected_vehicle_model,selected_vehicle_color,selected_vehicle_plate,selected_vehicle_photo_url) VALUES(${providerId},${b.category},${selectedVehicle?.type??b.vehicleType??null},${b.rentalMode??null},${String(b.title).trim()},${b.description??null},${b.origin??null},${b.destination??null},${b.category==="schedule"&&b.departureAt?new Date(b.departureAt):null},${b.category==="charter"?String(b.charterDate):null}::date,${b.category==="charter"?String(b.charterAvailabilityMode??"24_hours"):"24_hours"},${b.category==="charter"&&b.charterAvailabilityMode==="specific_hours"?String(b.charterStartTime):null}::time,${b.category==="charter"&&b.charterAvailabilityMode==="specific_hours"?String(b.charterEndTime):null}::time,${b.category==="charter"?1:Math.max(1,Number(b.seats)||1)},${Number(b.price)},${b.city??null},${selectedVehicle?.key??null},${selectedVehicle?.type??null},${selectedVehicle?.brand??null},${selectedVehicle?.model??null},${selectedVehicle?.color??null},${selectedVehicle?.plate??null},${selectedVehicle?.photo??null}) RETURNING *`);
 const driverIds=Array.isArray(b.driverIds)?[...new Set(b.driverIds.map(Number).filter((n:number)=>Number.isInteger(n)&&n>0))]:[];
 if(driverIds.length){const owned=await db.execute(sql`SELECT id FROM travel_drivers WHERE provider_id=${providerId} AND is_active=true AND id=ANY(${driverIds})`);if(owned.rows.length!==driverIds.length){await db.execute(sql`DELETE FROM travel_listings WHERE id=${Number(result.rows[0].id)} AND provider_id=${providerId}`);return res.status(400).json({error:"Pilihan driver tidak valid."});}for(const driverId of driverIds)await db.execute(sql`INSERT INTO travel_listing_drivers(listing_id,driver_id) VALUES(${Number(result.rows[0].id)},${driverId}) ON CONFLICT DO NOTHING`);}
 res.status(201).json({listing:result.rows[0]});
});
router.get("/provider/listings",async(req,res)=>{
 const id=getId(req,"mitraId");
 if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelTripSafetySchema();
 const rows=await db.execute(sql`
  SELECT l.*,
   CASE WHEN l.category='charter' THEN (SELECT COUNT(*)::int FROM travel_bookings b WHERE b.listing_id=l.id AND b.status NOT IN ('rejected','cancelled','no_show')) ELSE COALESCE((SELECT SUM(b.quantity) FROM travel_bookings b WHERE b.listing_id=l.id AND b.status NOT IN ('rejected','cancelled','no_show')),0)::int END AS online_seats,
   GREATEST((CASE WHEN l.category='charter' THEN 1 ELSE l.seats END)-l.offline_seats-COALESCE((SELECT SUM(b.quantity) FROM travel_bookings b WHERE b.listing_id=l.id AND b.status NOT IN ('rejected','cancelled','no_show')),0),0)::int AS available_seats,
   CASE
    WHEN l.departure_at IS NOT NULL AND l.departure_at<=now() THEN 'departed'
    WHEN l.category<>'rental' AND (CASE WHEN l.category='charter' THEN 1 ELSE l.seats END)-l.offline_seats-COALESCE((SELECT SUM(b.quantity) FROM travel_bookings b WHERE b.listing_id=l.id AND b.status NOT IN ('rejected','cancelled','no_show')),0)<=0 THEN 'full'
    WHEN NOT l.is_active THEN 'closed'
    ELSE 'open'
   END AS schedule_status
  FROM travel_listings l
  WHERE l.provider_id=${id}
   AND NOT EXISTS(SELECT 1 FROM travel_schedule_trips t WHERE t.listing_id=l.id AND t.status='completed')
  ORDER BY l.departure_at DESC NULLS LAST,l.created_at DESC
 `);
 res.json({listings:rows.rows});
});
router.post("/bookings",async(req,res)=>{
 const customerId=getId(req,"penggunaId");if(!customerId)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 await ensureTravelCharterAvailabilitySchema();
 await ensureTravelBookingLocationSchema();
 await ensureTravelTripSafetySchema();
 const listingOwner=await db.execute(sql`SELECT provider_id FROM travel_listings WHERE id=${Number(req.body?.listingId)} AND category IN ('schedule','charter') AND is_active=true AND NOT EXISTS (SELECT 1 FROM travel_schedule_trips t WHERE t.listing_id=travel_listings.id AND t.status IN ('in_transit','completed')) LIMIT 1`);
 if(listingOwner.rows[0]){
  const providerId=Number((listingOwner.rows[0] as any).provider_id);
  await ensureInitialTravelDriverForProvider(providerId);
  await attachProviderDriversToTravelListings(providerId,Number(req.body?.listingId));
 }
 const listingId=Number(req.body?.listingId);let quantity=Math.max(1,Math.min(20,Number(req.body?.quantity)||1));const {startDate,endDate,notes}=req.body??{};
 const requestedDepartureAt=String(req.body?.requestedDepartureAt??"").trim();
 const [requestedDepartureDate,requestedDepartureTime]=requestedDepartureAt.split("T");
 const driverId=Number(req.body?.driverId)||null,paymentMethod=String(req.body?.paymentMethod??"");
 const pickupAddress=String(req.body?.pickupAddress??"").trim(),destinationAddress=String(req.body?.destinationAddress??"").trim();
 const pickupLat=Number(req.body?.pickupLat),pickupLng=Number(req.body?.pickupLng),destinationLat=Number(req.body?.destinationLat),destinationLng=Number(req.body?.destinationLng);
 if(!["qris","transfer","ewallet"].includes(paymentMethod))return res.status(400).json({error:"Pilih metode pembayaran."});
 const result=await db.transaction(async tx=>{
  const found=await tx.execute(sql`SELECT * FROM travel_listings WHERE id=${listingId} AND is_active=true FOR UPDATE`);const l:any=found.rows[0];if(!l)return{error:"Layanan tidak tersedia."};if(l.category==="charter")quantity=1;
  if(l.category==="charter"){
   const validDate=/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(requestedDepartureDate||"");
   const validTime=/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(requestedDepartureTime||"");
   if(!validDate||!validTime)return{error:"Pilih tanggal dan jam keberangkatan Carter terlebih dahulu."};
  }
  const trip=await tx.execute(sql`SELECT status FROM travel_schedule_trips WHERE listing_id=${listingId} FOR UPDATE`);if(trip.rows[0]&&trip.rows[0].status!=="boarding")return{error:"Perjalanan pada jadwal ini sudah dimulai. Pesanan baru tidak dapat ditambahkan.",status:409};
  if(l.category!=="rental"&&(!pickupAddress||!destinationAddress||!Number.isFinite(pickupLat)||!Number.isFinite(pickupLng)||!Number.isFinite(destinationLat)||!Number.isFinite(destinationLng)||Math.abs(pickupLat)>90||Math.abs(destinationLat)>90||Math.abs(pickupLng)>180||Math.abs(destinationLng)>180))return{error:"Titik jemput dan titik antar wajib dipilih melalui peta."};
  let units=l.category==="charter"?1:quantity; const assigned=await tx.execute(sql`SELECT d.id FROM travel_listing_drivers ld JOIN travel_drivers d ON d.id=ld.driver_id WHERE ld.listing_id=${listingId} AND d.is_active=true`); if((l.category!=="rental"||l.rental_mode==="with_driver")&&!assigned.rows.length)return{error:"Mitra belum menambahkan driver untuk layanan ini."}; if(assigned.rows.length&&!driverId&&l.rental_mode!=="self_drive")return{error:"Silakan pilih driver sebelum memesan."}; if(driverId){
   const valid=await tx.execute(sql`SELECT d.id FROM travel_listing_drivers ld JOIN travel_drivers d ON d.id=ld.driver_id WHERE ld.listing_id=${listingId} AND d.id=${driverId} AND d.provider_id=${Number(l.provider_id)} AND d.is_active=true`);
   if(!valid.rows.length)return{error:"Driver tidak tersedia untuk layanan ini."};
   if(l.category==="rental"){
    if(!startDate||!endDate)return{error:"Tanggal rental wajib diisi."};
    const rentalConflict=await tx.execute(sql`SELECT COUNT(*)::int AS total FROM travel_bookings b WHERE b.driver_id=${driverId} AND b.status NOT IN ('rejected','cancelled','no_show') AND b.start_date < ${new Date(endDate)} AND b.end_date > ${new Date(startDate)}`);
    if(Number(rentalConflict.rows[0]?.total??0)>0)return{error:"Driver sudah memiliki jadwal pada tanggal tersebut. Silakan pilih driver lain."};
   }else{
    const travelConflict=l.category==="charter"
     ?await tx.execute(sql`SELECT COUNT(*)::int AS total FROM travel_bookings b JOIN travel_listings other ON other.id=b.listing_id WHERE b.driver_id=${driverId} AND b.listing_id<>${listingId} AND b.status NOT IN ('rejected','cancelled','no_show') AND ((other.category='schedule' AND other.departure_at::date=${requestedDepartureDate}::date AND to_char(other.departure_at,'HH24:MI')=${requestedDepartureTime}) OR (other.category='charter' AND other.charter_date=${requestedDepartureDate}::date AND b.requested_departure_time=${requestedDepartureTime}))`)
     :await tx.execute(sql`SELECT COUNT(*)::int AS total FROM travel_bookings b JOIN travel_listings other ON other.id=b.listing_id WHERE b.driver_id=${driverId} AND b.listing_id<>${listingId} AND b.status NOT IN ('rejected','cancelled','no_show') AND ((other.category='schedule' AND other.departure_at=${l.departure_at}) OR (other.category='charter' AND other.charter_date=${l.departure_at}::date AND b.requested_departure_time=to_char(${l.departure_at}::timestamp,'HH24:MI')))`);
    if(Number(travelConflict.rows[0]?.total??0)>0)return{error:"Driver sudah memiliki jadwal pada waktu tersebut. Silakan pilih jadwal lain."};
   }
  }
  if(l.category==="rental"){if(!startDate||!endDate||new Date(endDate)<=new Date(startDate))return{error:"Tanggal rental tidak valid."};units=Math.max(1,Math.ceil((new Date(endDate).getTime()-new Date(startDate).getTime())/86400000));}
  if(l.category==="charter"){
   if(requestedDepartureDate!==String(l.charter_date).slice(0,10))return{error:"Tanggal Carter sudah berubah. Silakan cari ulang dan pilih tanggal yang tersedia."};
   if(String(l.charter_availability_mode||"24_hours")==="specific_hours"){
    const start=String(l.charter_start_time||"").slice(0,5),end=String(l.charter_end_time||"").slice(0,5);
    if(!start||!end||requestedDepartureTime<start||requestedDepartureTime>end)return{error:"Jam yang dipilih berada di luar jam operasional mitra."};
   }
   const localClock=await tx.execute(sql`SELECT (now() AT TIME ZONE 'Asia/Makassar')::date::text AS local_date,to_char(now() AT TIME ZONE 'Asia/Makassar','HH24:MI') AS local_time`);
   const localToday=String(localClock.rows[0]?.local_date||"");
   const localTime=String(localClock.rows[0]?.local_time||"00:00");
   if(requestedDepartureDate<localToday||(requestedDepartureDate===localToday&&requestedDepartureTime<=localTime))return{error:"Waktu keberangkatan Carter sudah lewat."};
  }
  if(l.category==="schedule"||l.category==="charter"){const used=l.category==="charter"?await tx.execute(sql`SELECT COUNT(*)::int AS used FROM travel_bookings WHERE listing_id=${listingId} AND status NOT IN ('rejected','cancelled','no_show')`):await tx.execute(sql`SELECT COALESCE(SUM(quantity),0)::int AS used FROM travel_bookings WHERE listing_id=${listingId} AND status NOT IN ('rejected','cancelled','no_show')`);if(l.category==="schedule"&&l.departure_at&&new Date(l.departure_at)<=new Date())return{error:"Jadwal sudah berangkat dan tidak menerima pesanan."};const capacity=l.category==="charter"?1:Number(l.seats);if(Number(used.rows[0]?.used??0)+Number(l.offline_seats??0)+quantity>capacity)return{error:l.category==="charter"?"Carter sudah dipesan oleh penumpang lain dan tidak lagi tersedia.":"Kapasitas layanan tidak mencukupi. Sebagian kursi sudah terisi offline atau online."};}
  if(l.category==="rental"){const conflict=await tx.execute(sql`SELECT COUNT(*)::int AS total FROM travel_bookings WHERE listing_id=${listingId} AND status <> ${"rejected"} AND status <> ${"cancelled"} AND start_date < ${new Date(endDate)} AND end_date > ${new Date(startDate)}`);if(Number(conflict.rows[0]?.total??0)>0)return{error:"Kendaraan sudah dipesan pada rentang tanggal tersebut."};}
  const bookingCode=`RVT${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2,6).toUpperCase()}`;
  const booking=await tx.execute(sql`INSERT INTO travel_bookings(booking_code,listing_id,customer_id,provider_id,driver_id,quantity,start_date,end_date,requested_departure_time,total_amount,payment_method,payment_status,notes,pickup_address,pickup_lat,pickup_lng,destination_address,destination_lat,destination_lng) VALUES(${bookingCode},${listingId},${customerId},${Number(l.provider_id)},${driverId},${quantity},${startDate?new Date(startDate):null},${endDate?new Date(endDate):null},${l.category==="charter"?requestedDepartureTime:null},${Number(l.price)*units},${paymentMethod},${"unpaid"},${notes??null},${l.category==="rental"?null:pickupAddress||null},${l.category==="rental"?null:pickupLat},${l.category==="rental"?null:pickupLng},${l.category==="rental"?null:destinationAddress||null},${l.category==="rental"?null:destinationLat},${l.category==="rental"?null:destinationLng}) RETURNING *`);
  return{booking:booking.rows[0]};
 });
 if("error"in result)return res.status(400).json(result);res.status(201).json(result);
});
router.get("/bookings/:bookingId/live-route",async(req,res)=>{
 const customerId=getId(req,"penggunaId");
 if(!customerId)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 const bookingId=Number(req.params.bookingId);
 if(!Number.isSafeInteger(bookingId)||bookingId<=0)return res.status(400).json({error:"ID pesanan tidak valid."});
 const found=await db.execute(sql`
  SELECT b.id,b.status,b.payment_status,b.pickup_address,b.pickup_lat,b.pickup_lng,
   b.destination_address,b.destination_lat,b.destination_lng,l.destination AS listing_destination,
   loc.latitude AS driver_lat,loc.longitude AS driver_lng,loc.updated_at AS driver_updated_at
  FROM travel_bookings b
  JOIN travel_listings l ON l.id=b.listing_id
  LEFT JOIN travel_booking_live_locations loc ON loc.booking_id=b.id AND loc.provider_id=b.provider_id
  WHERE b.id=${bookingId} AND b.customer_id=${customerId}
  LIMIT 1
 `);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan Travel tidak ditemukan."});
 if(booking.payment_status!=="paid")return res.status(403).json({error:"Pelacakan aktif setelah pembayaran diverifikasi admin."});
 // Sebelum dijemput, arahkan peta ke titik jemput. Setelah dijemput, arahkan ke titik antar.
 const status=String(booking.status||"");
 const routeToDestination=["picked_up","in_transit","awaiting_customer_confirmation"].includes(status);
 const targetType:"pickup"|"destination"=routeToDestination?"destination":"pickup";
 const allowedStatuses=["pickup_started","pickup_arrived","picked_up","in_transit","awaiting_customer_confirmation"];
 if(!allowedStatuses.includes(status))return res.status(409).json({error:"Pelacakan rute tidak tersedia untuk status pesanan ini."});
 if(booking.driver_lat==null||booking.driver_lng==null)return res.status(425).json({error:"Menunggu koordinat GPS mitra."});
 const driverLat=Number(booking.driver_lat),driverLng=Number(booking.driver_lng);
 const targetLat=Number(routeToDestination?booking.destination_lat:booking.pickup_lat);
 const targetLng=Number(routeToDestination?booking.destination_lng:booking.pickup_lng);
 const targetAddress=String(routeToDestination?(booking.destination_address||booking.listing_destination||"Kota tujuan"):(booking.pickup_address||"Titik jemput"));
 if(![driverLat,driverLng,targetLat,targetLng].every(Number.isFinite)||Math.abs(driverLat)>90||Math.abs(targetLat)>90||Math.abs(driverLng)>180||Math.abs(targetLng)>180){
  return res.status(425).json({error:routeToDestination?"Koordinat kota tujuan belum tersedia pada pesanan ini.":"Koordinat titik jemput belum tersedia pada pesanan ini."});
 }
 const apiKey=String(process.env.OPENROUTESERVICE_API_KEY||"").trim();
 if(!apiKey)return res.status(503).json({error:"Layanan rute jalan belum dikonfigurasi pada server RIDE."});
 const now=Date.now();
 for(const [cachedId,cached] of liveTravelRoadRouteCache){if(now-cached.generatedAtMs>120000)liveTravelRoadRouteCache.delete(cachedId);}
 const cached=liveTravelRoadRouteCache.get(bookingId);
 if(cached&&cached.targetType===targetType&&Math.abs(cached.targetLat-targetLat)<0.000001&&Math.abs(cached.targetLng-targetLng)<0.000001&&now-cached.generatedAtMs<25000&&Math.abs(cached.driverLat-driverLat)<0.00015&&Math.abs(cached.driverLng-driverLng)<0.00015){
  return res.json(cached.payload);
 }
 try{
  const upstream=await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson",{
   method:"POST",
   headers:{Authorization:apiKey,"Content-Type":"application/json","Accept":"application/geo+json, application/json"},
   body:JSON.stringify({coordinates:[[driverLng,driverLat],[targetLng,targetLat]],instructions:false,geometry_simplify:true}),
   signal:AbortSignal.timeout(12000)
  });
  const data:any=await upstream.json().catch(()=>null);
  if(!upstream.ok){
   const reason=String(data?.error?.message||data?.message||"Penyedia rute jalan tidak dapat menghitung rute.");
   return res.status(upstream.status===429?429:502).json({error:reason});
  }
  const feature=data?.features?.[0];
  const coordinates=feature?.geometry?.coordinates;
  const distanceMeters=Number(feature?.properties?.summary?.distance);
  const durationSeconds=Number(feature?.properties?.summary?.duration);
  if(!Array.isArray(coordinates)||coordinates.length<2||!Number.isFinite(distanceMeters)||!Number.isFinite(durationSeconds)||distanceMeters<=0||durationSeconds<=0){
   return res.status(502).json({error:"Penyedia rute tidak mengembalikan jalur jalan yang valid."});
  }
  const payload={coordinates,distanceMeters,durationSeconds,generatedAt:new Date().toISOString(),driverUpdatedAt:booking.driver_updated_at??null,targetType,targetAddress};
  liveTravelRoadRouteCache.set(bookingId,{generatedAtMs:now,driverLat,driverLng,targetLat,targetLng,targetType,payload});
  res.setHeader("Cache-Control","no-store");
  return res.json(payload);
 }catch(error){
  const message=error instanceof Error&&error.name==="TimeoutError"?"Permintaan rute jalan melewati batas waktu.": "Layanan rute jalan sedang tidak dapat dihubungi.";
  return res.status(502).json({error:message});
 }
});
router.get("/provider/bookings/:bookingId/road-route",async(req,res)=>{
 const providerId=getId(req,"mitraId");
 if(!providerId)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 const bookingId=Number(req.params.bookingId);
 if(!Number.isSafeInteger(bookingId)||bookingId<=0)return res.status(400).json({error:"ID pesanan tidak valid."});
 const found=await db.execute(sql`
  SELECT b.id,b.payment_status,b.pickup_lat,b.pickup_lng,b.destination_lat,b.destination_lng,l.category
  FROM travel_bookings b
  JOIN travel_listings l ON l.id=b.listing_id
  WHERE b.id=${bookingId} AND b.provider_id=${providerId}
  LIMIT 1
 `);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan tidak ditemukan."});
 if(booking.payment_status!=="paid")return res.status(403).json({error:"Peta rute aktif setelah pembayaran diverifikasi admin."});
 if(!["schedule","charter"].includes(String(booking.category)))return res.status(400).json({error:"Rute jalan ini hanya tersedia untuk pesanan Travel."});
 if(booking.pickup_lat==null||booking.pickup_lng==null||booking.destination_lat==null||booking.destination_lng==null){
  return res.status(425).json({error:"Koordinat titik jemput dan titik antar belum lengkap."});
 }
 const pickupLat=Number(booking.pickup_lat),pickupLng=Number(booking.pickup_lng);
 const destinationLat=Number(booking.destination_lat),destinationLng=Number(booking.destination_lng);
 if(![pickupLat,pickupLng,destinationLat,destinationLng].every(Number.isFinite)||Math.abs(pickupLat)>90||Math.abs(destinationLat)>90||Math.abs(pickupLng)>180||Math.abs(destinationLng)>180){
  return res.status(425).json({error:"Koordinat titik jemput dan titik antar tidak valid."});
 }
 const apiKey=String(process.env.OPENROUTESERVICE_API_KEY||"").trim();
 if(!apiKey)return res.status(503).json({error:"Layanan rute jalan belum dikonfigurasi pada server RIDE."});
 const now=Date.now();
 for(const [cachedId,cached] of providerBookingRoadRouteCache){if(now-cached.generatedAtMs>600000)providerBookingRoadRouteCache.delete(cachedId);}
 const cached=providerBookingRoadRouteCache.get(bookingId);
 if(cached&&now-cached.generatedAtMs<300000&&Math.abs(cached.pickupLat-pickupLat)<0.000001&&Math.abs(cached.pickupLng-pickupLng)<0.000001&&Math.abs(cached.destinationLat-destinationLat)<0.000001&&Math.abs(cached.destinationLng-destinationLng)<0.000001){
  res.setHeader("Cache-Control","no-store");
  return res.json(cached.payload);
 }
 try{
  const upstream=await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson",{
   method:"POST",
   headers:{Authorization:apiKey,"Content-Type":"application/json","Accept":"application/geo+json, application/json"},
   body:JSON.stringify({coordinates:[[pickupLng,pickupLat],[destinationLng,destinationLat]],instructions:false,geometry_simplify:true}),
   signal:AbortSignal.timeout(12000)
  });
  const data:any=await upstream.json().catch(()=>null);
  if(!upstream.ok){
   const reason=String(data?.error?.message||data?.message||"Penyedia rute jalan tidak dapat menghitung rute.");
   return res.status(upstream.status===429?429:502).json({error:reason});
  }
  const feature=data?.features?.[0];
  const coordinates=feature?.geometry?.coordinates;
  const distanceMeters=Number(feature?.properties?.summary?.distance);
  const durationSeconds=Number(feature?.properties?.summary?.duration);
  if(!Array.isArray(coordinates)||coordinates.length<2||!Number.isFinite(distanceMeters)||!Number.isFinite(durationSeconds)||distanceMeters<=0||durationSeconds<=0){
   return res.status(502).json({error:"Penyedia rute tidak mengembalikan jalur jalan yang valid."});
  }
  const payload={coordinates,distanceMeters,durationSeconds,generatedAt:new Date().toISOString()};
  providerBookingRoadRouteCache.set(bookingId,{generatedAtMs:now,pickupLat,pickupLng,destinationLat,destinationLng,payload});
  res.setHeader("Cache-Control","no-store");
  return res.json(payload);
 }catch(error){
  const message=error instanceof Error&&error.name==="TimeoutError"?"Permintaan rute jalan melewati batas waktu.":"Layanan rute jalan sedang tidak dapat dihubungi.";
  return res.status(502).json({error:message});
 }
});
router.get("/bookings/mine",async(req,res)=>{
 const id=getId(req,"penggunaId");
 if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 await ensureTravelCharterAvailabilitySchema();
 await ensureTravelTripSafetySchema();
 const rows=await db.execute(sql`
  SELECT b.*,l.title,l.category,l.origin,l.destination,l.departure_at,l.charter_date,l.vehicle_type,l.rental_mode,l.selected_vehicle_brand,l.selected_vehicle_model,l.selected_vehicle_plate,l.selected_vehicle_photo_url,
   COALESCE((SELECT t.status FROM travel_schedule_trips t WHERE t.listing_id=l.id),'boarding') AS schedule_trip_status,
   u.name AS provider_name,CASE WHEN b.payment_status=${"paid"} THEN u.phone ELSE NULL END AS provider_phone,
   COALESCE((SELECT ma.selfie_ktp_path FROM mitra_applications ma WHERE lower(ma.email)=lower(u.email) ORDER BY ma.created_at DESC LIMIT 1),u.profile_photo_path) AS provider_profile_photo,
   d.name AS driver_name,d.photo_url AS driver_photo_url,d.vehicle_photo_url AS driver_vehicle_photo_url,d.vehicle_brand AS driver_vehicle_brand,d.vehicle_model AS driver_vehicle_model,d.plate_number AS driver_plate_number,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.latitude ELSE NULL END AS driver_live_lat,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.longitude ELSE NULL END AS driver_live_lng,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.accuracy ELSE NULL END AS driver_live_accuracy,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.updated_at ELSE NULL END AS driver_live_updated_at
  FROM travel_bookings b
  JOIN travel_listings l ON l.id=b.listing_id
  JOIN users u ON u.id=b.provider_id
  LEFT JOIN travel_drivers d ON d.id=b.driver_id
  LEFT JOIN travel_booking_live_locations loc ON loc.booking_id=b.id AND loc.provider_id=b.provider_id
  WHERE b.customer_id=${id}
  ORDER BY b.created_at DESC
 `);
 res.json({bookings:rows.rows});
});
router.get("/provider/bookings",async(req,res)=>{
 const id=getId(req,"mitraId");
 if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelCharterAvailabilitySchema();
 await ensureTravelTripSafetySchema();
 const rows=await db.execute(sql`
  SELECT b.*,l.title,l.category,l.origin,l.destination,l.departure_at,l.charter_date,l.selected_vehicle_brand,l.selected_vehicle_model,l.selected_vehicle_plate,l.selected_vehicle_photo_url,
   COALESCE((SELECT t.status FROM travel_schedule_trips t WHERE t.listing_id=l.id),'boarding') AS schedule_trip_status,
   (SELECT e.created_at FROM travel_booking_status_events e WHERE e.booking_id=b.id AND e.to_status='pickup_arrived' ORDER BY e.created_at DESC LIMIT 1) AS pickup_arrived_at,
   u.name AS customer_name,u.profile_photo_path AS customer_profile_photo,CASE WHEN b.payment_status=${"paid"} THEN u.phone ELSE NULL END AS customer_phone,
   d.name AS driver_name,d.photo_url AS driver_photo_url,d.vehicle_photo_url AS driver_vehicle_photo_url,d.vehicle_brand AS driver_vehicle_brand,d.vehicle_model AS driver_vehicle_model,d.plate_number AS driver_plate_number,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.latitude ELSE NULL END AS driver_live_lat,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.longitude ELSE NULL END AS driver_live_lng,
   CASE WHEN b.status IN ('pickup_started','pickup_arrived','picked_up','in_transit','awaiting_customer_confirmation') AND l.category IN ('schedule','charter') THEN loc.updated_at ELSE NULL END AS driver_live_updated_at
  FROM travel_bookings b
  JOIN travel_listings l ON l.id=b.listing_id
  JOIN users u ON u.id=b.customer_id
  LEFT JOIN travel_drivers d ON d.id=b.driver_id
  LEFT JOIN travel_booking_live_locations loc ON loc.booking_id=b.id AND loc.provider_id=b.provider_id
  WHERE b.provider_id=${id}
  ORDER BY b.created_at DESC
 `);
 res.json({bookings:rows.rows});
});

router.post("/provider/bookings/:id/live-location",async(req,res)=>{
 const providerId=getId(req,"mitraId");
 if(!providerId)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 const latitude=Number(req.body?.latitude),longitude=Number(req.body?.longitude);
 if(!Number.isInteger(bookingId)||bookingId<=0)return res.status(400).json({error:"Nomor pesanan tidak valid."});
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)
  return res.status(400).json({error:"Koordinat GPS tidak valid."});
 const found=await db.execute(sql`
  SELECT b.id,b.customer_id,b.status,b.payment_status,l.category
  FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id
  WHERE b.id=${bookingId} AND b.provider_id=${providerId}
  LIMIT 1
 `);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan tidak ditemukan."});
 if(booking.category==="rental")return res.status(400).json({error:"Pelacakan langsung hanya berlaku untuk Travel."});
 if(booking.payment_status!=="paid")return res.status(403).json({error:"GPS dan peta aktif setelah pembayaran diverifikasi admin."});
 if(!["pickup_started","pickup_arrived","picked_up","in_transit"].includes(String(booking.status)))return res.status(409).json({error:"Lokasi hanya dapat dibagikan saat mitra menuju titik jemput atau mengantar penumpang ke tujuan."});
 const optionalNumber=(value:any)=>value===null||value===undefined||value===""?null:(Number.isFinite(Number(value))?Number(value):null);
 const accuracy=optionalNumber(req.body?.accuracy),heading=optionalNumber(req.body?.heading),speed=optionalNumber(req.body?.speed);
 const saved=await db.execute(sql`
  INSERT INTO travel_booking_live_locations(booking_id,provider_id,customer_id,latitude,longitude,accuracy,heading,speed,updated_at)
  VALUES(${bookingId},${providerId},${Number(booking.customer_id)},${latitude},${longitude},${accuracy},${heading},${speed},NOW())
  ON CONFLICT(booking_id) DO UPDATE SET
   provider_id=EXCLUDED.provider_id,customer_id=EXCLUDED.customer_id,latitude=EXCLUDED.latitude,longitude=EXCLUDED.longitude,
   accuracy=EXCLUDED.accuracy,heading=EXCLUDED.heading,speed=EXCLUDED.speed,updated_at=NOW()
  RETURNING latitude,longitude,accuracy,heading,speed,updated_at
 `);
 res.json({ok:true,location:saved.rows[0]});
});

router.get("/provider/dashboard",async(req,res)=>{
 const id=getId(req,"mitraId");
 if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelAcceptedAtSchema();
 const [today,weekly,monthly,recent]=await Promise.all([
  db.execute(sql`SELECT COALESCE(SUM(total_amount),0)::int AS income,COUNT(*)::int AS orders FROM travel_bookings WHERE provider_id=${id} AND status IN ('accepted','completed') AND COALESCE(accepted_at,created_at)>=date_trunc('day',now())`),
  db.execute(sql`SELECT to_char(COALESCE(accepted_at,created_at),'Dy') AS day,COALESCE(SUM(total_amount),0)::int AS total FROM travel_bookings WHERE provider_id=${id} AND status IN ('accepted','completed') AND COALESCE(accepted_at,created_at)>=now()-interval '7 days' GROUP BY to_char(COALESCE(accepted_at,created_at),'Dy'),EXTRACT(DOW FROM COALESCE(accepted_at,created_at)) ORDER BY EXTRACT(DOW FROM COALESCE(accepted_at,created_at))`),
  db.execute(sql`SELECT to_char(COALESCE(accepted_at,created_at),'Mon') AS month,COALESCE(SUM(total_amount),0)::int AS total FROM travel_bookings WHERE provider_id=${id} AND status IN ('accepted','completed') AND COALESCE(accepted_at,created_at)>=now()-interval '6 months' GROUP BY to_char(COALESCE(accepted_at,created_at),'Mon'),EXTRACT(MONTH FROM COALESCE(accepted_at,created_at)) ORDER BY EXTRACT(MONTH FROM COALESCE(accepted_at,created_at))`),
  db.execute(sql`SELECT b.id,b.booking_code,b.total_amount,b.status,b.payment_status,COALESCE(b.accepted_at,b.created_at) AS accepted_at,l.title,l.category,l.origin,l.destination,u.name AS customer_name FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users u ON u.id=b.customer_id WHERE b.provider_id=${id} AND b.status IN ('accepted','completed') ORDER BY COALESCE(b.accepted_at,b.created_at) DESC LIMIT 10`)
 ]);
 const dayMap:any={Mon:"Sen",Tue:"Sel",Wed:"Rab",Thu:"Kam",Fri:"Jum",Sat:"Sab",Sun:"Min"};
 const dayOrder=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],todayIndex=new Date().getDay();
 const last7=Array.from({length:7},(_,i)=>dayOrder[(todayIndex-6+i+7)%7]);
 const weeklyMap:any=Object.fromEntries(weekly.rows.map((r:any)=>[String(r.day).trim(),Number(r.total)||0]));
 const weeklyChart=last7.map(d=>({label:dayMap[d]||d,value:weeklyMap[d]||0}));
 const months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
 const monthMap:any={Jan:"Jan",Feb:"Feb",Mar:"Mar",Apr:"Apr",May:"Mei",Jun:"Jun",Jul:"Jul",Aug:"Agu",Sep:"Sep",Oct:"Okt",Nov:"Nov",Dec:"Des"};
 const monthlyMap:any=Object.fromEntries(monthly.rows.map((r:any)=>[String(r.month).trim(),Number(r.total)||0]));
 const currentMonth=new Date().getMonth(),last6=Array.from({length:6},(_,i)=>months[(currentMonth-5+i+12)%12]);
 const monthlyChart=last6.map(m=>({label:monthMap[m]||m,value:monthlyMap[m]||0}));
 const sumValues=(rows:any[])=>rows.reduce((n,x)=>n+Number(x.value||0),0);
 res.json({
  todayIncome:Number(today.rows[0]?.income||0),todayOrders:Number(today.rows[0]?.orders||0),
  rating:null,ratingAvailable:false,
  weeklyChart,weeklyTotal:sumValues(weeklyChart),weeklyBest:Math.max(...weeklyChart.map(x=>x.value),0),
  monthlyChart,monthlyTotal:sumValues(monthlyChart),monthlyBest:Math.max(...monthlyChart.map(x=>x.value),0),
  recentOrders:recent.rows
 });
});
router.patch("/provider/bookings/:id",async(req,res)=>{
 const providerId=getId(req,"mitraId");
 if(!providerId)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelAcceptedAtSchema();
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 if(!Number.isInteger(bookingId)||bookingId<=0)return res.status(400).json({error:"Nomor pesanan tidak valid."});
 const requested=String(req.body?.status??"");
 if(!statuses.has(requested))return res.status(400).json({error:"Status tidak valid."});
 const found=await db.execute(sql`SELECT b.id,b.provider_id,b.customer_id,b.status,b.payment_status,b.booking_code,b.listing_id,l.category,l.title FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id WHERE b.id=${bookingId} AND b.provider_id=${providerId}`);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan tidak ditemukan."});
 if(booking.category==="rental"){
  // Preserve the existing Rental transition behavior unchanged.
  if(["picked_up","no_show"].includes(requested))return res.status(400).json({error:"Tahapan ini hanya berlaku untuk Travel."});
  if(requested==="pickup_started"){
   const accepted=await db.execute(sql`SELECT id FROM travel_bookings WHERE id=${bookingId} AND provider_id=${providerId} AND payment_status=${"paid"} AND status=${"accepted"}`);
   if(!accepted.rows.length)return res.status(409).json({error:"Pesanan harus diterima dan pembayaran sudah diverifikasi sebelum penjemputan dimulai."});
   const updated=await db.execute(sql`UPDATE travel_bookings SET status=${"pickup_started"} WHERE id=${bookingId} AND provider_id=${providerId} AND status=${"accepted"} RETURNING *`);
   if(!updated.rows.length)return res.status(409).json({error:"Status pesanan sudah berubah. Muat ulang pesanan."});
   return res.json({booking:updated.rows[0]});
  }
  if(requested==="accepted"){
   const paid=await db.execute(sql`SELECT id FROM travel_bookings WHERE id=${bookingId} AND provider_id=${providerId} AND payment_status=${"paid"} AND status=${"pending"}`);
   if(!paid.rows.length)return res.status(409).json({error:"Pembayaran belum diverifikasi admin."});
  }
  const r=await db.execute(sql`UPDATE travel_bookings SET status=${requested},accepted_at=CASE WHEN ${requested} IN (${"accepted"},${"completed"}) THEN COALESCE(accepted_at,NOW()) ELSE accepted_at END WHERE id=${bookingId} AND provider_id=${providerId} AND status=${"pending"} RETURNING *`);
  if(!r.rows.length)return res.status(404).json({error:"Pesanan tidak ditemukan atau sudah diproses."});
  return res.json({booking:r.rows[0]});
 }
 const fromStatus=String(booking.status);
 let note="";
 if(requested==="in_transit"){
  return res.status(409).json({error:"Mulai perjalanan dilakukan satu kali dari kartu jadwal, setelah seluruh penumpang aktif sudah dijemput."});
 }
 if(requested==="accepted"){
  if(fromStatus!=="pending"||booking.payment_status!=="paid")return res.status(409).json({error:"Pesanan hanya dapat diterima setelah pembayaran diverifikasi admin."});
  note="Mitra menerima pesanan Travel.";
 }else if(requested==="rejected"){
  if(fromStatus!=="pending")return res.status(409).json({error:"Pesanan hanya dapat ditolak sebelum penjemputan dimulai."});
  note="Mitra menolak pesanan Travel.";
 }else if(requested==="cancelled"){
  if(fromStatus!=="pending")return res.status(409).json({error:"Pesanan yang sudah diterima tidak dapat dibatalkan dari tindakan ini."});
  note="Mitra membatalkan pesanan sebelum penjemputan.";
 }else if(requested==="no_show"){
  if(fromStatus!=="pickup_arrived")return res.status(409).json({error:"Penumpang hanya dapat ditandai tidak hadir setelah mitra tiba di titik jemput."});
  const arrived=await db.execute(sql`SELECT created_at FROM travel_booking_status_events WHERE booking_id=${bookingId} AND to_status=${"pickup_arrived"} ORDER BY created_at DESC LIMIT 1`);
  const arrivedAt=arrived.rows[0]?.created_at?new Date(arrived.rows[0].created_at).getTime():0;
  const waitMs=5*60*1000;
  const remainingMs=waitMs-(Date.now()-arrivedAt);
  if(!arrivedAt||remainingMs>0){
   const remainingSeconds=Math.max(1,Math.ceil(remainingMs/1000));
   return res.status(409).json({error:"Mitra wajib menunggu 5 menit sejak tiba. Sisa waktu tunggu "+Math.ceil(remainingSeconds/60)+" menit.",retryAfterSeconds:remainingSeconds});
  }
  note="Penumpang tidak hadir setelah mitra menunggu 5 menit di titik jemput.";
 }else{
  const nextByCurrent:Record<string,string>={accepted:"pickup_started",pickup_started:"pickup_arrived",pickup_arrived:"picked_up",in_transit:"awaiting_customer_confirmation"};
  const expected=nextByCurrent[fromStatus];
  if(expected!==requested)return res.status(409).json({error:"Tahapan perjalanan belum sesuai. Selesaikan penjemputan penumpang ini sesuai urutan."});
  if(requested==="pickup_started")note="Mitra mulai menuju lokasi penjemputan.";
  if(requested==="pickup_arrived")note="Mitra menyatakan sudah tiba di titik penjemputan. Masa tunggu 5 menit dimulai.";
  if(requested==="picked_up")note="Mitra mengonfirmasi penumpang sudah naik kendaraan.";
  if(requested==="awaiting_customer_confirmation")note="Mitra menyatakan penumpang ini telah tiba di titik antar dan meminta konfirmasi penyelesaian.";
 }
 const updated=await db.execute(sql`UPDATE travel_bookings SET status=${requested},accepted_at=CASE WHEN ${requested}=${"accepted"} THEN COALESCE(accepted_at,NOW()) ELSE accepted_at END WHERE id=${bookingId} AND provider_id=${providerId} AND status=${fromStatus} RETURNING *`);
 if(!updated.rows.length)return res.status(409).json({error:"Status pesanan sudah berubah. Muat ulang pesanan."});
 await recordTravelStatusEvent(bookingId,fromStatus,requested,"mitra",providerId,note);
 const messages:Record<string,{title:string;body:string}>={
  accepted:{title:"Mitra menerima pesanan Travel",body:"Mitra telah menerima pesanan "+booking.booking_code+"."},
  rejected:{title:"Pesanan Travel ditolak mitra",body:"Mitra belum dapat menerima pesanan "+booking.booking_code+"."},
  cancelled:{title:"Pesanan Travel dibatalkan",body:"Pesanan "+booking.booking_code+" dibatalkan sebelum penjemputan."},
  pickup_started:{title:"Mitra sedang menuju lokasi jemput",body:"Mitra sedang menuju titik penjemputan Anda untuk pesanan "+booking.booking_code+"."},
  pickup_arrived:{title:"Mitra sudah tiba di titik jemput",body:"Mitra telah tiba di lokasi penjemputan Anda. Masa tunggu 5 menit dimulai."},
  picked_up:{title:"Mitra menyatakan Anda sudah dijemput",body:"Mitra menandai Anda sudah naik kendaraan. Jika Anda belum dijemput, buka menu Pesanan dan pilih “Saya Belum Dijemput — Laporkan ke RIDE” agar keberangkatan ditahan untuk pemeriksaan."},
  no_show:{title:"Penumpang ditandai tidak hadir",body:"Mitra menyatakan Anda tidak hadir setelah menunggu 5 menit di titik jemput. Hubungi mitra atau admin RIDE bila informasi ini tidak tepat."},
  awaiting_customer_confirmation:{title:"Konfirmasi pengantaran diperlukan",body:"Mitra menyatakan Anda telah tiba di titik antar. Periksa perjalanan lalu konfirmasi atau laporkan masalah."}
 };
 const notice=messages[requested];
 if(notice)await notifyTravelTripUser(Number(booking.customer_id),notice.title,notice.body,"/travel");
 if(requested==="awaiting_customer_confirmation")await maybeCompleteTravelScheduleTrip(Number(booking.listing_id));
 res.json({booking:updated.rows[0]});
});

router.post("/provider/listings/:id/start-trip",async(req,res)=>{
 const providerId=getId(req,"mitraId");
 if(!providerId)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 await ensureTravelTripSafetySchema();
 const listingId=Number(req.params.id);
 if(!Number.isInteger(listingId)||listingId<=0)return res.status(400).json({error:"Nomor jadwal tidak valid."});
 const result=await db.transaction(async(tx:any)=>{
  const listingRows=await tx.execute(sql`SELECT id,category FROM travel_listings WHERE id=${listingId} AND provider_id=${providerId} FOR UPDATE`);
  const listing:any=listingRows.rows[0];
  if(!listing)return {error:"Jadwal tidak ditemukan.",status:404};
  if(!["schedule","charter"].includes(String(listing.category)))return {error:"Mulai perjalanan bersama hanya berlaku untuk Travel.",status:400};
  const currentTrip=await tx.execute(sql`SELECT status FROM travel_schedule_trips WHERE listing_id=${listingId} FOR UPDATE`);
  if(currentTrip.rows[0]&&currentTrip.rows[0].status!=="boarding")return {error:"Perjalanan untuk jadwal ini sudah dimulai atau sudah selesai.",status:409};
  const bookings=await tx.execute(sql`
   SELECT id,status,payment_status
   FROM travel_bookings
   WHERE listing_id=${listingId}
    AND payment_status IN ('paid','pending_verification')
    AND status NOT IN ('rejected','cancelled','no_show','completed')
   ORDER BY created_at ASC
   FOR UPDATE
  `);
  const passengers=bookings.rows as any[];
  if(!passengers.length)return {error:"Belum ada penumpang dengan pembayaran terverifikasi untuk diberangkatkan.",status:409};
  const notBoarded=passengers.filter((passenger:any)=>passenger.status!=="picked_up");
  if(notBoarded.length){
   return {error:notBoarded.length+" pesanan belum dijemput atau belum siap. Jemput semua penumpang aktif terlebih dahulu.",status:409,notBoarded:notBoarded.length};
  }
  await tx.execute(sql`
   INSERT INTO travel_schedule_trips(listing_id,provider_id,status)
   VALUES(${listingId},${providerId},'boarding')
   ON CONFLICT(listing_id) DO NOTHING
  `);
  const updated=await tx.execute(sql`
   UPDATE travel_bookings SET status='in_transit'
   WHERE listing_id=${listingId}
    AND payment_status IN ('paid','pending_verification')
    AND status='picked_up'
   RETURNING id,customer_id,booking_code
  `);
  if(!updated.rows.length)return {error:"Tidak ada penumpang yang siap diberangkatkan. Muat ulang daftar pesanan.",status:409};
  for(const passenger of updated.rows as any[]){
   await tx.execute(sql`INSERT INTO travel_booking_status_events(booking_id,from_status,to_status,actor_role,actor_id,note) VALUES(${Number(passenger.id)},'picked_up','in_transit','mitra',${providerId},'Mitra memulai perjalanan bersama setelah seluruh penumpang aktif dijemput.')`);
  }
  const started=await tx.execute(sql`UPDATE travel_schedule_trips SET status='in_transit',started_at=COALESCE(started_at,NOW()),updated_at=NOW() WHERE listing_id=${listingId} AND status='boarding' RETURNING status`);
  if(!started.rows.length)return {error:"Status jadwal sudah berubah. Muat ulang daftar pesanan.",status:409};
  return {passengers:updated.rows};
 });
 if(result.error)return res.status(Number(result.status)||409).json({error:result.error,notBoarded:result.notBoarded||0});
 for(const passenger of result.passengers as any[]){
  await notifyTravelTripUser(Number(passenger.customer_id),"Perjalanan Travel dimulai","Semua penumpang sudah dijemput. Kendaraan mulai berangkat menuju tujuan.","/travel");
 }
 res.json({ok:true,startedPassengers:(result.passengers as any[]).length});
});
let travelChatSchemaReady: Promise<unknown> | null = null;
async function ensureTravelChatSchema() {
  if (!travelChatSchemaReady) {
    travelChatSchemaReady = db.execute(sql`CREATE TABLE IF NOT EXISTS travel_booking_messages (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL REFERENCES travel_bookings(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL CHECK (sender_role IN ('mitra','pengguna')),
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`).then(() => db.execute(sql`CREATE INDEX IF NOT EXISTS travel_booking_messages_booking_created_idx ON travel_booking_messages(booking_id, created_at)`))
      .catch((error) => { travelChatSchemaReady = null; throw error; });
  }
  await travelChatSchemaReady;
}
router.get("/bookings/:id/messages", async (req, res) => {
  const mitraId = getId(req, "mitraId");
  const penggunaId = getId(req, "penggunaId");
  if (!mitraId && !penggunaId) return res.status(401).json({ error: "Login diperlukan." });
  await ensureTravelChatSchema();
  const bookingId = Number(req.params.id);
  const owned = await db.execute(sql`SELECT id,payment_status FROM travel_bookings WHERE id=${bookingId} AND (${mitraId ?? -1} > 0 AND provider_id=${mitraId ?? -1} OR ${penggunaId ?? -1} > 0 AND customer_id=${penggunaId ?? -1})`);
  if (!owned.rows.length) return res.status(404).json({ error: "Pesanan tidak ditemukan." });
  if (String((owned.rows[0] as any).payment_status)!=="paid") return res.status(403).json({ error: "Chat tersedia setelah pembayaran diverifikasi admin." });
  const rows = await db.execute(sql`SELECT m.id,m.sender_id,m.sender_role,m.message,m.created_at,u.name AS sender_name FROM travel_booking_messages m JOIN users u ON u.id=m.sender_id WHERE m.booking_id=${bookingId} ORDER BY m.created_at ASC LIMIT 300`);
  res.json({ messages: rows.rows });
});
router.post("/bookings/:id/messages", async (req, res) => {
  const mitraId = getId(req, "mitraId");
  const penggunaId = getId(req, "penggunaId");
  if (!mitraId && !penggunaId) return res.status(401).json({ error: "Login diperlukan." });
  const message = String(req.body?.message ?? "").trim();
  if (!message || message.length > 2000) return res.status(400).json({ error: "Pesan wajib diisi dan maksimal 2.000 karakter." });
  await ensureTravelChatSchema();
  const bookingId = Number(req.params.id);
  const owner = await db.execute(sql`SELECT id,payment_status,status FROM travel_bookings WHERE id=${bookingId} AND (${mitraId ?? -1} > 0 AND provider_id=${mitraId ?? -1} OR ${penggunaId ?? -1} > 0 AND customer_id=${penggunaId ?? -1})`);
  if (!owner.rows.length) return res.status(404).json({ error: "Pesanan tidak ditemukan atau sudah dibatalkan." });
  if (String((owner.rows[0] as any).payment_status)!=="paid") return res.status(403).json({ error: "Chat tersedia setelah pembayaran diverifikasi admin." });
  if (["completed","rejected","cancelled","no_show"].includes(String((owner.rows[0] as any).status))) return res.status(404).json({ error: "Pesanan tidak ditemukan atau sudah dibatalkan." });
  const senderId = mitraId ?? penggunaId!;
  const senderRole = mitraId ? "mitra" : "pengguna";
  const inserted = await db.execute(sql`INSERT INTO travel_booking_messages(booking_id,sender_id,sender_role,message) VALUES(${bookingId},${senderId},${senderRole},${message}) RETURNING id,sender_id,sender_role,message,created_at`);
  const result = inserted.rows[0];
  res.status(201).json({ message: result });
});

router.get("/admin/vehicles",async(req,res)=>{
 if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});
 await ensureTravelVehicleSchema();
 const status=String(req.query.status??"all");
 if(!["all","pending","approved","rejected"].includes(status))return res.status(400).json({error:"Filter status tidak valid."});
 const rows=await db.execute(sql`SELECT v.id,v.provider_id,v.vehicle_type,v.vehicle_brand,v.vehicle_model,v.vehicle_color,v.plate_number,v.vehicle_photo_url,v.stnk_document_url,v.status,v.review_note,v.reviewed_at,v.created_at,u.name AS provider_name,u.email AS provider_email,u.phone AS provider_phone FROM travel_vehicles v JOIN users u ON u.id=v.provider_id WHERE (${status}=${"all"} OR v.status=${status}) ORDER BY CASE WHEN v.status=${"pending"} THEN 0 ELSE 1 END,v.created_at DESC LIMIT 500`);
 res.json({vehicles:(rows.rows as any[]).map(v=>({...v,stnk_preview_url:signedTravelStnkUrl(v.stnk_document_url)}))});
});
router.patch("/admin/vehicles/:id/status",async(req,res)=>{
 const adminId=getAdminId(req);
 if(!adminId)return res.status(401).json({error:"Akses admin diperlukan."});
 const status=String(req.body?.status??"");
 const note=String(req.body?.note??"").trim().slice(0,1000);
 if(!["approved","rejected"].includes(status))return res.status(400).json({error:"Status kendaraan harus disetujui atau ditolak."});
 await ensureTravelVehicleSchema();
 const updated=await db.execute(sql`UPDATE travel_vehicles SET status=${status},review_note=${status==="rejected"?(note||"Pengajuan belum memenuhi persyaratan."):""},reviewed_at=NOW(),reviewed_by=${adminId} WHERE id=${Number(req.params.id)} AND status=${"pending"} RETURNING id,provider_id,vehicle_type,vehicle_brand,vehicle_model,plate_number,status,review_note,reviewed_at`);
 if(!updated.rows.length)return res.status(404).json({error:"Pengajuan kendaraan tidak ditemukan atau sudah diproses."});
 res.json({ok:true,vehicle:updated.rows[0]});
});
router.get("/admin/bookings/:id/trip-audit",async(req,res)=>{
 const adminId=getAdminId(req);
 if(!adminId)return res.status(401).json({error:"Akses admin diperlukan."});
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 const booking=await db.execute(sql`SELECT b.id,b.booking_code,b.status,b.payment_status,b.total_amount,b.quantity,b.pickup_address,b.destination_address,b.start_date,b.end_date,l.category,l.origin,l.destination,l.departure_at,c.name AS customer_name,c.phone AS customer_phone,p.name AS provider_name,p.phone AS provider_phone,d.name AS driver_name,d.vehicle_brand AS driver_vehicle_brand,d.vehicle_model AS driver_vehicle_model,d.plate_number AS driver_plate_number FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users c ON c.id=b.customer_id JOIN users p ON p.id=b.provider_id LEFT JOIN travel_drivers d ON d.id=b.driver_id WHERE b.id=${bookingId}`);
 if(!booking.rows.length)return res.status(404).json({error:"Pesanan tidak ditemukan."});
 const [events,issues]=await Promise.all([
  db.execute(sql`SELECT e.id,e.from_status,e.to_status,e.actor_role,e.actor_id,e.note,e.created_at,u.name AS actor_name FROM travel_booking_status_events e LEFT JOIN users u ON u.id=e.actor_id WHERE e.booking_id=${bookingId} ORDER BY e.created_at ASC`),
  db.execute(sql`SELECT i.id,i.reason,i.description,i.status,i.resolution_note,i.created_at,i.resolved_at,u.name AS customer_name FROM travel_booking_issues i LEFT JOIN users u ON u.id=i.customer_id WHERE i.booking_id=${bookingId} ORDER BY i.created_at DESC`)
 ]);
 res.json({booking:booking.rows[0],events:events.rows,issues:issues.rows});
});
router.patch("/admin/bookings/:id/trip-resolution",async(req,res)=>{
 const adminId=getAdminId(req);
 if(!adminId)return res.status(401).json({error:"Akses admin diperlukan."});
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 const decision=String(req.body?.decision??"");
 const note=String(req.body?.note??"").trim().slice(0,2000);
 if(!["completed","cancelled","awaiting_customer_confirmation","resume_trip"].includes(decision))return res.status(400).json({error:"Keputusan admin tidak valid."});
 if(note.length<8)return res.status(400).json({error:"Catatan keputusan minimal 8 karakter."});
 const bookingResult=await db.execute(sql`SELECT b.id,b.status,b.provider_id,b.customer_id,b.booking_code,b.listing_id,l.category FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id WHERE b.id=${bookingId}`);
 const booking:any=bookingResult.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan tidak ditemukan."});
 if(booking.category==="rental")return res.status(400).json({error:"Penyelesaian sengketa bertahap ini hanya berlaku untuk Travel."});
 if(booking.status!=="issue_reported")return res.status(409).json({error:"Pesanan ini tidak sedang menunggu tinjauan masalah admin."});
 const issueResult=await db.execute(sql`SELECT id,reason FROM travel_booking_issues WHERE booking_id=${bookingId} AND status=${"open"} ORDER BY created_at DESC LIMIT 1`);
 const issue:any=issueResult.rows[0];
 if(!issue)return res.status(409).json({error:"Laporan masalah aktif tidak ditemukan."});
 const pickupDispute=issue.reason==="pickup_not_received";
 if(pickupDispute&&!["resume_trip","cancelled"].includes(decision))return res.status(400).json({error:"Laporan belum dijemput hanya dapat dilanjutkan setelah peninjauan atau dibatalkan."});
 if(!pickupDispute&&decision==="resume_trip")return res.status(400).json({error:"Keputusan lanjutkan penjemputan hanya berlaku untuk laporan belum dijemput."});
 let resolvedStatus=decision;
 if(decision==="resume_trip"){
  const trip=await db.execute(sql`SELECT status FROM travel_schedule_trips WHERE listing_id=${Number(booking.listing_id)} LIMIT 1`);
  resolvedStatus=trip.rows[0]?.status==="in_transit"?"in_transit":"picked_up";
 }
 if(resolvedStatus==="awaiting_customer_confirmation"&&!pickupDispute){
  // Existing customer-confirmation issue flow remains unchanged.
 }
 const changed=await db.execute(sql`UPDATE travel_bookings SET status=${resolvedStatus} WHERE id=${bookingId} AND status=${"issue_reported"} RETURNING *`);
 if(!changed.rows.length)return res.status(409).json({error:"Status pesanan berubah. Muat ulang halaman."});
 await db.execute(sql`UPDATE travel_booking_issues SET status=${"resolved"},resolution_note=${note},resolved_by=${adminId},resolved_at=NOW() WHERE id=${Number(issue.id)} AND status=${"open"}`);
 await recordTravelStatusEvent(bookingId,"issue_reported",resolvedStatus,"admin",adminId,"Keputusan admin: "+note);
 if(resolvedStatus==="completed")await db.execute(sql`UPDATE travel_listings SET is_active=false WHERE id=${Number(booking.listing_id)}`);
 if(resolvedStatus==="cancelled")await maybeCompleteTravelScheduleTrip(Number(booking.listing_id));
 let finalMessage="";
 if(pickupDispute){
  finalMessage=resolvedStatus==="cancelled"
   ?"Admin RIDE meninjau laporan penjemputan dan memutuskan pesanan dibatalkan. Periksa catatan keputusan di aplikasi."
   :"Admin RIDE telah meninjau laporan penjemputan dan mengizinkan status penjemputan dilanjutkan. Periksa catatan keputusan di aplikasi.";
 }else{
  finalMessage=decision==="completed"?"Admin menetapkan perjalanan selesai setelah meninjau laporan.":decision==="cancelled"?"Admin menyelesaikan laporan dengan membatalkan pesanan.":"Admin mengembalikan pesanan agar pengguna dapat mengonfirmasi penyelesaian.";
 }
 await notifyTravelTripUser(Number(booking.customer_id),"Hasil peninjauan masalah Travel",finalMessage,"/travel");
 await notifyTravelTripUser(Number(booking.provider_id),"Hasil peninjauan masalah Travel",finalMessage,"/mitra/travel");
 res.json({ok:true,booking:changed.rows[0]});
});
router.get("/admin/overview",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const [l,b]=await Promise.all([db.execute(sql`SELECT COUNT(*)::int AS total FROM travel_listings`),db.execute(sql`SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='pending')::int AS pending FROM travel_bookings`)]);const recent=await db.execute(sql`SELECT b.*,l.title,l.category,l.origin AS listing_origin,l.destination AS listing_destination,l.departure_at,c.name AS customer_name,c.phone AS customer_phone,p.name AS provider_name,p.phone AS provider_phone,d.name AS driver_name,d.vehicle_brand AS driver_vehicle_brand,d.vehicle_model AS driver_vehicle_model,d.plate_number AS driver_plate_number FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users c ON c.id=b.customer_id JOIN users p ON p.id=b.provider_id LEFT JOIN travel_drivers d ON d.id=b.driver_id ORDER BY b.created_at DESC LIMIT 100`);res.json({totalListings:l.rows[0]?.total??0,totalBookings:b.rows[0]?.total??0,pendingBookings:b.rows[0]?.pending??0,bookings:recent.rows});});

router.patch("/provider/listings/:id",async(req,res)=>{
 const id=getId(req,"mitraId");
 if(!id)return res.status(401).json({error:"Login sebagai mitra diperlukan."});
 const listingId=Number(req.params.id);
 if(!Number.isInteger(listingId)||listingId<=0)return res.status(400).json({error:"Nomor jadwal tidak valid."});
 if(typeof req.body?.offlineSeats==="number"){
  const result=await db.transaction(async tx=>{
   const row=await tx.execute(sql`SELECT category,seats FROM travel_listings WHERE id=${listingId} AND provider_id=${id} FOR UPDATE`);
   if(!row.rows.length)return{error:"Jadwal tidak ditemukan.",status:404};
   const isCharter=row.rows[0].category==="charter";
   const capacity=isCharter?1:Number(row.rows[0].seats);
   if(isCharter){
    const booked=await tx.execute(sql`SELECT COUNT(*)::int AS online_seats FROM travel_bookings WHERE listing_id=${listingId} AND status NOT IN ('rejected','cancelled','no_show')`);
    const onlineSeats=Number(booked.rows[0]?.online_seats??0);
    const requestedOfflineSeats=Math.max(0,Math.floor(req.body.offlineSeats));
    if(onlineSeats+requestedOfflineSeats>capacity)return{error:"Carter sudah memiliki satu pemesan. Tidak dapat menambahkan penumpang offline.",status:409};
   }
   const seats=Math.max(0,Math.min(capacity,Math.floor(req.body.offlineSeats)));
   const r=await tx.execute(sql`UPDATE travel_listings SET offline_seats=${seats},is_active=CASE WHEN ${seats}>=${capacity} THEN false ELSE is_active END WHERE id=${listingId} AND provider_id=${id} RETURNING *`);
   return{listing:r.rows[0]};
  });
  if("error"in result)return res.status(result.status).json({error:result.error});
  return res.json({listing:result.listing});
 }
 if(req.body?.isActive!==false)return res.status(409).json({error:"Jadwal yang sudah ditutup bersifat permanen dan tidak dapat dibuka kembali. Silakan buat jadwal baru."});
 const existing=await db.execute(sql`SELECT id,is_active,departure_at FROM travel_listings WHERE id=${listingId} AND provider_id=${id} LIMIT 1`);
 if(!existing.rows.length)return res.status(404).json({error:"Jadwal tidak ditemukan."});
 const current:any=existing.rows[0];
 if(!current.is_active)return res.status(409).json({error:"Jadwal ini sudah ditutup permanen. Silakan buat jadwal baru."});
 if(current.departure_at&&new Date(current.departure_at).getTime()<=Date.now())return res.status(409).json({error:"Jadwal sudah melewati waktu keberangkatan dan tidak dapat diubah."});
 const booked=await db.execute(sql`SELECT COALESCE(SUM(quantity),0)::int AS online_seats FROM travel_bookings WHERE listing_id=${listingId} AND status NOT IN ('rejected','cancelled','no_show')`);
 if(Number((booked.rows[0] as any)?.online_seats||0)>0)return res.status(409).json({error:"Jadwal tidak dapat ditutup karena sudah ada penumpang yang memesan."});
 const r=await db.execute(sql`UPDATE travel_listings SET is_active=false WHERE id=${listingId} AND provider_id=${id} AND is_active=true AND (departure_at IS NULL OR departure_at>now()) AND NOT EXISTS(SELECT 1 FROM travel_bookings b WHERE b.listing_id=${listingId} AND b.status NOT IN ('rejected','cancelled','no_show')) RETURNING *`);
 if(!r.rows.length)return res.status(409).json({error:"Jadwal tidak dapat ditutup. Muat ulang daftar jadwal."});
 res.json({listing:r.rows[0],closedPermanently:true});
});
router.patch("/admin/listings/:id",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const active=Boolean(req.body?.isActive);const r=await db.execute(sql`UPDATE travel_listings SET is_active=${active} WHERE id=${Number(req.params.id)} RETURNING *`);if(!r.rows.length)return res.status(404).json({error:"Layanan tidak ditemukan."});res.json({listing:r.rows[0]});});
router.patch("/admin/bookings/:id",async(req,res)=>{if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});const status=String(req.body?.status??"");if(!statuses.has(status))return res.status(400).json({error:"Status tidak valid."});if(status==="accepted"){const paid=await db.execute(sql`SELECT id FROM travel_bookings WHERE id=${Number(req.params.id)} AND payment_status=${"paid"}`);if(!paid.rows.length)return res.status(409).json({error:"Pembayaran belum diverifikasi admin."});}const r=await db.execute(sql`UPDATE travel_bookings SET status=${status} WHERE id=${Number(req.params.id)} RETURNING *`);if(!r.rows.length)return res.status(404).json({error:"Pesanan tidak ditemukan."});res.json({booking:r.rows[0]});});

router.get("/bookings/:id/ticket",async(req,res)=>{
 const id=getId(req,"penggunaId");
 if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 await ensureTravelCharterAvailabilitySchema();
 const r=await db.execute(sql`SELECT b.booking_code,b.status,b.payment_status,b.total_amount,b.quantity,b.start_date,b.end_date,b.requested_departure_time,b.pickup_address,b.pickup_lat,b.pickup_lng,b.destination_address,b.destination_lat,b.destination_lng,l.title,l.category,l.origin,l.destination,l.departure_at,l.charter_date,l.vehicle_type,l.rental_mode,l.selected_vehicle_brand,l.selected_vehicle_model,l.selected_vehicle_plate,l.selected_vehicle_photo_url,u.name AS provider_name,COALESCE((SELECT ma.selfie_ktp_path FROM mitra_applications ma WHERE lower(ma.email)=lower(u.email) ORDER BY ma.created_at DESC LIMIT 1),u.profile_photo_path) AS provider_profile_photo,d.name AS driver_name,d.photo_url AS driver_photo_url,d.vehicle_photo_url AS driver_vehicle_photo_url,d.vehicle_brand AS driver_vehicle_brand,d.vehicle_model AS driver_vehicle_model,d.plate_number AS driver_plate_number FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id JOIN users u ON u.id=b.provider_id LEFT JOIN travel_drivers d ON d.id=b.driver_id WHERE b.id=${Number(req.params.id)} AND b.customer_id=${id}`);
 if(!r.rows.length)return res.status(404).json({error:"Tiket tidak ditemukan."});
 const ticket:any=r.rows[0];
 if(ticket.category==="rental"){
  if(!["accepted","completed"].includes(String(ticket.status)))return res.status(409).json({error:"Tiket Rental tersedia setelah mitra mengonfirmasi pesanan."});
 }else if(ticket.payment_status!=="paid"||["rejected","cancelled"].includes(String(ticket.status))){
  return res.status(409).json({error:"E-tiket tersedia setelah pembayaran Travel diverifikasi admin."});
 }
 res.json({ticket});
});
router.post("/bookings/:id/confirm-completion",async(req,res)=>{
 const customerId=getId(req,"penggunaId");
 if(!customerId)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 const found=await db.execute(sql`SELECT b.id,b.status,b.provider_id,b.customer_id,b.booking_code,b.listing_id,l.category FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id WHERE b.id=${bookingId} AND b.customer_id=${customerId}`);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan Travel tidak ditemukan."});
 if(booking.category==="rental")return res.status(400).json({error:"Konfirmasi dua sisi ini hanya berlaku untuk Travel."});
 if(booking.status!=="awaiting_customer_confirmation")return res.status(409).json({error:"Konfirmasi hanya tersedia setelah mitra menyatakan perjalanan selesai."});
 const openIssue=await db.execute(sql`SELECT id FROM travel_booking_issues WHERE booking_id=${bookingId} AND status=${"open"} ORDER BY created_at DESC LIMIT 1`);
 if(openIssue.rows.length)return res.status(409).json({error:"Laporan masalah masih ditinjau admin. Pesanan belum dapat diselesaikan."});
 const changed=await db.execute(sql`UPDATE travel_bookings SET status=${"completed"} WHERE id=${bookingId} AND customer_id=${customerId} AND status=${"awaiting_customer_confirmation"} RETURNING *`);
 if(!changed.rows.length)return res.status(409).json({error:"Status pesanan berubah. Muat ulang daftar pesanan."});
 await recordTravelStatusEvent(bookingId,"awaiting_customer_confirmation","completed","pengguna",customerId,"Pengguna mengonfirmasi perjalanan telah selesai.");
 await notifyTravelTripUser(Number(booking.provider_id),"Pengguna mengonfirmasi perjalanan selesai","Pesanan "+booking.booking_code+" telah dikonfirmasi selesai oleh pengguna.","/mitra/travel");
 await maybeCompleteTravelScheduleTrip(Number(booking.listing_id));
 res.json({ok:true,booking:changed.rows[0]});
});
router.post("/bookings/:id/report-not-picked-up",async(req,res)=>{
 const customerId=getId(req,"penggunaId");
 if(!customerId)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 const found=await db.execute(sql`SELECT b.id,b.status,b.provider_id,b.customer_id,b.booking_code,b.listing_id,l.category FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id WHERE b.id=${bookingId} AND b.customer_id=${customerId}`);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan Travel tidak ditemukan."});
 if(booking.category==="rental")return res.status(400).json({error:"Laporan penjemputan ini hanya berlaku untuk Travel."});
 if(!["picked_up","in_transit"].includes(String(booking.status)))return res.status(409).json({error:"Laporan hanya tersedia setelah mitra menandai Anda sudah dijemput."});
 const existing=await db.execute(sql`SELECT id FROM travel_booking_issues WHERE booking_id=${bookingId} AND status=${"open"} ORDER BY created_at DESC LIMIT 1`);
 if(existing.rows.length)return res.status(409).json({error:"Laporan untuk pesanan ini sudah diterima dan sedang ditinjau admin RIDE."});
 const changed=await db.execute(sql`UPDATE travel_bookings SET status=${"issue_reported"} WHERE id=${bookingId} AND customer_id=${customerId} AND status=${String(booking.status)} RETURNING *`);
 if(!changed.rows.length)return res.status(409).json({error:"Status pesanan berubah. Muat ulang daftar pesanan."});
 const description="Pengguna menyatakan belum dijemput meskipun mitra telah menandai pesanan sebagai sudah dijemput. Mohon periksa kronologi GPS, waktu, dan konfirmasi para pihak sebelum perjalanan dilanjutkan.";
 await db.execute(sql`INSERT INTO travel_booking_issues(booking_id,customer_id,reason,description,status) VALUES(${bookingId},${customerId},${"pickup_not_received"},${description},${"open"})`);
 await recordTravelStatusEvent(bookingId,String(booking.status),"issue_reported","pengguna",customerId,"Pengguna melaporkan belum dijemput meskipun mitra menandai sudah dijemput. Keberangkatan jadwal ditahan sampai admin meninjau.");
 await notifyTravelTripUser(Number(booking.provider_id),"Laporan penjemputan diterima RIDE","Penumpang menyatakan belum dijemput meskipun status sudah dijemput. Pesanan ditahan untuk pemeriksaan admin RIDE.","/mitra/travel");
 res.status(201).json({ok:true,booking:changed.rows[0]});
});

router.post("/bookings/:id/report-issue",async(req,res)=>{
 const customerId=getId(req,"penggunaId");
 if(!customerId)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});
 await ensureTravelTripSafetySchema();
 const bookingId=Number(req.params.id);
 const reason=String(req.body?.reason??"").trim().slice(0,100);
 const description=String(req.body?.description??"").trim().slice(0,3000);
 if(!reason||description.length<10)return res.status(400).json({error:"Pilih jenis masalah dan jelaskan minimal 10 karakter."});
 const found=await db.execute(sql`SELECT b.id,b.status,b.provider_id,b.customer_id,b.booking_code,b.listing_id,l.category FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id WHERE b.id=${bookingId} AND b.customer_id=${customerId}`);
 const booking:any=found.rows[0];
 if(!booking)return res.status(404).json({error:"Pesanan Travel tidak ditemukan."});
 if(booking.category==="rental")return res.status(400).json({error:"Laporan tahapan perjalanan ini hanya berlaku untuk Travel."});
 if(booking.status!=="awaiting_customer_confirmation")return res.status(409).json({error:"Laporan masalah dapat dikirim saat meninjau penyelesaian perjalanan."});
 const existing=await db.execute(sql`SELECT id FROM travel_booking_issues WHERE booking_id=${bookingId} AND status=${"open"} ORDER BY created_at DESC LIMIT 1`);
 if(existing.rows.length)return res.status(409).json({error:"Laporan untuk perjalanan ini sudah dikirim dan sedang ditinjau admin."});
 const changed=await db.execute(sql`UPDATE travel_bookings SET status=${"issue_reported"} WHERE id=${bookingId} AND customer_id=${customerId} AND status=${"awaiting_customer_confirmation"} RETURNING *`);
 if(!changed.rows.length)return res.status(409).json({error:"Status pesanan berubah. Muat ulang daftar pesanan."});
 await db.execute(sql`INSERT INTO travel_booking_issues(booking_id,customer_id,reason,description,status) VALUES(${bookingId},${customerId},${reason},${description},${"open"})`);
 await recordTravelStatusEvent(bookingId,"awaiting_customer_confirmation","issue_reported","pengguna",customerId,"Pengguna melaporkan masalah: "+reason+". "+description);
 await notifyTravelTripUser(Number(booking.provider_id),"Pengguna melaporkan masalah perjalanan","Pesanan "+booking.booking_code+" dilaporkan bermasalah dan sedang menunggu tinjauan admin.","/mitra/travel");
 await maybeCompleteTravelScheduleTrip(Number(booking.listing_id));
 res.status(201).json({ok:true,booking:changed.rows[0]});
});
router.patch("/bookings/:id/cancel",async(req,res)=>{const id=getId(req,"penggunaId");if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});const r=await db.execute(sql`UPDATE travel_bookings SET status=${"cancelled"} WHERE id=${Number(req.params.id)} AND customer_id=${id} AND status=${"pending"} RETURNING *`);if(!r.rows.length)return res.status(409).json({error:"Pesanan tidak dapat dibatalkan dari status saat ini."});res.json({booking:r.rows[0]});});
router.get("/payment-instructions",async(req,res)=>{
 if(String(req.query.scope??"")==="travel"){
  return res.json({bankName:"BNI",bankAccount:"1788471839",bankHolder:"PT. ALVI UTAMA KARYA",qrisImageUrl:"",ewalletNumber:""});
 }
 // Preserve existing Rental payment configuration.
 return res.json({bankName:process.env.TRAVEL_BANK_NAME??"",bankAccount:process.env.TRAVEL_BANK_ACCOUNT??"",bankHolder:process.env.TRAVEL_BANK_HOLDER??"",qrisImageUrl:process.env.TRAVEL_QRIS_IMAGE_URL??"",ewalletNumber:process.env.TRAVEL_EWALLET_NUMBER??""});
});
router.post("/bookings/:id/payment-proof",proofUpload.single("proof"),async(req,res)=>{const id=getId(req,"penggunaId");if(!id)return res.status(401).json({error:"Login sebagai pengguna diperlukan."});if(!req.file)return res.status(400).json({error:"Pilih gambar bukti pembayaran."});const found=await db.execute(sql`SELECT id,payment_status,status FROM travel_bookings WHERE id=${Number(req.params.id)} AND customer_id=${id}`);const booking:any=found.rows[0];if(!booking)return res.status(404).json({error:"Pesanan tidak ditemukan."});if(booking.status!=="pending"||!["unpaid","rejected"].includes(booking.payment_status))return res.status(409).json({error:"Bukti pembayaran tidak dapat diunggah pada status ini."});const url=await uploadBufferToCloudinary(req.file.buffer,{folder:"ride/travel/payment-proofs"});const updated=await db.execute(sql`UPDATE travel_bookings SET payment_proof_url=${url},payment_status=${"pending_verification"} WHERE id=${Number(req.params.id)} AND customer_id=${id} RETURNING id,payment_status,payment_proof_url`);res.json({payment:updated.rows[0]});});
router.patch("/admin/bookings/:id/payment",async(req,res)=>{
 if(!getAdminId(req))return res.status(401).json({error:"Akses admin diperlukan."});
 const approved=req.body?.approved===true;
 const r=await db.execute(sql`UPDATE travel_bookings SET payment_status=${approved?"paid":"rejected"} WHERE id=${Number(req.params.id)} AND payment_status=${"pending_verification"} RETURNING id,payment_status`);
 if(!r.rows.length)return res.status(409).json({error:"Bukti pembayaran belum ada atau sudah diproses."});
 const booking:any=(await db.execute(sql`SELECT b.provider_id,b.customer_id,b.booking_code,l.category,l.title FROM travel_bookings b JOIN travel_listings l ON l.id=b.listing_id WHERE b.id=${Number(req.params.id)}`)).rows[0];
 if(booking&&booking.category!=="rental"){
  if(approved){
   await sendPushToUsers([Number(booking.provider_id)],{
    title:"Pembayaran Travel terverifikasi — Pesanan baru",
    body:"Pesanan "+booking.booking_code+" ("+booking.title+") sudah dibayar. Buka Pesanan Masuk untuk melihat e-tiket dan detail penumpang.",
    url:"/mitra/travel",
   });
   await sendPushToUsers([Number(booking.customer_id)],{
    title:"Pembayaran Travel berhasil dikonfirmasi",
    body:"Pembayaran "+booking.booking_code+" telah diverifikasi admin. E-tiket Travel Anda sudah tersedia di menu Pesanan.",
    url:"/travel",
   });
  }else{
   await sendPushToUsers([Number(booking.customer_id)],{
    title:"Bukti transfer Travel perlu diperbaiki",
    body:"Bukti pembayaran "+booking.booking_code+" ditolak admin. Silakan unggah ulang bukti transfer yang benar.",
    url:"/travel",
   });
  }
 }
 res.json({payment:r.rows[0]});
});
export default router;
