export let CALL_FEE_CONFIG: Record<string, { base: number; freeKm: number; perKm: number }> = {
  bengkel:    { base: 12000, freeKm: 3, perKm: 2500 },
  elektronik: { base: 12000, freeKm: 3, perKm: 2500 },
  barber:     { base: 12000, freeKm: 3, perKm: 2500 },
  cuci:       { base: 12000, freeKm: 3, perKm: 2500 },
  inspeksi:   { base: 20000, freeKm: 3, perKm: 3000 },
  towing:     { base: 75000, freeKm: 3, perKm: 8000 },
  // Mobil (ASK Kaltim): tarif awal Rp15.200 untuk sampai 2 km pertama.
  // Referensi harga total kompetitor per kota dikelola admin.
  gocar:      { base: 15200, freeKm: 2, perKm: 5000 },
};

// Verticals whose fare is based on the trip distance (pickup → destination),
// not the "mitra travels to you" call-fee model. These never get free km.
export const TRIP_SERVICES = new Set(["goride", "gocar", "gosend", "goshop", "gofood"]);

// Layanan berbasis kurir motor: tarif per ZONA (batas bawah Kemenhub KP 564/2022).
// Tarif lokal per layanan menjadi fallback. Untuk Samarinda/Balikpapan, acuan Maxim
// khusus kota dan layanan dipakai setelah tarifnya terverifikasi dan dimasukkan admin.
export const MOTOR_TRIP_SERVICES = new Set(["goride"]);

// { base = tarif minimum (menutup MOTOR_FREE_KM pertama), perKm = per km berikutnya }
export let MOTOR_ZONE_CONFIG: Record<number, { base: number; perKm: number }> = {
  1: { base: 11000, perKm: 1500 }, // Zona I  — Sumatra, Jawa (non-Jabodetabek), Bali
  // Zona II — Jabodetabek. Dikalibrasi ulang 12/07/2026 dari 2 data trip nyata (Halim→Bogor
  // 33,2km & Halim→Bandung 171,8km) karena base/perKm lama (12200/2000) terlalu murah untuk
  // trip jarak menengah-jauh di Jabodetabek.
  2: { base: 13400, perKm: 2840 },
  // Zona III — biaya minimum 4 km pada batas bawah Rp2.300/km.
  3: { base: 9200, perKm: 2750 },
};
export let MOTOR_FREE_KM = 4;

// RIDE Kirim (gosend): tarif per zona sendiri; acuan harga total kompetitor dikelola admin.
export const KIRIM_TRIP_SERVICES = new Set(["gosend"]);
export let KIRIM_ZONE_CONFIG: Record<number, { base: number; perKm: number }> = {
  1: { base: 9000,  perKm: 1500 },
  2: { base: 10000, perKm: 2000 },
  3: { base: 7000,  perKm: 2000 },
};
export let KIRIM_FREE_KM = 4;

// RIDE Belanja (goshop): tarif per zona sendiri; acuan harga total kompetitor dikelola admin.
export const BELANJA_TRIP_SERVICES = new Set(["goshop"]);
export let BELANJA_ZONE_CONFIG: Record<number, { base: number; perKm: number }> = {
  1: { base: 9000,  perKm: 1500 },
  2: { base: 10000, perKm: 2000 },
  3: { base: 7200,  perKm: 2000 },
};
export let BELANJA_FREE_KM = 4;

// RIDE Makan (gofood): tarif per zona sendiri; acuan harga total kompetitor dikelola admin.
export const FOOD_TRIP_SERVICES = new Set(["gofood"]);
export let FOOD_ZONE_CONFIG: Record<number, { base: number; perKm: number }> = {
  1: { base: 11700, perKm: 1500 },
  2: { base: 12900, perKm: 2000 },
  3: { base: 9500, perKm: 2000 },
};
export let FOOD_FREE_KM = 4;

export function isTripService(serviceType: string): boolean {
  return TRIP_SERVICES.has(serviceType.toLowerCase().replace(/[\s_-]+/g, ""));
}

export function isMotorTripService(serviceType: string): boolean {
  return MOTOR_TRIP_SERVICES.has(serviceType.toLowerCase().replace(/[\s_-]+/g, ""));
}

export function isKirimTripService(serviceType: string): boolean {
  return KIRIM_TRIP_SERVICES.has(serviceType.toLowerCase().replace(/[\s_-]+/g, ""));
}

export function isBelanjaTripService(serviceType: string): boolean {
  return BELANJA_TRIP_SERVICES.has(serviceType.toLowerCase().replace(/[\s_-]+/g, ""));
}

