import { useState, useRef, useEffect, useCallback } from "react";
import "../booking-compact.css";
import { calcBiayaPanggilan, calcEtaSecsLive, loadTarif, zoneFromCoords, BIAYA_LAYANAN_TRIP } from "../utils/pricing";
import { useLocation } from "wouter";
import ReviewModal from "@/components/ReviewModal";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { socket, identifySocket, joinOrderRoom, leaveOrderRoom } from "../lib/socket";

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export type TripSvc = "goride" | "gocar" | "gosend" | "goshop";

const SVC_META: Record<TripSvc, {
  emoji: string; title: string; sub: string; step1Title: string;
  needRecipient: boolean; needItemNote: boolean; itemNoteLabel: string; itemNotePlaceholder: string;
  skipDetail: boolean;
}> = {
  goride: { emoji: "🏍️", title: "RIDE Ojek", sub: "Antar penumpang cepat", step1Title: "🏍️ Detail Perjalanan", needRecipient: false, needItemNote: false, itemNoteLabel: "", itemNotePlaceholder: "", skipDetail: true },
  gocar:  { emoji: "🚗", title: "RIDE Mobil", sub: "Antar penumpang nyaman", step1Title: "🚗 Detail Perjalanan", needRecipient: false, needItemNote: false, itemNoteLabel: "", itemNotePlaceholder: "", skipDetail: true },
  gosend: { emoji: "📦", title: "RIDE Kirim", sub: "Kirim barang cepat", step1Title: "📦 Detail Pengiriman", needRecipient: true, needItemNote: true, itemNoteLabel: "Deskripsi Barang", itemNotePlaceholder: "Contoh: Dokumen, makanan, paket kecil...", skipDetail: false },
  goshop: { emoji: "🛍️", title: "RIDE Belanja", sub: "Titip belanja apa saja", step1Title: "🛍️ Detail Belanja", needRecipient: false, needItemNote: true, itemNoteLabel: "Daftar Belanja", itemNotePlaceholder: "Contoh:\n- 2 kg beras\n- 1 botol minyak goreng\n- 1 pak telur", skipDetail: false },
};

const STEPS = [
  { label: "Detail", emoji: "📝" },
  { label: "Rute", emoji: "🗺️" },
  { label: "Mitra", emoji: "🧑‍✈️" },
  { label: "Tracking", emoji: "📡" },
  { label: "Bayar", emoji: "💳" },
];

// Faktor "belok-belokan" jalan: estimasi jalan = garis lurus × faktor, supaya jarak
// yang dipakai/ditampilkan tidak pernah garis lurus mentah (lebih pendek dari jalan).
const ROAD_DETOUR_FACTOR = 1.4;
function haversineDist(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * ROAD_DETOUR_FACTOR;
}

