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
  const load = async () => {
    setLoading(true);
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
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, [vehicleStatus]);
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
  const statusLabel = (status: string) => status === "approved" ? "Disetujui" : status === "rejected" ? "Ditolak" : "Menunggu verifikasi";
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-2">RIDE Travel & Rental</h1>
      <p className="text-sm text-gray-500 mb-6">Pemantauan layanan, mitra, kendaraan, dan pemesanan.</p>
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
            <td className="p-3">{b.title}<div className="text-xs text-gray-400">{b.category}</div></td>
            <td className="p-3">{b.customer_name}</td><td className="p-3">{b.provider_name}</td><td className="p-3">{rupiahFormat(Number(b.total_amount))}</td>
            <td className="p-3">{b.status}<div className="text-xs text-gray-500">Bayar: {b.payment_status}</div><div className="text-xs text-gray-400">{formatDatetime(b.created_at)}</div>
              {b.payment_proof_url && <a className="text-blue-600 underline text-xs" href={b.payment_proof_url} target="_blank" rel="noreferrer">Lihat bukti</a>}
            </td>
            <td className="p-3"><div className="flex flex-wrap gap-2">
              {b.payment_status === "pending_verification" && <><button onClick={() => verifyPayment(b.id, true)} className="px-2 py-1 rounded bg-green-100 text-green-800">Verifikasi bayar</button><button onClick={() => verifyPayment(b.id, false)} className="px-2 py-1 rounded bg-red-100 text-red-800">Tolak bukti</button></>}
              {b.status === "pending" && b.payment_status === "paid" && <><button onClick={() => changeBooking(b.id, "accepted")} className="px-2 py-1 rounded bg-green-100 text-green-800">Terima</button><button onClick={() => changeBooking(b.id, "rejected")} className="px-2 py-1 rounded bg-red-100 text-red-800">Tolak</button></>}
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
    </div>
  );
}