export function isFoodTripService(serviceType: string): boolean {
  return FOOD_TRIP_SERVICES.has(serviceType.toLowerCase().replace(/[\s_-]+/g, ""));
}

// Tentukan zona tarif dari koordinat titik jemput. Batas geografis Indonesia (konstanta,
// bukan data bisnis) — nilai tarif tetap dari system_settings (bisa diedit admin).
export function zoneFromCoords(lat?: number | null, lng?: number | null): number {
  if (lat == null || lng == null || isNaN(lat) || isNaN(lng)) return 3;
  // Zona II — Jabodetabek (Jakarta, Bogor, Depok, Tangerang, Bekasi)
  if (lat >= -6.9 && lat <= -5.9 && lng >= 106.3 && lng <= 107.2) return 2;
  // Zona I — Bali
  if (lat >= -8.95 && lat <= -8.0 && lng >= 114.4 && lng <= 115.8) return 1;
  // Zona I — Jawa (non-Jabodetabek)
  if (lat >= -8.9 && lat <= -5.8 && lng >= 105.0 && lng <= 114.6) return 1;
  // Zona I — Sumatra
  if (lng >= 95.0 && lng <= 106.1 && lat >= -6.2 && lat <= 6.5) return 1;
  // Sisanya (Kalimantan, Sulawesi, NTB/NTT, Maluku, Papua) — Zona III
  return 3;
}

const MAXIM_CITY_KEYS = ["samarinda", "balikpapan"] as const;
const MAXIM_SERVICE_KEYS = ["goride", "gocar"] as const;
// Nama key market_total_* dipertahankan agar tidak memutus kompatibilitas pengaturan tersimpan;
// nilai di dalamnya sekarang khusus menjadi acuan tarif Maxim.
const MAXIM_FREE_KM = 4;
let MAXIM_TOTAL_SETTINGS: Record<string, number> = {};

// Perkiraan batas area layanan untuk memilih acuan kota. Di luar dua kota ini,
// kalkulasi tetap memakai tarif zona biasa.
export function marketCityFromCoords(lat?: number | null, lng?: number | null): string | null {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat >= -0.70 && lat <= -0.25 && lng >= 116.90 && lng <= 117.45) return "samarinda";
  if (lat >= -1.60 && lat <= -0.95 && lng >= 116.55 && lng <= 117.50) return "balikpapan";
  return null;
}

function maximFareAsServiceFare(service: string, distanceKm: number, lat?: number | null, lng?: number | null): number | null {
  const city = marketCityFromCoords(lat, lng);
  if (!city || !TRIP_SERVICES.has(service)) return null;

  // Maxim Bike menjadi acuan bersama untuk Ojek, Kirim, Belanja dan Makan.
  // Maxim Car menjadi acuan khusus untuk Ride Mobil.
  const maximVehicle = service === "gocar"
    ? "gocar"
    : ["goride", "gosend", "goshop", "gofood"].includes(service)
      ? "goride"
      : null;
  if (!maximVehicle) return null;

  const prefix = "market_total_" + city + "_" + maximVehicle + "_";
  const configuredBase = MAXIM_TOTAL_SETTINGS[prefix + "base"] ?? 0;
  const configuredPerKm = MAXIM_TOTAL_SETTINGS[prefix + "per_km"] ?? 0;

  // Fallback gratis yang dapat dipertanggungjawabkan untuk Kaltim:
  // Bike Zona III memakai batas bawah KP 667/2022 (Rp9.200/4 km + Rp2.300/km).
  // Rp1.000 biaya layanan RIDE termasuk dalam total pelanggan dan dipisah di rincian.
  if (maximVehicle === "goride" && (!Number.isFinite(configuredBase) || configuredBase <= 0)) {
    const customerTotal = 10200 + Math.max(0, distanceKm - MAXIM_FREE_KM) * 2300;
    return Math.max(0, customerTotal - BIAYA_LAYANAN_TRIP);
  }

  // Mobil mengikuti batas bawah ASK Kaltim: Rp15.200 sampai 2 km,
  // lalu Rp5.000 per km. Angka ini merupakan tarif dasar regulasi, bukan klaim
  // bahwa tarif aplikasi Maxim live sudah diketahui.
  if (maximVehicle === "gocar" && (!Number.isFinite(configuredBase) || configuredBase <= 0)) {
    return 15200 + Math.max(0, distanceKm - 2) * 5000;
  }

  if (!Number.isFinite(configuredBase) || configuredBase <= 0) return null;
  // Nilai manual admin adalah target total pelanggan untuk 0–4 km, sudah termasuk biaya layanan RIDE.
  const customerTotal = configuredBase + Math.max(0, distanceKm - MAXIM_FREE_KM) * Math.max(0, configuredPerKm);
  return Math.max(0, customerTotal - BIAYA_LAYANAN_TRIP);
}