async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=id`,
      { headers: { "Accept-Language": "id" } }
    );
    const data = await res.json();
    const addr = data.address;
    const parts = [addr.road || addr.pedestrian, addr.suburb || addr.neighbourhood, addr.city || addr.town].filter(Boolean);
    return parts.join(", ") || data.display_name?.split(",").slice(0, 3).join(",") || "";
  } catch { return ""; }
}

let rideGoogleMapsLoadPromise: Promise<any> | null = null;

async function loadRideGoogleMaps(apiKey: string): Promise<any> {
  const browserWindow = window as any;
  if (!rideGoogleMapsLoadPromise) {
    rideGoogleMapsLoadPromise = new Promise((resolve, reject) => {
      if (browserWindow.google?.maps?.importLibrary) {
        resolve(browserWindow.google);
        return;
      }
      const callbackName = "__rideGoogleMapsReady";
      const script = document.createElement("script");
      script.id = "ride-google-maps-js";
      script.async = true;
      script.defer = true;
      const timeout = window.setTimeout(() => {
        script.remove();
        rideGoogleMapsLoadPromise = null;
        reject(new Error("Google Maps timed out."));
      }, 15000);
      browserWindow[callbackName] = () => {
        window.clearTimeout(timeout);
        resolve(browserWindow.google);
      };
      script.onerror = () => {
        window.clearTimeout(timeout);
        script.remove();
        rideGoogleMapsLoadPromise = null;
        reject(new Error("Google Maps failed to load."));
      };
      script.src =
        "https://maps.googleapis.com/maps/api/js?key=" +
        encodeURIComponent(apiKey) +
        "&v=weekly&loading=async&auth_referrer_policy=origin&callback=" +
        callbackName;
      document.head.appendChild(script);
    });
  }

  const google = await rideGoogleMapsLoadPromise;
  await Promise.all([
    google.maps.importLibrary("maps"),
    google.maps.importLibrary("places"),
    google.maps.importLibrary("geometry"),
  ]);
  return google;
}

function StepProgress({ step, skipDetail }: { step: number; skipDetail?: boolean }) {
  const visible = skipDetail
    ? STEPS.slice(1).map((s, i) => ({ ...s, num: i + 2 }))
    : STEPS.map((s, i) => ({ ...s, num: i + 1 }));
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {visible.map((s, i) => {
        const isActive = s.num === step;
        const isDone = s.num < step;
        return (
          <div key={s.label} style={{ display: "flex", alignItems: "center", flex: i < visible.length - 1 ? 1 : 0 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <div style={{
                width: 36, height: 36, borderRadius: 18,
                background: isActive ? "#fff" : isDone ? "rgba(255,255,255,0.35)" : "rgba(255,255,255,0.15)",
                border: isActive ? "none" : "2px solid rgba(255,255,255,0.3)",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: isActive ? 18 : 14,
              }}>
                {isDone ? <span style={{ color: "#f5a623", fontSize: 16, fontWeight: 900 }}>✓</span> : <span>{s.emoji}</span>}
              </div>
              <div style={{ color: isActive ? "#fff" : "rgba(255,255,255,0.45)", fontSize: 10, fontWeight: isActive ? 700 : 400, whiteSpace: "nowrap" }}>{s.label}</div>
            </div>
            {i < visible.length - 1 && (
              <div style={{ flex: 1, height: 2, background: isDone ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.2)", margin: "0 4px", marginBottom: 16 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function OrderTrip({ svc }: { svc: TripSvc }) {
  const meta = SVC_META[svc];
  const [, navigate] = useLocation();
  const [step, setStep] = useState(meta.skipDetail ? 2 : 1);
  const [, setPricingVersion] = useState(0);

  // Step 1 — svc-specific detail
  const [description, setDescription] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [itemNote, setItemNote] = useState("");

  // GPS
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);

  // Step 2 — pickup + destination
  const [pickingMode, setPickingMode] = useState<"pickup" | "dest">("pickup");
  const pickingModeRef = useRef<"pickup" | "dest">("pickup");
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [pickupAddress, setPickupAddress] = useState("");
  const [destLat, setDestLat] = useState<number | null>(null);
  const [destLng, setDestLng] = useState<number | null>(null);
  const [destAddress, setDestAddress] = useState("");
  const [detailAlamat, setDetailAlamat] = useState("");
  const [isGeocoding, setIsGeocoding] = useState(false);

  // Step 2 — Google Places for Ride Ojek/Mobil; Nominatim remains the fallback.
  type SearchResult = {
    display_name: string;
    lat: string;
    lon: string;
    googlePlaceId?: string;
    googlePrediction?: any;
  };
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Order lifecycle (step 3)
  type AcceptedMitra = {
    id: number; name: string; lat: number; lng: number; serviceType: string;
    rating: number | null; totalOrders: number; dist: number; callFee: number; etaMin: number;
    photo: string | null;
    vehicleType?: string | null; vehicleBrand?: string | null; vehicleModel?: string | null;
    vehicleColor?: string | null; plateNumber?: string | null; vehiclePhotoPath?: string | null;
  };
  const [orderId, setOrderId] = useState<number | null>(null);
  const [orderNo, setOrderNo] = useState("");
  const [orderStatus, setOrderStatus] = useState<"creating" | "pending" | "accepted" | "done" | "cancelled">("creating");
  const [acceptedMitra, setAcceptedMitra] = useState<AcceptedMitra | null>(null);
  const [orderTotal, setOrderTotal] = useState<number | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [mitraRejectedCount, setMitraRejectedCount] = useState(0);
  const [searchElapsed, setSearchElapsed] = useState(0);
  const orderPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Chat state
  type ChatMsg = { id: number; senderRole: string; message: string; createdAt: string };
  const [chatOpen, setChatOpen] = useState(false);
  const [mitraConfirmed, setMitraConfirmed] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const chatPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const gpsMarkerRef = useRef<L.CircleMarker | null>(null);
  const pickupMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);

  // Google Maps is enabled only for Ride Ojek/Mobil after the API keys are configured.
  const googleMapRef = useRef<any>(null);
  const googleGpsMarkerRef = useRef<any>(null);
  const googlePickupMarkerRef = useRef<any>(null);
  const googleDestMarkerRef = useRef<any>(null);
  const googleRoutePolylineRef = useRef<any>(null);
  const googleMapIdleListenerRef = useRef<any>(null);
  const googleLibrariesRef = useRef<any>(null);
  const googleMapsModeRef = useRef(false);
  const googleRoutesEnabledRef = useRef(false);
  const googleAutocompleteSessionRef = useRef<any>(null);
  const [mapProvider, setMapProvider] = useState<"google" | "osm">("osm");

  // Distance is calculated by Google Routes when configured, otherwise OSRM remains available.
  const [routeDistKm, setRouteDistKm] = useState<number | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeProvider, setRouteProvider] = useState<"google" | "osm" | null>(null);

  // Step 4 tracking
  const [mitraTrackLat, setMitraTrackLat] = useState<number | null>(null);
  const [mitraTrackLng, setMitraTrackLng] = useState<number | null>(null);
  const [trackDist, setTrackDist] = useState<number | null>(null);
  const [trackEta, setTrackEta] = useState<number | null>(null);
  const [trackingPhase, setTrackingPhase] = useState<string>("menuju");
  type PaymentData = { biayaJasa: number; biayaSparepart: number; biayaPanggilan: number; biayaLayanan: number; total: number; paymentMethod: string };
  const [paymentData, setPaymentData] = useState<PaymentData | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherDiscount, setVoucherDiscount] = useState(0);
  const [voucherMsg, setVoucherMsg] = useState("");
  const [paymentMethodUser, setPaymentMethodUser] = useState<"cash" | "transfer" | "qris">("cash");
  const trackMapRef = useRef<HTMLDivElement>(null);
  const trackLeafletRef = useRef<L.Map | null>(null);
  const trackMitraMarkerRef = useRef<L.Marker | null>(null);
  const trackUserMarkerRef = useRef<L.Marker | null>(null);
  const trackingPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Trip distance & estimated fare (from pricing config — no hardcode).
  // Utamakan jarak mengikuti jalan (OSRM); haversine hanya cadangan saat rute belum termuat.
  const haversineKm = (pickupLat != null && pickupLng != null && destLat != null && destLng != null)
    ? haversineDist(pickupLat, pickupLng, destLat, destLng) : null;
  const tripDistKm = routeDistKm ?? haversineKm;
  // Zona tarif kurir motor berdasarkan titik jemput (goride/gosend/goshop; gocar & lainnya abaikan zona).
  const fareZone = zoneFromCoords(pickupLat, pickupLng);
  const estFee = tripDistKm != null ? calcBiayaPanggilan(svc, tripDistKm, fareZone, pickupLat, pickupLng) : null;

  const canNext1 = meta.needRecipient
    ? (recipientName.trim() && recipientPhone.trim() && itemNote.trim())
    : meta.needItemNote
      ? itemNote.trim()
      : true;
  const canNext2 = pickupLat != null && pickupLng != null && destLat != null && destLng != null && pickupAddress && destAddress;

  // Load tarif dinamis dari DB
  useEffect(() => {
    let active = true;
    void loadTarif(BASE).finally(() => {
      if (active) setPricingVersion(version => version + 1);
    });
    return () => { active = false; };
  }, []);

  // Identify socket as pengguna on mount
  useEffect(() => {
    fetch("/api/auth/me?role=pengguna", { credentials: "include" })
      .then(r => r.json())
      .then(me => { if (me.id) identifySocket(me.id, "pengguna"); })
      .catch(() => {});
    return () => { socket.disconnect(); };
  }, []);

  // GPS watch
  useEffect(() => {
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      pos => { setUserLat(pos.coords.latitude); setUserLng(pos.coords.longitude); },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Resume active order from URL param (?resume=orderId)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resumeId = params.get("resume");
    if (!resumeId) return;
    fetch(`/api/pengguna/orders/${resumeId}`, { credentials: "include" })
      .then(r => r.json())
      .then(data => {
        if (data.status !== "accepted" || !data.mitra) return;
        const pLat: number = data.pickupLat ?? 0;
        const pLng: number = data.pickupLng ?? 0;
        const dist = haversineDist(data.mitra.lat, data.mitra.lng, pLat, pLng);
        const etaMin = Math.ceil(calcEtaSecsLive(dist, data.mitra.speedKmh) / 60);
        setOrderId(data.id);
        setOrderNo(data.orderNo);
        setOrderStatus("accepted");
        setPickupLat(pLat);
        setPickupLng(pLng);
        setPickupAddress(data.pickupAddress || "");
        setAcceptedMitra({
          id: data.mitra.id,
          name: data.mitra.name,
          lat: data.mitra.lat,
          lng: data.mitra.lng,
          serviceType: data.mitra.serviceType || "",
          rating: data.mitra.rating ?? null,
          totalOrders: data.mitra.totalOrders ?? 0,
          dist,
          callFee: data.totalAmount ?? 0,
          etaMin,
          photo: data.mitra.profilePhotoPath ?? null,
          vehicleType: data.mitra.vehicleType ?? null,
          vehicleBrand: data.mitra.vehicleBrand ?? null,
          vehicleModel: data.mitra.vehicleModel ?? null,
          vehicleColor: data.mitra.vehicleColor ?? null,
          plateNumber: data.mitra.plateNumber ?? null,
          vehiclePhotoPath: data.mitra.vehiclePhotoPath ?? null,
        });
        setMitraConfirmed(true);
        if (data.trackingPhase === "selesai") {
          if (data.paymentData) setPaymentData(data.paymentData);
          setStep(5);
        } else {
          setStep(4);
        }
      })
      .catch(() => {});
  }, []);

  // Init map on step 2. Google Maps is used only for Ride Ojek/Mobil;
  // all other OrderTrip services retain the existing OpenStreetMap/Leaflet map.
  useEffect(() => {
    if (step !== 2 || !mapRef.current) return;
    if (leafletMapRef.current || googleMapRef.current) return;

    let cancelled = false;
    let geocodeSequence = 0;

    const initializeLeafletMap = () => {
      if (cancelled || !mapRef.current || leafletMapRef.current || googleMapRef.current) return;
      setMapProvider("osm");
      const lat = pickupLat ?? userLat ?? -1.2654;
      const lng = pickupLng ?? userLng ?? 116.8312;
      const map = L.map(mapRef.current, { center: [lat, lng], zoom: 16, zoomControl: false, attributionControl: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);

      if (userLat !== null && userLng !== null) {
        gpsMarkerRef.current = L.circleMarker([userLat, userLng], {
          radius: 8, color: "#3b82f6", fillColor: "#60a5fa", fillOpacity: 1, weight: 3,
        }).addTo(map);
      }

      if (pickupLat == null) {
        setPickupLat(lat);
        setPickupLng(lng);
        setIsGeocoding(true);
        reverseGeocode(lat, lng).then(addr => {
          if (!cancelled) { setPickupAddress(addr); setIsGeocoding(false); }
        });
      }

      map.on("moveend", () => {
        const center = map.getCenter();
        const mode = pickingModeRef.current;
        if (mode === "pickup") { setPickupLat(center.lat); setPickupLng(center.lng); }
        else { setDestLat(center.lat); setDestLng(center.lng); }
        setIsGeocoding(true);
        const sequence = ++geocodeSequence;
        reverseGeocode(center.lat, center.lng).then(addr => {
          if (cancelled || sequence !== geocodeSequence) return;
          if (mode === "pickup") setPickupAddress(addr); else setDestAddress(addr);
          setIsGeocoding(false);
        });
      });

      leafletMapRef.current = map;
    };

    const initialize = async () => {
      // Google maps are intentionally limited to Ride Ojek and Ride Mobil in this phase.
      if (meta.skipDetail) {
        try {
          const configResponse = await fetch(`${BASE}/api/maps/config`, { credentials: "include", cache: "no-store" });
          const config = configResponse.ok ? await configResponse.json() : null;
          const browserKey = config?.googleMapsBrowserKey;
          if (browserKey) {
            const google = await loadRideGoogleMaps(browserKey);
            if (cancelled || !mapRef.current) return;

            const lat = pickupLat ?? userLat ?? -1.2654;
            const lng = pickupLng ?? userLng ?? 116.8312;
            const map = new google.maps.Map(mapRef.current, {
              center: { lat, lng },
              zoom: 16,
              disableDefaultUI: true,
              clickableIcons: false,
              gestureHandling: "greedy",
              keyboardShortcuts: true,
              mapTypeControl: false,
              streetViewControl: false,
              fullscreenControl: false,
            });

            googleMapRef.current = map;
            googleMapsModeRef.current = true;
            setMapProvider("google");
            googleRoutesEnabledRef.current = Boolean(config.googleRoutesEnabled);
            const places = await google.maps.importLibrary("places");
            googleLibrariesRef.current = { places };

            if (userLat !== null && userLng !== null) {
              googleGpsMarkerRef.current = new google.maps.Marker({
                map,
                position: { lat: userLat, lng: userLng },
                clickable: false,
                icon: {
                  path: google.maps.SymbolPath.CIRCLE,
                  scale: 8,
                  fillColor: "#60a5fa",
                  fillOpacity: 1,
                  strokeColor: "#3b82f6",
                  strokeWeight: 3,
                },
              });
            }

            const geocoder = new google.maps.Geocoder();
            googleMapIdleListenerRef.current = map.addListener("idle", () => {
              if (cancelled) return;
              const center = map.getCenter();
              if (!center) return;
              const point = { lat: center.lat(), lng: center.lng() };
              const mode = pickingModeRef.current;
              if (mode === "pickup") { setPickupLat(point.lat); setPickupLng(point.lng); }
              else { setDestLat(point.lat); setDestLng(point.lng); }
              setIsGeocoding(true);
              const sequence = ++geocodeSequence;
              geocoder.geocode({ location: point }, (results: any[], status: string) => {
                if (cancelled || sequence !== geocodeSequence) return;
                const address = status === "OK" && results?.[0]?.formatted_address
                  ? results[0].formatted_address
                  : "";
                if (mode === "pickup") setPickupAddress(address); else setDestAddress(address);
                setIsGeocoding(false);
              });
            });

            return;
          }
        } catch (error) {
          console.warn("[RIDE] Google Maps unavailable; using OpenStreetMap fallback.", error);
          if (googleMapIdleListenerRef.current) {
            googleMapIdleListenerRef.current.remove();
            googleMapIdleListenerRef.current = null;
          }
          [googleGpsMarkerRef, googlePickupMarkerRef, googleDestMarkerRef].forEach(ref => {
            if (ref.current) { ref.current.setMap(null); ref.current = null; }
          });
          if (googleRoutePolylineRef.current) {
            googleRoutePolylineRef.current.setMap(null);
            googleRoutePolylineRef.current = null;
          }
          googleMapRef.current = null;
          googleLibrariesRef.current = null;
          googleMapsModeRef.current = false;
          googleRoutesEnabledRef.current = false;
          setMapProvider("osm");
        }
      }

      initializeLeafletMap();
    };

    void initialize();
    return () => { cancelled = true; };
  }, [step, userLat, userLng]);

  // Update GPS marker as the user's location becomes available or changes.
  useEffect(() => {
    if (googleMapsModeRef.current && googleMapRef.current) {
      if (userLat === null || userLng === null) return;
      if (googleGpsMarkerRef.current) {
        googleGpsMarkerRef.current.setPosition({ lat: userLat, lng: userLng });
      } else {
        const google = (window as any).google;
        googleGpsMarkerRef.current = new google.maps.Marker({
          map: googleMapRef.current,
          position: { lat: userLat, lng: userLng },
          clickable: false,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: "#60a5fa",
            fillOpacity: 1,
            strokeColor: "#3b82f6",
            strokeWeight: 3,
          },
        });
      }
      return;
    }

    if (!leafletMapRef.current || userLat === null || userLng === null) return;
    if (gpsMarkerRef.current) {
      gpsMarkerRef.current.setLatLng([userLat, userLng]);
    } else {
      gpsMarkerRef.current = L.circleMarker([userLat, userLng], {
        radius: 8, color: "#3b82f6", fillColor: "#60a5fa", fillOpacity: 1, weight: 3,
      }).addTo(leafletMapRef.current);
    }
  }, [userLat, userLng, mapProvider]);

  // Render the inactive pickup/destination markers so they do not cover the center pin.
  useEffect(() => {
    if (step !== 2) return;

    if (googleMapsModeRef.current && googleMapRef.current) {
      const google = (window as any).google;
      const map = googleMapRef.current;
      const markerIcon = (color: string) => ({
        path: google.maps.SymbolPath.CIRCLE,
        scale: 9,
        fillColor: color,
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 3,
      });

      if (pickingMode !== "pickup" && pickupLat != null && pickupLng != null) {
        if (googlePickupMarkerRef.current) {
          googlePickupMarkerRef.current.setPosition({ lat: pickupLat, lng: pickupLng });
          googlePickupMarkerRef.current.setMap(map);
        } else {
          googlePickupMarkerRef.current = new google.maps.Marker({
            map, position: { lat: pickupLat, lng: pickupLng }, icon: markerIcon("#1a7a6a"),
            title: "Titik Jemput", clickable: false,
          });
        }
      } else if (googlePickupMarkerRef.current) {
        googlePickupMarkerRef.current.setMap(null);
      }

      if (pickingMode !== "dest" && destLat != null && destLng != null) {
        if (googleDestMarkerRef.current) {
          googleDestMarkerRef.current.setPosition({ lat: destLat, lng: destLng });
          googleDestMarkerRef.current.setMap(map);
        } else {
          googleDestMarkerRef.current = new google.maps.Marker({
            map, position: { lat: destLat, lng: destLng }, icon: markerIcon("#e53e3e"),
            title: "Titik Tujuan", clickable: false,
          });
        }
      } else if (googleDestMarkerRef.current) {
        googleDestMarkerRef.current.setMap(null);
      }
      return;
    }

    const map = leafletMapRef.current;
    if (!map) return;
    const pickupIcon = L.divIcon({ html: '<div style="width:30px;height:30px;background:#1a7a6a;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:14px;">📍</div>', iconSize: [30, 30], iconAnchor: [15, 30], className: "" });
    const destIcon = L.divIcon({ html: '<div style="width:30px;height:30px;background:#e53e3e;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:14px;">🏁</div>', iconSize: [30, 30], iconAnchor: [15, 30], className: "" });

    if (pickingMode !== "pickup" && pickupLat != null && pickupLng != null) {
      if (pickupMarkerRef.current) pickupMarkerRef.current.setLatLng([pickupLat, pickupLng]);
      else pickupMarkerRef.current = L.marker([pickupLat, pickupLng], { icon: pickupIcon }).addTo(map);
    } else if (pickupMarkerRef.current) {
      pickupMarkerRef.current.remove(); pickupMarkerRef.current = null;
    }

    if (pickingMode !== "dest" && destLat != null && destLng != null) {
      if (destMarkerRef.current) destMarkerRef.current.setLatLng([destLat, destLng]);
      else destMarkerRef.current = L.marker([destLat, destLng], { icon: destIcon }).addTo(map);
    } else if (destMarkerRef.current) {
      destMarkerRef.current.remove(); destMarkerRef.current = null;
    }
  }, [step, pickingMode, pickupLat, pickupLng, destLat, destLng, mapProvider]);

  // Prefer Google Routes API when configured, with OSRM kept as a safe fallback.
  useEffect(() => {
    if (step !== 2) return;
    if (pickupLat == null || pickupLng == null || destLat == null || destLng == null) {
      setRouteDistKm(null);
      setRouteProvider(null);
      setRouteLoading(false);
      if (routePolylineRef.current && leafletMapRef.current) {
        routePolylineRef.current.remove();
        routePolylineRef.current = null;
      }
      if (googleRoutePolylineRef.current) {
        googleRoutePolylineRef.current.setMap(null);
        googleRoutePolylineRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setRouteLoading(true);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);

    const drawRoute = (coordinates: Array<[number, number]>) => {
      if (coordinates.length < 2 || cancelled) return;
      if (googleMapsModeRef.current && googleMapRef.current) {
        const google = (window as any).google;
        const path = coordinates.map(([lat, lng]) => ({ lat, lng }));
        if (googleRoutePolylineRef.current) {
          googleRoutePolylineRef.current.setPath(path);
        } else {
          googleRoutePolylineRef.current = new google.maps.Polyline({
            map: googleMapRef.current,
            path,
            strokeColor: "#2563eb",
            strokeOpacity: 0.88,
            strokeWeight: 5,
            clickable: false,
          });
        }
      } else if (leafletMapRef.current) {
        if (routePolylineRef.current) routePolylineRef.current.setLatLngs(coordinates);
        else routePolylineRef.current = L.polyline(coordinates, { color: "#2563eb", weight: 5, opacity: 0.85 }).addTo(leafletMapRef.current);
      }
    };

    const run = async () => {
      try {
        if (googleMapsModeRef.current && googleRoutesEnabledRef.current) {
          try {
            const googleResponse = await fetch(`${BASE}/api/maps/route`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                origin: { lat: pickupLat, lng: pickupLng },
                destination: { lat: destLat, lng: destLng },
                travelMode: svc === "goride" ? "TWO_WHEELER" : "DRIVE",
              }),
              signal: ctrl.signal,
            });
            if (googleResponse.ok) {
              const route = await googleResponse.json();
              if (!cancelled && route?.distanceMeters > 0 && route?.encodedPolyline) {
                setRouteDistKm(route.distanceMeters / 1000);
                setRouteProvider("google");
                const google = (window as any).google;
                const decoded = google.maps.geometry.encoding.decodePath(route.encodedPolyline);
                const path = decoded.map((point: any) => ({ lat: point.lat(), lng: point.lng() }));
                if (googleRoutePolylineRef.current) googleRoutePolylineRef.current.setPath(path);
                else googleRoutePolylineRef.current = new google.maps.Polyline({
                  map: googleMapRef.current,
                  path,
                  strokeColor: "#2563eb",
                  strokeOpacity: 0.88,
                  strokeWeight: 5,
                  clickable: false,
                });
                return;
              }
            }
          } catch {
            // A missing or temporarily unavailable Routes API key falls back to OSRM.
          }
        }

        const url = `https://router.project-osrm.org/route/v1/driving/${pickupLng},${pickupLat};${destLng},${destLat}?overview=full&geometries=geojson`;
        const response = await fetch(url, { signal: ctrl.signal });
        const data = await response.json();
        const route = data?.routes?.[0];
        if (cancelled) return;
        if (route && typeof route.distance === "number" && route.distance > 0) {
          setRouteDistKm(route.distance / 1000);
          setRouteProvider("osm");
          const coordinates: [number, number][] = (route.geometry?.coordinates ?? [])
            .map((point: [number, number]) => [point[1], point[0]]);
          drawRoute(coordinates);
        } else {
          setRouteDistKm(null);
          setRouteProvider(null);
          if (routePolylineRef.current) { routePolylineRef.current.remove(); routePolylineRef.current = null; }
          if (googleRoutePolylineRef.current) { googleRoutePolylineRef.current.setMap(null); googleRoutePolylineRef.current = null; }
        }
      } catch {
        if (!cancelled) {
          setRouteDistKm(null);
          setRouteProvider(null);
          if (routePolylineRef.current) { routePolylineRef.current.remove(); routePolylineRef.current = null; }
          if (googleRoutePolylineRef.current) { googleRoutePolylineRef.current.setMap(null); googleRoutePolylineRef.current = null; }
        }
      } finally {
        clearTimeout(timer);
        if (!cancelled) setRouteLoading(false);
      }
    };

    void run();
    return () => { cancelled = true; clearTimeout(timer); ctrl.abort(); };
  }, [step, pickupLat, pickupLng, destLat, destLng, mapProvider, svc]);

  const switchMode = (mode: "pickup" | "dest") => {
    pickingModeRef.current = mode;
    setPickingMode(mode);
    setSearchQuery("");
    setSearchResults([]);
    googleAutocompleteSessionRef.current = null;

    const lat = mode === "pickup" ? pickupLat : destLat;
    const lng = mode === "pickup" ? pickupLng : destLng;
    if (lat == null || lng == null) return;

    if (googleMapsModeRef.current && googleMapRef.current) {
      googleMapRef.current.panTo({ lat, lng });
      googleMapRef.current.setZoom(16);
    } else if (leafletMapRef.current) {
      leafletMapRef.current.setView([lat, lng], leafletMapRef.current.getZoom(), { animate: true });
    }
  };

  const runAddressSearch = (q: string) => {
    setSearchQuery(q);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (q.trim().length < 3) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);

    searchDebounceRef.current = setTimeout(async () => {
      const places = googleLibrariesRef.current?.places;
      if (googleMapsModeRef.current && places?.AutocompleteSuggestion) {
        try {
          if (!googleAutocompleteSessionRef.current) {
            googleAutocompleteSessionRef.current = new places.AutocompleteSessionToken();
          }
          const request: any = {
            input: q.trim(),
            language: "id",
            region: "id",
            sessionToken: googleAutocompleteSessionRef.current,
          };
          const originLat = pickingModeRef.current === "pickup" ? userLat ?? pickupLat : pickupLat;
          const originLng = pickingModeRef.current === "pickup" ? userLng ?? pickupLng : pickupLng;
          if (originLat != null && originLng != null) request.origin = { lat: originLat, lng: originLng };
          const bounds = googleMapRef.current?.getBounds?.();
          if (bounds) request.locationBias = bounds;

          const result = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
          const predictions = (result.suggestions ?? [])
            .filter((item: any) => item.placePrediction)
            .slice(0, 6)
            .map((item: any) => {
              const prediction = item.placePrediction;
              return {
                display_name: prediction.text?.toString?.() ?? "Lokasi",
                lat: "",
                lon: "",
                googlePlaceId: prediction.placeId,
                googlePrediction: prediction,
              } as SearchResult;
            });
          setSearchResults(predictions);
        } catch {
          setSearchResults([]);
        } finally {
          setIsSearching(false);
        }
        return;
      }

      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&countrycodes=id&limit=6&accept-language=id`,
          { headers: { "Accept-Language": "id" } }
        );
        const data = await response.json();
        setSearchResults(Array.isArray(data) ? data : []);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 450);
  };

  const selectSearchResult = async (result: SearchResult) => {
    let lat = Number.parseFloat(result.lat);
    let lng = Number.parseFloat(result.lon);
    let address = result.display_name;

    if (result.googlePrediction) {
      try {
        const place = result.googlePrediction.toPlace();
        await place.fetchFields({ fields: ["location", "formattedAddress", "displayName"] });
        const location = place.location;
        lat = typeof location?.lat === "function" ? location.lat() : Number(location?.lat);
        lng = typeof location?.lng === "function" ? location.lng() : Number(location?.lng);
        address = place.formattedAddress || place.displayName || result.display_name;
        googleAutocompleteSessionRef.current = null;
      } catch {
        setSearchResults([]);
        setIsSearching(false);
        return;
      }
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (pickingModeRef.current === "pickup") {
      setPickupLat(lat); setPickupLng(lng); setPickupAddress(address);
    } else {
      setDestLat(lat); setDestLng(lng); setDestAddress(address);
    }
    setSearchQuery("");
    setSearchResults([]);
    if (googleMapsModeRef.current && googleMapRef.current) {
      googleMapRef.current.panTo({ lat, lng });
      googleMapRef.current.setZoom(16);
    } else if (leafletMapRef.current) {
      leafletMapRef.current.setView([lat, lng], 16, { animate: true });
    }
  };

  // Clean up either map engine when leaving the route step.
  useEffect(() => {
    return () => {
      if (step === 2) {
        if (googleMapIdleListenerRef.current) {
          googleMapIdleListenerRef.current.remove();
          googleMapIdleListenerRef.current = null;
        }
        [googleGpsMarkerRef, googlePickupMarkerRef, googleDestMarkerRef].forEach(ref => {
          if (ref.current) { ref.current.setMap(null); ref.current = null; }
        });
        if (googleRoutePolylineRef.current) {
          googleRoutePolylineRef.current.setMap(null);
          googleRoutePolylineRef.current = null;
        }
        googleMapRef.current = null;
        googleLibrariesRef.current = null;
        googleMapsModeRef.current = false;
        googleRoutesEnabledRef.current = false;
        googleAutocompleteSessionRef.current = null;
        setMapProvider("osm");

        if (leafletMapRef.current) {
          leafletMapRef.current.remove();
          leafletMapRef.current = null;
          gpsMarkerRef.current = null;
          pickupMarkerRef.current = null;
          destMarkerRef.current = null;
          routePolylineRef.current = null;
        }
      }
    };
  }, [step]);

  function calcDist(lat1: number, lng1: number, lat2: number, lng2: number) {
    return haversineDist(lat1, lng1, lat2, lng2);
  }

  // Step 3 — Phase 1: create order
  useEffect(() => {
    if (step !== 3) return;
    if (orderId) return;

    setOrderStatus("creating");
    setMitraRejectedCount(0);
    setAcceptedMitra(null);
    setCreateError(null);

    const address = pickupAddress || "Lokasi yang dipilih";
    const lat = pickupLat ?? userLat ?? 0;
    const lng = pickupLng ?? userLng ?? 0;

    const formData = new FormData();
    formData.append("serviceType", svc);
    formData.append("pickupAddress", address);
    formData.append("pickupLat", String(lat));
    formData.append("pickupLng", String(lng));
    if (detailAlamat) formData.append("detailAlamat", detailAlamat);
    if (description) formData.append("description", description);
    if (destLat != null) formData.append("destLat", String(destLat));
    if (destLng != null) formData.append("destLng", String(destLng));
    if (destAddress) formData.append("destAddress", destAddress);
    if (meta.needRecipient) {
      formData.append("recipientName", recipientName);
      formData.append("recipientPhone", recipientPhone);
    }
    if (meta.needItemNote) formData.append("itemNote", itemNote);

    fetch("/api/pengguna/orders", { method: "POST", credentials: "include", body: formData })
      .then(r => r.json())
      .then(d => {
        if (!d.orderId) {
          if (d.error === "Belum login") { setCreateError("Sesi berakhir. Silakan masuk ulang."); return; }
          setCreateError(d.error ?? "Gagal membuat pesanan. Coba lagi.");
          return;
        }
        setOrderId(d.orderId);
        setOrderNo(d.orderNo);
        setOrderStatus("pending");
      })
      .catch(() => setCreateError("Koneksi gagal. Coba lagi."));
  }, [step, orderId]);

  // Timer elapsed saat mencari mitra
  useEffect(() => {
    if (orderStatus !== "pending") { setSearchElapsed(0); return; }
    const t = setInterval(() => setSearchElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [orderStatus]);

  // Step 3 — Phase 2: socket + backup polling for order status when pending
  useEffect(() => {
    if (step !== 3 || !orderId || orderStatus !== "pending") return;

    const lat = pickupLat ?? userLat ?? 0;
    const lng = pickupLng ?? userLng ?? 0;

    const applyOrderData = (od: any) => {
      if (od.status === "accepted" && od.mitra) {
        const mitraLat = od.mitra.lat ?? 0;
        const mitraLng = od.mitra.lng ?? 0;
        const dist = calcDist(lat, lng, mitraLat, mitraLng);
        const callFee = od.totalAmount ?? estFee ?? calcBiayaPanggilan(svc, tripDistKm ?? 0, fareZone, pickupLat, pickupLng);
        const etaMin = Math.ceil(calcEtaSecsLive(dist, od.mitra.speedKmh) / 60);
        setAcceptedMitra({
          id: od.mitra.id,
          name: od.mitra.name,
          lat: mitraLat,
          lng: mitraLng,
          serviceType: od.mitra.serviceType,
          rating: od.mitra.rating,
          totalOrders: od.mitra.totalOrders,
          dist,
          callFee,
          etaMin,
          photo: od.mitra.profilePhotoPath ?? null,
          vehicleType: od.mitra.vehicleType ?? null,
          vehicleBrand: od.mitra.vehicleBrand ?? null,
          vehicleModel: od.mitra.vehicleModel ?? null,
          vehicleColor: od.mitra.vehicleColor ?? null,
          plateNumber: od.mitra.plateNumber ?? null,
          vehiclePhotoPath: od.mitra.vehiclePhotoPath ?? null,
        });
        setOrderStatus("accepted");
      } else if (od.status === "cancelled") {
        setOrderStatus("cancelled");
      } else if (od.status === "done") {
        setOrderStatus("done");
        setOrderTotal(od.totalAmount);
      }
    };

    const doPoll = async () => {
      try {
        const res = await fetch(`/api/pengguna/orders/${orderId}`, { credentials: "include" });
        if (!res.ok) return;
        applyOrderData(await res.json());
      } catch { /* ignore */ }
    };

    const onAccepted = (data: any) => {
      if (data.orderId !== orderId) return;
      fetch(`/api/pengguna/orders/${orderId}`, { credentials: "include" })
        .then(r => r.json()).then(applyOrderData).catch(() => {});
    };
    socket.on("order:accepted", onAccepted);

    const onRejected = (data: any) => { if (data.orderId !== orderId) return; setMitraRejectedCount(c => c + 1); };
    socket.on("order:rejected", onRejected);

    doPoll();
    orderPollRef.current = setInterval(doPoll, 30000);
    return () => {
      if (orderPollRef.current) clearInterval(orderPollRef.current);
      socket.off("order:accepted", onAccepted);
      socket.off("order:rejected", onRejected);
    };
  }, [step, orderId, orderStatus]);

  // Real-time chat via socket when order accepted
  useEffect(() => {
    if (orderStatus !== "accepted" || !orderId) return;

    fetch(`/api/chat/${orderId}`, { credentials: "include" })
      .then(r => r.json())
      .then(data => {
        setChatMessages(data.messages ?? []);
        setTimeout(() => {
          const el = chatBottomRef.current?.parentElement;
          if (el) el.scrollTop = el.scrollHeight;
        }, 50);
      }).catch(() => {});

    joinOrderRoom(orderId);

    const onChat = (data: any) => {
      if (data.orderId !== orderId) return;
      setChatMessages(prev => {
        if (prev.some((m: any) => m.id === data.id)) return prev;
        const next = [...prev, data];
        setTimeout(() => {
          const el = chatBottomRef.current?.parentElement;
          if (el) el.scrollTop = el.scrollHeight;
        }, 50);
        return next;
      });
    };
    socket.on("chat:message", onChat);

    const onCancelledByMitra = (data: { orderId: number }) => {
      if (data.orderId !== orderId) return;
      setOrderStatus("cancelled");
    };
    socket.on("order:cancelled", onCancelledByMitra);

    return () => {
      leaveOrderRoom(orderId);
      socket.off("chat:message", onChat);
      socket.off("order:cancelled", onCancelledByMitra);
    };
  }, [orderStatus, orderId]);

  // Step 4: poll mitra location + socket for phase/payment/done
  useEffect(() => {
    if (step !== 4 || !orderId || !pickupLat || !pickupLng) return;
    const poll = async () => {
      try {
        const res = await fetch(`/api/pengguna/orders/${orderId}`, { credentials: "include" });
        const data = await res.json();
        const mLat: number | null = data.mitra?.lat ?? null;
        const mLng: number | null = data.mitra?.lng ?? null;
        if (mLat && mLng) {
          setMitraTrackLat(mLat);
          setMitraTrackLng(mLng);
          const dist = haversineDist(mLat, mLng, pickupLat, pickupLng);
          setTrackDist(dist);
          setTrackEta(Math.ceil(calcEtaSecsLive(dist, data.mitra?.speedKmh) / 60));
        }
        if (data.trackingPhase) setTrackingPhase(data.trackingPhase);
        if (data.paymentData) setPaymentData(data.paymentData);
        if (data.trackingPhase === "selesai") setStep(5);
        if (data.paymentConfirmedAt) setPaymentConfirmed(true);
        if (data.status === "done") { setOrderStatus("done"); setOrderTotal(data.totalAmount); }
      } catch { /* ignore */ }
    };

    const onPhase = (data: any) => {
      if (data.orderId !== orderId) return;
      setTrackingPhase(data.phase);
      if (data.phase === "selesai") setStep(5);
    };
    const onPayment = (data: any) => {
      if (data.orderId !== orderId) return;
      setPaymentData(data.paymentData);
    };
    const onDone = (data: any) => {
      if (data.orderId !== orderId) return;
      setOrderStatus("done");
      if (data.totalAmount) setOrderTotal(data.totalAmount);
    };
    socket.on("order:phase", onPhase);
    socket.on("order:payment", onPayment);
    socket.on("order:done", onDone);

    poll();
    trackingPollRef.current = setInterval(poll, 4000);
    return () => {
      if (trackingPollRef.current) clearInterval(trackingPollRef.current);
      socket.off("order:phase", onPhase);
      socket.off("order:payment", onPayment);
      socket.off("order:done", onDone);
    };
  }, [step, orderId, pickupLat, pickupLng]);

  // Step 5: socket for payment/done + backup poll
  const step5PollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (step !== 5 || !orderId) return;

    const onPayment = (data: any) => {
      if (data.orderId !== orderId) return;
      setPaymentData(data.paymentData);
    };
    const onDone = (data: any) => {
      if (data.orderId !== orderId) return;
      setOrderStatus("done");
      if (data.totalAmount) setOrderTotal(data.totalAmount);
    };
    socket.on("order:payment", onPayment);
    socket.on("order:done", onDone);

    const poll = async () => {
      try {
        const res = await fetch(`/api/pengguna/orders/${orderId}?t=${Date.now()}`, { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (data.paymentData) setPaymentData(data.paymentData);
        if (data.paymentConfirmedAt) setPaymentConfirmed(true);
        if (data.status === "done") { setOrderStatus("done"); setOrderTotal(data.totalAmount); }
      } catch { /* ignore */ }
    };
    poll();
    step5PollRef.current = setInterval(poll, 30000);
    return () => {
      if (step5PollRef.current) clearInterval(step5PollRef.current);
      socket.off("order:payment", onPayment);
      socket.off("order:done", onDone);
    };
  }, [step, orderId]);

  // Step 4: init & update tracking Leaflet map
  useEffect(() => {
    if (step !== 4 || !trackMapRef.current || !pickupLat || !pickupLng) return;
    if (!trackLeafletRef.current) {
      const centerLat = mitraTrackLat ?? pickupLat;
      const centerLng = mitraTrackLng ?? pickupLng;
      const map = L.map(trackMapRef.current, { zoomControl: false, attributionControl: false })
        .setView([centerLat, centerLng], 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);
      const userIcon = L.divIcon({ html: '<div style="width:28px;height:28px;background:#e53e3e;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;font-size:14px;">📍</div>', iconSize: [28, 28], iconAnchor: [14, 28], className: "" });
      trackUserMarkerRef.current = L.marker([pickupLat, pickupLng], { icon: userIcon }).addTo(map).bindPopup("Titik Jemput");
      const mitraIcon = L.divIcon({ html: `<div style="width:34px;height:34px;background:#1a3a5c;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;font-size:16px;">${meta.emoji}</div>`, iconSize: [34, 34], iconAnchor: [17, 17], className: "" });
      if (mitraTrackLat && mitraTrackLng) {
        trackMitraMarkerRef.current = L.marker([mitraTrackLat, mitraTrackLng], { icon: mitraIcon }).addTo(map).bindPopup("Mitra");
        const bounds = L.latLngBounds([[pickupLat, pickupLng], [mitraTrackLat, mitraTrackLng]]);
        map.fitBounds(bounds, { padding: [40, 40] });
      }
      trackLeafletRef.current = map;
    } else if (mitraTrackLat && mitraTrackLng && trackMitraMarkerRef.current) {
      trackMitraMarkerRef.current.setLatLng([mitraTrackLat, mitraTrackLng]);
      const bounds = L.latLngBounds([[pickupLat, pickupLng], [mitraTrackLat, mitraTrackLng]]);
      trackLeafletRef.current.fitBounds(bounds, { padding: [40, 40] });
    } else if (mitraTrackLat && mitraTrackLng && trackLeafletRef.current) {
      const mitraIcon = L.divIcon({ html: `<div style="width:34px;height:34px;background:#1a3a5c;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;font-size:16px;">${meta.emoji}</div>`, iconSize: [34, 34], iconAnchor: [17, 17], className: "" });
      trackMitraMarkerRef.current = L.marker([mitraTrackLat, mitraTrackLng], { icon: mitraIcon }).addTo(trackLeafletRef.current).bindPopup("Mitra");
      const bounds = L.latLngBounds([[pickupLat, pickupLng], [mitraTrackLat, mitraTrackLng]]);
      trackLeafletRef.current.fitBounds(bounds, { padding: [40, 40] });
    }
  }, [step, mitraTrackLat, mitraTrackLng, pickupLat, pickupLng]);

  // Cleanup tracking map on step change
  useEffect(() => {
    if (step !== 4 && trackLeafletRef.current) {
      trackLeafletRef.current.remove();
      trackLeafletRef.current = null;
      trackMitraMarkerRef.current = null;
      trackUserMarkerRef.current = null;
    }
    if (step !== 4 && trackingPollRef.current) {
      clearInterval(trackingPollRef.current);
      trackingPollRef.current = null;
    }
  }, [step]);

  const sendChatMessage = async () => {
    if (!chatInput.trim() || !orderId || chatSending) return;
    const msg = chatInput.trim();
    setChatInput("");
    setChatSending(true);
    try {
      const r = await fetch(`/api/pengguna/chat/${orderId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ message: msg }),
      });
      if (r.status === 401) { alert("Sesi Anda telah habis. Silakan login ulang."); window.location.href = "/"; return; }
    } catch { /* ignore */ } finally {
      setChatSending(false);
    }
  };

  const snapToGps = useCallback(() => {
    if (userLat === null || userLng === null) return;
    if (googleMapsModeRef.current && googleMapRef.current) {
      googleMapRef.current.panTo({ lat: userLat, lng: userLng });
      googleMapRef.current.setZoom(16);
      return;
    }
    if (leafletMapRef.current) {
      leafletMapRef.current.setView([userLat, userLng], 16, { animate: true });
    }
  }, [userLat, userLng]);

  const goToStep2 = () => setStep(2);

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f0f4f8", overflow: "hidden" }}>

      {/* Header */}
      <div style={{ background: "linear-gradient(160deg, #0d2137 0%, #1a3a5c 60%, #1a7a6a 100%)", padding: "max(14px, env(safe-area-inset-top)) 16px 12px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 13 }}>
          {step !== 3 && (
            <button
              onClick={() => {
                if (step === 1) { navigate("/dashboard/pengguna"); return; }
                if (step === 2) { if (meta.skipDetail) { navigate("/dashboard/pengguna"); } else { setStep(1); } return; }
                navigate("/dashboard/pengguna");
              }}
              style={{ width: 46, height: 46, borderRadius: 15, background: "rgba(255,255,255,0.18)", border: "1.5px solid rgba(255,255,255,0.25)", color: "#fff", fontSize: 28, fontWeight: 700, fontFamily: "monospace", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", backdropFilter: "blur(4px)", flexShrink: 0 }}
            >←</button>
          )}
          <div>
            <div style={{ color: "#fff", fontSize: 19, fontWeight: 900 }}>{meta.emoji} {meta.title}</div>
            <div style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, marginTop: 2 }}>{meta.sub}</div>
          </div>
        </div>
        <StepProgress step={step} skipDetail={meta.skipDetail} />
      </div>

      {/* ── STEP 1 ── */}
      {step === 1 && (
        <>
          <div className="ride-compact-scroll" style={{ flex: 1, overflowY: "auto", padding: "0 6px 100px" }}>
            <div className="ride-compact-card" style={{ background: "#fff", borderRadius: 24, padding: "20px 16px", boxShadow: "0 12px 28px #102b4610", margin: "0 8px 14px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#1a2a3a", marginBottom: 20 }}>{meta.step1Title}</div>

              {meta.needRecipient && (
                <>
                  <div style={{ marginBottom: 20 }}>
                    <label style={{ fontSize: 13, fontWeight: 600, color: "#4a5568", display: "block", marginBottom: 8 }}>Nama Penerima</label>
                    <input type="text" value={recipientName} onChange={e => setRecipientName(e.target.value)} placeholder="Contoh: Budi Santoso" style={{ width: "100%", padding: "14px 16px", borderRadius: 14, border: "1.5px solid #e0e8f0", fontSize: 15, color: "#1a2a3a", background: "#f8fafc", outline: "none" }} />
                  </div>
                  <div style={{ marginBottom: 20 }}>
                    <label style={{ fontSize: 13, fontWeight: 600, color: "#4a5568", display: "block", marginBottom: 8 }}>No. HP Penerima</label>
                    <input type="tel" value={recipientPhone} onChange={e => setRecipientPhone(e.target.value)} placeholder="Contoh: 08123456789" style={{ width: "100%", padding: "14px 16px", borderRadius: 14, border: "1.5px solid #e0e8f0", fontSize: 15, color: "#1a2a3a", background: "#f8fafc", outline: "none" }} />
                  </div>
                </>
              )}

              {meta.needItemNote && (
                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 13, fontWeight: 600, color: "#4a5568", display: "block", marginBottom: 8 }}>{meta.itemNoteLabel}</label>
                  <textarea value={itemNote} onChange={e => setItemNote(e.target.value)} placeholder={meta.itemNotePlaceholder} rows={5} style={{ width: "100%", padding: "14px 16px", borderRadius: 14, border: "1.5px solid #e0e8f0", fontSize: 15, color: "#1a2a3a", background: "#f8fafc", outline: "none", resize: "none", lineHeight: 1.5 }} />
                </div>
              )}

              <div style={{ marginBottom: 8 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: "#4a5568", display: "block", marginBottom: 8 }}>Catatan <span style={{ color: "#9aa5b4", fontWeight: 400 }}>(opsional)</span></label>
                <textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Catatan tambahan untuk mitra..." rows={3} style={{ width: "100%", padding: "14px 16px", borderRadius: 14, border: "1.5px solid #e0e8f0", fontSize: 15, color: "#1a2a3a", background: "#f8fafc", outline: "none", resize: "none", lineHeight: 1.5 }} />
              </div>
            </div>
          </div>

          <div className="ride-compact-footer" style={{ position: "fixed", bottom: 0, left: 0, right: 0, padding: "16px 14px", background: "linear-gradient(to top, #f0f4f8 80%, transparent)", zIndex: 100 }}>
            <button disabled={!canNext1} onClick={goToStep2} style={{ width: "100%", padding: "17px", borderRadius: 16, border: "none", background: canNext1 ? "linear-gradient(135deg, #1a3a5c 0%, #1a7a6a 100%)" : "#c0d0dc", color: "#fff", fontWeight: 700, fontSize: 16, cursor: canNext1 ? "pointer" : "not-allowed" }}>
              Lanjut →
            </button>
          </div>
        </>
      )}

      {/* ── STEP 2 ── */}
      {step === 2 && (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: meta.skipDetail ? "0 6px 158px" : "0 6px 100px" }}>
            <div style={{ background: "#fff", borderRadius: 24, padding: "20px 14px", boxShadow: "0 12px 28px #102b4610", margin: "0 8px 14px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#1a2a3a", marginBottom: 16 }}>🗺️ Pilih Rute</div>

              {/* Mode toggle */}
              <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <button onClick={() => switchMode("pickup")} style={{ flex: 1, padding: "10px", borderRadius: 12, border: pickingMode === "pickup" ? "2px solid #1a7a6a" : "1.5px solid #e0e8f0", background: pickingMode === "pickup" ? "rgba(26,122,106,0.08)" : "#f8fafc", color: pickingMode === "pickup" ? "#1a7a6a" : "#7a8a9a", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>📍 Titik Jemput</button>
                <button onClick={() => switchMode("dest")} style={{ flex: 1, padding: "10px", borderRadius: 12, border: pickingMode === "dest" ? "2px solid #e53e3e" : "1.5px solid #e0e8f0", background: pickingMode === "dest" ? "rgba(229,62,62,0.08)" : "#f8fafc", color: pickingMode === "dest" ? "#e53e3e" : "#7a8a9a", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>🏁 Titik Tujuan</button>
              </div>

              {/* Search box — ketik alamat tujuan/jemput */}
              <div style={{ position: "relative", marginBottom: 12 }}>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", fontSize: 15, pointerEvents: "none" }}>🔎</span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => runAddressSearch(e.target.value)}
                    placeholder={pickingMode === "pickup" ? "Cari lokasi jemput..." : "Cari lokasi tujuan..."}
                    style={{ width: "100%", padding: "13px 40px 13px 40px", borderRadius: 14, border: "1.5px solid #e0e8f0", fontSize: 14, color: "#1a2a3a", background: "#f8fafc", outline: "none" }}
                  />
                  {searchQuery && (
                    <button onClick={() => { setSearchQuery(""); setSearchResults([]); }} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", width: 24, height: 24, borderRadius: 12, border: "none", background: "#e0e8f0", color: "#5a6a7a", fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>✕</button>
                  )}
                </div>
                {(isSearching || searchResults.length > 0) && (
                  <div style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, background: "#fff", borderRadius: 14, boxShadow: "0 6px 24px rgba(0,0,0,0.14)", border: "1px solid #e8eef4", zIndex: 1500, overflow: "hidden", maxHeight: 260, overflowY: "auto" }}>
                    {isSearching && <div style={{ padding: "14px 16px", fontSize: 13, color: "#7a8a9a" }}>Mencari...</div>}
                    {!isSearching && searchResults.map((r, idx) => (
                      <div
                        key={r.googlePlaceId ?? `${r.lat}-${r.lon}-${idx}`}
                        onClick={() => { void selectSearchResult(r); }}
                        style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "11px 14px", cursor: "pointer", borderBottom: idx < searchResults.length - 1 ? "1px solid #f0f4f8" : "none" }}
                      >
                        <span style={{ fontSize: 14, flexShrink: 0, marginTop: 1 }}>📍</span>
                        <div style={{ fontSize: 13, color: "#1a2a3a", lineHeight: 1.4 }}>{r.display_name}</div>
                      </div>
                    ))}
                    {mapProvider === "google" && searchResults.length > 0 && (
                      <div style={{ display: "flex", justifyContent: "flex-end", padding: "5px 10px 7px", background: "#fff" }}>
                        <img src="https://maps.gstatic.com/mapfiles/api-3/images/powered-by-google-on-white3.png" alt="Powered by Google" style={{ width: 105, height: 16, objectFit: "contain" }} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Map with center pin */}
              <div className={meta.skipDetail ? "ride-trip-map-compact" : undefined} style={{ position: "relative", borderRadius: 16, overflow: "hidden", marginBottom: 16, height: 260 }}>
                <div ref={mapRef} style={{ width: "100%", height: "100%" }} />

                {/* Fixed center pin */}
                <div style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -100%)", pointerEvents: "none", zIndex: 1000, display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ background: "#fff", borderRadius: 8, padding: "4px 10px", marginBottom: 4, boxShadow: "0 2px 8px rgba(0,0,0,0.18)" }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#1a2a3a", whiteSpace: "nowrap" }}>
                      {isGeocoding ? "Memuat..." : pickingMode === "pickup" ? "Titik Jemput" : "Titik Tujuan"}
                    </div>
                    {!isGeocoding && <div style={{ fontSize: 10, color: "#7a8a9a", whiteSpace: "nowrap" }}>Geser untuk sesuaikan</div>}
                  </div>
                  <span style={{ fontSize: 32, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))" }}>{pickingMode === "pickup" ? "📍" : "🏁"}</span>
                </div>

                {/* GPS button bottom-right */}
                <button onClick={snapToGps} style={{ position: "absolute", bottom: 12, right: 12, zIndex: 1000, width: 42, height: 42, borderRadius: 12, background: "#fff", border: "none", boxShadow: "0 2px 8px rgba(0,0,0,0.18)", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1 }}>
                  <span style={{ fontSize: 16 }}>🎯</span>
                  <span style={{ fontSize: 8, fontWeight: 800, color: "#1a3a5c", letterSpacing: 0.5 }}>GPS</span>
                </button>
              </div>

              {/* Pickup address */}
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "10px 14px", background: "rgba(26,122,106,0.07)", borderRadius: 12, marginBottom: 10, border: "1px solid rgba(26,122,106,0.2)" }}>
                <span style={{ fontSize: 14, flexShrink: 0, marginTop: 1 }}>📍</span>
                <div>
                  <div style={{ fontSize: 10, color: "#1a7a6a", fontWeight: 700 }}>TITIK JEMPUT</div>
                  <div style={{ fontSize: 13, color: "#1a3a5c", lineHeight: 1.4 }}>{pickupAddress || "Belum dipilih"}</div>
                </div>
              </div>

              {/* Destination address */}
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "10px 14px", background: "rgba(229,62,62,0.06)", borderRadius: 12, marginBottom: 16, border: "1px solid rgba(229,62,62,0.2)" }}>
                <span style={{ fontSize: 14, flexShrink: 0, marginTop: 1 }}>🏁</span>
                <div>
                  <div style={{ fontSize: 10, color: "#e53e3e", fontWeight: 700 }}>TITIK TUJUAN</div>
                  <div style={{ fontSize: 13, color: "#1a3a5c", lineHeight: 1.4 }}>{destAddress || "Belum dipilih — tap tombol Titik Tujuan"}</div>
                </div>
              </div>

              {/* Estimasi biaya */}
              {!meta.skipDetail && tripDistKm != null && estFee != null && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", background: "#f0faf7", borderRadius: 14, marginBottom: 16, border: "1.5px solid #b6e6d7" }}>
                  <div>
                    <div style={{ fontSize: 11, color: "#4a9a7a", fontWeight: 600 }}>Estimasi Ongkos · {tripDistKm.toFixed(1)} km {routeLoading ? "· menghitung rute..." : routeDistKm != null ? (routeProvider === "google" ? "· via Google Maps" : "· via jalan") : ""}</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "#1a7a6a" }}>Rp {estFee.toLocaleString("id-ID")}</div>
                    <div style={{ fontSize: 11, color: "#4a5568", marginTop: 4 }}>Biaya Layanan: Rp {BIAYA_LAYANAN_TRIP.toLocaleString("id-ID")}</div>
                    <div style={{ fontSize: 18, fontWeight: 900, color: "#1a7a6a", marginTop: 2 }}>Estimasi total: Rp {(estFee + BIAYA_LAYANAN_TRIP).toLocaleString("id-ID")}</div>
                  </div>
                  <span style={{ fontSize: 24 }}>{meta.emoji}</span>
                </div>
              )}

              {svc === "goride" && routeProvider === "google" && (
                <div style={{ fontSize: 10, lineHeight: 1.35, color: "#64748b", margin: "-7px 2px 10px" }}>
                  Catatan: rute motor merupakan fitur beta dan dapat memiliki keterbatasan pada akses jalan tertentu.
                </div>
              )}

              {/* Detail alamat langsung terlihat; satu kolom tanpa catatan terpisah */}
              <div style={{ marginTop: 2 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: "#4a5568", display: "block", marginBottom: 8 }}>
                  📍 Detail Alamat <span style={{ color: "#9aa5b4", fontWeight: 400 }}>(opsional)</span>
                </label>
                <textarea
                  value={detailAlamat}
                  onChange={e => setDetailAlamat(e.target.value)}
                  placeholder="Contoh: Depan Indomaret, dekat lampu merah..."
                  rows={2}
                  style={{ width: "100%", padding: "12px 14px", borderRadius: 14, border: "1.5px solid #e0e8f0", fontSize: 15, color: "#1a2a3a", background: "#f8fafc", outline: "none", resize: "none", lineHeight: 1.5 }}
                />
              </div>
            </div>
          </div>

          <div
            style={{
              position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 100,
              padding: meta.skipDetail ? "8px 14px calc(8px + env(safe-area-inset-bottom))" : "16px 14px",
              background: meta.skipDetail ? "#fff" : "linear-gradient(to top, #f0f4f8 80%, transparent)",
              borderTop: meta.skipDetail ? "1px solid #e6edf2" : "none",
              boxShadow: meta.skipDetail ? "0 -5px 16px rgba(16,43,70,0.08)" : "none",
            }}
          >
            {meta.skipDetail && (
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
                padding: "8px 12px", marginBottom: 8, borderRadius: 12,
                background: "#f0faf7", border: "1px solid #b6e6d7",
              }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 11, color: "#4a9a7a", fontWeight: 600, lineHeight: 1.3 }}>
                    Estimasi Ongkos{tripDistKm != null ? ` · ${tripDistKm.toFixed(1)} km` : ""}
                    {routeLoading ? " · menghitung rute..." : routeDistKm != null ? " · via jalan" : ""}
                  </div>
                  {tripDistKm != null && estFee != null ? (
                    <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: 8, rowGap: 1 }}>
                      <strong style={{ fontSize: 18, lineHeight: 1.25, color: "#1a7a6a" }}>
                        Rp {(estFee + BIAYA_LAYANAN_TRIP).toLocaleString("id-ID")}
                      </strong>
                      <span style={{ fontSize: 10, lineHeight: 1.35, color: "#4a5568" }}>
                        Ongkos Rp {estFee.toLocaleString("id-ID")} + layanan Rp {BIAYA_LAYANAN_TRIP.toLocaleString("id-ID")}
                      </span>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: "#1a7a6a", lineHeight: 1.35 }}>
                      Pilih titik jemput dan tujuan untuk melihat estimasi.
                    </div>
                  )}
                </div>
                <span aria-hidden="true" style={{ fontSize: 21, flexShrink: 0 }}>{meta.emoji}</span>
              </div>
            )}
            <div style={{ display: "flex", gap: 12 }}>
              <button onClick={() => { if (meta.skipDetail) { navigate("/dashboard/pengguna"); } else { setStep(1); } }} style={{ flex: 1, padding: "17px", borderRadius: 16, border: "1.5px solid #1a3a5c", background: "#fff", color: "#1a3a5c", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>← Kembali</button>
              <button
                disabled={!canNext2}
                onClick={() => {
                  if (leafletMapRef.current) {
                    leafletMapRef.current.remove();
                    leafletMapRef.current = null;
                    gpsMarkerRef.current = null;
                    pickupMarkerRef.current = null;
                    destMarkerRef.current = null;
                    routePolylineRef.current = null;
                  }
                  setStep(3);
                }}
                style={{ flex: 2, padding: "17px", borderRadius: 16, border: "none", background: canNext2 ? "linear-gradient(135deg, #1a3a5c 0%, #1a7a6a 100%)" : "#c0d0dc", color: "#fff", fontWeight: 700, fontSize: 16, cursor: canNext2 ? "pointer" : "not-allowed" }}
              >Lanjut →</button>
            </div>
          </div>
        </>
      )}

      {/* ── STEP 3 ── */}
      {step === 3 && (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: "0 6px 100px" }}>
            <div style={{ background: "#fff", borderRadius: "24px 24px 0 0", padding: "22px 16px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#1a2a3a", marginBottom: 24 }}>{meta.emoji} Cari Mitra</div>

              {(orderStatus === "creating" || createError) && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: "32px 0 24px" }}>
                  {createError ? (
                    <>
                      <span style={{ fontSize: 48 }}>⚠️</span>
                      <div style={{ fontSize: 14, color: "#ea580c", fontWeight: 600, textAlign: "center" }}>{createError}</div>
                      {createError?.includes("masuk ulang") ? (
                        <button onClick={() => navigate("/")} style={{ padding: "12px 32px", borderRadius: 14, border: "none", background: "linear-gradient(135deg,#1a3a5c,#2a5298)", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Masuk Ulang</button>
                      ) : (
                        <button onClick={() => navigate("/dashboard/pengguna")} style={{ padding: "12px 32px", borderRadius: 14, border: "1.5px solid #e0e8f0", background: "#f8fafc", color: "#ea580c", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>← Kembali</button>
                      )}
                    </>
                  ) : (
                    <>
                      <div style={{ position: "relative", width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div className="search-pulse" />
                        <div className="search-spinner" />
                      </div>
                      <div style={{ fontSize: 14, color: "#7a8a9a" }}>Membuat pesanan...</div>
                    </>
                  )}
                </div>
              )}

              {orderStatus === "pending" && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, padding: "24px 0 16px" }}>
                  <div style={{ position: "relative", width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div className="search-pulse" />
                    <div className="search-spinner" />
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b", background: "#f1f5f9", borderRadius: 20, padding: "4px 16px", fontWeight: 700, fontVariantNumeric: "tabular-nums", letterSpacing: 0.5 }}>⏱ {String(Math.floor(searchElapsed / 60)).padStart(2, "0")}:{String(searchElapsed % 60).padStart(2, "0")}</div>
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: "#1a2a3a", marginBottom: 6 }}>Mencari Mitra Terdekat...</div>
                    <div style={{ fontSize: 13, color: "#7a8a9a", lineHeight: 1.5 }}>Menghubungi mitra di sekitar lokasi Anda. Harap tunggu.</div>
                  </div>
                  {orderNo && <div style={{ fontSize: 12, color: "#9aa5b4", fontWeight: 600 }}>No. Pesanan: {orderNo}</div>}
                  <button
                    onClick={async () => {
                      if (orderId) await fetch(`/api/pengguna/orders/${orderId}`, { method: "DELETE", credentials: "include" });
                      if (orderPollRef.current) clearInterval(orderPollRef.current);
                      navigate("/dashboard/pengguna");
                    }}
                    style={{ marginTop: 8, padding: "12px 32px", borderRadius: 14, border: "1.5px solid #e0e8f0", background: "#f8fafc", color: "#ea580c", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
                  >✕ Batalkan</button>
                </div>
              )}

              {orderStatus === "accepted" && acceptedMitra && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", background: "#e8f8f2", borderRadius: 14, border: "1.5px solid #b2e8d4" }}>
                    <span style={{ fontSize: 22 }}>✅</span>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "#1a7a6a" }}>Mitra Ditemukan!</div>
                  </div>

                  <div style={{ border: "1.5px solid #e0e8f0", borderRadius: 18, padding: "18px 16px", background: "#fff" }}>
                    <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 14 }}>
                      <div style={{ width: 56, height: 56, borderRadius: 14, background: "#e8f4f0", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, flexShrink: 0, overflow: "hidden" }}>
                        {acceptedMitra.photo ? <img src={acceptedMitra.photo} alt="foto mitra" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : meta.emoji}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "#1a2a3a", marginBottom: 3 }}>{acceptedMitra.name}</div>
                        <div style={{ fontSize: 13, color: "#f5a623", fontWeight: 700, marginBottom: 3 }}>
                          ⭐ {acceptedMitra.rating ?? "–"}{acceptedMitra.totalOrders > 0 ? ` · ${acceptedMitra.totalOrders} order` : ""}
                        </div>
                        <div style={{ fontSize: 12, color: "#4a5568" }}>
                          {acceptedMitra.dist < 1 ? `${Math.round(acceptedMitra.dist * 1000)} m` : `${acceptedMitra.dist.toFixed(1)} km`} · Est. {acceptedMitra.etaMin} menit
                        </div>
                      </div>
                    </div>

                    {(acceptedMitra.vehiclePhotoPath || acceptedMitra.vehicleBrand || acceptedMitra.vehicleModel || acceptedMitra.plateNumber) && (
                      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px", marginBottom: 14, background: "#f5f8fb", borderRadius: 12, border: "1px solid #e0e8f0" }}>
                        {acceptedMitra.vehiclePhotoPath && <img src={acceptedMitra.vehiclePhotoPath} alt="Foto kendaraan mitra" style={{ width: 88, height: 68, objectFit: "cover", borderRadius: 10, background: "#e8eef4", flexShrink: 0 }} />}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 11, color: "#7a8a9a", fontWeight: 700, marginBottom: 4 }}>KENDARAAN MITRA</div>
                          <div style={{ fontSize: 14, color: "#1a2a3a", fontWeight: 800 }}>{[acceptedMitra.vehicleBrand, acceptedMitra.vehicleModel].filter(Boolean).join(" ") || acceptedMitra.vehicleType || "Kendaraan"}</div>
                          {acceptedMitra.vehicleColor && <div style={{ fontSize: 12, color: "#4a5568", marginTop: 2 }}>Warna: {acceptedMitra.vehicleColor}</div>}
                          {acceptedMitra.plateNumber && <div style={{ fontSize: 13, color: "#1a3a5c", fontWeight: 800, marginTop: 3 }}>No. Polisi: {acceptedMitra.plateNumber}</div>}
                        </div>
                      </div>
                    )}

                    <div style={{ display: "flex", marginBottom: 14, borderTop: "1px solid #f0f4f8", paddingTop: 14 }}>
                      <div style={{ flex: 1, paddingRight: 14 }}>
                        <div style={{ fontSize: 11, color: "#9aa5b4", marginBottom: 4 }}>Estimasi Ongkos</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a" }}>Rp {acceptedMitra.callFee.toLocaleString("id-ID")}</div>
                        <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>Biaya layanan: Rp {BIAYA_LAYANAN_TRIP.toLocaleString("id-ID")}</div>
                        <div style={{ fontSize: 13, fontWeight: 900, color: "#1a7a6a", marginTop: 2 }}>Total: Rp {(acceptedMitra.callFee + BIAYA_LAYANAN_TRIP).toLocaleString("id-ID")}</div>
                      </div>
                      <div style={{ width: 1, background: "#e0e8f0", margin: "0 14px 0 0" }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 11, color: "#9aa5b4", marginBottom: 4 }}>Est. Tiba</div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: "#1a2a3a" }}>± {acceptedMitra.etaMin} menit</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 14px", background: "rgba(245,166,35,0.08)", borderRadius: 12, border: "1px solid rgba(245,166,35,0.2)" }}>
                      <span style={{ fontSize: 15 }}>💡</span>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 700, color: "#b45309" }}>Konfirmasi detail dengan mitra</div>
                        <div style={{ fontSize: 11, color: "#92400e", marginTop: 1 }}>Chat dengan mitra sebelum memanggil</div>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => setChatOpen(o => !o)}
                    style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", padding: "15px", borderRadius: 14, border: "none", background: chatOpen ? "#1a3a5c" : "linear-gradient(135deg, #1a3a5c 0%, #1a7a6a 100%)", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}
                  >
                    <span style={{ fontSize: 17 }}>💬</span>
                    Chat dengan Mitra {chatOpen ? "∧" : "∨"}
                  </button>

                  {chatOpen && (
                    <div style={{ border: "1.5px solid #e0e8f0", borderRadius: 16, overflow: "hidden" }}>
                      <div style={{ padding: "10px 14px", background: "#f8fafc", borderBottom: "1px solid #f0f4f8" }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: "#4a5568" }}>💬 Chat dengan {acceptedMitra.name}</div>
                      </div>
                      <div style={{ minHeight: 160, maxHeight: 220, overflowY: "auto", padding: "12px", display: "flex", flexDirection: "column", gap: 8, background: "#fff" }}>
                        {chatMessages.length === 0 ? (
                          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "20px 0" }}>
                            <span style={{ fontSize: 32, opacity: 0.3 }}>💬</span>
                            <div style={{ fontSize: 12, color: "#b0bec5", textAlign: "center" }}>Mulai diskusi dengan mitra</div>
                          </div>
                        ) : (
                          chatMessages.map(m => {
                            const isMine = m.senderRole === "pengguna";
                            return (
                              <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: isMine ? "flex-end" : "flex-start", gap: 2 }}>
                                <span style={{ fontSize: 10, fontWeight: 600, color: "#7a8a9a" }}>{isMine ? "Anda" : acceptedMitra?.name ?? "Mitra"}</span>
                                <div style={{ maxWidth: "78%", padding: "9px 13px", borderRadius: isMine ? "12px 4px 12px 12px" : "4px 12px 12px 12px", background: isMine ? "#1a7a6a" : "#eef1f5", color: isMine ? "#fff" : "#1a2a3a", fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-wrap", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                                  {m.message}
                                </div>
                                <span style={{ fontSize: 10, color: "#b0bec5" }}>{new Date(m.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>
                              </div>
                            );
                          })
                        )}
                        <div ref={chatBottomRef} />
                      </div>
                      <div style={{ display: "flex", gap: 8, padding: "10px 12px", background: "#f8fafc", borderTop: "1px solid #f0f4f8" }}>
                        <input type="text" value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === "Enter" && sendChatMessage()} placeholder="Ketik pesan..." style={{ flex: 1, padding: "10px 14px", borderRadius: 12, border: "1.5px solid #e0e8f0", fontSize: 13, outline: "none", background: "#fff" }} />
                        <button onClick={sendChatMessage} disabled={!chatInput.trim() || chatSending} style={{ width: 40, height: 40, borderRadius: 12, border: "none", background: chatInput.trim() ? "linear-gradient(135deg, #1a3a5c, #1a7a6a)" : "#e0e8f0", color: "#fff", fontSize: 16, cursor: chatInput.trim() ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>➤</button>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={async () => {
                      if (orderId) await fetch(`/api/pengguna/orders/${orderId}/confirm`, { method: "PATCH", credentials: "include" }).catch(() => {});
                      setMitraConfirmed(true);
                      setChatOpen(false);
                      setStep(4);
                    }}
                    disabled={mitraConfirmed}
                    style={{ width: "100%", padding: "16px", borderRadius: 14, border: "none", background: mitraConfirmed ? "#a5d6a7" : "linear-gradient(135deg, #2e7d32, #43a047)", color: "#fff", fontWeight: 700, fontSize: 15, cursor: mitraConfirmed ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
                  >
                    {mitraConfirmed ? "✅ Mitra Dikonfirmasi" : "✅ Setuju & Panggil Mitra"}
                  </button>

                  {!mitraConfirmed && (
                    <button
                      onClick={async () => {
                        if (orderId) await fetch(`/api/pengguna/orders/${orderId}`, { method: "DELETE", credentials: "include" }).catch(() => {});
                        if (orderPollRef.current) clearInterval(orderPollRef.current);
                        if (chatPollRef.current) clearInterval(chatPollRef.current);
                        setOrderId(null); setOrderNo(""); setOrderStatus("creating"); setMitraRejectedCount(0);
                        setAcceptedMitra(null); setChatMessages([]); setChatInput(""); setChatOpen(false);
                        setMitraConfirmed(false);
                      }}
                      style={{ width: "100%", padding: "14px", borderRadius: 14, border: "1.5px solid #e0e8f0", background: "#fff", color: "#4a5568", fontWeight: 600, fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
                    >
                      🔄 Cari Mitra Lain
                    </button>
                  )}
                </div>
              )}

              {orderStatus === "cancelled" && (
                <div style={{ textAlign: "center", padding: "32px 0" }}>
                  <span style={{ fontSize: 52 }}>😔</span>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#1a2a3a", marginTop: 12 }}>Pesanan Dibatalkan</div>
                  <button onClick={() => navigate("/dashboard/pengguna")} style={{ marginTop: 16, padding: "12px 32px", borderRadius: 14, border: "none", background: "#1a3a5c", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>← Kembali</button>
                </div>
              )}
            </div>
          </div>

          <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, padding: "12px 20px 20px", background: "linear-gradient(to top, #f0f4f8 90%, transparent)", zIndex: 100 }}>
            {orderStatus === "accepted" && !mitraConfirmed ? (
              <button
                onClick={async () => {
                  if (orderId) await fetch(`/api/pengguna/orders/${orderId}`, { method: "DELETE", credentials: "include" }).catch(() => {});
                  if (orderPollRef.current) clearInterval(orderPollRef.current);
                  if (chatPollRef.current) clearInterval(chatPollRef.current);
                  navigate("/dashboard/pengguna");
                }}
                style={{ width: "100%", padding: "15px", borderRadius: 16, border: "1.5px solid #e8a0a0", background: "#fff5f5", color: "#c0392b", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
              >✕ Batalkan Pesanan</button>
            ) : orderStatus !== "accepted" ? (
              <button disabled style={{ width: "100%", padding: "17px", borderRadius: 16, border: "none", background: "#c0d0dc", color: "#fff", fontWeight: 700, fontSize: 16, cursor: "not-allowed" }}>
                {orderStatus === "creating" ? "Membuat pesanan..." : "Menunggu Mitra Menerima..."}
              </button>
            ) : null}
          </div>
        </>
      )}

      {/* ── STEP 4: TRACKING ── */}
      {step === 4 && acceptedMitra && (
        <>
          {orderStatus === "cancelled" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "48px 24px", textAlign: "center" }}>
              <span style={{ fontSize: 56 }}>😔</span>
              <div style={{ fontSize: 17, fontWeight: 800, color: "#1a2a3a", marginTop: 14 }}>Pesanan Dibatalkan</div>
              <div style={{ fontSize: 13, color: "#7a8a9a", marginTop: 6 }}>Mitra membatalkan pesanan ini. Silakan pesan kembali.</div>
              <button onClick={() => navigate("/dashboard/pengguna")} style={{ marginTop: 20, padding: "13px 36px", borderRadius: 14, border: "none", background: "#1a3a5c", color: "#fff", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>← Kembali ke Beranda</button>
            </div>
          )}

          <div style={{ flex: 1, overflowY: "auto", padding: "0 0 100px", display: orderStatus === "cancelled" ? "none" : undefined }}>
            <div style={{ position: "relative", width: "100%", height: 220 }}>
              <div ref={trackMapRef} style={{ width: "100%", height: "100%" }} />
              <div style={{ position: "absolute", top: 12, right: 12, zIndex: 500, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ background: "rgba(26,58,92,0.92)", backdropFilter: "blur(6px)", borderRadius: 12, padding: "8px 14px", color: "#fff", fontSize: 13, fontWeight: 700, textAlign: "center" }}>
                  🕐 {trackEta != null ? `± ${trackEta} menit` : `± ${acceptedMitra.etaMin} menit`}
                </div>
                <div style={{ background: "rgba(26,122,106,0.9)", backdropFilter: "blur(6px)", borderRadius: 12, padding: "8px 14px", color: "#fff", fontSize: 12, fontWeight: 600, textAlign: "center" }}>
                  📏 {trackDist != null ? (trackDist < 1 ? `${Math.round(trackDist * 1000)} m` : `${trackDist.toFixed(1)} km`) : `${acceptedMitra.dist < 1 ? `${Math.round(acceptedMitra.dist * 1000)} m` : `${acceptedMitra.dist.toFixed(1)} km`}`}
                </div>
              </div>
              <div style={{ position: "absolute", bottom: 12, left: 12, zIndex: 500, display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ background: "#fff", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 600, color: "#1a3a5c", display: "flex", alignItems: "center", gap: 6 }}>
                  {meta.emoji} Mitra
                </div>
                <div style={{ background: "#fff", borderRadius: 8, padding: "4px 10px", fontSize: 11, fontWeight: 600, color: "#e53e3e", display: "flex", alignItems: "center", gap: 6 }}>
                  📍 Titik Jemput
                </div>
              </div>
            </div>

            <div style={{ padding: "16px 16px 0" }}>
              <div style={{ border: "1.5px solid #e0e8f0", borderRadius: 16, padding: "14px 16px", display: "flex", gap: 12, alignItems: "center", marginBottom: 16, background: "#fff" }}>
                <div style={{ width: 48, height: 48, borderRadius: 24, background: "linear-gradient(135deg, #1a3a5c, #1a7a6a)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0, overflow: "hidden" }}>
                  {acceptedMitra.photo ? <img src={acceptedMitra.photo} alt="foto mitra" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : meta.emoji}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "#1a2a3a" }}>{acceptedMitra.name}</div>
                  <div style={{ fontSize: 12, color: "#7a8a9a", marginTop: 2 }}>✅ Mitra Terverifikasi RIDE</div>
                  <div style={{ fontSize: 12, color: "#9aa5b4", marginTop: 1 }}>
                    {acceptedMitra.rating != null ? `⭐ ${acceptedMitra.rating}` : "⭐ Baru"} · {acceptedMitra.totalOrders} order
                  </div>
                </div>
                <button onClick={() => setChatOpen(o => !o)} style={{ padding: "8px 14px", borderRadius: 10, border: "1.5px solid #1a3a5c", background: "#fff", color: "#1a3a5c", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>💬 Chat</button>
              </div>

              {(acceptedMitra.vehiclePhotoPath || acceptedMitra.vehicleBrand || acceptedMitra.vehicleModel || acceptedMitra.plateNumber) && (
                <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px", marginBottom: 16, background: "#fff", borderRadius: 12, border: "1px solid #e0e8f0" }}>
                  {acceptedMitra.vehiclePhotoPath && <img src={acceptedMitra.vehiclePhotoPath} alt="Foto kendaraan mitra" style={{ width: 88, height: 68, objectFit: "cover", borderRadius: 10, background: "#e8eef4", flexShrink: 0 }} />}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 11, color: "#7a8a9a", fontWeight: 700 }}>KENDARAAN MITRA</div>
                    <div style={{ fontSize: 14, color: "#1a2a3a", fontWeight: 800 }}>{[acceptedMitra.vehicleBrand, acceptedMitra.vehicleModel].filter(Boolean).join(" ") || acceptedMitra.vehicleType || "Kendaraan"}</div>
                    {acceptedMitra.vehicleColor && <div style={{ fontSize: 12, color: "#4a5568", marginTop: 2 }}>Warna: {acceptedMitra.vehicleColor}</div>}
                    {acceptedMitra.plateNumber && <div style={{ fontSize: 13, color: "#1a3a5c", fontWeight: 800, marginTop: 3 }}>No. Polisi: {acceptedMitra.plateNumber}</div>}
                  </div>
                </div>
              )}

              {chatOpen && (
                <div style={{ border: "1.5px solid #e0e8f0", borderRadius: 16, overflow: "hidden", marginBottom: 16 }}>
                  <div style={{ padding: "10px 14px", background: "#f8fafc", borderBottom: "1px solid #f0f4f8" }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#4a5568" }}>💬 Chat dengan {acceptedMitra.name}</div>
                  </div>
                  <div style={{ minHeight: 120, maxHeight: 200, overflowY: "auto", padding: "12px", display: "flex", flexDirection: "column", gap: 8, background: "#fff" }}>
                    {chatMessages.length === 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: "16px 0" }}>
                        <span style={{ fontSize: 28, opacity: 0.3 }}>💬</span>
                        <div style={{ fontSize: 12, color: "#b0bec5", textAlign: "center" }}>Mulai diskusi dengan mitra</div>
                      </div>
                    ) : chatMessages.map(m => {
                      const isMine = m.senderRole === "pengguna";
                      return (
                        <div key={m.id} style={{ display: "flex", flexDirection: "column", alignItems: isMine ? "flex-end" : "flex-start", gap: 2 }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: "#7a8a9a" }}>{isMine ? "Anda" : acceptedMitra?.name ?? "Mitra"}</span>
                          <div style={{ maxWidth: "78%", padding: "9px 13px", borderRadius: isMine ? "12px 4px 12px 12px" : "4px 12px 12px 12px", background: isMine ? "#1a7a6a" : "#eef1f5", color: isMine ? "#fff" : "#1a2a3a", fontSize: 13, lineHeight: 1.45, whiteSpace: "pre-wrap", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                            {m.message}
                          </div>
                          <span style={{ fontSize: 10, color: "#b0bec5" }}>{new Date(m.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</span>
                        </div>
                      );
                    })}
                    <div ref={chatBottomRef} />
                  </div>
                  <div style={{ display: "flex", gap: 8, padding: "10px 12px", background: "#f8fafc", borderTop: "1px solid #f0f4f8" }}>
                    <input type="text" value={chatInput} onChange={e => setChatInput(e.target.value)} onKeyDown={e => e.key === "Enter" && sendChatMessage()} placeholder="Ketik pesan..." style={{ flex: 1, padding: "10px 14px", borderRadius: 12, border: "1.5px solid #e0e8f0", fontSize: 13, outline: "none", background: "#fff" }} />
                    <button onClick={sendChatMessage} disabled={!chatInput.trim() || chatSending} style={{ width: 40, height: 40, borderRadius: 12, border: "none", background: chatInput.trim() ? "linear-gradient(135deg,#1a3a5c,#1a7a6a)" : "#e0e8f0", color: "#fff", fontSize: 16, cursor: chatInput.trim() ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>➤</button>
                  </div>
                </div>
              )}

              <div style={{ background: "#fff", border: "1.5px solid #e0e8f0", borderRadius: 16, padding: "16px", marginBottom: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a", marginBottom: 14 }}>📍 Status Perjalanan</div>
                {(() => {
                  const phaseOrder = ["menuju", "tiba", "pengerjaan", "selesai"];
                  const curIdx = phaseOrder.indexOf(trackingPhase);
                  return [
                    { label: "Mitra menuju titik jemput", key: "menuju" },
                    { label: "Mitra sudah tiba", key: "tiba" },
                    { label: "Perjalanan berlangsung", key: "pengerjaan" },
                    { label: "Selesai ✅", key: "selesai" },
                  ].map((ph) => {
                    const phIdx = phaseOrder.indexOf(ph.key);
                    const done = phIdx < curIdx;
                    const active = phIdx === curIdx;
                    return { label: ph.label, sub: active ? "Sekarang" : done ? "Selesai" : "", done, active };
                  });
                })().map((phase, i) => (
                  <div key={i} style={{ display: "flex", gap: 14 }}>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div style={{ width: 24, height: 24, borderRadius: 12, flexShrink: 0, background: phase.done ? "#1a7a6a" : phase.active ? "#1a3a5c" : "#e0e8f0", display: "flex", alignItems: "center", justifyContent: "center", border: phase.active ? "2px solid #1a7a6a" : "none" }}>
                        {phase.done ? <span style={{ color: "#fff", fontSize: 11 }}>✓</span>
                          : phase.active ? <div style={{ width: 7, height: 7, borderRadius: 4, background: "#1a7a6a" }} />
                          : <div style={{ width: 6, height: 6, borderRadius: 3, background: "#c0d0dc" }} />}
                      </div>
                      {i < 3 && <div style={{ width: 2, height: 28, background: "#e0e8f0", margin: "3px 0" }} />}
                    </div>
                    <div style={{ paddingBottom: 14 }}>
                      <div style={{ fontSize: 13, fontWeight: phase.active ? 700 : 500, color: phase.active ? "#1a2a3a" : "#9aa5b4" }}>{phase.label}</div>
                      {phase.sub && <div style={{ fontSize: 11, color: "#1a7a6a", fontWeight: 600, marginTop: 1 }}>• {phase.sub}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, padding: "12px 20px 20px", background: "linear-gradient(to top, #f0f4f8 90%, transparent)", zIndex: 100 }}>
            <div style={{ display: "flex", gap: 12 }}>
              <button onClick={() => navigate("/dashboard/pengguna")} style={{ flex: 1, padding: "15px", borderRadius: 16, border: "1.5px solid #e0e8f0", background: "#fff", color: "#4a5568", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>← Kembali</button>
              <button disabled style={{ flex: 2, padding: "15px", borderRadius: 16, border: "none", background: "#d0d8e0", color: "#a0aab4", fontWeight: 700, fontSize: 15, cursor: "not-allowed" }}>Lanjut →</button>
            </div>
          </div>
        </>
      )}

      {/* ── STEP 5: BAYAR ── */}
      {step === 5 && (() => {
        const fmtIdr = (n: number) => n.toLocaleString("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });
        const discountAmt = voucherDiscount;
        const finalTotal = paymentData ? Math.max(0, paymentData.total - discountAmt) : 0;
        const pmLabel: Record<string, string> = { cash: "Bayar Tunai ke Mitra", transfer: "Transfer Bank", qris: "Bayar via QRIS" };
        const pmDesc: Record<string, string> = {
          cash: `Siapkan uang tunai sebesar ${fmtIdr(finalTotal)} dan berikan langsung ke mitra.`,
          transfer: `Transfer ke rekening mitra sebesar ${fmtIdr(finalTotal)} dan tunjukkan bukti transfer.`,
          qris: `Scan QRIS mitra dan bayar sebesar ${fmtIdr(finalTotal)}.`,
        };
        const pmIcon: Record<string, string> = { cash: "💵", transfer: "🏦", qris: "📱" };
        const selectedMethod = paymentMethodUser ?? paymentData?.paymentMethod ?? "cash";

        return (
          <>
            <div style={{ flex: 1, overflowY: "auto", padding: "0 6px 120px" }}>
              <div style={{ background: "#fff", borderRadius: "24px 24px 0 0", padding: "20px 16px" }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: "#1a2a3a", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>💳 Pembayaran</div>

                <div style={{ background: "#f0faf7", border: "1.5px solid #b6e6d7", borderRadius: 14, padding: "12px 16px", marginBottom: 16, textAlign: "center" as const }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#1a7a6a" }}>✅ Layanan Selesai!</div>
                  <div style={{ fontSize: 12, color: "#4a9a7a", marginTop: 3 }}>Silakan selesaikan pembayaran</div>
                </div>

                {!paymentData && (
                  <div style={{ background: "#f8fafc", borderRadius: 16, border: "1.5px solid #e0e8f0", padding: "24px 16px", textAlign: "center" as const, marginBottom: 16 }}>
                    <div style={{ fontSize: 28, marginBottom: 10, animation: "spin 1s linear infinite", display: "inline-block" }}>⏳</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#1a2a3a", marginBottom: 6 }}>Menunggu mitra mengisi rincian biaya...</div>
                    <div style={{ fontSize: 12, color: "#9aa5b4" }}>Mitra sedang mempersiapkan data pembayaran untuk Anda</div>
                  </div>
                )}

                {paymentData && !paymentConfirmed && (
                  <>
                    <div style={{ borderRadius: 14, border: "1.5px solid #e0e8f0", overflow: "hidden", marginBottom: 14 }}>
                      <div style={{ background: "#f8fafc", padding: "10px 16px", fontSize: 11, fontWeight: 800, color: "#9aa5b4", letterSpacing: 1 }}>RINCIAN BIAYA</div>
                      {[
                        { label: "Biaya Panggilan", val: paymentData.biayaPanggilan },
                        { label: "Biaya Jasa", val: paymentData.biayaJasa },
                        ...(paymentData.biayaSparepart > 0 ? [{ label: "Biaya Tambahan", val: paymentData.biayaSparepart }] : []),
                        { label: "Biaya Layanan & Admin", val: paymentData.biayaLayanan },
                      ].map(row => (
                        <div key={row.label} style={{ display: "flex", justifyContent: "space-between", padding: "10px 16px", borderBottom: "1px solid #f0f4f8" }}>
                          <span style={{ fontSize: 13, color: "#4a5a6a" }}>{row.label}</span>
                          <span style={{ fontSize: 13, color: "#1a2a3a" }}>{fmtIdr(row.val)}</span>
                        </div>
                      ))}
                      {discountAmt > 0 && (
                        <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 16px", borderBottom: "1px solid #f0f4f8", background: "#f0faf7" }}>
                          <span style={{ fontSize: 13, color: "#1a7a6a", fontWeight: 600 }}>🎁 Diskon Voucher ({voucherCode.toUpperCase()})</span>
                          <span style={{ fontSize: 13, color: "#1a7a6a", fontWeight: 600 }}>-{fmtIdr(discountAmt)}</span>
                        </div>
                      )}
                      <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 16px", background: "#fff" }}>
                        <span style={{ fontSize: 14, fontWeight: 800, color: "#1a2a3a" }}>Total</span>
                        <span style={{ fontSize: 15, fontWeight: 900, color: "#ea580c" }}>{fmtIdr(finalTotal)}</span>
                      </div>
                    </div>

                    <div style={{ background: "#fff", borderRadius: 14, border: "1.5px solid #e0e8f0", padding: "14px 16px", marginBottom: 14 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a", marginBottom: 10 }}>🎁 Kode Voucher</div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <input type="text" value={voucherCode} onChange={e => { setVoucherCode(e.target.value.toUpperCase()); setVoucherDiscount(0); setVoucherMsg(""); }} placeholder="Contoh: RIDE10" style={{ flex: 1, padding: "10px 14px", borderRadius: 10, border: "1.5px solid #e0e8f0", fontSize: 14, outline: "none", fontWeight: 600 }} />
                        <button
                          onClick={async () => { if (!voucherCode || !paymentData) return; try { const r = await fetch(`/api/pengguna/vouchers/check?code=${encodeURIComponent(voucherCode)}&total=${paymentData.total}`, { credentials: "include" }); const d = await r.json(); if (d.valid) { setVoucherDiscount(d.discount); setVoucherMsg(`✅ Diskon ${fmtIdr(d.discount)}`); } else { setVoucherDiscount(0); setVoucherMsg(`❌ ${d.error}`); } } catch { setVoucherMsg("❌ Gagal cek voucher"); } }}
                          style={{ padding: "10px 18px", borderRadius: 10, border: "none", background: "linear-gradient(135deg, #1a3a5c, #1a7a6a)", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Pakai</button>
                      </div>
                      {voucherMsg && <div style={{ fontSize: 11, color: voucherMsg.startsWith("✅") ? "#1a7a6a" : "#dc2626", fontWeight: 600, marginTop: 6 }}>{voucherMsg}</div>}
                    </div>

                    <div style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a", marginBottom: 10 }}>Metode Pembayaran</div>
                      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                        {(["cash", "transfer", "qris"] as const).map(m => (
                          <button key={m} onClick={() => setPaymentMethodUser(m)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: selectedMethod === m ? "2px solid #1a7a6a" : "1.5px solid #e0e8f0", background: selectedMethod === m ? "#f0faf7" : "#fff", color: selectedMethod === m ? "#1a7a6a" : "#7a8a9a", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                            {m === "cash" ? "Cash" : m === "transfer" ? "Transfer" : "QRIS"}
                          </button>
                        ))}
                      </div>
                      <div style={{ background: "#f8fafc", borderRadius: 12, padding: "12px 14px", display: "flex", gap: 10, alignItems: "flex-start" }}>
                        <span style={{ fontSize: 20 }}>{pmIcon[selectedMethod]}</span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a" }}>{pmLabel[selectedMethod]}</div>
                          <div style={{ fontSize: 12, color: "#7a8a9a", marginTop: 3, lineHeight: 1.4 }}>{pmDesc[selectedMethod]}</div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {paymentConfirmed && orderStatus !== "done" && (
                  <div style={{ background: "#fffbeb", border: "1.5px solid #fde68a", borderRadius: 16, padding: "20px 16px", textAlign: "center" as const, marginBottom: 16 }}>
                    <div style={{ fontSize: 36, marginBottom: 10 }}>⏳</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "#92400e", marginBottom: 6 }}>Menunggu Konfirmasi Mitra</div>
                    <div style={{ fontSize: 12, color: "#b45309" }}>Pembayaran kamu sudah tercatat. Mitra akan segera mengkonfirmasi penerimaan pembayaran.</div>
                  </div>
                )}

                {orderStatus === "done" && paymentConfirmed && (
                  <div style={{ background: "#f0faf7", border: "1.5px solid #b6e6d7", borderRadius: 16, padding: "24px 16px", textAlign: "center" as const, marginBottom: 16 }}>
                    <div style={{ fontSize: 40, marginBottom: 10 }}>🎉</div>
                    <div style={{ fontSize: 16, fontWeight: 800, color: "#1a7a6a", marginBottom: 6 }}>Pembayaran Berhasil!</div>
                    <div style={{ fontSize: 12, color: "#4a9a7a" }}>Terima kasih telah menggunakan RIDE</div>
                    <div style={{ display: "flex", gap: 10, marginTop: 18, justifyContent: "center" }}>
                      <button onClick={() => setShowReviewModal(true)} style={{ padding: "10px 22px", borderRadius: 12, border: "2px solid #f59e0b", background: "#fff", color: "#d97706", fontWeight: 700, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                        ⭐ Beri Ulasan
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, padding: "16px 14px 28px", background: "#fff", borderTop: "1px solid #e8f0f8", zIndex: 100 }}>
              {!paymentData && (
                <button disabled style={{ width: "100%", padding: "15px", borderRadius: 16, border: "none", background: "#e0e8f0", color: "#9aa5b4", fontWeight: 700, fontSize: 15 }}>
                  ⏳ Menunggu data pembayaran...
                </button>
              )}
              {paymentData && !paymentConfirmed && (
                <button
                  onClick={async () => {
                    try {
                      const method = paymentMethodUser ?? paymentData?.paymentMethod ?? "cash";
                      await fetch(`/api/pengguna/orders/${orderId}/confirm-payment`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({ paymentMethod: method, voucherCode: voucherCode || null }),
                      });
                      setPaymentConfirmed(true);
                    } catch { alert("Gagal konfirmasi. Coba lagi."); }
                  }}
                  style={{ width: "100%", padding: "15px", borderRadius: 16, border: "none", background: "linear-gradient(135deg, #16a34a, #15803d)", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
                  ✅ Konfirmasi Pembayaran
                </button>
              )}
              {paymentConfirmed && orderStatus !== "done" && (
                <button disabled style={{ width: "100%", padding: "15px", borderRadius: 16, border: "none", background: "#fef3c7", color: "#92400e", fontWeight: 700, fontSize: 14, cursor: "default" }}>
                  ⏳ Pembayaran terkirim, menunggu konfirmasi mitra...
                </button>
              )}
              {orderStatus === "done" && (
                <button onClick={() => navigate("/dashboard/pengguna")} style={{ width: "100%", padding: "15px", borderRadius: 16, border: "none", background: "#f0f4f8", color: "#4a5a6a", fontWeight: 700, fontSize: 15, cursor: "pointer" }}>
                  ← Kembali ke Dashboard
                </button>
              )}
            </div>
          </>
        );
      })()}
      {showReviewModal && <ReviewModal orderId={orderId} onClose={() => setShowReviewModal(false)} />}
    </div>
  );
}
