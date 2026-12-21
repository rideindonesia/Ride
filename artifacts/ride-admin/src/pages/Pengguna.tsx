import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, formatDate, rupiahFormat, SERVICE_LABELS, STATUS_LABELS } from "@/lib/api";
import { Search, Eye, ChevronLeft, ChevronRight, Trash2, AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface PenggunaItem {
  id: number; name: string; email: string; phone: string;
  isSuspended: boolean; createdAt: string; totalOrders: number; lastLoginAt?: string | null;
}

const USER_SERVICE_LABELS: Record<string, string> = {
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
  goride: "Ride Ojek",
  gocar: "Ride Mobil",
  gosend: "Ride Kirim",
  goshop: "Ride Belanja",
  gofood: "Ride Makan",
  travel: "RIDE Travel",
  schedule: "RIDE Travel",
  charter: "RIDE Travel",
  rental: "RIDE Rental",
  warung: "Ride Makan",
  ride_auto: "Ride Auto",
  ride_service: "Ride Service",
  ride_wash: "Ride Wash",
  ride_barber: "Ride Barber",
  ride_inspection: "Ride Inspection",
  ride_towing: "Ride Towing",
};

const userServiceLabel = (serviceType: string) =>
  USER_SERVICE_LABELS[serviceType] ?? SERVICE_LABELS[serviceType] ?? serviceType;

const formatLastLogin = (value?: string | null) => value
  ? new Date(value).toLocaleString("id-ID", {
      timeZone: "Asia/Makassar",
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }) + " WITA"
  : "Belum pernah login";

const userOrderStatusLabel = (status: string) =>
  STATUS_LABELS[status] ?? ({
    completed: "Selesai",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
    no_show: "Tidak hadir",
    in_transit: "Dalam perjalanan",
    awaiting_customer_confirmation: "Menunggu konfirmasi pengguna",
    issue_reported: "Ada laporan masalah",
    pending_verification: "Menunggu verifikasi",
  } as Record<string, string>)[status] ?? status;

export default function Pengguna() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [selected, setSelected] = useState<PenggunaItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PenggunaItem | null>(null);
  const qc = useQueryClient();

  const { data } = useQuery<{ data: PenggunaItem[]; total: number }>({
    queryKey: ["admin-pengguna", page, search],
    queryFn: () => api.get(`/admin/pengguna?page=${page}&limit=20&search=${encodeURIComponent(search)}`),
    refetchInterval: 15_000,
  });

  const { data: detail } = useQuery<any>({
    queryKey: ["admin-pengguna-detail", selected?.id],
    queryFn: () => api.get(`/admin/pengguna/${selected!.id}`),
    enabled: !!selected,
    refetchInterval: 15_000,
  });

  const suspendMut = useMutation({
    mutationFn: ({ id, suspended }: { id: number; suspended: boolean }) =>
      api.patch(`/admin/pengguna/${id}/suspend`, { suspended }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-pengguna"] }); qc.invalidateQueries({ queryKey: ["admin-pengguna-detail"] }); },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => api.del(`/admin/pengguna/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-pengguna"] });
      setConfirmDelete(null);
      setSelected(null);
    },
  });

  const totalPages = data ? Math.ceil(data.total / 20) : 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Manajemen Pengguna</h1>
        <p className="text-sm text-gray-500">Total: {data?.total ?? "–"} pengguna terdaftar</p>
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
        <div className="relative max-w-sm">
          <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
          <input
            value={searchInput} onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { setSearch(searchInput); setPage(1); } }}
            placeholder="Cari nama / email... (Enter)"
            className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Nama & Email", "Telepon", "Status", "Total Order", "Login Terakhir", "Terdaftar", "Aksi"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {(data?.data ?? []).map(u => (
                <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-gray-900">{u.name}</div>
                    <div className="text-xs text-gray-400">{u.email}</div>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.phone || "-"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", u.isSuspended ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700")}>
                      {u.isSuspended ? "Disuspend" : "Aktif"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{u.totalOrders}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs whitespace-nowrap">{formatLastLogin(u.lastLoginAt)}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">{formatDate(u.createdAt)}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setSelected(u)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-[#1a3a5c]" title="Detail">
                      <Eye size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {!data?.data?.length && (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400 text-sm">Tidak ada data</td></tr>
              )}
            </tbody>
          </table>
        </div>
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
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-2xl">
              <div>
                <h2 className="font-bold text-gray-900">{selected.name}</h2>
                <p className="text-sm text-gray-500">{selected.email}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-2xl font-light">×</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[
                  ["Telepon", selected.phone || "-"],
                  ["Status", selected.isSuspended ? "Disuspend" : "Aktif"],
                  ["Total Order", String(selected.totalOrders)],
                  ["Login Terakhir", formatLastLogin(detail ? detail.lastLoginAt : selected.lastLoginAt)],
                  ["Terdaftar", formatDate(selected.createdAt)],
                ].map(([k, v]) => (
                  <div key={k} className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-0.5">{k}</p>
                    <p className="font-medium text-gray-800">{v}</p>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => suspendMut.mutate({ id: selected.id, suspended: !selected.isSuspended })}
                  className={cn("flex-1 py-2 rounded-lg text-sm font-medium transition-colors",
                    selected.isSuspended ? "bg-green-500 text-white hover:bg-green-600" : "bg-amber-500 text-white hover:bg-amber-600")}>
                  {selected.isSuspended ? "Aktifkan Akun" : "Suspend Akun"}
                </button>
                <button
                  onClick={() => setConfirmDelete(selected)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors">
                  <Trash2 size={15} /> Hapus
                </button>
              </div>

              {detail?.orders && detail.orders.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">Order Terbaru</h3>
                  <div className="space-y-1.5">
                    {detail.orders.slice(0, 5).map((o: any) => (
                      <div key={`${o.serviceType}-${o.id}`} className="bg-gray-50 rounded-lg px-3 py-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-gray-800">{userServiceLabel(o.serviceType)}</span>
                          <span className={cn("px-2 py-0.5 rounded-full font-medium", ["done", "completed"].includes(o.status) ? "bg-green-100 text-green-700" : ["rejected", "cancelled"].includes(o.status) ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600")}>
                            {userOrderStatusLabel(o.status)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-gray-500">
                          <span className="font-mono">No. {o.orderNo}</span>
                          <span>{o.createdAt ? formatDate(o.createdAt) : "-"}</span>
                          <span className="font-semibold text-gray-700">{rupiahFormat(o.totalAmount ?? 0)}</span>
                        </div>
                        <div className="border-t border-gray-200 pt-2 space-y-1">
                          <p className="text-gray-500">
                            <span className="font-semibold">Mitra:</span> <span className="font-semibold text-gray-800">{o.mitraName || "Belum ada mitra ditugaskan"}</span>
                          </p>
                          {o.merchantName && (
                            <p className="text-gray-500">
                              Warung: <span className="font-semibold text-gray-800">{o.merchantName}</span>
                            </p>
                          )}
                          {o.mitraPhone && <p className="text-gray-400">No. HP mitra: {o.mitraPhone}</p>}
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
                <h3 className="font-bold text-gray-900">Hapus Akun Permanen?</h3>
                <p className="text-sm text-gray-500 mt-0.5">{confirmDelete.name} • {confirmDelete.email}</p>
              </div>
            </div>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 mb-4">
              Tindakan ini <strong>tidak dapat dibatalkan</strong>. Seluruh data akun ini akan dibersihkan di semua layanan RIDE, termasuk <strong>{confirmDelete.totalOrders} riwayat order</strong>, booking Travel/Rental, chat, alamat, dokumen, dan notifikasi. Order dan chat terkait juga akan hilang dari riwayat pihak lain yang terlibat. Jika hanya ingin menonaktifkan sementara, gunakan <strong>Suspend</strong>.
            </div>
            {deleteMut.isError && <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-red-600 text-xs">{(deleteMut.error as any)?.message}</div>}
            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmDelete(null)} disabled={deleteMut.isPending}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-50">
                Batal
              </button>
              <button onClick={() => deleteMut.mutate(confirmDelete.id)} disabled={deleteMut.isPending}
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
