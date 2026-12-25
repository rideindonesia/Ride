import { useEffect, useState } from "react";
import { api, rupiahFormat, formatDatetime, formatDate } from "@/lib/api";

type TravelVehicle = {
  id: number;
  provider_id: number;
  provider_name: string;
  provider_email: string;
  provider_phone: string;
  vehicle_type: string;
  vehicle_brand: string;
  vehicle_model: string;
  vehicle_color: string | null;
  plate_number: string;
  vehicle_photo_url: string;
  stnk_preview_url: string | null;
  status: "pending" | "approved" | "rejected";
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export default function TravelAdmin() {
  const [data, setData] = useState<any>(null);
  const [vehicles, setVehicles] = useState<TravelVehicle[]>([]);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"bookings" | "listings" | "vehicles">("bookings");
  const [vehicleStatus, setVehicleStatus] = useState("pending");
  const [loading, setLoading] = useState(false);
  const [tripAuditBookingId, setTripAuditBookingId] = useState<number | null>(null);
  const [tripAudit, setTripAudit] = useState<any>(null);
  const [tripAuditLoading, setTripAuditLoading] = useState(false);
  const [tripDecision, setTripDecision] = useState<"completed" | "cancelled" | "awaiting_customer_confirmation" | "resume_trip">("completed");
  const [tripResolutionNote, setTripResolutionNote] = useState("");
  const [tripResolving, setTripResolving] = useState(false);
  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [overview, vehicleData] = await Promise.all([
        api.get<any>("/travel/admin/overview"),
        api.get<{ vehicles: TravelVehicle[] }>("/travel/admin/vehicles?status=" + vehicleStatus),
      ]);
      setData(overview);
      setVehicles(vehicleData.vehicles ?? []);
      setError("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    const refreshId = window.setInterval(() => { void load(true); }, 15000);
    return () => window.clearInterval(refreshId);
  }, [vehicleStatus]);
  const changeBooking = async (id: number, status: string) => {
    try { await api.patch("/travel/admin/bookings/" + id, { status }); await load(); }
    catch (e: any) { setError(e.message); }
  };
  const changeListing = async (id: number, isActive: boolean) => {
    try { await api.patch("/travel/admin/listings/" + id, { isActive }); await load(); }
    catch (e: any) { setError(e.message); }
  };
  const verifyPayment = async (id: number, approved: boolean) => {
    try { await api.patch("/travel/admin/bookings/" + id + "/payment", { approved }); await load(); }
    catch (e: any) { setError(e.message); }
  };
  const reviewVehicle = async (id: number, status: "approved" | "rejected") => {
    let note = "";
    if (status === "rejected") {
      const answer = window.prompt("Tuliskan alasan penolakan agar mitra dapat memperbaiki pengajuan:");
      if (answer === null) return;
      note = answer.trim();
      if (!note) { setError("Alasan penolakan wajib diisi."); return; }
    }
    try {
      await api.patch("/travel/admin/vehicles/" + id + "/status", { status, note });
      await load();
    } catch (e: any) { setError(e.message); }
  };

  const openTripAudit = async (id: number) => {
    setTripAuditBookingId(id);
    setTripAudit(null);
    setTripAuditLoading(true);
    setTripResolutionNote("");
    try {
      const result = await api.get<any>("/travel/admin/bookings/" + id + "/trip-audit");
      setTripAudit(result);
      setTripDecision(result.issues?.some((issue:any)=>issue.reason==="pickup_not_received"&&issue.status==="open")?"resume_trip":"completed");
    } catch (e: any) {
      setError(e.message || "Riwayat perjalanan gagal dimuat.");
    } finally { setTripAuditLoading(false); }
  };
  const resolveTripIssue = async () => {
    if (tripAuditBookingId === null || tripResolutionNote.trim().length < 8 || tripResolving) return;
    setTripResolving(true);
    try {
      await api.patch("/travel/admin/bookings/" + tripAuditBookingId + "/trip-resolution", { decision: tripDecision, note: tripResolutionNote.trim() });
      setTripResolutionNote("");
      const result = await api.get<any>("/travel/admin/bookings/" + tripAuditBookingId + "/trip-audit");
      setTripAudit(result);
      await load();
    } catch (e: any) {
      setError(e.message || "Keputusan admin gagal disimpan.");
    } finally { setTripResolving(false); }
  };
  const tripStatusLabel = (status: string) => ({
    pending: "Menunggu pembayaran",
    accepted: "Mitra menerima pesanan",
    pickup_started: "Mitra menuju lokasi jemput",
    pickup_arrived: "Mitra tiba di titik jemput",
    picked_up: "Sudah dijemput — menunggu penumpang lain",
    no_show: "Penumpang tidak hadir",
    in_transit: "Dalam perjalanan",
    awaiting_customer_confirmation: "Menunggu konfirmasi pengguna",
    issue_reported: "Dilaporkan pengguna",
    completed: "Selesai",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
  } as Record<string, string>)[status] || status;
  const statusLabel = (status: string) => status === "approved" ? "Disetujui" : status === "rejected" ? "Ditolak" : "Menunggu verifikasi";
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-2">RIDE Travel & Rental</h1>
      <p className="text-sm text-gray-500 mb-6">Pemantauan layanan, mitra, kendaraan, dan pemesanan. Status pesanan diperbarui otomatis setiap 15 detik.</p>
      {error && <div className="p-4 rounded bg-red-50 text-red-700 mb-4">{error}</div>}
      {data && <>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          {[["Total layanan", data.totalListings], ["Total pesanan", data.totalBookings], ["Menunggu pesanan", data.pendingBookings]].map(([label, value]) =>
            <div key={String(label)} className="bg-white rounded-xl p-5 shadow-sm">
              <div className="text-sm text-gray-500">{label}</div><div className="text-2xl font-bold mt-1">{value}</div>
            </div>
          )}
        </div>
        <div className="flex gap-2 mb-4 flex-wrap">
          <button onClick={() => setTab("bookings")} className={tab === "bookings" ? "px-4 py-2 rounded-lg bg-[#1a7a6a] text-white" : "px-4 py-2 rounded-lg bg-white text-gray-700"}>Pesanan</button>
          <button onClick={() => setTab("listings")} className={tab === "listings" ? "px-4 py-2 rounded-lg bg-[#1a7a6a] text-white" : "px-4 py-2 rounded-lg bg-white text-gray-700"}>Layanan Mitra</button>
          <button onClick={() => setTab("vehicles")} className={tab === "vehicles" ? "px-4 py-2 rounded-lg bg-[#1a7a6a] text-white" : "px-4 py-2 rounded-lg bg-white text-gray-700"}>
            Verifikasi Kendaraan
          </button>
        </div>
        {tab === "bookings" ? <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-sm"><thead><tr className="text-left bg-gray-50">
            <th className="p-3">Pesanan</th><th className="p-3">Pengguna</th><th className="p-3">Mitra</th><th className="p-3">Nilai</th><th className="p-3">Status</th><th className="p-3">Aksi</th>
          </tr></thead><tbody>{(data.bookings ?? []).map((b: any) => <tr key={b.id} className="border-t">
            <td className="p-3">
              <div className="font-medium">{b.title}</div><div className="text-xs text-gray-400">{b.category}</div>
              {(b.pickup_address || b.listing_origin) && <div className="text-xs text-gray-500 mt-1">{b.pickup_address || b.listing_origin} → {b.destination_address || b.listing_destination || "Tujuan belum dicatat"}</div>}
              {(b.start_date || b.departure_at) && <div className="text-xs text-gray-400 mt-1">{formatDatetime(b.start_date || b.departure_at)}</div>}
            </td>
            <td className="p-3">
              <div>{b.customer_name}</div>{b.customer_phone && <div className="text-xs text-gray-400">{b.customer_phone}</div>}
            </td>
            <td className="p-3">
              <div>{b.provider_name}</div>{b.provider_phone && <div className="text-xs text-gray-400">{b.provider_phone}</div>}
              {b.driver_name && <div className="text-xs text-gray-500 mt-1">Driver: {b.driver_name}</div>}
              {b.driver_plate_number && <div className="text-xs text-gray-400">{[b.driver_vehicle_brand,b.driver_vehicle_model].filter(Boolean).join(" ")} · {b.driver_plate_number}</div>}
            </td><td className="p-3">{rupiahFormat(Number(b.total_amount))}</td>
            <td className="p-3">
              <div className="font-semibold">{tripStatusLabel(b.status)}</div><div className="text-xs text-gray-500">Bayar: {b.payment_status}</div><div className="text-xs text-gray-400">{formatDatetime(b.created_at)}</div>
              {b.payment_proof_url && <a className="text-blue-600 underline text-xs" href={b.payment_proof_url} target="_blank" rel="noreferrer">Lihat bukti</a>}
            </td>
            <td className="p-3"><div className="flex flex-wrap gap-2">
              {b.payment_status === "pending_verification" && <><button onClick={() => verifyPayment(b.id, true)} className="px-2 py-1 rounded bg-green-100 text-green-800">Verifikasi bayar</button><button onClick={() => verifyPayment(b.id, false)} className="px-2 py-1 rounded bg-red-100 text-red-800">Tolak bukti</button></>}
              {b.status === "pending" && b.payment_status === "paid" && <><button onClick={() => changeBooking(b.id, "accepted")} className="px-2 py-1 rounded bg-green-100 text-green-800">Terima</button><button onClick={() => changeBooking(b.id, "rejected")} className="px-2 py-1 rounded bg-red-100 text-red-800">Tolak</button></>}
              {b.category !== "rental" && <button onClick={() => openTripAudit(b.id)} className="px-2 py-1 rounded bg-blue-50 text-blue-800">Riwayat perjalanan</button>}
              {b.status === "issue_reported" && <span className="px-2 py-1 rounded bg-red-100 text-red-800 text-xs font-semibold">Perlu ditinjau</span>}
            </div></td>
          </tr>)}</tbody></table>
        </div> : tab === "listings" ? <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-sm"><thead><tr className="text-left bg-gray-50">
            <th className="p-3">Layanan</th><th className="p-3">Kategori</th><th className="p-3">Mitra</th><th className="p-3">Harga</th><th className="p-3">Status</th><th className="p-3">Aksi</th>
          </tr></thead><tbody>{(data.listings ?? []).map((l: any) => <tr key={l.id} className="border-t">
            <td className="p-3">{l.title}</td><td className="p-3">{l.category}</td><td className="p-3">{l.provider_name}</td><td className="p-3">{rupiahFormat(Number(l.price))}</td><td className="p-3">{l.is_active ? "Aktif" : "Nonaktif"}</td>
            <td className="p-3"><button onClick={() => changeListing(l.id, !l.is_active)} className="px-3 py-1 rounded bg-gray-100">{l.is_active ? "Nonaktifkan" : "Aktifkan"}</button></td>
          </tr>)}</tbody></table>
        </div> : <div>
          <div className="flex gap-2 flex-wrap mb-4">
            {[["pending", "Menunggu"], ["approved", "Disetujui"], ["rejected", "Ditolak"], ["all", "Semua"]].map(([value, label]) =>
              <button key={value} onClick={() => setVehicleStatus(value)} className={vehicleStatus === value ? "px-3 py-2 rounded-lg bg-[#1a7a6a] text-white text-sm" : "px-3 py-2 rounded-lg bg-white text-gray-700 text-sm"}>{label}</button>
            )}
            <button onClick={load} className="px-3 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm">Muat ulang</button>
          </div>
          {loading && <div className="text-sm text-gray-500 py-3">Memuat pengajuan kendaraan...</div>}
          {!loading && vehicles.length === 0 && <div className="bg-white rounded-xl p-8 text-center text-sm text-gray-500">Tidak ada pengajuan kendaraan pada status ini.</div>}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {vehicles.map(v => <div key={v.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
              <div className="flex justify-between items-start gap-3 mb-3">
                <div><div className="font-bold text-gray-800">{v.vehicle_brand} {v.vehicle_model}</div><div className="text-xs text-gray-500 mt-1">{v.provider_name} · {v.provider_phone}</div><div className="text-xs text-gray-400">{v.provider_email}</div></div>
                <span className={"text-xs px-2 py-1 rounded-full font-semibold " + (v.status === "approved" ? "bg-green-100 text-green-800" : v.status === "rejected" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800")}>{statusLabel(v.status)}</span>
              </div>
              <div className="text-sm text-gray-700 mb-3">{v.vehicle_type === "car" ? "Mobil" : "Motor"}{v.vehicle_color ? " · " + v.vehicle_color : ""} · Plat nomor <b>{v.plate_number}</b></div>
              {v.vehicle_photo_url && <a href={v.vehicle_photo_url} target="_blank" rel="noreferrer"><img src={v.vehicle_photo_url} alt={"Foto depan " + v.plate_number} className="w-full h-52 object-cover rounded-lg mb-3" /></a>}
              <div className="flex gap-2 flex-wrap mb-3">
                {v.stnk_preview_url ? <a href={v.stnk_preview_url} target="_blank" rel="noreferrer" className="px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-sm">Lihat STNK</a> : <span className="text-xs text-amber-700">Pratinjau STNK tidak tersedia</span>}
                <span className="text-xs text-gray-400 self-center">Diajukan {formatDatetime(v.created_at)}</span>
              </div>
              {v.review_note && <div className="text-xs rounded bg-red-50 text-red-700 p-2 mb-3">Catatan: {v.review_note}</div>}
              {v.status === "pending" && <div className="flex gap-2">
                <button onClick={() => reviewVehicle(v.id, "approved")} className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold">Setujui kendaraan</button>
                <button onClick={() => reviewVehicle(v.id, "rejected")} className="px-4 py-2 rounded-lg bg-red-100 text-red-700 text-sm font-semibold">Tolak pengajuan</button>
              </div>}
            </div>)}
          </div>
        </div>}
      </>}

      {tripAuditBookingId !== null && <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-3" onClick={() => { setTripAuditBookingId(null); setTripAudit(null); }}>
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5" onClick={event => event.stopPropagation()}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="text-xs font-bold tracking-widest text-[#1a7a6a]">AUDIT RIDE TRAVEL</div>
              <h2 className="text-xl font-bold text-gray-800 mt-1">Riwayat Perjalanan</h2>
              {tripAudit?.booking && <>
                <div className="text-xs text-gray-500 mt-1">Kode {tripAudit.booking.booking_code}</div>
                <div className="text-xs text-gray-500 mt-1">Pengguna: {tripAudit.booking.customer_name}{tripAudit.booking.customer_phone ? " · " + tripAudit.booking.customer_phone : ""}</div>
                <div className="text-xs text-gray-500 mt-1">Mitra: {tripAudit.booking.provider_name}{tripAudit.booking.provider_phone ? " · " + tripAudit.booking.provider_phone : ""}</div>
                {tripAudit.booking.driver_name && <div className="text-xs text-gray-500 mt-1">Driver: {tripAudit.booking.driver_name} · {[tripAudit.booking.driver_vehicle_brand,tripAudit.booking.driver_vehicle_model].filter(Boolean).join(" ")} · {tripAudit.booking.driver_plate_number || "Plat belum tercatat"}</div>}
              </>}
            </div>
            <button type="button" onClick={() => { setTripAuditBookingId(null); setTripAudit(null); }} className="rounded-lg bg-gray-100 text-gray-700 px-3 py-2">Tutup</button>
          </div>
          {tripAuditLoading && <div className="py-8 text-center text-sm text-gray-500">Memuat riwayat perjalanan...</div>}
          {!tripAuditLoading && tripAudit?.booking && <>
            <div className="rounded-xl bg-gray-50 border p-3 mb-4">
              <div className="font-semibold text-gray-800">{tripAudit.booking.pickup_address || tripAudit.booking.origin} → {tripAudit.booking.destination_address || tripAudit.booking.destination}</div>
              <div className="text-xs text-gray-500 mt-1">Status: <b>{tripStatusLabel(tripAudit.booking.status)}</b> · Pembayaran: {tripAudit.booking.payment_status}</div>
              {(tripAudit.booking.start_date || tripAudit.booking.departure_at) && <div className="text-xs text-gray-500 mt-1">Waktu: {formatDatetime(tripAudit.booking.start_date || tripAudit.booking.departure_at)}</div>}
            </div>
            <h3 className="font-bold text-gray-800 mb-2">Kronologi perubahan status</h3>
            {tripAudit.events?.length ? <ol className="space-y-3 mb-5">
              {tripAudit.events.map((event: any) => <li key={event.id} className="border-l-2 border-[#1a7a6a] pl-3 py-1">
                <div className="text-sm font-semibold text-gray-800">{tripStatusLabel(event.to_status)}</div>
                <div className="text-xs text-gray-500">{formatDatetime(event.created_at)} · {event.actor_name || event.actor_role}</div>
                {event.note && <div className="text-sm text-gray-600 mt-1">{event.note}</div>}
              </li>)}
            </ol> : <div className="text-sm text-gray-500 mb-5">Belum ada catatan tahapan perjalanan untuk pesanan ini.</div>}
            <h3 className="font-bold text-gray-800 mb-2">Laporan masalah</h3>
            {tripAudit.issues?.length ? <div className="space-y-3 mb-5">
              {tripAudit.issues.map((issue: any) => <div key={issue.id} className="rounded-xl border p-3">
                <div className="flex justify-between gap-2 flex-wrap"><b className="text-sm text-gray-800">{issue.reason === "pickup_not_received" ? "Penumpang menyatakan belum dijemput" : issue.reason}</b><span className={issue.status === "open" ? "text-xs rounded-full px-2 py-1 bg-red-100 text-red-800" : "text-xs rounded-full px-2 py-1 bg-green-100 text-green-800"}>{issue.status === "open" ? "Belum ditangani" : "Sudah ditinjau"}</span></div>
                <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap">{issue.description}</p>
                <div className="text-xs text-gray-400 mt-2">Dilaporkan {formatDatetime(issue.created_at)}</div>
                {issue.resolution_note && <div className="mt-2 rounded bg-green-50 p-2 text-sm text-green-800">Keputusan admin: {issue.resolution_note}</div>}
              </div>)}
            </div> : <div className="text-sm text-gray-500 mb-5">Tidak ada laporan masalah pada pesanan ini.</div>}
            {tripAudit.booking.status === "issue_reported" && tripAudit.issues?.some((issue: any) => issue.status === "open") && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h3 className="font-bold text-amber-900">Keputusan admin</h3>
              <p className="text-xs text-amber-800 mt-1">Pilih hasil peninjauan dan tulis catatan. Keputusan ini akan dikirim ke akun pengguna dan mitra.</p>
              {tripAudit.issues?.some((issue:any)=>issue.reason==="pickup_not_received"&&issue.status==="open")&&<p className="text-xs text-amber-900 mt-2">Penumpang menyangkal konfirmasi sudah dijemput. Periksa kronologi waktu, catatan GPS yang tersedia, dan keterangan kedua pihak sebelum menentukan hasil.</p>}
              <label className="block text-xs font-semibold text-gray-700 mt-3">Hasil peninjauan
                <select value={tripDecision} onChange={event => setTripDecision(event.target.value as any)} className="block w-full border rounded-lg p-2 mt-1 bg-white">
                  {tripAudit.issues?.some((issue: any) => issue.reason === "pickup_not_received" && issue.status === "open") ? <>
                    <option value="resume_trip">Admin memastikan penumpang sudah dijemput — lanjutkan perjalanan</option>
                    <option value="cancelled">Admin memastikan penumpang belum dijemput — batalkan pesanan</option>
                  </> : <>
                    <option value="completed">Tandai perjalanan selesai</option>
                    <option value="cancelled">Batalkan pesanan setelah peninjauan</option>
                    <option value="awaiting_customer_confirmation">Kembalikan ke pengguna untuk konfirmasi</option>
                  </>}
                </select>
              </label>
              <label className="block text-xs font-semibold text-gray-700 mt-3">Catatan keputusan (wajib, minimal 8 karakter)
                <textarea value={tripResolutionNote} onChange={event => setTripResolutionNote(event.target.value)} rows={3} className="block w-full border rounded-lg p-2 mt-1 bg-white" placeholder="Jelaskan hasil pemeriksaan admin..." />
              </label>
              <button type="button" disabled={tripResolutionNote.trim().length < 8 || tripResolving} onClick={resolveTripIssue} className="mt-3 px-4 py-2 rounded-lg bg-[#1a7a6a] text-white text-sm font-bold disabled:opacity-50">{tripResolving ? "Menyimpan keputusan..." : "Simpan Keputusan Admin"}</button>
            </div>}
          </>}
        </div>
      </div>}
    </div>
  );
}
