import { useState } from "react";

const TEAM = [
  {
    name: "Dira Kurniawan",
    role: "Founder & CTO",
    sub: "Founder & CTO PT Alvi Utama Karya",
    desc: "Membangun dan memimpin pengembangan teknologi serta inovasi platform Ride untuk menghubungkan masyarakat Indonesia dengan layanan profesional berkualitas",
    initials: "DK",
    color: "#2563eb",
    bg: "#eff6ff",
    border: "#bfdbfe",
    photo: "/images/cto-dira-kurniawan.jpg",
  },
  {
    name: "Coming Soon",
    role: "Chief Operating Officer",
    sub: "COO PT Alvi Utama Karya",
    desc: "Mengawasi operasional harian dan memastikan efisiensi layanan di seluruh platform",
    initials: "COO",
    color: "#0d9488",
    bg: "#f0fdfa",
    border: "#99f6e4",
    photo: null,
  },
  {
    name: "Coming Soon",
    role: "Chief Marketing Officer",
    sub: "CMO PT Alvi Utama Karya",
    desc: "Memimpin strategi pemasaran dan brand awareness untuk pertumbuhan platform",
    initials: "CMO",
    color: "#7c3aed",
    bg: "#f5f3ff",
    border: "#ddd6fe",
    photo: null,
  },
  {
    name: "Coming Soon",
    role: "Chief Financial Officer",
    sub: "CFO PT Alvi Utama Karya",
    desc: "Mengelola keuangan perusahaan dan memastikan keberlanjutan finansial platform",
    initials: "CFO",
    color: "#059669",
    bg: "#ecfdf5",
    border: "#a7f3d0",
    photo: null,
  },
];

const TECH = [
  { name: "React", desc: "Frontend Framework" },
  { name: "TypeScript", desc: "Type Safety" },
  { name: "Node.js", desc: "Backend Runtime" },
  { name: "PostgreSQL", desc: "Database" },
  { name: "Socket.io", desc: "Real-time" },
  { name: "Tailwind CSS", desc: "Styling" },
  { name: "Railway", desc: "Cloud Hosting" },
  { name: "Fazpass", desc: "OTP Verifikasi" },
];