function applyAskFareBounds(fare: number, distanceKm: number): number {
  const extraKm = Math.max(0, distanceKm - 2);
  const minimum = 15200 + extraKm * 5000;
  const maximum = 15200 + extraKm * 7600;
  return Math.max(minimum, Math.min(maximum, fare));
}

export let BIAYA_LAYANAN = 2000; // jasa panggilan umum tetap Rp2.000
export let BIAYA_LAYANAN_TRIP = 1000; // Mobil/Ojol/Makan/Kirim/Belanja
export let PLATFORM_FEE_PCT = 5;       // layanan umum: 5% dari biaya panggilan
export let PLATFORM_FEE_PCT_TRIP = 3;   // trip: 3% platform fee
export let PLATFORM_FEE_PCT_RENTAL = 15; // tarif khusus Rental, mempertahankan tarif sebelumnya

let _tarifLoaded = false;

export async function loadTarif(apiBase: string = ""): Promise<void> {
  if (_tarifLoaded) return;
  try {
    const r = await fetch(`${apiBase}/api/pengguna/tarif`, { credentials: "include" });
    if (!r.ok) return;
    const { tarif } = await r.json() as { tarif: Record<string, string> };
    const freeKm = parseFloat(tarif["call_fee_free_km"] ?? "3") || 3;
    const biayaLayanan = parseInt(tarif["biaya_layanan_admin"] ?? "2000", 10);
    const biayaLayananTrip = parseInt(tarif["biaya_layanan_admin_trip"] ?? "1000", 10);
    PLATFORM_FEE_PCT = parseInt(tarif["platform_fee_pct"] ?? "5") || 5;
    const tripFeePct = parseInt(tarif["platform_fee_pct_trip"] ?? "3", 10);
    PLATFORM_FEE_PCT_TRIP = Number.isFinite(tripFeePct) ? tripFeePct : 3;
    PLATFORM_FEE_PCT_RENTAL = parseInt(tarif["platform_fee_pct_rental"] ?? "15") || 15;

    // On-site services + gocar (mobil) pakai CALL_FEE_CONFIG (per service).
    const newCfg: typeof CALL_FEE_CONFIG = { ...CALL_FEE_CONFIG };
    for (const svc of Object.keys(CALL_FEE_CONFIG)) {
      const base = parseInt(tarif[`call_fee_${svc}_base`] ?? "");
      const perKm = parseInt(tarif[`call_fee_${svc}_per_km`] ?? "");
      if (!isNaN(base) && !isNaN(perKm)) {
        // gocar (mobil) charge from km 0; on-site services grant free km.
        const svcFreeKm = svc === "gocar" ? 0 : freeKm;
        newCfg[svc] = { base, freeKm: svcFreeKm, perKm };
      }
    }
    CALL_FEE_CONFIG = newCfg;

    // Layanan kurir motor pakai tarif per zona.
    const newZone: typeof MOTOR_ZONE_CONFIG = { ...MOTOR_ZONE_CONFIG };
    for (const z of [1, 2, 3]) {
      const base = parseInt(tarif[`motor_zone${z}_base`] ?? "");
      const perKm = parseInt(tarif[`motor_zone${z}_per_km`] ?? "");
      if (!isNaN(base) && !isNaN(perKm)) newZone[z] = { base, perKm };
    }
    MOTOR_ZONE_CONFIG = newZone;
    const mFree = parseFloat(tarif["motor_free_km"] ?? "4");
    if (!isNaN(mFree)) MOTOR_FREE_KM = mFree;

    // RIDE Kirim (gosend) pakai tarif zona sendiri, terpisah dari motor.
    const newKirimZone: typeof KIRIM_ZONE_CONFIG = { ...KIRIM_ZONE_CONFIG };
    for (const z of [1, 2, 3]) {
      const base = parseInt(tarif[`kirim_zone${z}_base`] ?? "");
      const perKm = parseInt(tarif[`kirim_zone${z}_per_km`] ?? "");
      if (!isNaN(base) && !isNaN(perKm)) newKirimZone[z] = { base, perKm };
    }
    KIRIM_ZONE_CONFIG = newKirimZone;
    const kFree = parseFloat(tarif["kirim_free_km"] ?? "4");
    if (!isNaN(kFree)) KIRIM_FREE_KM = kFree;

    // RIDE Belanja (goshop) pakai tarif zona sendiri, terpisah dari motor & kirim.
    const newBelanjaZone: typeof BELANJA_ZONE_CONFIG = { ...BELANJA_ZONE_CONFIG };
    for (const z of [1, 2, 3]) {
      const base = parseInt(tarif[`belanja_zone${z}_base`] ?? "");
      const perKm = parseInt(tarif[`belanja_zone${z}_per_km`] ?? "");
      if (!isNaN(base) && !isNaN(perKm)) newBelanjaZone[z] = { base, perKm };
    }
    BELANJA_ZONE_CONFIG = newBelanjaZone;
    const bFree = parseFloat(tarif["belanja_free_km"] ?? "4");
    if (!isNaN(bFree)) BELANJA_FREE_KM = bFree;

    // RIDE Makan (gofood) pakai tarif zona sendiri, terpisah dari motor/kirim/belanja.
    const newFoodZone: typeof FOOD_ZONE_CONFIG = { ...FOOD_ZONE_CONFIG };
    for (const z of [1, 2, 3]) {
      const base = parseInt(tarif[`food_zone${z}_base`] ?? "");
      const perKm = parseInt(tarif[`food_zone${z}_per_km`] ?? "");
      if (!isNaN(base) && !isNaN(perKm)) newFoodZone[z] = { base, perKm };
    }
    FOOD_ZONE_CONFIG = newFoodZone;
    const fFree = parseFloat(tarif["food_free_km"] ?? "4");
    if (!isNaN(fFree)) FOOD_FREE_KM = fFree;

    MAXIM_TOTAL_SETTINGS = {};
    for (const city of MAXIM_CITY_KEYS) {
      for (const svc of MAXIM_SERVICE_KEYS) {
        const prefix = "market_total_" + city + "_" + svc + "_";
        const base = parseFloat(tarif[prefix + "base"] ?? "0");
        const perKm = parseFloat(tarif[prefix + "per_km"] ?? "0");
        if (Number.isFinite(base)) MAXIM_TOTAL_SETTINGS[prefix + "base"] = base;
        if (Number.isFinite(perKm)) MAXIM_TOTAL_SETTINGS[prefix + "per_km"] = perKm;
      }
    }

    BIAYA_LAYANAN = Number.isFinite(biayaLayanan) ? Math.max(0, biayaLayanan) : 2000;
    BIAYA_LAYANAN_TRIP = Number.isFinite(biayaLayananTrip) ? Math.max(0, biayaLayananTrip) : 1000;
    _tarifLoaded = true;
  } catch {
  }
}

