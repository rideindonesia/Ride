import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Save, Loader2, Plus, RefreshCw, Send } from "lucide-react";

interface SettingEntry { value: string; label: string }
type SettingsMap = Record<string, SettingEntry>;

const KEY_LABELS: Record<string, string> = {
  call_fee_bengkel_base: "Bengkel — Tarif Dasar (Rp)",
  call_fee_bengkel_per_km: "Bengkel — Per KM (Rp)",
  call_fee_barber_base: "Barber — Tarif Dasar (Rp)",
  call_fee_barber_per_km: "Barber — Per KM (Rp)",
  call_fee_cuci_base: "Cuci Motor — Tarif Dasar (Rp)",
  call_fee_cuci_per_km: "Cuci Motor — Per KM (Rp)",
  call_fee_elektronik_base: "Elektronik — Tarif Dasar (Rp)",
  call_fee_elektronik_per_km: "Elektronik — Per KM (Rp)",
  call_fee_inspeksi_base: "Inspeksi — Tarif Dasar (Rp)",
  call_fee_inspeksi_per_km: "Inspeksi — Per KM (Rp)",
  call_fee_towing_base: "Towing — Tarif Dasar (Rp)",
  call_fee_towing_per_km: "Towing — Per KM (Rp)",
  call_fee_gocar_base: "Ride Mobil — Biaya Awal (Rp)",
  call_fee_gocar_per_km: "Ride Mobil — Per KM (Rp)",
  motor_zone1_base: "Zona I — Tarif Minimum s/d 4 km (Rp)",
  motor_zone1_per_km: "Zona I — Per KM berikutnya (Rp)",
  motor_zone2_base: "Zona II (Jabodetabek) — Tarif Minimum s/d 4 km (Rp)",
  motor_zone2_per_km: "Zona II (Jabodetabek) — Per KM berikutnya (Rp)",
  motor_zone3_base: "Zona III — Tarif Minimum s/d 4 km (Rp)",
  motor_zone3_per_km: "Zona III — Per KM berikutnya (Rp)",
  motor_free_km: "Kurir Motor — KM tercakup tarif minimum",
  kirim_zone1_base: "RIDE Kirim — Zona I — Tarif Minimum s/d 4 km (Rp)",
  kirim_zone1_per_km: "RIDE Kirim — Zona I — Per KM berikutnya (Rp)",
  kirim_zone2_base: "RIDE Kirim — Zona II (Jabodetabek) — Tarif Minimum s/d 4 km (Rp)",
  kirim_zone2_per_km: "RIDE Kirim — Zona II (Jabodetabek) — Per KM berikutnya (Rp)",
  kirim_zone3_base: "RIDE Kirim — Zona III — Tarif Minimum s/d 4 km (Rp)",
  kirim_zone3_per_km: "RIDE Kirim — Zona III — Per KM berikutnya (Rp)",
  kirim_free_km: "RIDE Kirim — KM tercakup tarif minimum",
  belanja_zone1_base: "RIDE Belanja — Zona I — Tarif Minimum s/d 4 km (Rp)",
  belanja_zone1_per_km: "RIDE Belanja — Zona I — Per KM berikutnya (Rp)",
  belanja_zone2_base: "RIDE Belanja — Zona II (Jabodetabek) — Tarif Minimum s/d 4 km (Rp)",
  belanja_zone2_per_km: "RIDE Belanja — Zona II (Jabodetabek) — Per KM berikutnya (Rp)",
  belanja_zone3_base: "RIDE Belanja — Zona III — Tarif Minimum s/d 4 km (Rp)",
  belanja_zone3_per_km: "RIDE Belanja — Zona III — Per KM berikutnya (Rp)",
  belanja_free_km: "RIDE Belanja — KM tercakup tarif minimum",
  food_zone1_base: "RIDE Makan — Zona I — Tarif Minimum s/d 4 km (Rp)",
  food_zone1_per_km: "RIDE Makan — Zona I — Per KM berikutnya (Rp)",
  food_zone2_base: "RIDE Makan — Zona II (Jabodetabek) — Tarif Minimum s/d 4 km (Rp)",
  food_zone2_per_km: "RIDE Makan — Zona II (Jabodetabek) — Per KM berikutnya (Rp)",
  food_zone3_base: "RIDE Makan — Zona III — Tarif Minimum s/d 4 km (Rp)",
  food_zone3_per_km: "RIDE Makan — Zona III — Per KM berikutnya (Rp)",
  food_free_km: "RIDE Makan — KM tercakup tarif minimum",
  call_fee_free_km: "KM Gratis Jasa Panggilan (tidak ada biaya per km sebelum jarak ini)",
  biaya_layanan_admin: "Biaya Admin/Layanan Jasa Panggilan & Rental (Rp)",
  biaya_layanan_admin_trip: "Biaya Layanan Ride Mobil/Ojol/Makan/Kirim/Belanja (Rp)",
  platform_fee_pct: "Platform Fee Layanan Umum (%)",
  platform_fee_pct_trip: "Platform Fee Layanan Trip (%)",
  platform_fee_pct_rental: "Platform Fee RIDE Rental (%)",
  belanja_max_talangan: "Belanja — Batas Maksimal Talangan (Rp)",
};

