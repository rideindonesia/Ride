import { useEffect, useState } from "react";
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

export type TravelGeoPoint = { lat: number; lng: number; address: string };
const DEFAULT_CENTER: [number, number] = [-1.2654, 116.8312];

const pickupMarkerIcon = L.divIcon({
  className: "",
  html: '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#168b78;border:2px solid #fff;box-shadow:0 2px 7px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center"><span style="transform:rotate(45deg);color:#fff;font-size:12px;font-weight:900">J</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 32],
});
const destinationMarkerIcon = L.divIcon({
  className: "",
  html: '<div style="width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#b76b30;border:2px solid #fff;box-shadow:0 2px 7px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center"><span style="transform:rotate(45deg);color:#fff;font-size:12px;font-weight:900">A</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 32],
});


async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const url = "https://nominatim.openstreetmap.org/reverse?lat=" + lat + "&lon=" + lng + "&format=jsonv2&accept-language=id";
    const response = await fetch(url);
    if (!response.ok) return lat.toFixed(6) + ", " + lng.toFixed(6);
    const data = await response.json();
    return String(data.display_name || (lat.toFixed(6) + ", " + lng.toFixed(6)));
  } catch {
    return lat.toFixed(6) + ", " + lng.toFixed(6);
  }
}

function MapClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click(event) { onPick(event.latlng.lat, event.latlng.lng); } });
  return null;
}

function MapViewport({ center, zoom = 15 }: { center: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => { map.setView(center, zoom, { animate: true }); }, [map, center[0], center[1], zoom]);
  return null;
}

function FitRoute({ pickup, destination }: { pickup: TravelGeoPoint | null; destination: TravelGeoPoint | null }) {
  const map = useMap();
  useEffect(() => {
    if (pickup && destination) {
      map.fitBounds(L.latLngBounds([pickup.lat, pickup.lng], [destination.lat, destination.lng]), { padding: [28, 28], maxZoom: 14 });
    } else if (pickup || destination) {
      const point = pickup || destination!;
      map.setView([point.lat, point.lng], 15);
    }
  }, [map, pickup?.lat, pickup?.lng, destination?.lat, destination?.lng]);
  return null;
}

export function TravelRouteMap({
  pickup,
  destination,
  height = 250,
}: {
  pickup: TravelGeoPoint | null;
  destination: TravelGeoPoint | null;
  height?: number;
}) {
  const first = pickup || destination;
  const center: [number, number] = first ? [first.lat, first.lng] : DEFAULT_CENTER;
  const positions: [number, number][] = pickup && destination ? [[pickup.lat, pickup.lng], [destination.lat, destination.lng]] : [];
  return (
    <div style={{ height, width: "100%", overflow: "hidden", borderRadius: 14, border: "1px solid #dce7eb", background: "#eef4f5" }}>
      <MapContainer center={center} zoom={first ? 13 : 10} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitRoute pickup={pickup} destination={destination} />
        {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={pickupMarkerIcon} title="Titik jemput" /> }
        {destination && <Marker position={[destination.lat, destination.lng]} icon={destinationMarkerIcon} title="Titik antar" /> }
        {positions.length === 2 && <Polyline positions={positions} pathOptions={{ color: "#168b78", weight: 4, opacity: 0.85, dashArray: "8 7" }} /> }
      </MapContainer>
    </div>
  );
}

function LiveTrackingViewport({driver,destination}:{driver:{lat:number;lng:number}|null;destination:TravelGeoPoint|null}) {
  const map=useMap();
  useEffect(()=>{
    if(driver&&destination){
      map.fitBounds(L.latLngBounds([driver.lat,driver.lng],[destination.lat,destination.lng]),{padding:[34,34],maxZoom:14});
    }else if(driver){
      map.setView([driver.lat,driver.lng],15,{animate:true});
    }else if(destination){
      map.setView([destination.lat,destination.lng],13,{animate:true});
    }
  },[map,driver?.lat,driver?.lng,destination?.lat,destination?.lng]);
  return null;
}

const travelVehicleIcon=L.divIcon({
  html:'<div style="width:38px;height:38px;border-radius:50%;background:#173b58;border:3px solid #fff;box-shadow:0 2px 9px rgba(0,0,0,.32);display:flex;align-items:center;justify-content:center;font-size:20px">🚐</div>',
  iconSize:[38,38],iconAnchor:[19,19],className:""
});

export function TravelLiveTrackingMap({
  driver,
  destination,
  height=235,
}:{
  driver:{lat:number;lng:number}|null;
  destination:TravelGeoPoint|null;
  height?:number;
}) {
  const first=driver||destination;
  const center:[number,number]=first?[first.lat,first.lng]:DEFAULT_CENTER;
  const line:[number,number][]=driver&&destination?[[driver.lat,driver.lng],[destination.lat,destination.lng]]:[];
  return (
    <div style={{height,width:"100%",overflow:"hidden",borderRadius:14,border:"1px solid #dce7eb",background:"#eef4f5"}}>
      <MapContainer center={center} zoom={first?13:10} style={{height:"100%",width:"100%"}} scrollWheelZoom={false}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
        <LiveTrackingViewport driver={driver} destination={destination}/>
        {driver&&<Marker position={[driver.lat,driver.lng]} icon={travelVehicleIcon}/>}
        {destination&&<Marker position={[destination.lat,destination.lng]}/>}
        {line.length===2&&<Polyline positions={line} pathOptions={{color:"#168b78",weight:4,opacity:.88,dashArray:"8 7"}}/>}
      </MapContainer>
    </div>
  );
}