export default function TentangRide() {
  const [activeCard, setActiveCard] = useState(0);
  const [caraKerjaTab, setCaraKerjaTab] = useState<"pengguna" | "mitra">("pengguna");

  const caraKerjaPengguna = [
    { no: "1", title: "Pilih Layanan", desc: "Pilih jenis layanan yang Anda butuhkan dari kategori layanan aktif yang tersedia." },
    { no: "2", title: "Konfirmasi Lokasi", desc: "Pastikan lokasi Anda akurat agar mitra bisa menemukan Anda dengan mudah." },
    { no: "3", title: "Mitra Datang ke Lokasi", desc: "Mitra terdekat yang tersedia akan menerima dan datang ke lokasi Anda." },
    { no: "4", title: "Layanan Selesai & Bayar", desc: "Setelah layanan selesai, lakukan pembayaran sesuai biaya yang disepakati." },
    { no: "5", title: "Beri Ulasan", desc: "Bantu mitra dan pengguna lain dengan memberikan rating dan ulasan jujur." },
  ];

  const caraKerjaMitra = [
    { no: "1", title: "Daftar & Verifikasi", desc: "Daftar sebagai mitra, lengkapi profil, dan verifikasi dokumen KTP untuk mulai menerima order." },
    { no: "2", title: "Aktifkan Status Online", desc: "Hidupkan status online agar sistem bisa mengirimkan order baru yang masuk di sekitar lokasi Anda." },
    { no: "3", title: "Terima & Konfirmasi Order", desc: "Terima notifikasi order dari pengguna, konfirmasi dan segera berangkat ke lokasi pelanggan." },
    { no: "4", title: "Kerjakan Layanan", desc: "Lakukan pekerjaan sesuai permintaan pelanggan secara profesional dan tepat waktu." },
    { no: "5", title: "Selesaikan & Dapatkan Penghasilan", desc: "Setelah pelanggan mengkonfirmasi selesai, saldo otomatis masuk ke dompet Anda." },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#f4f7fb", fontFamily: "'Inter', sans-serif", overflowY: "auto" }}>
      <div style={{ background: "#fff", borderBottom: "1px solid #eef2f7", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={() => window.history.back()} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 22, padding: 0, color: "#1a2a3a" }}>←</button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: "#1a2a3a" }}>Tentang RIDE</div>
          <div style={{ fontSize: 11, color: "#9aa5b4" }}>PT. Alvi Utama Karya</div>
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "20px 16px 40px" }}>

        {/* Header Brand */}
        <div style={{ background: "linear-gradient(135deg, #1a3a5c, #2563eb)", borderRadius: 20, padding: "32px 24px", textAlign: "center", marginBottom: 16, color: "#fff" }}>
          <div style={{ fontSize: 48, fontWeight: 900, letterSpacing: -2, marginBottom: 8 }}>RIDE</div>
          <div style={{ fontSize: 16, fontWeight: 600, opacity: 0.9 }}>Super App Jasa Panggilan</div>
          <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>Versi 1.0.0 · Balikpapan, Indonesia</div>
        </div>

        {/* Dibuat dengan cinta */}
        <div style={{ background: "#fff", borderRadius: 16, padding: "24px 20px", boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16, textAlign: "center" }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🤍</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#1a2a3a", marginBottom: 8 }}>Dibuat dengan ❤️</div>
          <div style={{ fontSize: 13, color: "#7a8a9a", lineHeight: 1.6, maxWidth: 280, margin: "0 auto" }}>
            Ride adalah platform yang dibangun untuk menghubungkan masyarakat Indonesia dengan layanan profesional yang berkualitas.
          </div>
        </div>

        {/* Tim Pengembang */}
        <div style={{ background: "#fff", borderRadius: 16, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px 8px", display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 18 }}>👥</span>
            <div style={{ fontSize: 14, fontWeight: 800, color: "#1a2a3a" }}>Tim Pengembang</div>
          </div>

          {/* Carousel */}
          <div style={{ overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
            <div style={{ display: "flex", gap: 12, padding: "8px 20px 16px", width: "max-content" }}>
              {TEAM.map((member, i) => (
                <div
                  key={i}
                  onClick={() => setActiveCard(i)}
                  style={{
                    width: 200,
                    background: member.bg,
                    borderRadius: 16,
                    padding: 16,
                    border: `2px solid ${activeCard === i ? member.color : member.border}`,
                    cursor: "pointer",
                    transition: "border-color 0.2s",
                    textAlign: "center",
                    flexShrink: 0,
                  }}
                >
                  {/* Avatar */}
                  <div style={{
                    width: 80, height: 80, borderRadius: 16, margin: "0 auto 12px",
                    background: member.bg, border: `2px solid ${member.border}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {member.photo ? (
                      <img
                        src={member.photo}
                        alt={member.name}
                        style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 14 }}
                      />
                    ) : (
                      <div style={{ fontSize: member.initials.length > 2 ? 18 : 26, fontWeight: 900, color: member.color }}>
                        {member.initials}
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#1a2a3a", marginBottom: 4 }}>{member.name}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: member.color, marginBottom: 4 }}>{member.role}</div>
                  <div style={{ fontSize: 11, color: "#9aa5b4", marginBottom: 8 }}>{member.sub}</div>
                  <div style={{ fontSize: 11, color: "#7a8a9a", lineHeight: 1.5 }}>{member.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Dot indicators */}
          <div style={{ display: "flex", justifyContent: "center", gap: 6, paddingBottom: 16 }}>
            {TEAM.map((_, i) => (
              <div
                key={i}
                onClick={() => setActiveCard(i)}
                style={{
                  width: activeCard === i ? 20 : 8,
                  height: 8,
                  borderRadius: 4,
                  background: activeCard === i ? TEAM[activeCard].color : "#e2e8f0",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
              />
            ))}
          </div>
        </div>

        {/* Layanan */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#1a2a3a", marginBottom: 14, borderLeft: "3px solid #2563eb", paddingLeft: 10 }}>12 Layanan Aktif</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {[
              { icon: "🔧", name: "Ride Auto", desc: "Bengkel dan perbaikan kendaraan panggilan" },
              { icon: "📱", name: "Ride Service", desc: "Perbaikan perangkat elektronik di lokasi" },
              { icon: "🏍️", name: "Ride Ojek", desc: "Perjalanan ojek motor dalam kota" },
              { icon: "🚗", name: "Ride Mobil", desc: "Antar penumpang dalam kota" },
              { icon: "🍔", name: "Ride Makan", desc: "Pesan makanan dari merchant" },
              { icon: "📦", name: "Ride Kirim", desc: "Pengiriman barang dan paket" },
              { icon: "🛍️", name: "Ride Belanja", desc: "Titip belanja kebutuhan" },
              { icon: "🚛", name: "Ride Towing", desc: "Derek kendaraan dan bantuan mogok" },
              { icon: "✂️", name: "Ride Barber", desc: "Potong rambut panggilan" },
              { icon: "🚿", name: "Ride Wash", desc: "Cuci kendaraan di lokasi" },
              { icon: "🔍", name: "Ride Inspection", desc: "Inspeksi kendaraan sebelum dibeli" },
              { icon: "🚌", name: "Ride Travel", desc: "Perjalanan antarkota sesuai rute dan jadwal" },
            ].map(s => (
              <div key={s.name} style={{ background: "#f8faff", borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ fontSize: 22 }}>{s.icon}</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a", marginTop: 6 }}>{s.name}</div>
                <div style={{ fontSize: 11, color: "#9aa5b4", marginTop: 2, lineHeight: 1.4 }}>{s.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Cara Kerja */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#1a2a3a", marginBottom: 14, borderLeft: "3px solid #2563eb", paddingLeft: 10 }}>Cara Kerja RIDE</div>

          {/* Tab Toggle */}
          <div style={{ display: "flex", background: "#f4f7fb", borderRadius: 10, padding: 4, marginBottom: 16, gap: 4 }}>
            {(["pengguna", "mitra"] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setCaraKerjaTab(tab)}
                style={{
                  flex: 1, padding: "8px 0", borderRadius: 8, border: "none", cursor: "pointer",
                  fontSize: 12, fontWeight: 700,
                  background: caraKerjaTab === tab ? "#fff" : "transparent",
                  color: caraKerjaTab === tab ? "#2563eb" : "#9aa5b4",
                  boxShadow: caraKerjaTab === tab ? "0 1px 4px rgba(0,0,0,0.10)" : "none",
                  transition: "all 0.2s",
                }}
              >
                {tab === "pengguna" ? "👤 Sebagai Pengguna" : "🔧 Sebagai Mitra"}
              </button>
            ))}
          </div>

          {(caraKerjaTab === "pengguna" ? caraKerjaPengguna : caraKerjaMitra).map(s => (
            <div key={s.no} style={{ display: "flex", gap: 14, marginBottom: 16, alignItems: "flex-start" }}>
              <div style={{
                width: 32, height: 32, borderRadius: "50%",
                background: caraKerjaTab === "pengguna" ? "#2563eb" : "#0ea56a",
                color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 14, fontWeight: 800, flexShrink: 0,
              }}>{s.no}</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a" }}>{s.title}</div>
                <div style={{ fontSize: 12, color: "#7a8a9a", marginTop: 3, lineHeight: 1.5 }}>{s.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Visi & Misi */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#1a2a3a", marginBottom: 14, borderLeft: "3px solid #2563eb", paddingLeft: 10 }}>Visi & Misi</div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#2563eb", marginBottom: 6 }}>VISI</div>
            <div style={{ fontSize: 13, color: "#2d3748", lineHeight: 1.6 }}>
              Menjadi platform penghubung jasa panggilan yang terpercaya di Kalimantan — menyambungkan masyarakat yang membutuhkan layanan dengan tenaga profesional lokal secara cepat, mudah, dan transparan.
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#2563eb", marginBottom: 6 }}>MISI</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: "#2d3748", lineHeight: 1.7 }}>
              <li style={{ marginBottom: 4 }}>Menyediakan platform yang memudahkan pertemuan antara pengguna jasa dan mitra profesional</li>
              <li style={{ marginBottom: 4 }}>Memastikan setiap transaksi berjalan aman, transparan, dan bisa diandalkan oleh kedua pihak</li>
              <li style={{ marginBottom: 4 }}>Memberdayakan tenaga profesional lokal Balikpapan agar lebih mudah menjangkau pelanggan</li>
              <li>Mendukung pertumbuhan ekonomi lokal melalui ekosistem layanan digital yang adil</li>
            </ul>
          </div>
        </div>

        {/* Teknologi yang Digunakan */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: "#1a2a3a", marginBottom: 14 }}>Teknologi yang Digunakan</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {TECH.map(t => (
              <div key={t.name} style={{ background: "#f8faff", borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a" }}>{t.name}</div>
                <div style={{ fontSize: 11, color: "#9aa5b4", marginTop: 2 }}>{t.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Terima Kasih */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: "#1a2a3a", marginBottom: 14 }}>Terima Kasih Kepada</div>
          {[
            "Semua mitra yang telah bergabung dengan Ride",
            "Konsumen setia yang menggunakan layanan kami",
            "Tim support yang selalu siap membantu",
            "Komunitas open source yang menginspirasi",
          ].map((item, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10, fontSize: 13, color: "#2d3748", lineHeight: 1.5 }}>
              <span style={{ fontSize: 16, flexShrink: 0 }}>✨</span>
              <span>{item}</span>
            </div>
          ))}
        </div>

        {/* Informasi Perusahaan */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#1a2a3a", marginBottom: 14, borderLeft: "3px solid #2563eb", paddingLeft: 10 }}>Informasi Perusahaan</div>
          {[
            { label: "Nama Perusahaan", value: "PT. Alvi Utama Karya" },
            { label: "Produk", value: "RIDE — Super App Jasa Panggilan" },
            { label: "Area Operasional", value: "Balikpapan & sekitarnya" },
            { label: "Tahun Berdiri", value: "2026" },
          ].map(r => (
            <div key={r.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "8px 0", borderBottom: "1px solid #f0f4f8" }}>
              <div style={{ fontSize: 12, color: "#9aa5b4" }}>{r.label}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#1a2a3a", textAlign: "right", maxWidth: "55%" }}>{r.value}</div>
            </div>
          ))}
        </div>

        {/* Kontak */}
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "#1a2a3a", marginBottom: 14, borderLeft: "3px solid #2563eb", paddingLeft: 10 }}>Hubungi Kami</div>
          {[
            { icon: "📧", label: "Email", value: "support@rideindonesia.com" },
            { icon: "📞", label: "Telepon", value: "+62 878 6821 5823" },
            { icon: "📍", label: "Alamat", value: "Balikpapan, Indonesia" },
          ].map(c => (
            <div key={c.label} style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 0", borderBottom: "1px solid #f0f4f8" }}>
              <span style={{ fontSize: 20 }}>{c.icon}</span>
              <div>
                <div style={{ fontSize: 11, color: "#9aa5b4" }}>{c.label}</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#1a2a3a" }}>{c.value}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div style={{ textAlign: "center", padding: "16px 0", color: "#9aa5b4" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#1a2a3a", marginBottom: 4 }}>RIDE — Platform Layanan On-Demand</div>
          <div style={{ fontSize: 11, marginBottom: 2 }}>© 2026 RIDE. All rights reserved.</div>
          <div style={{ fontSize: 11, marginBottom: 2 }}>Made with ❤️ in Indonesia</div>
          <div style={{ fontSize: 11 }}>Version 1.0.0</div>
        </div>

      </div>
    </div>
  );
}
