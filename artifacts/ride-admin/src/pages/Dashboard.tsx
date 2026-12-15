import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Link } from "wouter";
import { api, rupiahFormat, SERVICE_LABELS, SERVICE_COLORS } from "@/lib/api";
import { StatCard } from "@/components/StatCard";
import { ShoppingBag, Wallet, Users, Wrench, Activity, Radio, Store, CreditCard, MessageSquareWarning, ArrowRight } from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend
} from "recharts";
import { io as socketIO, type Socket } from "socket.io-client";

// Hook: connect admin to socket.io room:admin and invalidate queries on order events
function useAdminSocket() {
  const qc = useQueryClient();
  const socketRef = useRef<Socket | null>(null);
  useEffect(() => {
    const socket = socketIO({ path: "/api/socket.io", transports: ["websocket", "polling"] });
    socketRef.current = socket;
    socket.on("connect", () => {
      socket.emit("identify", { userId: 0, role: "admin" });
    });
    socket.on("admin:order_update", () => {
      qc.invalidateQueries({ queryKey: ["live-orders"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    });
    return () => { socket.disconnect(); };
  }, [qc]);
}

interface LiveOrder {
  id: number;
  orderNo: string;
  serviceType: string;
  status: string;
  pickupAddress: string | null;
  totalAmount: number | null;
  createdAt: string;
  pengguna: { id: number; name: string; phone: string | null } | null;
  mitra: { id: number; name: string } | null;
}

const STATUS_LIVE: Record<string, { label: string; color: string; dot: string }> = {
  pending: { label: "Menunggu Mitra", color: "#d97706", dot: "#f59e0b" },
  accepted: { label: "Mitra Menuju", color: "#1a7a6a", dot: "#1a7a6a" },
};

function LiveOrdersWidget() {
  const { data: liveOrders } = useQuery<LiveOrder[]>({
    queryKey: ["live-orders"],
    queryFn: () => api.get("/admin/orders/live"),
    refetchInterval: 10000,
  });

  const count = liveOrders?.length ?? 0;

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Radio size={15} className="text-rose-500 animate-pulse" />
          <h3 className="text-sm font-semibold text-gray-700">Order Aktif Sekarang</h3>
        </div>
        <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${count > 0 ? "bg-rose-50 text-rose-600" : "bg-gray-100 text-gray-400"}`}>
          {count} order
        </span>
      </div>

      {count === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-gray-400">
          <Activity size={28} className="mb-2 opacity-30" />
          <p className="text-xs">Tidak ada order aktif saat ini</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-50 max-h-64 overflow-y-auto">
          {liveOrders!.map(o => {
            const st = STATUS_LIVE[o.status] ?? STATUS_LIVE.pending;
            const elapsed = Math.floor((Date.now() - new Date(o.createdAt).getTime()) / 60000);
            return (
              <div key={o.id} className="px-5 py-3 flex items-start gap-3 hover:bg-gray-50/40 transition-colors">
                <div className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0 animate-pulse" style={{ background: st.dot }} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-gray-500">{o.orderNo}</span>
                    <span className="text-xs font-medium" style={{ color: st.color }}>{st.label}</span>
                  </div>
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {SERVICE_LABELS[o.serviceType] ?? o.serviceType}
                    {o.pengguna ? ` · ${o.pengguna.name}` : ""}
                  </p>
                  {o.mitra && (
                    <p className="text-xs text-gray-400 truncate">Mitra: {o.mitra.name}</p>
                  )}
                  {o.pickupAddress && (
                    <p className="text-xs text-gray-400 truncate">{o.pickupAddress}</p>
                  )}
                </div>
                <span className="text-xs text-gray-300 flex-shrink-0 mt-0.5">+{elapsed}m</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="px-5 py-2 border-t border-gray-50 text-xs text-gray-400 text-center">
        Auto-refresh setiap 10 detik
      </div>
    </div>
  );
}

function AdminTaskCard({
  title,
  count,
  error,
  description,
  href,
  icon: Icon,
}: {
  title: string;
  count: number | undefined;
  error: boolean;
  description: string;
  href: string;
  icon: any;
}) {
  const countLabel = error ? "Gagal dimuat" : count === undefined ? "Memuat…" : count.toLocaleString("id-ID");
  const helper = error
    ? "Periksa koneksi, lalu buka menu terkait."
    : count === undefined
      ? "Mengambil data terbaru."
      : count === 0
        ? "Tidak ada antrean saat ini."
        : "Perlu ditindaklanjuti.";

  return (
    <Link href={href}>
      <a className="group block bg-white rounded-xl border border-gray-100 shadow-sm p-4 hover:border-[#1a7a6a]/40 hover:shadow-md transition-all">
        <div className="flex items-start justify-between gap-3">
          <div className="w-9 h-9 rounded-lg bg-gray-50 text-[#1a7a6a] flex items-center justify-center">
            <Icon size={18} />
          </div>
          <ArrowRight size={16} className="text-gray-300 group-hover:text-[#1a7a6a] transition-colors" />
        </div>
        <p className="text-sm font-semibold text-gray-800 mt-3">{title}</p>
        <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">{countLabel}</p>
        <p className="text-xs text-gray-500 mt-1">{description}</p>
        <p className="text-xs text-gray-400 mt-2">{helper}</p>
      </a>
    </Link>
  );
}

interface Stats {
  ordersToday: number; ordersWeek: number; ordersMonth: number; totalOrders: number;
  totalPlatformFee: number; weekPlatformFee: number; monthPlatformFee: number; pendingMitra: number;
  totalMitra: number; onlineMitra: number; totalPengguna: number; newPenggunaWeek: number; activeOrders: number;
}

export default function Dashboard() {
  useAdminSocket();
  const { data: stats } = useQuery<Stats>({ queryKey: ["dashboard-stats"], queryFn: () => api.get("/admin/dashboard/stats") });
  const { data: ordersChart } = useQuery<{ date: string; count: number }[]>({ queryKey: ["chart-orders"], queryFn: () => api.get("/admin/dashboard/chart/orders") });
  const { data: revenueChart } = useQuery<{ date: string; revenue: number }[]>({ queryKey: ["chart-revenue"], queryFn: () => api.get("/admin/dashboard/chart/revenue") });
  const { data: byService } = useQuery<{ serviceType: string; count: number; fee: number }[]>({ queryKey: ["chart-service"], queryFn: () => api.get("/admin/dashboard/chart/by-service") });

  // Ringkasan antrean admin. Semua memakai endpoint baca yang sudah tersedia.
  const pendingMitraQuery = useQuery<{ total: number }>({
    queryKey: ["admin-task-pending-mitra"],
    queryFn: () => api.get("/admin/mitra?page=1&limit=1&status=pending"),
    refetchInterval: 30000,
  });
  const pendingWarungQuery = useQuery<{ applications: unknown[] }>({
    queryKey: ["admin-task-pending-warung"],
    queryFn: () => api.get("/admin/merchant-applications?status=pending"),
    refetchInterval: 30000,
  });
  const pendingFeePaymentsQuery = useQuery<{ id: number }[]>({
    queryKey: ["admin-task-pending-fee-payments"],
    queryFn: () => api.get("/admin/keuangan/fee-payments?status=pending"),
    refetchInterval: 30000,
  });
  const unresolvedTicketsQuery = useQuery<number>({
    queryKey: ["admin-task-unresolved-tickets"],
    queryFn: async () => {
      const [open, inProgress] = await Promise.all([
        api.get<{ total: number }>("/admin/reports?status=open&page=1&limit=1"),
        api.get<{ total: number }>("/admin/reports?status=in_progress&page=1&limit=1"),
      ]);
      return (open.total ?? 0) + (inProgress.total ?? 0);
    },
    refetchInterval: 30000,
  });

  const fmtD = (d: string) => new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short" });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-0.5">Pusat kendali operasional dan pekerjaan admin RIDE.</p>
      </div>

      {/* Ringkasan angka utama */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        <StatCard title="Order Hari Ini" value={stats?.ordersToday ?? "–"} subtitle="Selesai; tidak termasuk RIDE Travel" icon={ShoppingBag} color="#1a7a6a" />
        <StatCard title="Order Bulan Ini" value={stats?.ordersMonth ?? "–"} subtitle="Selesai; tidak termasuk RIDE Travel" icon={ShoppingBag} color="#1a3a5c" />
        <StatCard title="Platform Fee Bulan Ini" value={stats ? rupiahFormat(stats.monthPlatformFee) : "–"} subtitle="Fee order selesai bulan ini; tidak termasuk RIDE Travel" icon={Wallet} color="#f59e0b" />
        <StatCard title="Akumulasi Fee Order" value={stats ? rupiahFormat(stats.totalPlatformFee) : "–"} subtitle={`Dari ${stats?.totalOrders ?? 0} order selesai; tidak termasuk RIDE Travel`} icon={Wallet} color="#8b5cf6" />
        <StatCard title="Mitra Disetujui" value={stats?.totalMitra ?? "–"} subtitle="Jumlah mitra dengan status disetujui" icon={Wrench} color="#1a7a6a" />
        <StatCard title="Mitra Sedang Online" value={stats?.onlineMitra ?? "–"} subtitle="Sedang aktif menerima pesanan" icon={Activity} color="#22c55e" />
        <StatCard title="Pengguna Terdaftar" value={stats?.totalPengguna ?? "–"} subtitle={`+${stats?.newPenggunaWeek ?? 0} minggu ini`} icon={Users} color="#1a3a5c" />
        <StatCard title="Order Aktif" value={stats?.activeOrders ?? "–"} subtitle="Order layanan utama yang masih aktif" icon={Activity} color="#ec4899" />
      </div>

      {/* Antrean tindakan admin */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">Perlu Tindakan Admin</h2>
            <p className="text-xs text-gray-500 mt-0.5">Daftar pekerjaan yang masih menunggu penanganan.</p>
          </div>
          <span className="text-xs text-gray-400">Pembaruan otomatis 30 detik</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <AdminTaskCard
            title="Verifikasi Mitra"
            count={pendingMitraQuery.data?.total}
            error={pendingMitraQuery.isError}
            description="Pendaftaran mitra menunggu keputusan."
            href="/mitra"
            icon={Wrench}
          />
          <AdminTaskCard
            title="Pendaftaran Warung"
            count={pendingWarungQuery.data?.applications?.length}
            error={pendingWarungQuery.isError}
            description="Lamaran warung yang belum diproses."
            href="/warung"
            icon={Store}
          />
          <AdminTaskCard
            title="Setoran Platform Fee"
            count={pendingFeePaymentsQuery.data?.length}
            error={pendingFeePaymentsQuery.isError}
            description="Bukti pembayaran mitra menunggu verifikasi."
            href="/keuangan"
            icon={CreditCard}
          />
          <AdminTaskCard
            title="Keluhan & Tiket"
            count={unresolvedTicketsQuery.data}
            error={unresolvedTicketsQuery.isError}
            description="Laporan yang belum dinyatakan selesai."
            href="/tiket"
            icon={MessageSquareWarning}
          />
        </div>
      </section>

      {/* Live Orders Widget */}
      <LiveOrdersWidget />

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Order Selesai — 14 Hari Terakhir (di luar Travel)</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={ordersChart ?? []}>
              <defs>
                <linearGradient id="colorOrders" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1a7a6a" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#1a7a6a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tickFormatter={fmtD} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v) => [v, "Order"]} labelFormatter={fmtD} />
              <Area type="monotone" dataKey="count" stroke="#1a7a6a" fill="url(#colorOrders)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Platform Fee Order — 14 Hari Terakhir (di luar Travel)</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={revenueChart ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tickFormatter={fmtD} tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: any) => [rupiahFormat(Number(v)), "Platform Fee"]} labelFormatter={fmtD} />
              <Bar dataKey="revenue" fill="#1a3a5c" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Charts row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Order Layanan Utama per Jenis Layanan</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={byService?.map(s => ({ ...s, name: SERVICE_LABELS[s.serviceType] ?? s.serviceType })) ?? []} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                {(byService ?? []).map((_, i) => <Cell key={i} fill={SERVICE_COLORS[i % SERVICE_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => [v, "Order"]} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">Platform Fee Order per Jenis Layanan</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={byService?.map(s => ({ ...s, name: SERVICE_LABELS[s.serviceType] ?? s.serviceType })) ?? []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={70} />
              <Tooltip formatter={(v: any) => [rupiahFormat(Number(v)), "Platform Fee"]} />
              <Bar dataKey="fee" radius={[0, 4, 4, 0]}>
                {(byService ?? []).map((_, i) => <Cell key={i} fill={SERVICE_COLORS[i % SERVICE_COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