export function TravelMapPicker({
  label, focusQuery, initialPoint, otherPoint, onConfirm, onCancel,
}: {
  label: string;
  focusQuery: string;
  initialPoint: TravelGeoPoint | null;
  otherPoint: TravelGeoPoint | null;
  onConfirm: (point: TravelGeoPoint) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState<TravelGeoPoint | null>(initialPoint);
  const [center, setCenter] = useState<[number, number]>(initialPoint ? [initialPoint.lat, initialPoint.lng] : DEFAULT_CENTER);
  const [mapZoom, setMapZoom] = useState(initialPoint ? 16 : 10);
  const [focusLoading, setFocusLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  // Center the map on the selected route's city/region before placing a pin.
  // For example, the drop-off picker for Balikpapan → Kutai Barat starts in Kutai Barat,
  // not at the previously selected pickup coordinate.
  useEffect(() => {
    if (initialPoint) return;
    let cancelled = false;
    const queryText = focusQuery.trim();
    if (!queryText) {
      if (otherPoint) setCenter([otherPoint.lat, otherPoint.lng]);
      return;
    }
    setFocusLoading(true);
    const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=id&accept-language=id&q=" + encodeURIComponent(queryText + ", Indonesia");
    fetch(url, { headers: { "Accept-Language": "id" } })
      .then(response => {
        if (!response.ok) throw new Error("Tidak dapat mencari wilayah rute.");
        return response.json();
      })
      .then((data: any[]) => {
        if (cancelled) return;
        const match = Array.isArray(data) ? data[0] : null;
        const lat = Number(match?.lat), lng = Number(match?.lon);
        if (match && Number.isFinite(lat) && Number.isFinite(lng)) {
          setCenter([lat, lng]);
          setMapZoom(10);
        } else if (otherPoint) {
          setCenter([otherPoint.lat, otherPoint.lng]);
        }
      })
      .catch(() => {
        if (!cancelled && otherPoint) setCenter([otherPoint.lat, otherPoint.lng]);
      })
      .finally(() => { if (!cancelled) setFocusLoading(false); });
    return () => { cancelled = true; };
  }, [focusQuery, initialPoint, otherPoint?.lat, otherPoint?.lng]);

  const pick = async (lat: number, lng: number, knownAddress?: string) => {
    setSelected({ lat, lng, address: knownAddress || "Mencari alamat..." });
    setCenter([lat, lng]);
    setMapZoom(16);
    setError("");
    if (!knownAddress) {
      const address = await reverseGeocode(lat, lng);
      setSelected({ lat, lng, address });
    }
  };

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setError("");
    try {
      const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=id&q=" + encodeURIComponent(query.trim());
      const response = await fetch(url);
      if (!response.ok) throw new Error("Pencarian lokasi tidak tersedia.");
      const data = await response.json();
      setResults(Array.isArray(data) ? data : []);
      if (!data?.length) setError("Lokasi tidak ditemukan. Coba nama jalan, kelurahan, atau tempat terdekat.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencari lokasi.");
    } finally {
      setSearching(false);
    }
  };

  const useMyLocation = async () => {
    if (!window.isSecureContext) {
      setError("Lokasi hanya dapat digunakan melalui koneksi aman (HTTPS).");
      return;
    }
    if (!navigator.geolocation) {
      setError("Fitur lokasi tidak tersedia di browser/perangkat ini.");
      return;
    }

    setLocating(true);
    setError("");
    setResults([]);

    const locate = (options: PositionOptions) => new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

    try {
      let position: GeolocationPosition;
      try {
        // First request precise GPS. Do not reuse an old cached position.
        position = await locate({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
      } catch (firstError) {
        const error = firstError as GeolocationPositionError;
        // Some phones cannot obtain a GPS fix indoors. Retry with the
        // network/provider location rather than failing immediately.
        if (error.code === error.PERMISSION_DENIED) throw error;
        position = await locate({ enableHighAccuracy: false, timeout: 25000, maximumAge: 0 });
      }

      const { latitude, longitude, accuracy } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        throw new Error("Perangkat tidak mengirim koordinat lokasi yang valid.");
      }
      await pick(latitude, longitude);
      setMapZoom(17);
      setError(accuracy > 1000 ? "Lokasi ditemukan, tetapi akurasinya sekitar " + Math.round(accuracy) + " meter. Aktifkan GPS untuk hasil lebih tepat." : "");
    } catch (caught) {
      const error = caught as GeolocationPositionError;
      if (error?.code === error?.PERMISSION_DENIED) {
        setError("Izin lokasi ditolak. Aktifkan izin Lokasi untuk aplikasi RIDE di Pengaturan Android, nyalakan GPS, lalu coba lagi.");
      } else if (error?.code === error?.POSITION_UNAVAILABLE) {
        setError("Lokasi perangkat belum tersedia. Nyalakan GPS dan layanan lokasi Google, lalu coba lagi di area terbuka.");
      } else if (error?.code === error?.TIMEOUT) {
        setError("Pencarian lokasi melewati batas waktu. Pastikan GPS dan koneksi internet aktif, lalu tekan Gunakan lokasi saya sekali lagi.");
      } else {
        setError(caught instanceof Error ? caught.message : "Gagal mendapatkan lokasi perangkat. Periksa izin lokasi dan pengaturan GPS.");
      }
    } finally {
      setLocating(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 30000, background: "rgba(8,23,35,.65)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <section style={{ width: "100%", maxWidth: 620, maxHeight: "94dvh", overflowY: "auto", background: "#fff", borderRadius: 20, padding: 16, boxShadow: "0 18px 55px #071b2d55" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
          <div><h3 style={{ margin: 0, fontSize: 19, color: "#163247" }}>{label}</h3><p style={{ margin: "4px 0 0", fontSize: 12, color: "#718394" }}>Cari alamat atau ketuk peta untuk menentukan titik yang tepat.</p></div>
          <button type="button" onClick={onCancel} style={{ border: 0, borderRadius: 10, padding: "8px 12px", background: "#edf3f5", color: "#315366", fontWeight: 700 }}>Tutup</button>
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          <input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void search(); } }} placeholder="Cari alamat, jalan, atau nama tempat..." style={{ flex: 1, minWidth: 0, border: "1px solid #dbe6eb", borderRadius: 11, padding: "11px 12px", fontSize: 13, color: "#163247" }} />
          <button type="button" onClick={() => void search()} disabled={searching} style={{ border: 0, borderRadius: 11, padding: "10px 13px", background: "#e8f4f1", color: "#167766", fontWeight: 800 }}>{searching ? "Cari..." : "Cari"}</button>
        </div>
        {results.length > 0 && <div style={{ marginTop: 7, border: "1px solid #e4edf2", borderRadius: 11, overflow: "hidden", maxHeight: 140, overflowY: "auto" }}>{results.map((result, index) => <button key={result.place_id || index} type="button" onClick={() => { void pick(Number(result.lat), Number(result.lon), String(result.display_name || "")); setResults([]); }} style={{ display: "block", textAlign: "left", width: "100%", border: 0, borderBottom: "1px solid #edf2f4", background: "#fff", padding: 10, fontSize: 12, color: "#354d60" }}>{result.display_name}</button>)}</div>}
        <div style={{ marginTop: 11, borderRadius: 13, overflow: "hidden", border: "1px solid #dce7eb" }}>
          <MapContainer center={center} zoom={mapZoom} style={{ height: 330, width: "100%" }} scrollWheelZoom={true}>
            <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <MapViewport center={center} zoom={mapZoom} />
            <MapClickHandler onPick={(lat, lng) => { void pick(lat, lng); }} />
            {otherPoint && <Marker position={[otherPoint.lat, otherPoint.lng]} /> }
            {selected && <Marker position={[selected.lat, selected.lng]} /> }
          </MapContainer>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <button type="button" disabled={locating} onClick={useMyLocation} style={{ border: 0, borderRadius: 10, padding: "10px 12px", background: "#173b58", color: "#fff", fontWeight: 700, fontSize: 12 }}>{locating ? "Mencari lokasi..." : "Gunakan lokasi saya"}</button>
          <span style={{ fontSize: 11, color: "#758696" }}>{focusLoading ? "Memindahkan peta ke " + focusQuery + "..." : "Ketuk peta untuk menempatkan pin."}</span>
        </div>
        {selected && <div style={{ marginTop: 10, padding: 11, borderRadius: 11, background: "#edf8f4", color: "#176b5e", fontSize: 12, lineHeight: 1.5 }}><b>Titik dipilih</b><br />{selected.address}<br /><span style={{ color: "#64877f" }}>{selected.lat.toFixed(6)}, {selected.lng.toFixed(6)}</span></div>}
        {error && <div style={{ marginTop: 8, color: "#b83232", fontSize: 12 }}>{error}</div>}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
          <button type="button" onClick={onCancel} style={{ border: "1px solid #dbe6eb", borderRadius: 11, padding: "11px 15px", background: "#fff", color: "#456074", fontWeight: 700 }}>Batal</button>
          <button type="button" disabled={!selected || !selected.address || selected.address === "Mencari alamat..."} onClick={() => selected && onConfirm(selected)} style={{ border: 0, borderRadius: 11, padding: "11px 18px", background: "#168b78", color: "#fff", fontWeight: 800, opacity: !selected || !selected.address || selected.address === "Mencari alamat..." ? .5 : 1 }}>Gunakan titik ini</button>
        </div>
      </section>
    </div>
  );
}
