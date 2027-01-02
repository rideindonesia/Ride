import { Router, type Request, type Response } from "express";
import { collectVerifiedIds } from "../lib/session";

const router = Router();
const RATE_WINDOW_MS = 60_000;
const MAX_ROUTE_REQUESTS_PER_WINDOW = 40;
const routeRateBuckets = new Map<string, { count: number; resetAt: number }>();

function validCoordinate(value: any): value is { lat: number; lng: number } {
  return Boolean(
    value &&
    typeof value.lat === "number" &&
    typeof value.lng === "number" &&
    Number.isFinite(value.lat) &&
    Number.isFinite(value.lng) &&
    value.lat >= -90 && value.lat <= 90 &&
    value.lng >= -180 && value.lng <= 180
  );
}

function allowRouteRequest(req: Request, res: Response): boolean {
  const now = Date.now();
  const identity = [...collectVerifiedIds(req)].sort((a, b) => a - b).join(",");
  const key = identity + ":" + (req.ip || req.socket.remoteAddress || "unknown");
  const bucket = routeRateBuckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    routeRateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else if (bucket.count >= MAX_ROUTE_REQUESTS_PER_WINDOW) {
    res.status(429).json({ error: "Terlalu banyak permintaan rute. Coba kembali sebentar lagi." });
    return false;
  } else {
    bucket.count += 1;
  }

  if (routeRateBuckets.size > 5000) {
    for (const [bucketKey, value] of routeRateBuckets) {
      if (value.resetAt <= now) routeRateBuckets.delete(bucketKey);
    }
  }
  return true;
}

// Browser key is public by design. Restrict it by HTTP referrer and API in Google Cloud.
router.get("/maps/config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const browserKey = process.env.GOOGLE_MAPS_BROWSER_API_KEY || "";
  res.json({
    googleMapsBrowserKey: browserKey || null,
    googleMapsEnabled: Boolean(browserKey),
    googleRoutesEnabled: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY),
  });
});

// The Routes API key stays server-side and is never sent to the browser.
router.post("/maps/route", async (req, res) => {
  if (collectVerifiedIds(req).size === 0) {
    return res.status(401).json({ error: "Silakan login untuk menghitung rute." });
  }
  if (!allowRouteRequest(req, res)) return;

  const serverKey = process.env.GOOGLE_MAPS_SERVER_API_KEY;
  if (!serverKey) {
    return res.status(503).json({ error: "Google Routes API belum dikonfigurasi." });
  }

  const origin = req.body?.origin;
  const destination = req.body?.destination;
  const travelMode = req.body?.travelMode;

  if (!validCoordinate(origin) || !validCoordinate(destination)) {
    return res.status(400).json({ error: "Koordinat titik jemput atau tujuan tidak valid." });
  }
  if (travelMode !== "DRIVE" && travelMode !== "TWO_WHEELER") {
    return res.status(400).json({ error: "Mode perjalanan tidak valid." });
  }

  try {
    const response = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": serverKey,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } },
        destination: { location: { latLng: { latitude: destination.lat, longitude: destination.lng } } },
        travelMode,
        languageCode: "id",
        units: "METRIC",
        computeAlternativeRoutes: false,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error("[google-maps] Routes API request failed:", response.status);
      return res.status(502).json({ error: "Google Maps belum dapat menghitung rute saat ini." });
    }

    const data = await response.json() as {
      routes?: Array<{
        distanceMeters?: number;
        duration?: string;
        polyline?: { encodedPolyline?: string };
      }>;
    };
    const route = data.routes?.[0];
    if (!route || !Number.isFinite(route.distanceMeters) || !route.polyline?.encodedPolyline) {
      return res.status(404).json({ error: "Rute tidak ditemukan untuk titik tersebut." });
    }

    const durationSeconds = Number.parseFloat(String(route.duration ?? "").replace(/s$/, ""));
    return res.json({
      distanceMeters: route.distanceMeters,
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
      encodedPolyline: route.polyline.encodedPolyline,
    });
  } catch (error) {
    console.error("[google-maps] Routes API request error:", error instanceof Error ? error.name : "unknown");
    return res.status(502).json({ error: "Google Maps belum dapat menghitung rute saat ini." });
  }
});

export default router;
