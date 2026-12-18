import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, formatDatetime, rupiahFormat, SERVICE_LABELS, STATUS_LABELS, STATUS_COLORS } from "@/lib/api";
import { Search, Eye, ChevronLeft, ChevronRight, Star, MapPin, Car, Phone, Mail, CreditCard, Wrench, MessageSquare, Clock, User, Shield, Download, Package } from "lucide-react";
import { cn } from "@/lib/utils";

function exportToCSV(rows: any[], filename: string) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(","), ...rows.map(r => headers.map(h => {
    const v = r[h] ?? "";
    const s = String(v).replace(/"/g, '""');
    return s.includes(",") || s.includes("\n") || s.includes('"') ? `"${s}"` : s;
  }).join(","))];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

interface OrderItem {
  id: number; orderNo: string; serviceType: string; status: string;
  totalAmount: number; platformFee: number; pickupAddress: string;
  createdAt: string; updatedAt: string; penggunaId: number; mitraId: number | null;
  penggunaName: string; mitraName: string;
  trackingPhase: string | null; penggunaConfirmed: boolean;
  paymentConfirmedAt: string | null; merchantStatus: string | null;
  merchantReadyAt: string | null; destAddress: string | null;
}

interface LiveOrder {
  id: number; orderNo: string; serviceType: string; status: string;
  trackingPhase: string | null; penggunaConfirmed: boolean;
  paymentConfirmedAt: string | null; merchantStatus: string | null;
  merchantReadyAt: string | null; merchantId: number | null;
  foodTotal: number | null; orderItems: { name: string; qty: number; price: number; note?: string }[] | null;
  itemNote: string | null; recipientName: string | null; recipientPhone: string | null;
  vehicleType: string | null; vehicleModel: string | null; description: string | null;
  pickupAddress: string | null; destAddress: string | null;
  totalAmount: number | null; createdAt: string; updatedAt: string;
  penggunaId: number; mitraId: number | null;
  pengguna: { id: number; name: string; phone: string | null } | null;
  mitra: { id: number; name: string; phone: string | null } | null;
  merchant: { id: number; name: string; phone: string | null } | null;
}

interface OrderProgressFields {
  serviceType: string; status: string; trackingPhase?: string | null;
  penggunaConfirmed?: boolean; paymentConfirmedAt?: string | null;
  merchantStatus?: string | null;
}

interface OrderDetail extends OrderItem {
  vehicleType: string | null;
  vehicleModel: string | null;
  vehicleYear: string | null;
  damageCategories: string[] | null;
  description: string | null;
  destAddress: string | null;
  destLat: number | null;
  destLng: number | null;
  tripDistanceKm: number | null;
  recipientName: string | null;
  recipientPhone: string | null;
  itemNote: string | null;
  orderItems: { name: string; qty: number; price: number; note?: string }[] | null;
  foodTotal: number | null;
  merchantId: number | null;
  merchantStatus: string | null;
  merchantReadyAt: string | null;
  paymentConfirmedAt: string | null;
  penggunaPhotoPath: string | null;
  mitraProofPhotoPath: string | null;
  cancelReason: string | null;
  canceledBy: string | null;
  detailAlamat: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  trackingPhase: string | null;
  penggunaConfirmed: boolean;
  paymentData: {
    biayaJasa: number;
    biayaSparepart: number;
    biayaPanggilan: number;
    biayaLayanan: number;
    total: number;
    paymentMethod: string;
  } | null;
  rating: number | null;
  reviewComment: string | null;
  updatedAt: string;
  pengguna: { id: number; name: string; email: string; phone: string | null } | null;
  mitra: { id: number; name: string; email: string; phone: string | null; serviceType: string; operatingCity: string; mitraStatus: string } | null;
  merchant: { id: number; name: string; phone: string | null; address: string | null; operatingCity: string | null; status: string } | null;
}

const STATUS_OPTIONS = ["all", "pending", "accepted", "menuju", "tiba", "pengerjaan", "done", "cancelled"];
const SERVICE_OPTIONS = ["all", "bengkel", "barber", "cuci", "elektronik", "inspeksi", "towing", "goride", "gocar", "gosend", "goshop", "gofood"];