const MAXIM_CITIES = [
  { key: "samarinda", label: "Samarinda" },
  { key: "balikpapan", label: "Balikpapan" },
];
const MAXIM_SERVICES = [
  { key: "goride", label: "Maxim Bike — Ojek, Kirim, Belanja & Makan" },
  { key: "gocar", label: "Maxim Car — Mobil" },
];
const MAXIM_SETTING_KEYS: string[] = [];
for (const city of MAXIM_CITIES) {
  for (const service of MAXIM_SERVICES) {
    const prefix = `market_total_${city.key}_${service.key}_`;
    const title = `${city.label} — ${service.label}`;
    const baseKey = prefix + "base";
    const perKmKey = prefix + "per_km";
    KEY_LABELS[baseKey] = `${title} — target total tarif Maxim 0–4 km (Rp; biaya layanan RIDE Rp1.000 sudah termasuk)`;
    KEY_LABELS[perKmKey] = `${title} — tambahan tarif Maxim per km setelah 4 km (Rp)`;
    MAXIM_SETTING_KEYS.push(baseKey, perKmKey);
  }
}

const SETTING_GROUPS = [
  {
    label: "Biaya Panggilan per Layanan",
    keys: [
      "call_fee_bengkel_base", "call_fee_bengkel_per_km",
      "call_fee_barber_base", "call_fee_barber_per_km",
      "call_fee_cuci_base", "call_fee_cuci_per_km",
      "call_fee_elektronik_base", "call_fee_elektronik_per_km",
      "call_fee_inspeksi_base", "call_fee_inspeksi_per_km",
      "call_fee_towing_base", "call_fee_towing_per_km",
    ],
  },
  {
    label: "Tarif Dasar Motor (fallback jika acuan Maxim belum diisi)",
    keys: [
      "motor_zone1_base", "motor_zone1_per_km",
      "motor_zone2_base", "motor_zone2_per_km",
      "motor_zone3_base", "motor_zone3_per_km",
      "motor_free_km",
    ],
  },
  {
    label: "Tarif Dasar Kirim (fallback jika acuan Maxim belum diisi)",
    keys: [
      "kirim_zone1_base", "kirim_zone1_per_km",
      "kirim_zone2_base", "kirim_zone2_per_km",
      "kirim_zone3_base", "kirim_zone3_per_km",
      "kirim_free_km",
    ],
  },
  {
    label: "Tarif Dasar Belanja (fallback jika acuan Maxim belum diisi)",
    keys: [
      "belanja_zone1_base", "belanja_zone1_per_km",
      "belanja_zone2_base", "belanja_zone2_per_km",
      "belanja_zone3_base", "belanja_zone3_per_km",
      "belanja_free_km",
    ],
  },
  {
    label: "Tarif Dasar Makan (fallback jika acuan Maxim belum diisi)",
    keys: [
      "food_zone1_base", "food_zone1_per_km",
      "food_zone2_base", "food_zone2_per_km",
      "food_zone3_base", "food_zone3_per_km",
      "food_free_km",
    ],
  },
  {
    label: "Ride Mobil (Tarif Flat Nasional)",
    keys: ["call_fee_gocar_base", "call_fee_gocar_per_km"],
  },
  {
    label: "Biaya & Fee Platform",
    keys: [
      "call_fee_free_km", "biaya_layanan_admin", "biaya_layanan_admin_trip",
      "platform_fee_pct", "platform_fee_pct_trip", "platform_fee_pct_rental",
      "belanja_max_talangan",
    ],
  },
  {
    label: "Acuan Tarif Maxim — Samarinda & Balikpapan",
    keys: MAXIM_SETTING_KEYS,
  },
];

