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

function FitRoute({ pickup, destination, routePositions }: { pickup: TravelGeoPoint | null; destination: TravelGeoPoint | null; routePositions?:[number,number][]|null }) {
  const map = useMap();
  useEffect(() => {
    if (routePositions&&routePositions.length>1) {
      map.fitBounds(L.latLngBounds(routePositions), { padding: [28, 28], maxZoom: 15 });
    } else if (pickup && destination) {
      map.fitBounds(L.latLngBounds([pickup.lat, pickup.lng], [destination.lat, destination.lng]), { padding: [28, 28], maxZoom: 14 });
    } else if (pickup || destination) {
      const point = pickup || destination!;
      map.setView([point.lat, point.lng], 15);
    }
  }, [map, pickup?.lat, pickup?.lng, destination?.lat, destination?.lng, routePositions]);
  return null;
}

export function TravelRouteMap({
  pickup,
  destination,
  bookingId,
  height = 250,
}: {
  pickup: TravelGeoPoint | null;
  destination: TravelGeoPoint | null;
  bookingId?:number;
  height?: number;
}) {
  const [bookingRoadRoute,setBookingRoadRoute]=useState<[number,number][]|null>(null);
  useEffect(()=>{
    let cancelled=false;
    setBookingRoadRoute(null);
    if(!bookingId)return;
    const loadRoadRoute=async()=>{
      try{
        const response=await fetch("/api/travel/provider/bookings/"+encodeURIComponent(String(bookingId))+"/road-route",{
          method:"GET",credentials:"include",cache:"no-store"
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(String(payload?.error||"Rute jalan tidak tersedia."));
        const raw=Array.isArray(payload?.coordinates)?payload.coordinates:[];
        const route:[number,number][] = raw
          .map((point:any)=>[Number(point?.[1]),Number(point?.[0])] as [number,number])
          .filter((point:[number,number])=>Number.isFinite(point[0])&&Number.isFinite(point[1]));
        if(route.length>=2&&!cancelled)setBookingRoadRoute(route);
      }catch{
        if(!cancelled)setBookingRoadRoute(null);
      }
    };
    void loadRoadRoute();
    return ()=>{cancelled=true;};
  },[bookingId,pickup?.lat,pickup?.lng,destination?.lat,destination?.lng]);
  const first = pickup || destination;
  const center: [number, number] = first ? [first.lat, first.lng] : DEFAULT_CENTER;
  const previewPositions: [number, number][] = pickup && destination ? [[pickup.lat, pickup.lng], [destination.lat, destination.lng]] : [];
  const positions=bookingId?(bookingRoadRoute||[]):previewPositions;
  return (
    <div style={{ height, width: "100%", overflow: "hidden", borderRadius: 14, border: "1px solid #dce7eb", background: "#eef4f5" }}>
      <MapContainer center={center} zoom={first ? 13 : 10} style={{ height: "100%", width: "100%" }} scrollWheelZoom={false}>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitRoute pickup={pickup} destination={destination} routePositions={bookingId?bookingRoadRoute:null}/>
        {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={pickupMarkerIcon} title="Titik jemput" /> }
        {destination && <Marker position={[destination.lat, destination.lng]} icon={destinationMarkerIcon} title="Titik antar" /> }
        {positions.length > 1 && <Polyline positions={positions} pathOptions={{ color: "#168b78", weight: 5, opacity: 0.92, lineCap: "round", lineJoin: "round" }} /> }
      </MapContainer>
    </div>
  );
}

function LiveTrackingViewport({driver,destination,routeCoordinates}:{driver:{lat:number;lng:number}|null;destination:TravelGeoPoint|null;routeCoordinates:[number,number][]|null}) {
  const map=useMap();
  useEffect(()=>{
    if(routeCoordinates&&routeCoordinates.length>1){
      map.fitBounds(L.latLngBounds(routeCoordinates),{padding:[34,34],maxZoom:15});
    }else if(driver&&destination){
      map.fitBounds(L.latLngBounds([driver.lat,driver.lng],[destination.lat,destination.lng]),{padding:[34,34],maxZoom:14});
    }else if(driver){
      map.setView([driver.lat,driver.lng],15,{animate:true});
    }else if(destination){
      map.setView([destination.lat,destination.lng],13,{animate:true});
    }
  },[map,routeCoordinates]);
  return null;
}

const travelVehicleIcon=L.divIcon({
  html:'<div style="width:38px;height:38px;border-radius:50%;background:#173b58;border:3px solid #fff;box-shadow:0 2px 9px rgba(0,0,0,.32);display:flex;align-items:center;justify-content:center;font-size:20px">🚐</div>',
  iconSize:[38,38],iconAnchor:[19,19],className:""
});

type TravelRoadRoute = {
  coordinates:[number,number][];
  distanceMeters:number;
  durationSeconds:number;
  generatedAt:string;
};

function formatTravelDistance(meters:number):string {
  return meters<1000?Math.round(meters)+" m":(meters/1000).toFixed(1).replace(".",",")+" km";
}

function formatTravelDuration(seconds:number):string {
  const minutes=Math.max(1,Math.ceil(seconds/60));
  const hours=Math.floor(minutes/60);
  const remainder=minutes%60;
  if(hours&&remainder)return hours+" jam "+remainder+" menit";
  if(hours)return hours+" jam";
  return minutes+" menit";
}

export function TravelLiveTrackingMap({
  bookingId,
  driver,
  destination,
  destinationLabel="titik jemput",
  driverUpdatedAt,
  height=235,
}:{
  bookingId:number;
  driver:{lat:number;lng:number}|null;
  destination:TravelGeoPoint|null;
  destinationLabel?:string;
  driverUpdatedAt?:string|null;
  height?:number;
}) {
  const [roadRoute,setRoadRoute]=useState<TravelRoadRoute|null>(null);
  const [routeLoading,setRouteLoading]=useState(false);
  const [routeError,setRouteError]=useState("");
  const hasDriver=Boolean(driver);
  const hasDestination=Boolean(destination);

  useEffect(()=>{
    let cancelled=false;
    let inFlight=false;
    setRoadRoute(null);
    setRouteError("");
    if(!bookingId||!hasDriver||!hasDestination){
      setRouteLoading(false);
      return;
    }
    const loadRoute=async()=>{
      if(inFlight||cancelled)return;
      inFlight=true;
      if(!roadRoute)setRouteLoading(true);
      try{
        const response=await fetch("/api/travel/bookings/"+encodeURIComponent(String(bookingId))+"/live-route",{
          method:"GET",credentials:"include",cache:"no-store"
        });
        const payload=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(String(payload?.error||"Rute jalan belum dapat dihitung."));
        const raw=Array.isArray(payload?.coordinates)?payload.coordinates:[];
        const coordinates:[number,number][] = raw
          .map((point:any)=>[Number(point?.[1]),Number(point?.[0])] as [number,number])
          .filter((point:[number,number])=>Number.isFinite(point[0])&&Number.isFinite(point[1]));
        const distanceMeters=Number(payload?.distanceMeters);
        const durationSeconds=Number(payload?.durationSeconds);
        if(coordinates.length<2||!Number.isFinite(distanceMeters)||!Number.isFinite(durationSeconds)||distanceMeters<=0||durationSeconds<=0){
          throw new Error("Data rute jalan dari penyedia tidak lengkap.");
        }
        if(!cancelled){
          setRoadRoute({coordinates,distanceMeters,durationSeconds,generatedAt:String(payload.generatedAt||new Date().toISOString())});
          setRouteError("");
        }
      }catch(error){
        if(!cancelled){
          const message=error instanceof Error?error.message:"Gagal memuat rute jalan.";
          setRouteError(roadRoute?"Pembaruan rute gagal. Menampilkan rute jalan terakhir.":message);
        }
      }finally{
        inFlight=false;
        if(!cancelled)setRouteLoading(false);
      }
    };
    void loadRoute();
    const timer=window.setInterval(()=>{void loadRoute();},30000);
    return ()=>{
      cancelled=true;
      window.clearInterval(timer);
    };
  },[bookingId,hasDriver,hasDestination,destination?.lat,destination?.lng,destinationLabel]);

  const first=driver||destination;
  const center:[number,number]=first?[first.lat,first.lng]:DEFAULT_CENTER;
  const routeCoordinates=roadRoute?.coordinates||null;
  const arrivalTime=roadRoute?new Date(Date.now()+roadRoute.durationSeconds*1000).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"";
  const gpsTime=driverUpdatedAt?new Date(driverUpdatedAt).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit"}):"";

  return (
    <div style={{width:"100%"}}>
      <div style={{height,width:"100%",overflow:"hidden",borderRadius:14,border:"1px solid #dce7eb",background:"#eef4f5"}}>
        <MapContainer center={center} zoom={first?13:10} style={{height:"100%",width:"100%"}} scrollWheelZoom={false}>
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · Routing by OpenRouteService' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
          <LiveTrackingViewport driver={driver} destination={destination} routeCoordinates={routeCoordinates}/>
          {driver&&<Marker position={[driver.lat,driver.lng]} icon={travelVehicleIcon}/>}
          {destination&&<Marker position={[destination.lat,destination.lng]}/>}
          {routeCoordinates&&routeCoordinates.length>1&&<Polyline positions={routeCoordinates} pathOptions={{color:"#168b78",weight:5,opacity:.92,lineCap:"round",lineJoin:"round"}}/>}
        </MapContainer>
      </div>
      <div style={{marginTop:10,padding:"11px 12px",borderRadius:12,background:roadRoute?"#eef8f4":"#fff7e6",color:roadRoute?"#176b5e":"#8a641b"}}>
        {roadRoute?<>
          <div style={{fontSize:11,fontWeight:900,letterSpacing:.35}}>RUTE JALAN MITRA KE {destinationLabel.toUpperCase()}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:8}}>
            <div><div style={{fontSize:11,color:"#668079"}}>Jarak melalui jalan</div><div style={{fontSize:18,fontWeight:900,marginTop:2}}>{formatTravelDistance(roadRoute.distanceMeters)}</div></div>
            <div><div style={{fontSize:11,color:"#668079"}}>Estimasi waktu</div><div style={{fontSize:18,fontWeight:900,marginTop:2}}>{formatTravelDuration(roadRoute.durationSeconds)}</div></div>
          </div>
          <div style={{fontSize:12,fontWeight:800,marginTop:8}}>Perkiraan mitra tiba pukul {arrivalTime}</div>
          {gpsTime&&<div style={{fontSize:10,color:"#71877f",marginTop:4}}>GPS mitra diperbarui {gpsTime}</div>}
          <div style={{fontSize:10,color:"#71877f",marginTop:4}}>Estimasi berdasarkan rute dan kecepatan jalan; belum memperhitungkan kondisi lalu lintas langsung.</div>
        </>:<>
          <div style={{fontSize:12,fontWeight:900}}>{!hasDriver?"Menunggu GPS Mitra":routeLoading?"Menghitung rute jalan...":"Rute jalan belum tersedia"}</div>
          <div style={{fontSize:11,marginTop:4,lineHeight:1.45}}>{routeError||(!hasDestination?"Koordinat "+destinationLabel+" belum tersedia.":!hasDriver?"Peta akan menampilkan posisi setelah GPS mitra diterima.":"Sedang meminta rute jalan menuju "+destinationLabel+".")}</div>
          {gpsTime&&<div style={{fontSize:10,color:"#8a7a5b",marginTop:4}}>GPS mitra diperbarui {gpsTime}</div>}
        </>}
      </div>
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