const TRACKING_LABELS: Record<string, string> = {
  menuju: "Mitra Menuju Lokasi",
  tiba: "Mitra Tiba di Lokasi",
  pengerjaan: "Sedang Mengerjakan Pesanan",
  selesai: "Pekerjaan Selesai",
};

const ADMIN_STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu Mitra",
  accepted: "Diterima Mitra",
  menuju: "Mitra Menuju Lokasi",
  tiba: "Mitra Tiba di Lokasi",
  pengerjaan: "Sedang Dikerjakan",
  done: "Selesai",
  cancelled: "Dibatalkan",
};

const MERCHANT_STATUS_LABELS: Record<string, string> = {
  menunggu: "Menunggu konfirmasi Warung",
  diterima: "Warung sedang menyiapkan pesanan",
  siap: "Pesanan siap",
  ditolak: "Pesanan ditolak Warung",
};

const getStatusLabel = (status: string) =>
  ADMIN_STATUS_LABELS[status] ?? STATUS_LABELS[status] ?? status;

function getCurrentStage(order: OrderProgressFields) {
  const legacyPhase = ["menuju", "tiba", "pengerjaan"].includes(order.status) ? order.status : null;
  if (order.status === "cancelled") return "Order dibatalkan";
  if (order.status === "done") return "Order selesai";
  if (legacyPhase) return TRACKING_LABELS[legacyPhase] ?? legacyPhase;
  if (order.status === "pending") return "Menunggu mitra menerima order";
  if (!order.penggunaConfirmed) return "Menunggu konfirmasi Pengguna";

  if (order.serviceType === "gofood") {
    if (order.merchantStatus === "menunggu") return "Menunggu konfirmasi Warung";
    if (order.merchantStatus === "diterima") return "Warung sedang menyiapkan pesanan";
    if (order.merchantStatus === "siap" && (order.trackingPhase ?? "menuju") === "menuju") {
      return "Pesanan siap • menunggu mitra mengantar";
    }
  }

  const phase = legacyPhase ?? order.trackingPhase ?? "menuju";
  if (phase === "selesai") {
    return order.paymentConfirmedAt
      ? "Pembayaran dikonfirmasi • menunggu penyelesaian mitra"
      : "Pekerjaan selesai • menunggu pembayaran";
  }
  return TRACKING_LABELS[phase] ?? "Tahap belum diperbarui";
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Tunai",
  transfer: "Transfer Bank",
};

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          size={16}
          className={i <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "text-gray-200 fill-gray-200"}
        />
      ))}
      <span className="ml-1 text-sm font-bold text-amber-600">{rating.toFixed(1)}</span>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 pb-1 border-b border-gray-100">
        <Icon size={14} className="text-[#1a7a6a]" />
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function InfoRow({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex justify-between items-start gap-2 py-1.5 border-b border-gray-50 last:border-0">
      <span className="text-xs text-gray-400 shrink-0 min-w-[110px]">{label}</span>
      <span className={cn("text-xs font-medium text-gray-800 text-right break-words", mono && "font-mono")}>{value ?? "–"}</span>
    </div>
  );
}