export default function Settings() {
  const qc = useQueryClient();
  const { data: settings } = useQuery<SettingsMap>({ queryKey: ["settings"], queryFn: () => api.get("/admin/settings") });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const saveMut = useMutation({
    mutationFn: (data: Record<string, string>) => api.patch("/admin/settings", data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["settings"] }); setSaved(true); setTimeout(() => setSaved(false), 2000); },
  });

  const [adminForm, setAdminForm] = useState({ name: "", email: "", password: "" });
  const [adminSaved, setAdminSaved] = useState("");
  const createAdminMut = useMutation({
    mutationFn: (data: any) => api.post("/admin/accounts", data),
    onSuccess: (u: any) => { setAdminSaved(`Admin ${u.name} berhasil dibuat`); setAdminForm({ name: "", email: "", password: "" }); },
  });

  const { data: adminList } = useQuery<any[]>({ queryKey: ["admin-accounts"], queryFn: () => api.get("/admin/accounts") });

  // Seed admin shortcut
  const seedMut = useMutation({
    mutationFn: () => api.post("/seed/admin", {}),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-accounts"] }); },
  });

  const getValue = (key: string) => edits[key] ?? settings?.[key]?.value ?? "";
  const set = (key: string, val: string) => setEdits(e => ({ ...e, [key]: val }));

  // Broadcast notifikasi
  const [bcTitle, setBcTitle] = useState("");
  const [bcBody, setBcBody] = useState("");
  const [bcTarget, setBcTarget] = useState<"all" | "mitra" | "pengguna" | "merchant">("all");
  const [bcResult, setBcResult] = useState<{ sent: number } | null>(null);
  const broadcastMut = useMutation({
    mutationFn: () => api.post("/admin/broadcast", { title: bcTitle, body: bcBody, target: bcTarget }),
    onSuccess: (r: any) => { setBcResult(r); setBcTitle(""); setBcBody(""); setTimeout(() => setBcResult(null), 5000); },
  });

  const handleSave = () => {
    if (Object.keys(edits).length === 0) return;
    saveMut.mutate(edits);
    setEdits({});
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Pengaturan Sistem</h1>
          <p className="text-sm text-gray-500">Kelola tarif layanan dan konfigurasi platform</p>
        </div>
        <button
          onClick={handleSave}
          disabled={Object.keys(edits).length === 0 || saveMut.isPending}
          className="flex items-center gap-2 px-4 py-2 bg-[#1a7a6a] text-white rounded-lg text-sm font-medium hover:bg-[#15695b] disabled:opacity-50 transition-colors"
        >
          {saveMut.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          {saved ? "Tersimpan!" : "Simpan Perubahan"}
        </button>
      </div>

      {/* Setting Groups */}
      {SETTING_GROUPS.map(group => (
        <div key={group.label} className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 bg-gray-50">
            <h3 className="font-semibold text-gray-800 text-sm">{group.label}</h3>
          </div>
          <div className="p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {group.keys.map(key => (
                <div key={key}>
                  <label className="block text-xs font-medium text-gray-600 mb-1">{KEY_LABELS[key] ?? settings?.[key]?.label ?? key}</label>
                  <div className="relative">
                    <input
                      type="number" value={getValue(key)}
                      onChange={e => set(key, e.target.value)}
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a] transition-colors ${edits[key] !== undefined ? "border-[#1a7a6a] bg-green-50/30" : "border-gray-200"}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}

      {/* Note */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
        <p className="font-semibold mb-1">Catatan Penting</p>
        <p>Masukkan tarif normal Maxim yang sudah diverifikasi untuk kota dan jenis kendaraan yang sama; jangan gunakan harga promo. Nilai dasar 0–4 km adalah target total pengguna RIDE dan sudah termasuk biaya layanan RIDE Rp1.000; biaya tersebut ditampilkan terpisah dan tidak ditambahkan dua kali. Tambahan per km berlaku setelah 4 km. Bila nilai acuan Maxim masih 0, tarif otomatis tetap aktif dengan fallback batas bawah resmi Kaltim: layanan motor memakai Zona III Rp9.200 untuk 4 km pertama dan Rp2.300/km berikutnya; Ride Mobil memakai ASK Rp15.200 sampai 2 km pertama dan Rp5.000/km berikutnya. Fallback ini adalah batas bawah regulasi, bukan klaim kutipan tarif live Maxim. Komisi mitra RIDE tetap 3% dari tarif jasa mitra.</p>
      </div>

      {/* Admin Accounts */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
          <h3 className="font-semibold text-gray-800 text-sm">Akun Admin</h3>
          <button onClick={() => seedMut.mutate()} disabled={seedMut.isPending} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-[#1a3a5c] border border-gray-200 px-2.5 py-1 rounded-lg hover:border-[#1a3a5c] transition-colors">
            <RefreshCw size={12} className={seedMut.isPending ? "animate-spin" : ""} /> Init Admin Default
          </button>
        </div>
        <div className="p-5 space-y-5">
          {/* List */}
          <div className="space-y-2">
            {(adminList ?? []).map((a: any) => (
              <div key={a.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-4 py-2.5 text-sm">
                <div>
                  <p className="font-medium text-gray-800">{a.name}</p>
                  <p className="text-xs text-gray-400">{a.email}</p>
                </div>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">Admin</span>
              </div>
            ))}
          </div>

          {/* Create new admin */}
          <div className="border-t border-gray-100 pt-4">
            <p className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-1.5"><Plus size={14} /> Tambah Admin Baru</p>
            {adminSaved && <div className="mb-3 px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-green-700 text-xs">{adminSaved}</div>}
            {createAdminMut.isError && <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-red-600 text-xs">{(createAdminMut.error as any)?.message}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={adminForm.name} onChange={e => setAdminForm(f => ({ ...f, name: e.target.value }))} placeholder="Nama lengkap"
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a]" />
              <input type="email" value={adminForm.email} onChange={e => setAdminForm(f => ({ ...f, email: e.target.value }))} placeholder="Email"
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a]" />
              <input type="password" value={adminForm.password} onChange={e => setAdminForm(f => ({ ...f, password: e.target.value }))} placeholder="Password (min. 6 karakter)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a]" />
            </div>
            <button
              onClick={() => createAdminMut.mutate(adminForm)}
              disabled={!adminForm.name || !adminForm.email || !adminForm.password || createAdminMut.isPending}
              className="mt-3 px-4 py-2 bg-[#1a3a5c] text-white rounded-lg text-sm font-medium hover:bg-[#152f4d] disabled:opacity-50 transition-colors flex items-center gap-1.5"
            >
              {createAdminMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Tambah Admin
            </button>
          </div>
        </div>
      </div>

      {/* Broadcast Notifikasi */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
        <div className="flex items-center gap-2 mb-4">
          <Send size={16} className="text-[#1a7a6a]" />
          <h2 className="text-base font-bold text-gray-800">Broadcast Notifikasi</h2>
        </div>
        <p className="text-xs text-gray-500 mb-4">Kirim push notification ke pengguna yang sudah mengaktifkan notifikasi di browser mereka.</p>
        <div className="space-y-3 max-w-lg">
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">Target Penerima</label>
            <div className="flex gap-2">
              {[{ v: "all", l: "Semua" }, { v: "pengguna", l: "Konsumen" }, { v: "mitra", l: "Mitra" }, { v: "merchant", l: "Merchant" }].map(t => (
                <button key={t.v} onClick={() => setBcTarget(t.v as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${bcTarget === t.v ? "bg-[#1a3a5c] text-white border-[#1a3a5c]" : "bg-white text-gray-600 border-gray-200 hover:border-[#1a3a5c]"}`}>
                  {t.l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">Judul Notifikasi</label>
            <input value={bcTitle} onChange={e => setBcTitle(e.target.value)} placeholder="Contoh: Promo Spesial RIDE!"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a]" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 block mb-1">Isi Pesan</label>
            <textarea value={bcBody} onChange={e => setBcBody(e.target.value)} rows={3} placeholder="Isi pesan notifikasi yang akan diterima pengguna..."
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1a7a6a] resize-none" />
          </div>
          {bcResult && (
            <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              ✅ Notifikasi berhasil dikirim ke {bcResult.sent} perangkat
            </div>
          )}
          <button
            onClick={() => broadcastMut.mutate()}
            disabled={!bcTitle.trim() || !bcBody.trim() || broadcastMut.isPending}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#1a7a6a] text-white rounded-lg text-sm font-semibold hover:bg-[#156a5a] disabled:opacity-50 transition-colors"
          >
            {broadcastMut.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            {broadcastMut.isPending ? "Mengirim..." : "Kirim Notifikasi"}
          </button>
        </div>
      </div>
    </div>
  );
}