export function calcBiayaPanggilan(
  serviceType: string,
  distKm: number,
  zone: number = 3,
  pickupLat?: number | null,
  pickupLng?: number | null,
): number {
  const key = serviceType.toLowerCase().replace(/[\s_-]+/g, "");
  let raw: number;
  if (KIRIM_TRIP_SERVICES.has(key)) {
    // Tarif lokal ini hanya fallback jika acuan Maxim Bike belum diisi.
    const cfg = KIRIM_ZONE_CONFIG[zone] ?? KIRIM_ZONE_CONFIG[3];
    raw = cfg.base + Math.max(0, distKm - KIRIM_FREE_KM) * cfg.perKm;
  } else if (BELANJA_TRIP_SERVICES.has(key)) {
    // Tarif lokal ini hanya fallback jika acuan Maxim Bike belum diisi.
    const cfg = BELANJA_ZONE_CONFIG[zone] ?? BELANJA_ZONE_CONFIG[3];
    raw = cfg.base + Math.max(0, distKm - BELANJA_FREE_KM) * cfg.perKm;
  } else if (FOOD_TRIP_SERVICES.has(key)) {
    // Tarif lokal ini hanya fallback jika acuan Maxim Bike belum diisi.
    const cfg = FOOD_ZONE_CONFIG[zone] ?? FOOD_ZONE_CONFIG[3];
    raw = cfg.base + Math.max(0, distKm - FOOD_FREE_KM) * cfg.perKm;
  } else if (MOTOR_TRIP_SERVICES.has(key)) {
    // Kurir motor: tarif per zona, minimum menutup MOTOR_FREE_KM pertama.
    const cfg = MOTOR_ZONE_CONFIG[zone] ?? MOTOR_ZONE_CONFIG[3];
    raw = cfg.base + Math.max(0, distKm - MOTOR_FREE_KM) * cfg.perKm;
  } else {
    const cfg = CALL_FEE_CONFIG[key] ?? CALL_FEE_CONFIG.bengkel;
    raw = cfg.base + Math.max(0, distKm - cfg.freeKm) * cfg.perKm;
  }
  if (TRIP_SERVICES.has(key)) {
    const marketFare = maximFareAsServiceFare(key, distKm, pickupLat, pickupLng);
    if (marketFare != null) {
      // Pertahankan angka pembanding persis: biaya layanan ditambahkan kembali di UI
      // sebagai baris rincian, sehingga total akhir sama dengan harga pembanding.
      if (key === "gocar" && marketCityFromCoords(pickupLat, pickupLng)) {
        return Math.round(applyAskFareBounds(marketFare, distKm));
      }
      return Math.max(0, Math.round(marketFare));
    }
  }
  if (key === "gocar" && marketCityFromCoords(pickupLat, pickupLng)) raw = applyAskFareBounds(raw, distKm);
  const roundingUnit = TRIP_SERVICES.has(key) ? 100 : 500;
  const rounded = Math.round(raw / roundingUnit) * roundingUnit;
  return key === "gocar" && marketCityFromCoords(pickupLat, pickupLng)
    ? Math.round(applyAskFareBounds(rounded, distKm))
    : rounded;
}