export default function Orders() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [serviceType, setServiceType] = useState("all");
  const [selected, setSelected] = useState<OrderItem | null>(null);
  const [exporting, setExporting] = useState(false);
  const qc = useQueryClient();

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (serviceType !== "all") params.set("serviceType", serviceType);
      const rows: any[] = await api.get(`/admin/orders/export?${params.toString()}`);
      const mapped = rows.map(r => ({
        "No. Order": r.orderNo,
        "Layanan": SERVICE_LABELS[r.serviceType] ?? r.serviceType,
        "Status": STATUS_LABELS[r.status] ?? r.status,
        "Konsumen": r.penggunaName ?? "",
        "Alamat": r.pickupAddress ?? "",
        "Total (Rp)": r.totalAmount ?? 0,
        "Platform Fee (Rp)": r.platformFee ?? 0,
        "Fee Lunas": r.isPlatformFeePaid ? "Ya" : "Tidak",
        "Tanggal": r.createdAt ? new Date(r.createdAt).toLocaleString("id-ID") : "",
      }));
      exportToCSV(mapped, `RIDE_Orders_${new Date().toISOString().slice(0,10)}.csv`);
    } finally { setExporting(false); }
  };

  const { data } = useQuery<{ data: OrderItem[]; total: number }>({
    queryKey: ["admin-orders", page, status, serviceType],
    queryFn: () => api.get(`/admin/orders?page=${page}&limit=20&status=${status}&serviceType=${serviceType}`),
    refetchInterval: 15000,
  });

  const { data: liveOrders = [], isError: liveOrdersError } = useQuery<LiveOrder[]>({
    queryKey: ["admin-orders-live"],
    queryFn: () => api.get("/admin/orders/live"),
    refetchInterval: 10000,
  });

  const { data: detail, isLoading: detailLoading } = useQuery<OrderDetail>({
    queryKey: ["admin-order-detail", selected?.id],
    queryFn: () => api.get(`/admin/orders/${selected!.id}`),
    enabled: !!selected,
    refetchInterval: selected ? 10000 : false,
  });

  const cancelMut = useMutation({
    mutationFn: (id: number) => api.patch(`/admin/orders/${id}/cancel`, {}),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-orders"] }); setSelected(null); },
  });

  const totalPages = data ? Math.ceil(data.total / 20) : 1;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Monitoring Order</h1>
          <p className="text-sm text-gray-500">Total: {data?.total ?? "–"} order • Refresh otomatis 15 detik</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a3a5c] text-white text-xs font-semibold hover:bg-[#1a2a4c] transition-colors disabled:opacity-60"
          >
            <Download size={13} />
            {exporting ? "Mengekspor..." : "Export CSV"}
          </button>
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span> Live
          </div>
        </div>
      </div>

      {/* Live active orders */}
      <section className="bg-white rounded-xl border border-emerald-100 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Order Berjalan</h2>
            <p className="text-xs text-gray-500">Order aktif dan tahap terbaru, diperbarui otomatis setiap 10 detik.</p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-50 text-emerald-700 px-3 py-1 text-xs font-bold">
            {liveOrders.length} aktif
          </span>
        </div>
        {liveOrdersError ? (
          <div className="rounded-lg bg-amber-50 border border-amber-100 py-5 text-center text-xs text-amber-800">
            Gagal memuat order aktif. Periksa koneksi Admin, lalu coba kembali.
          </div>
        ) : liveOrders.length > 0 ? (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {liveOrders.map(o => (
              <div key={o.id} className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono font-bold text-gray-700">{o.orderNo}</p>
                    <p className="text-xs text-gray-500">{SERVICE_LABELS[o.serviceType] ?? o.serviceType} • {formatDatetime(o.createdAt)}</p>
                  </div>
                  <span className="rounded-full bg-blue-50 text-blue-700 px-2 py-1 text-[11px] font-semibold">
                    {getStatusLabel(o.status)}
                  </span>
                </div>
                <div className="rounded-md bg-white border border-emerald-100 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Tahap saat ini</p>
                  <p className="text-sm font-bold text-gray-900">{getCurrentStage(o)}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div><p className="text-gray-400">Pengguna</p><p className="font-semibold text-gray-800">{o.pengguna?.name ?? "Tidak ditemukan"}</p>{o.pengguna?.phone && <p className="text-gray-500">{o.pengguna.phone}</p>}</div>
                  <div><p className="text-gray-400">Mitra</p><p className="font-semibold text-gray-800">{o.mitra?.name ?? "Belum menerima"}</p>{o.mitra?.phone && <p className="text-gray-500">{o.mitra.phone}</p>}</div>
                </div>
                {o.merchant?.name && <p className="text-xs text-gray-500">Warung: <span className="font-semibold text-gray-700">{o.merchant.name}</span></p>}
                {o.pickupAddress && <p className="text-xs text-gray-500 line-clamp-2">Lokasi: {o.pickupAddress}</p>}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-700">{rupiahFormat(o.totalAmount ?? 0)}</span>
                  <button onClick={() => setSelected({
                    id: o.id, orderNo: o.orderNo, serviceType: o.serviceType, status: o.status,
                    totalAmount: o.totalAmount ?? 0, platformFee: 0, pickupAddress: o.pickupAddress ?? "",
                    createdAt: o.createdAt, updatedAt: o.updatedAt, penggunaId: o.penggunaId, mitraId: o.mitraId,
                    penggunaName: o.pengguna?.name ?? "-", mitraName: o.mitra?.name ?? "-",
                    trackingPhase: o.trackingPhase, penggunaConfirmed: o.penggunaConfirmed,
                    paymentConfirmedAt: o.paymentConfirmedAt, merchantStatus: o.merchantStatus,
                    merchantReadyAt: o.merchantReadyAt, destAddress: o.destAddress,
                  })} className="text-xs font-semibold text-[#1a3a5c] hover:underline">
                    Lihat detail
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg bg-gray-50 py-6 text-center text-xs text-gray-400">
            Tidak ada order yang sedang berjalan saat ini.
          </div>
        )}
      </section>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div>
            <p className="text-xs text-gray-500 mb-1.5 font-medium">Status</p>
            <div className="flex flex-wrap gap-1.5">
              {STATUS_OPTIONS.map(s => (
                <button key={s} onClick={() => { setStatus(s); setPage(1); }}
                  className={cn("px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border",
                    status === s ? "bg-[#1a3a5c] text-white border-[#1a3a5c]" : "bg-white text-gray-600 border-gray-200 hover:border-[#1a3a5c]")}>
                  {s === "all" ? "Semua" : getStatusLabel(s)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1.5 font-medium">Layanan</p>
            <div className="flex flex-wrap gap-1.5">
              {SERVICE_OPTIONS.map(s => (
                <button key={s} onClick={() => { setServiceType(s); setPage(1); }}
                  className={cn("px-2.5 py-1 rounded-lg text-xs font-medium transition-colors border",
                    serviceType === s ? "bg-[#1a7a6a] text-white border-[#1a7a6a]" : "bg-white text-gray-600 border-gray-200 hover:border-[#1a7a6a]")}>
                  {s === "all" ? "Semua" : SERVICE_LABELS[s] ?? s}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {["Order No", "Layanan", "Pengguna", "Mitra", "Status", "Tahap Saat Ini", "Total", "Platform Fee", "Rating", "Waktu", "Aksi"].map(h => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {(data?.data ?? []).map(o => (
                <tr key={o.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-gray-600 whitespace-nowrap">{o.orderNo}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium">{SERVICE_LABELS[o.serviceType] ?? o.serviceType}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{o.penggunaName}</td>
                  <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{o.mitraName}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", STATUS_COLORS[o.status] ?? "bg-gray-100 text-gray-600")}>
                      {getStatusLabel(o.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3 min-w-[190px]">
                    <span className="text-xs font-semibold text-gray-700">{getCurrentStage(o)}</span>
                    <p className="text-[10px] text-gray-400 mt-0.5">{o.updatedAt ? formatDatetime(o.updatedAt) : "Belum ada pembaruan"}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{rupiahFormat(o.totalAmount ?? 0)}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{rupiahFormat(o.platformFee ?? 0)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {(o as any).rating != null ? (
                      <div className="flex items-center gap-0.5">
                        <Star size={12} className="fill-amber-400 text-amber-400" />
                        <span className="text-xs font-semibold text-amber-600">{Number((o as any).rating).toFixed(1)}</span>
                      </div>
                    ) : <span className="text-xs text-gray-300">–</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">{formatDatetime(o.createdAt)}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setSelected(o)} className="p-1.5 hover:bg-gray-100 rounded text-gray-500 hover:text-[#1a3a5c]">
                      <Eye size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {!data?.data?.length && (
                <tr><td colSpan={11} className="px-4 py-8 text-center text-gray-400 text-sm">Tidak ada order</td></tr>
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
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            {/* Header */}
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-start justify-between rounded-t-2xl z-10">
              <div>
                <h2 className="font-bold text-gray-900 font-mono text-sm">{selected.orderNo}</h2>
                <p className="text-xs text-gray-500 mt-0.5">{SERVICE_LABELS[selected.serviceType]} • {formatDatetime(selected.createdAt)}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-2xl font-light leading-none mt-0.5">×</button>
            </div>

            <div className="p-6 space-y-5">
              {detailLoading ? (
                <div className="py-8 text-center text-gray-400 text-sm animate-pulse">Memuat detail...</div>
              ) : (
                <>
                  {/* Status + Rating Row */}
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className={cn("inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold", STATUS_COLORS[selected.status] ?? "bg-gray-100 text-gray-600")}>
                      {STATUS_LABELS[selected.status] ?? selected.status}
                    </span>
                    {detail?.rating != null ? (
                      <div className="flex flex-col items-end gap-0.5">
                        <StarRating rating={detail.rating} />
                        {detail.reviewComment && (
                          <p className="text-xs text-gray-500 italic text-right max-w-[200px]">"{detail.reviewComment}"</p>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400 italic">Belum ada rating</span>
                    )}
                  </div>

                  {/* Pengguna */}
                  <Section icon={User} title="Pengguna">
                    <div className="bg-gray-50 rounded-lg px-3 py-2">
                      <InfoRow label="Nama" value={detail?.pengguna?.name ?? selected.penggunaName} />
                      <InfoRow label="Email" value={detail?.pengguna?.email} />
                      <InfoRow label="No. HP" value={detail?.pengguna?.phone} />
                    </div>
                  </Section>

                  {/* Mitra */}
                  <Section icon={Shield} title="Mitra">
                    {detail?.mitra ? (
                      <div className="bg-gray-50 rounded-lg px-3 py-2">
                        <InfoRow label="Nama" value={detail.mitra.name} />
                        <InfoRow label="Email" value={detail.mitra.email} />
                        <InfoRow label="No. HP" value={detail.mitra.phone} />
                        <InfoRow label="Layanan" value={SERVICE_LABELS[detail.mitra.serviceType] ?? detail.mitra.serviceType} />
                        <InfoRow label="Kota Operasi" value={detail.mitra.operatingCity} />
                        <InfoRow label="Status Mitra" value={
                          <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium",
                            detail.mitra.mitraStatus === "approved" ? "bg-green-100 text-green-700" :
                            detail.mitra.mitraStatus === "pending" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700")}>
                            {detail.mitra.mitraStatus}
                          </span>
                        } />
                      </div>
                    ) : (
                      <div className="bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-400">Belum ada mitra yang menerima</div>
                    )}
                  </Section>

                  {/* Lokasi */}
                  <Section icon={MapPin} title="Lokasi Penjemputan">
                    <div className="bg-gray-50 rounded-lg px-3 py-2">
                      <InfoRow label="Alamat" value={detail?.pickupAddress ?? selected.pickupAddress} />
                      {detail?.detailAlamat && <InfoRow label="Detail Alamat" value={detail.detailAlamat} />}
                      {detail?.destAddress && <InfoRow label="Alamat Tujuan" value={detail.destAddress} />}
                      {detail?.tripDistanceKm != null && <InfoRow label="Jarak Perjalanan" value={`${Number(detail.tripDistanceKm).toFixed(1)} km`} />}
                      {detail?.pickupLat != null && detail?.pickupLng != null && (
                        <InfoRow label="Koordinat Jemput" value={`${detail.pickupLat.toFixed(6)}, ${detail.pickupLng.toFixed(6)}`} mono />
                      )}
                      {detail?.destLat != null && detail?.destLng != null && (
                        <InfoRow label="Koordinat Tujuan" value={`${detail.destLat.toFixed(6)}, ${detail.destLng.toFixed(6)}`} mono />
                      )}
                    </div>
                  </Section>

                  {/* Info Kendaraan (jika ada) */}
                  {(detail?.vehicleType || detail?.vehicleModel) && (
                    <Section icon={Car} title="Informasi Kendaraan">
                      <div className="bg-gray-50 rounded-lg px-3 py-2">
                        {detail.vehicleType && <InfoRow label="Jenis Kendaraan" value={detail.vehicleType} />}
                        {detail.vehicleModel && <InfoRow label="Model" value={detail.vehicleModel} />}
                        {detail.vehicleYear && <InfoRow label="Tahun" value={detail.vehicleYear} />}
                        {detail.damageCategories && detail.damageCategories.length > 0 && (
                          <InfoRow label="Kategori Masalah" value={detail.damageCategories.join(", ")} />
                        )}
                        {detail.description && <InfoRow label="Deskripsi" value={detail.description} />}
                      </div>
                    </Section>
                  )}

                  {(detail?.recipientName || detail?.recipientPhone || detail?.itemNote || detail?.orderItems?.length) && (
                    <Section icon={Package} title="Rincian Barang / Penerima">
                      <div className="bg-gray-50 rounded-lg px-3 py-2">
                        {detail?.recipientName && <InfoRow label="Nama Penerima" value={detail.recipientName} />}
                        {detail?.recipientPhone && <InfoRow label="No. Penerima" value={detail.recipientPhone} />}
                        {detail?.itemNote && <InfoRow label="Catatan" value={detail.itemNote} />}
                        {detail?.orderItems?.map((item, index) => (
                          <InfoRow key={index} label={`${item.name} × ${item.qty}`} value={rupiahFormat(item.price * item.qty)} />
                        ))}
                        {detail?.foodTotal != null && <InfoRow label="Total makanan" value={rupiahFormat(detail.foodTotal)} />}
                      </div>
                    </Section>
                  )}

                  {/* Fase Tracking */}
                  <Section icon={Clock} title="Tahap dan Progres Order">
                <div className="bg-gray-50 rounded-lg px-3 py-3 space-y-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide font-semibold text-gray-400">Posisi sekarang</p>
                    <p className="text-sm font-bold text-gray-900">{getCurrentStage(detail ?? selected)}</p>
                  </div>
                  {detail?.status === "accepted" && detail?.penggunaConfirmed && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {["menuju", "tiba", "pengerjaan", "selesai"].map((phase, index) => {
                        const currentPhase = detail.trackingPhase ?? "menuju";
                        const currentIndex = ["menuju", "tiba", "pengerjaan", "selesai"].indexOf(currentPhase);
                        const done = currentIndex >= index;
                        return <div key={phase} className={cn("rounded-md px-2 py-2 text-center border", done ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-white border-gray-200 text-gray-400")}>
                          <p className="text-[10px] font-bold">{done ? "✓" : index + 1}</p>
                          <p className="text-[10px] font-semibold mt-1">{TRACKING_LABELS[phase]}</p>
                        </div>;
                      })}
                    </div>
                  )}
                  <InfoRow label="Konfirmasi Pengguna" value={detail?.penggunaConfirmed ? "Sudah ✓" : "Belum"} />
                  <InfoRow label="Konfirmasi pembayaran" value={detail?.paymentConfirmedAt ? formatDatetime(detail.paymentConfirmedAt) : "Belum dikonfirmasi"} />
                  <InfoRow label="Tahap Warung" value={detail?.merchantStatus ? MERCHANT_STATUS_LABELS[detail.merchantStatus] ?? detail.merchantStatus : "Tidak berlaku"} />
                  <InfoRow label="Terakhir diperbarui" value={detail?.updatedAt ? formatDatetime(detail.updatedAt) : "–"} />
                </div>
              </Section>

                  {(detail?.cancelReason || detail?.canceledBy) && (
                    <Section icon={Shield} title="Informasi Pembatalan">
                      <div className="bg-red-50 rounded-lg px-3 py-2">
                        <InfoRow label="Dibatalkan oleh" value={detail.canceledBy ?? "Tidak diketahui"} />
                        <InfoRow label="Alasan" value={detail.cancelReason ?? "Tidak ada keterangan"} />
                      </div>
                    </Section>
                  )}

                  {detail?.merchant && (
                    <Section icon={Package} title="Informasi Warung">
                      <div className="bg-gray-50 rounded-lg px-3 py-2">
                        <InfoRow label="Nama Warung" value={detail.merchant.name} />
                        <InfoRow label="No. HP" value={detail.merchant.phone} />
                        <InfoRow label="Alamat" value={detail.merchant.address} />
                        <InfoRow label="Kota Operasi" value={detail.merchant.operatingCity} />
                        <InfoRow label="Status Warung" value={detail.merchant.status} />
                      </div>
                    </Section>
                  )}

                  {/* Rincian Pembayaran */}
                  <Section icon={CreditCard} title="Rincian Pembayaran">
                    <div className="bg-gray-50 rounded-lg px-3 py-2">
                      {detail?.paymentData ? (
                        <>
                          <InfoRow label="Biaya Panggilan" value={rupiahFormat(detail.paymentData.biayaPanggilan)} />
                          <InfoRow label="Biaya Jasa" value={rupiahFormat(detail.paymentData.biayaJasa)} />
                          {detail.paymentData.biayaSparepart > 0 && (
                            <InfoRow label="Biaya Sparepart" value={rupiahFormat(detail.paymentData.biayaSparepart)} />
                          )}
                          <InfoRow label="Biaya Layanan Admin" value={rupiahFormat(detail.paymentData.biayaLayanan)} />
                          <div className="border-t border-gray-200 mt-1.5 pt-1.5">
                            <InfoRow label="Total Dibayar" value={<span className="font-bold text-[#1a3a5c]">{rupiahFormat(detail.paymentData.total)}</span>} />
                            <InfoRow label="Metode Pembayaran" value={PAYMENT_METHOD_LABELS[detail.paymentData.paymentMethod] ?? detail.paymentData.paymentMethod} />
                          <InfoRow label="Konfirmasi Pembayaran" value={detail.paymentConfirmedAt ? formatDatetime(detail.paymentConfirmedAt) : "Belum dikonfirmasi"} />
                          </div>
                        </>
                      ) : (
                        <>
                          <InfoRow label="Total" value={<span className="font-bold text-[#1a3a5c]">{rupiahFormat(selected.totalAmount ?? 0)}</span>} />
                          <InfoRow label="Platform Fee" value={rupiahFormat(selected.platformFee ?? 0)} />
                          <p className="text-xs text-gray-400 pt-1 italic">Rincian pembayaran belum tersedia</p>
                        </>
                      )}
                    </div>
                  </Section>

                  {/* Platform Fee Box */}
                  <div className="rounded-lg bg-[#1a3a5c]/5 border border-[#1a3a5c]/10 px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#1a3a5c]/70 font-medium">Platform Fee (Pendapatan RIDE)</p>
                      <p className="text-lg font-bold text-[#1a3a5c]">{rupiahFormat(detail?.platformFee ?? selected.platformFee ?? 0)}</p>
                    </div>
                    <Wrench size={24} className="text-[#1a3a5c]/20" />
                  </div>

                  {/* Review */}
                  {detail?.reviewComment && (
                    <Section icon={MessageSquare} title="Ulasan Pengguna">
                      <div className="bg-amber-50 border border-amber-100 rounded-lg px-4 py-3">
                        {detail.rating != null && (
                          <div className="mb-2"><StarRating rating={detail.rating} /></div>
                        )}
                        <p className="text-sm text-gray-700 italic">"{detail.reviewComment}"</p>
                      </div>
                    </Section>
                  )}

                  {/* Cancel button */}
                  {(selected.status === "pending" || selected.status === "accepted") && (
                    <button onClick={() => cancelMut.mutate(selected.id)} disabled={cancelMut.isPending}
                      className="w-full py-2.5 rounded-lg text-sm font-medium bg-red-500 text-white hover:bg-red-600 transition-colors disabled:opacity-50">
                      {cancelMut.isPending ? "Membatalkan..." : "Batalkan Order Ini"}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
