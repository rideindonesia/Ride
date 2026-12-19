import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, formatDate, rupiahFormat, SERVICE_LABELS, MITRA_STATUS_COLORS } from "@/lib/api";
import { Search, Eye, CheckCircle, XCircle, PauseCircle, ChevronLeft, ChevronRight, Star, Trash2, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface MitraItem {
  id: number; name: string; email: string; phone: string; serviceType: string;
  operatingCity: string; status: string; createdAt: string; totalOrders: number;
  platformFeeTotal: number; avgRating: number | null;
  lastLoginAt?: string | null;
  onlineStatusKnown?: boolean; isOnline?: boolean; onlineStatusUpdatedAt?: string | null;
  travelScheduleCount?: number; travelActiveScheduleCount?: number; lastTravelScheduleAt?: string | null;
}

interface MitraDetail extends MitraItem {
  userId: number; isSuspended: boolean; lastActiveAt?: string | null;
  lastLoginAt?: string | null;
  onlineStatusKnown?: boolean; isOnline?: boolean; onlineStatusUpdatedAt?: string | null;
  travelScheduleCount?: number; travelActiveScheduleCount?: number; lastTravelScheduleAt?: string | null;
  orders: { id: number; orderNo: string; serviceType: string; status: string; totalAmount: number; platformFee: number; createdAt: string }[];
  platformFeeTotal: number;
  ktpPath?: string | null; selfieKtpPath?: string | null; simPath?: string | null; certPath?: string | null; details?: Record<string, unknown> | null;
}

const STATUS_OPTIONS = [
  { label: "Semua", value: "all" },
  { label: "Menunggu", value: "pending" },
  { label: "Disetujui", value: "approved" },
  { label: "Ditolak", value: "rejected" },
];

const MITRA_SERVICE_FILTERS = [
  { label: "Semua Layanan", value: "all" },
  { label: "Bengkel", value: "bengkel" },
  { label: "E-Towing", value: "etowing,towing" },
  { label: "Elektronik", value: "elektronik" },
  { label: "Pangkas Rambut", value: "pangkas,barber" },
  { label: "Cuci Kendaraan", value: "cuci_kendaraan,cuci" },
  { label: "Inspeksi Kendaraan", value: "inspeksi" },
  { label: "Ride Ojol", value: "ojol,goride,gosend,goshop,gofood" },
  { label: "Ride Mobil", value: "gocar" },
  { label: "RIDE Travel", value: "travel" },
  { label: "Warung / Makanan", value: "warung" },
  { label: "Laundry", value: "laundry" },
  { label: "Cleaning", value: "cleaning" },
  { label: "Tukang Bangunan", value: "bangunan" },
  { label: "RIDE Rental", value: "rental" },
];

const MITRA_SERVICE_LABELS: Record<string, string> = {
  bengkel: "Bengkel Panggilan",
  etowing: "E-Towing",
  towing: "E-Towing",
  elektronik: "Service Elektronik",
  pangkas: "Pangkas Rambut",
  barber: "Pangkas Rambut",
  cuci_kendaraan: "Cuci Kendaraan",
  cuci: "Cuci Kendaraan",
  inspeksi: "Inspeksi Kendaraan",
  ojol: "Ride Ojol",
  goride: "Ride Ojol",
  gosend: "Ride Ojol",
  goshop: "Ride Ojol",
  gofood: "Ride Ojol",
  gocar: "Ride Mobil",
  travel: "RIDE Travel",
  warung: "Warung / Makanan",
  laundry: "Laundry Panggilan",
  cleaning: "Cleaning Panggilan",
  bangunan: "Tukang Bangunan",
  rental: "RIDE Rental",
};

const mitraServiceLabel = (serviceType: string) =>
  MITRA_SERVICE_LABELS[serviceType] ?? SERVICE_LABELS[serviceType] ?? serviceType;

const formatWitaDatetime = (value?: string | null) => value
  ? new Date(value).toLocaleString("id-ID", {
      timeZone: "Asia/Makassar",
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }) + " WITA"
  : "Belum tersedia";

const formatLastLogin = (value?: string | null) =>
  value ? formatWitaDatetime(value) : "Belum pernah login";

export default function Mitra() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("all");
  const [serviceType, setServiceType] = useState("all");
  const [selected, setSelected] = useState<MitraItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<MitraItem | null>(null);
  const qc = useQueryClient();

  const { data } = useQuery<{ data: MitraItem[]; total: number; page: number; limit: number }>({
    queryKey: ["admin-mitra", page, search, status, serviceType],
    queryFn: () => api.get(`/admin/mitra?page=${page}&limit=20&status=${status}&serviceType=${encodeURIComponent(serviceType)}&search=${encodeURIComponent(search)}`),
    refetchInterval: 15_000,
  });

  const { data: detail, isLoading: detailLoading, isError: detailError } = useQuery<MitraDetail>({
    queryKey: ["admin-mitra-detail", selected?.email],
    queryFn: () => api.get(`/admin/mitra/${encodeURIComponent(selected!.email)}`),
    enabled: !!selected,
    refetchInterval: 15_000,
  });

  const statusMut = useMutation({
    mutationFn: ({ email, status }: { email: string; status: string }) =>
      api.patch(`/admin/mitra/${encodeURIComponent(email)}/status`, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-mitra"] }); qc.invalidateQueries({ queryKey: ["admin-mitra-detail"] }); },
  });

  const suspendMut = useMutation({
    mutationFn: ({ email, suspended }: { email: string; suspended: boolean }) =>
      api.patch(`/admin/mitra/${encodeURIComponent(email)}/suspend`, { suspended }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-mitra"] }); qc.invalidateQueries({ queryKey: ["admin-mitra-detail"] }); },
  });

  const deleteMut = useMutation({
    mutationFn: (email: string) => api.del(`/admin/mitra/${encodeURIComponent(email)}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-mitra"] });
      setConfirmDelete(null);
      setSelected(null);
    },
  });

  const totalPages = data ? Math.ceil(data.total / 20) : 1;
  const missingTravelStnk = selected?.serviceType === "travel" && !detail?.certPath;
  const vehiclePhotoPath = typeof detail?.details?.vehiclePhotoPath === "string" ? detail.details.vehiclePhotoPath : null;
  const missingVehiclePhoto = ["travel", "rental", "gocar", "ojol"].includes(selected?.serviceType ?? "") && !vehiclePhotoPath;
  const canApprove = !!detail && !detailLoading && !detailError && !missingTravelStnk && !missingVehiclePhoto;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manajemen Mitra</h1>
          <p className="text-sm text-gray-500">Total: {data?.total ?? "–"} mitra</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
          <input
            value={searchInput} onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { setSearch(searchInput); setPage(1); } }}
            placeholder="Cari nama / email... (Enter)"
            className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a]"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {STATUS_OPTIONS.map(s => (
            <button key={s.value} onClick={() => { setStatus(s.value); setPage(1); }}
              className={cn("px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border",
                status === s.value ? "bg-[#1a3a5c] text-white border-[#1a3a5c]" : "bg-white text-gray-600 border-gray-200 hover:border-[#1a3a5c]")}>
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Service filter — independent from application status filter */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-3">
        <p className="text-xs font-semibold text-gray-500 mb-2">Filter Layanan</p>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {MITRA_SERVICE_FILTERS.map(service => (
            <button
              key={service.value}
              onClick={() => { setServiceType(service.value); setPage(1); }}
              aria-pressed={serviceType === service.value}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border whitespace-nowrap shrink-0",
                serviceType === service.value
                  ? "bg-[#1a7a6a] text-white border-[#1a7a6a]"
                  : "bg-white text-gray-600 border-gray-200 hover:border-[#1a7a6a]"
              )}
            >
              {service.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Nama & Email", "Layanan", "Kota", "Status", "Aktivitas Mitra", "Order", "Platform Fee", "Rata-rata Rating", "Login Terakhir", "Terdaftar", "Aksi"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {(data?.data ?? []).map(m => (
                <tr key={m.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{m.name}</div>
                    <div className="text-xs text-gray-400">{m.email}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium">
                      {mitraServiceLabel(m.serviceType)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{m.operatingCity}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", MITRA_STATUS_COLORS[m.status] ?? "bg-gray-100 text-gray-600")}>
                      {m.status === "pending" ? "Menunggu" : m.status === "approved" ? "Disetujui" : m.status === "rejected" ? "Ditolak" : m.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {m.serviceType === "travel" ? (
                      <div className="space-y-1">
                        <span className={cn("inline-flex px-2 py-0.5 rounded-full text-xs font-semibold",
                          (m.travelActiveScheduleCount ?? 0) > 0 ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600")}>
                          {(m.travelActiveScheduleCount ?? 0) > 0
                            ? `${m.travelActiveScheduleCount} Jadwal Aktif`
                            : (m.travelScheduleCount ?? 0) > 0 ? "Tidak ada jadwal aktif" : "Belum membuat jadwal"}
                        </span>
                        <div className="text-xs text-gray-400">{m.travelScheduleCount ?? 0} jadwal dibuat</div>
                        {m.lastTravelScheduleAt && <div className="text-xs text-gray-400">Terakhir: {formatWitaDatetime(m.lastTravelScheduleAt)}</div>}
                      </div>
                    ) : m.serviceType === "rental" ? (
                      <span className="text-xs text-gray-400">Kelola melalui layanan Rental</span>
                    ) : m.onlineStatusKnown ? (
                      <div className="space-y-1">
                        <span className={cn("inline-flex px-2 py-0.5 rounded-full text-xs font-semibold",
                          m.isOnline ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600")}>
                          {m.isOnline ? "Online" : "Offline"}
                        </span>
                        {m.onlineStatusUpdatedAt && <div className="text-xs text-gray-400">Update: {formatWitaDatetime(m.onlineStatusUpdatedAt)}</div>}
                      </div>
                    ) : <span className="text-xs text-gray-400">Belum ada data online</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-medium">{m.totalOrders}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {m.platformFeeTotal > 0 ? (
                      <span className="font-semibold text-[#1a7a6a]">{rupiahFormat(m.platformFeeTotal)}</span>
                    ) : (
                      <span className="text-gray-300 text-xs">–</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {m.avgRating != null ? (
                      <div className="flex items-center gap-1">
                        <Star size={12} className="fill-amber-400 text-amber-400" />
                        <span className="text-xs font-semibold text-amber-600">{m.avgRating.toFixed(1)}</span>
                        <span className="text-xs text-gray-400">/ 5</span>
                      </div>
                    ) : (
                      <span className="text-gray-300 text-xs">Belum ada</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-600 text-xs whitespace-nowrap">{formatLastLogin(m.lastLoginAt)}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">{formatDate(m.createdAt)}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setSelected(m)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-[#1a3a5c]" title="Lihat Detail">
                      <Eye size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {!data?.data?.length && (
                <tr><td colSpan={11} className="px-4 py-8 text-center text-gray-400 text-sm">Tidak ada data</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 bg-gray-50">
          <p className="text-xs text-gray-500">Halaman {page} dari {totalPages} • {data?.total ?? 0} total</p>
          <div className="flex gap-1">
            <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page <= 1} className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-40"><ChevronLeft size={15} /></button>
            <button onClick={() => setPage(p => Math.min(totalPages, p+1))} disabled={page >= totalPages} className="p-1.5 rounded hover:bg-gray-200 disabled:opacity-40"><ChevronRight size={15} /></button>
          </div>
        </div>
      </div>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl">
              <div>
                <h2 className="font-bold text-gray-900">{selected.name}</h2>
                <p className="text-sm text-gray-500">{selected.email}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-2xl font-light">×</button>
            </div>
            <div className="p-6 space-y-5">
              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ["Layanan", mitraServiceLabel(selected.serviceType)],
                  ["Kota Operasi", selected.operatingCity],
                  ["No. HP", selected.phone],
                  ["Terdaftar", formatDate(selected.createdAt)],
                  ["Login Terakhir", formatLastLogin(detail?.lastLoginAt ?? selected.lastLoginAt)],
                  [selected.serviceType === "travel" ? "Aktivitas Travel" : selected.serviceType === "rental" ? "Aktivitas Rental" : "Status Online", selected.serviceType === "travel" ? "Menggunakan jadwal Travel" : selected.serviceType === "rental" ? "Dikelola melalui Rental" : detail?.onlineStatusKnown ? (detail.isOnline ? "Online" : "Offline") : "Belum ada data"],
                ].map(([k, v]) => (
                  <div key={k} className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-0.5">{k}</p>
                    <p className="font-medium text-gray-800">{v}</p>
                  </div>
                ))}
              </div>

              {selected.serviceType === "travel" && detail && (
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-gray-800">Aktivitas Jadwal RIDE Travel</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-white p-3">
                      <p className="text-xs text-gray-400">Jadwal aktif</p>
                      <p className="text-xl font-bold text-emerald-700">{detail.travelActiveScheduleCount ?? 0}</p>
                    </div>
                    <div className="rounded-lg bg-white p-3">
                      <p className="text-xs text-gray-400">Total jadwal dibuat</p>
                      <p className="text-xl font-bold text-gray-800">{detail.travelScheduleCount ?? 0}</p>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500">Jadwal terakhir dibuat: {formatWitaDatetime(detail.lastTravelScheduleAt)}</p>
                </div>
              )}
              {selected.serviceType !== "travel" && selected.serviceType !== "rental" && detail && (
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 space-y-1">
                  <h3 className="text-sm font-semibold text-gray-800">Status Online Mitra</h3>
                  <p className={cn("text-sm font-semibold", detail.onlineStatusKnown ? detail.isOnline ? "text-green-700" : "text-gray-600" : "text-gray-400")}>
                    {detail.onlineStatusKnown ? detail.isOnline ? "Online" : "Offline" : "Belum ada data status online"}
                  </p>
                  {detail.onlineStatusUpdatedAt && <p className="text-xs text-gray-500">Status diperbarui: {formatWitaDatetime(detail.onlineStatusUpdatedAt)}</p>}
                </div>
              )}
              {detailLoading && <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-700">Memuat detail dan dokumen pendaftaran...</div>}
              {detailError && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Gagal memuat detail mitra. Tutup lalu buka kembali detailnya.</div>}
              {["travel", "rental", "gocar", "ojol"].includes(selected.serviceType) && detail && (
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-gray-800">Detail Pengajuan {selected.serviceType === "travel" ? "Travel" : selected.serviceType === "rental" ? "Rental" : selected.serviceType === "gocar" ? "Ride Mobil" : "Ride Ojol"}</h3>
                  {Object.entries(detail?.details ?? {}).map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-4 text-sm"><span className="text-gray-500">{({vehicleType:"Jenis kendaraan",vehicleBrand:"Merek",vehicleModel:"Model",vehicleColor:"Warna kendaraan",plateNumber:"Nomor polisi",serviceMode:"Jenis rental",routes:"Rute layanan"} as Record<string,string>)[key] ?? key}</span><span className="font-medium text-gray-800 text-right">{String(value ?? "–")}</span></div>
                  ))}
                  {Object.keys(detail?.details ?? {}).length === 0 && <p className="text-xs text-amber-700">Belum ada detail kendaraan pada pengajuan ini.</p>}
                </div>
              )}

              {/* Stats highlight */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#1a3a5c]/5 border border-[#1a3a5c]/10 rounded-xl p-3 text-center">
                  <p className="text-xs text-[#1a3a5c]/60 mb-0.5">Total Order Selesai</p>
                  <p className="text-2xl font-bold text-[#1a3a5c]">{selected.totalOrders}</p>
                </div>
                <div className="bg-[#1a7a6a]/5 border border-[#1a7a6a]/10 rounded-xl p-3 text-center">
                  <p className="text-xs text-[#1a7a6a]/60 mb-0.5">Total Platform Fee</p>
                  <p className="text-lg font-bold text-[#1a7a6a] leading-tight mt-0.5">{rupiahFormat(detail?.platformFeeTotal ?? selected.platformFeeTotal ?? 0)}</p>
                </div>
                <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-center">
                  <p className="text-xs text-amber-600/70 mb-0.5">Rating Rata-rata</p>
                  {selected.avgRating != null ? (
                    <div className="flex items-center justify-center gap-1 mt-0.5">
                      <Star size={16} className="fill-amber-400 text-amber-400" />
                      <span className="text-xl font-bold text-amber-600">{selected.avgRating.toFixed(1)}</span>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 mt-1">–</p>
                  )}
                </div>
              </div>

              {/* Status badge */}
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-500">Status:</span>
                <span className={cn("px-3 py-1 rounded-full text-xs font-semibold", MITRA_STATUS_COLORS[selected.status] ?? "bg-gray-100 text-gray-600")}>
                  {selected.status === "pending" ? "Menunggu" : selected.status === "approved" ? "Disetujui" : selected.status === "rejected" ? "Ditolak" : selected.status}
                </span>
                {detail?.isSuspended && <span className="px-3 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700">Disuspend</span>}
              </div>

              {["travel", "rental", "gocar", "ojol"].includes(selected.serviceType) && (
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-gray-800">
                    {selected.serviceType === "gocar" ? "Foto Mobil Tampak Depan" : selected.serviceType === "ojol" ? "Foto Motor Tampak Depan" : "Foto Kendaraan untuk Verifikasi"}
                  </h3>
                  {vehiclePhotoPath ? (
                    <a href={vehiclePhotoPath} target="_blank" rel="noopener noreferrer" className="block">
                      <img src={vehiclePhotoPath} alt={selected.serviceType === "gocar" ? "Foto mobil tampak depan" : selected.serviceType === "ojol" ? "Foto motor tampak depan" : "Foto kendaraan mitra"} className="w-full max-h-72 object-contain rounded-lg bg-white" />
                      <span className="block mt-2 text-center text-xs font-medium text-blue-700">Lihat / Unduh Foto Kendaraan</span>
                    </a>
                  ) : (
                    <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {selected.serviceType === "gocar" ? "Foto mobil tampak depan belum tersedia." : selected.serviceType === "ojol" ? "Foto motor tampak depan belum tersedia." : "Foto kendaraan belum tersedia."} Persetujuan mitra dinonaktifkan.
                    </p>
                  )}
                </div>
              )}

              {/* Dokumen verifikasi */}
              <div>
                <h3 className="text-sm font-semibold text-gray-700 mb-2">Dokumen Verifikasi</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {([
                    ["Foto KTP", detail?.ktpPath],
                    ["Foto Diri", detail?.selfieKtpPath],
                    ["SIM", detail?.simPath],
                    ...(!["gocar", "ojol"].includes(selected.serviceType)
                      ? [[selected.serviceType === "travel" ? "STNK Kendaraan" : selected.serviceType === "rental" ? "Legalitas Badan Usaha" : "Sertifikat", detail?.certPath] as [string, string | null | undefined][]]
                      : []),
                  ] as [string, string | null | undefined][]).map(([label, url]) => (
                    <div key={label} className="border border-gray-100 rounded-lg overflow-hidden">
                      <div className="px-2.5 py-1.5 bg-gray-50 text-xs font-medium text-gray-600 border-b border-gray-100">{label}</div>
                      {url ? (
                        <div>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="block group" title={`Buka ${label} di tab baru`}>
                            <img src={url} alt={label} className="w-full h-32 object-cover group-hover:opacity-90 transition-opacity"
                              onError={e => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
                          </a>
                          <a href={url} target="_blank" rel="noopener noreferrer" className="block px-2 py-2 text-center text-xs font-medium text-blue-700 hover:bg-blue-50">Lihat / Unduh dokumen</a>
                        </div>
                      ) : (
                        <div className="h-32 flex flex-col items-center justify-center gap-1 text-xs text-gray-400"><span>Belum diunggah</span></div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {missingTravelStnk && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">STNK wajib diunggah. Persetujuan mitra Travel dinonaktifkan sampai STNK tersedia.</div>}
              {statusMut.isError && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{(statusMut.error as any)?.message ?? "Gagal mengubah status mitra."}</div>}
              {statusMut.isSuccess && <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700">Status mitra berhasil diperbarui.</div>}
              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                {selected.status === "pending" && (
                  <>
                    <button onClick={() => statusMut.mutate({ email: selected.email, status: "approved" })} disabled={!canApprove || statusMut.isPending}
                      className="flex items-center gap-1.5 px-4 py-2 bg-green-500 text-white rounded-lg text-sm font-medium hover:bg-green-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                      <CheckCircle size={15} /> Setujui
                    </button>
                    <button onClick={() => statusMut.mutate({ email: selected.email, status: "rejected" })}
                      className="flex items-center gap-1.5 px-4 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 transition-colors">
                      <XCircle size={15} /> Tolak
                    </button>
                  </>
                )}
                {selected.status === "approved" && (
                  <button onClick={() => suspendMut.mutate({ email: selected.email, suspended: !detail?.isSuspended })}
                    className={cn("flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
                      detail?.isSuspended ? "bg-green-500 text-white hover:bg-green-600" : "bg-yellow-500 text-white hover:bg-yellow-600")}>
                    <PauseCircle size={15} /> {detail?.isSuspended ? "Aktifkan" : "Suspend"}
                  </button>
                )}
                {selected.status === "rejected" && (
                  <button onClick={() => statusMut.mutate({ email: selected.email, status: "pending" })}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 transition-colors">
                    Reset ke Menunggu
                  </button>
                )}
                <button onClick={() => setConfirmDelete(selected)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors">
                  <Trash2 size={15} /> Hapus Akun
                </button>
              </div>

              {/* Recent orders */}
              {detail?.orders && detail.orders.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">Riwayat Order (20 Terbaru)</h3>
                  <div className="space-y-1.5">
                    {detail.orders.map(o => (
                      <div key={o.id} className="bg-gray-50 rounded-lg px-3 py-2.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-gray-600">{o.orderNo}</span>
                            <span className="px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded font-medium">{SERVICE_LABELS[o.serviceType] ?? o.serviceType}</span>
                          </div>
                          <span className={cn("px-2 py-0.5 rounded-full font-medium", o.status === "done" ? "bg-green-100 text-green-700" : o.status === "cancelled" ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600")}>
                            {o.status === "done" ? "Selesai" : o.status === "cancelled" ? "Dibatalkan" : o.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-gray-400">
                          <span>{formatDate(o.createdAt)}</span>
                          <div className="flex items-center gap-3">
                            {o.status === "done" && (
                              <span className="text-[#1a7a6a] font-semibold">Fee: {rupiahFormat(o.platformFee ?? 0)}</span>
                            )}
                            <span className="text-gray-500">Total: {rupiahFormat(o.totalAmount ?? 0)}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi Hapus */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4" onClick={() => !deleteMut.isPending && setConfirmDelete(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} className="text-red-600" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Hapus Akun Mitra Permanen?</h3>
                <p className="text-sm text-gray-500 mt-0.5">{confirmDelete.name} • {confirmDelete.email}</p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 mb-4">
              Tindakan ini <strong>tidak dapat dibatalkan</strong>. Pendaftaran mitra dan dokumen yang diunggah akan dihapus. Jika email ini ternyata terhubung ke akun Pengguna, akun Pengguna beserta order dan chat-nya akan <strong>tetap aman</strong>. Jika akun tersebut memang ber-role Mitra, seluruh data mitra di layanan RIDE, termasuk order, booking Travel/Rental, jadwal, kendaraan, chat, tagihan platform fee, lokasi, dokumen, dan notifikasi akan dihapus; riwayat order/chat terkait juga hilang dari pihak pelanggan. Untuk menonaktifkan sementara, gunakan <strong>Suspend</strong>.
            </div>
            {deleteMut.isError && <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-red-600 text-xs">{(deleteMut.error as any)?.message}</div>}
            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmDelete(null)} disabled={deleteMut.isPending}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50">
                Batal
              </button>
              <button onClick={() => deleteMut.mutate(confirmDelete.email)} disabled={deleteMut.isPending}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
                {deleteMut.isPending ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                {deleteMut.isPending ? "Menghapus..." : "Hapus Permanen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