// ── Jarak mengikuti jalan (OSRM) ─────────────────────────────────────────────
// Satu implementasi bersama untuk SEMUA layanan, supaya jarak (dan ETA/biaya
// yang mengikutinya) benar-benar mengikuti jalan — bukan garis lurus (haversine).
// Fallback ke haversine hanya bila OSRM gagal/timeout, agar UI tetap jalan.
function haversineKmLocal(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Cache singkat berbasis koordinat (dibulatkan) supaya tidak menghajar OSRM
// untuk pasangan titik yang sama berulang kali (mis. polling status order).
const _roadCache = new Map<string, { km: number; at: number }>();
const ROAD_CACHE_TTL_MS = 60_000;

// Faktor "belok-belokan" jalan. Dipakai saat OSRM gagal supaya jarak yang dipakai untuk
// biaya/ETA/tampilan tidak pernah garis lurus mentah (yang lebih pendek dari jalan).
export const ROAD_DETOUR_FACTOR = 1.4;

// Estimasi jalan sinkron (garis lurus × faktor belok) — untuk fallback & placeholder,
// bukan garis lurus mentah.
export function roadEstimateKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return haversineKmLocal(lat1, lng1, lat2, lng2) * ROAD_DETOUR_FACTOR;
}

export async function roadDistanceKm(
  lat1: number, lng1: number, lat2: number, lng2: number,
): Promise<number> {
  // Koordinat tidak valid → jangan lempar; pakai estimasi jalan (0 jika benar-benar kosong).
  if (![lat1, lng1, lat2, lng2].every(n => typeof n === "number" && Number.isFinite(n))) {
    return roadEstimateKm(lat1 || 0, lng1 || 0, lat2 || 0, lng2 || 0);
  }
  const key = `${lat1.toFixed(4)},${lng1.toFixed(4)};${lat2.toFixed(4)},${lng2.toFixed(4)}`;
  const cached = _roadCache.get(key);
  const now = Date.now();
  if (cached && now - cached.at < ROAD_CACHE_TTL_MS) return cached.km;
  const url = `https://router.project-osrm.org/route/v1/driving/${lng1},${lat1};${lng2},${lat2}?overview=false`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) {
        const data: any = await res.json();
        const meters = data?.routes?.[0]?.distance;
        if (typeof meters === "number" && meters > 0) {
          const km = meters / 1000;
          _roadCache.set(key, { km, at: now });
          return km;
        }
      }
    } catch {
      /* retry lalu estimasi jalan */
    } finally {
      clearTimeout(timer);
    }
  }
  return roadEstimateKm(lat1, lng1, lat2, lng2);
}

export function trafficSpeedKmh(): number {
  const hour = new Date().getHours();
  if      (hour >= 7  && hour < 9)  return 15;
  else if (hour >= 11 && hour < 13) return 20;
  else if (hour >= 16 && hour < 19) return 12;
  else if (hour >= 19 && hour < 21) return 22;
  else                               return 28;
}

export function calcEtaMinutes(km: number): number {
  const speed = trafficSpeedKmh();
  const driveMin = (km / speed) * 60;
  return Math.max(5, Math.round(driveMin + 2));
}

export function calcEtaSecsLive(remainingKm: number, actualKmh?: number | null): number {
  const traffic = trafficSpeedKmh();
  let speed: number;
  if (actualKmh != null && actualKmh >= 2 && actualKmh <= 120) {
    speed = 0.6 * actualKmh + 0.4 * traffic;
  } else {
    speed = traffic;
  }
  const secs = (remainingKm / speed) * 3600;
  return Math.max(30, Math.round(secs));
}
