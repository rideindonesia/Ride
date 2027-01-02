export type RideServiceVisualKey =
  | "auto" | "service" | "goride" | "food" | "gocar" | "gosend"
  | "goshop" | "towing" | "barber" | "wash" | "inspection" | "rental";

const VISUALS: Record<RideServiceVisualKey, {
  eyebrow: string;
  title: string;
  headline: string;
  description: string;
  icon: string;
  accent: string;
}> = {
  auto: { eyebrow: "BENGKEL PANGGILAN", title: "RIDE Auto", headline: "Kapan & Di Mana Saja", description: "Mekanik profesional datang membantu kendaraan Anda.", icon: "🔧", accent: "#58c5ad" },
  service: { eyebrow: "JASA PANGGILAN", title: "RIDE Service", headline: "Perawatan Jadi Mudah", description: "Teknisi ahli untuk kebutuhan rumah dan kantor.", icon: "🛠️", accent: "#75b8ff" },
  goride: { eyebrow: "ANTAR PENUMPANG CEPAT", title: "RIDE Ojek", headline: "Aman, Cepat & Terpercaya", description: "Perjalanan harian lebih praktis bersama mitra RIDE.", icon: "🛵", accent: "#73d5a6" },
  food: { eyebrow: "PESAN MAKANAN", title: "RIDE Food", headline: "Favoritmu, Diantar", description: "Temukan makanan favorit dari merchant sekitar.", icon: "🍜", accent: "#ffbd72" },
  gocar: { eyebrow: "ANTAR PENUMPANG NYAMAN", title: "RIDE Mobil", headline: "Perjalanan Lebih Nyaman", description: "Pilih perjalanan dengan mobil dan mitra terverifikasi.", icon: "🚘", accent: "#8bc9e8" },
  gosend: { eyebrow: "KIRIM BARANG & DOKUMEN", title: "RIDE Kirim", headline: "Paket Sampai Dengan Aman", description: "Kirim kebutuhan Anda dengan praktis dan mudah dilacak.", icon: "📦", accent: "#ffd27c" },
  goshop: { eyebrow: "BELANJA PRAKTIS", title: "RIDE Belanja", headline: "Titip Belanja, Beres", description: "Belanja kebutuhan harian tanpa harus keluar rumah.", icon: "🛍️", accent: "#f2a8cf" },
  towing: { eyebrow: "DEREK & EVAKUASI", title: "RIDE Towing", headline: "Bantuan Saat Darurat", description: "Dukungan derek untuk kendaraan Anda di perjalanan.", icon: "🚛", accent: "#ffca77" },
  barber: { eyebrow: "PANGKAS RAMBUT PANGGILAN", title: "RIDE Barber", headline: "Rapih Tanpa Keluar Rumah", description: "Pilih layanan grooming dari barber profesional.", icon: "💈", accent: "#f7b0a2" },
  wash: { eyebrow: "CUCI KENDARAAN", title: "RIDE Wash", headline: "Bersih & Kinclong", description: "Paket cuci kendaraan praktis di lokasi Anda.", icon: "🚿", accent: "#8bd4f2" },
  inspection: { eyebrow: "INSPEKSI KENDARAAN", title: "RIDE Inspection", headline: "Cek Sebelum Memutuskan", description: "Pemeriksaan kendaraan oleh inspektor terpercaya.", icon: "🔍", accent: "#b9df9a" },
  rental: { eyebrow: "SEWA KENDARAAN", title: "RIDE Rental", headline: "Sewa Mudah & Fleksibel", description: "Temukan kendaraan untuk kebutuhan perjalanan Anda.", icon: "🚙", accent: "#a9cfff" },
};

export function ServiceExperienceBanner({ service, fullBleed = true }: { service: RideServiceVisualKey; fullBleed?: boolean }) {
  const visual = VISUALS[service];
  return (
    <section aria-label={visual.title + " - " + visual.eyebrow} style={{
      position: "relative", minHeight: 158, width: fullBleed ? "calc(100% + 12px)" : "100%",
      margin: fullBleed ? "0 -6px 14px" : "0 0 14px", padding: "15px 18px",
      boxSizing: "border-box", overflow: "hidden", borderRadius: "0 0 24px 24px", color: "#fff",
      background: "linear-gradient(112deg,#082d46 0%,#0e5065 58%,#147d72 100%)",
      boxShadow: "0 10px 24px rgba(8,45,70,.18)"
    }}>
      <div aria-hidden="true" style={{ position: "absolute", width: 180, height: 180, borderRadius: "50%", right: -38, top: -70, background: visual.accent, opacity: .16 }} />
      <div aria-hidden="true" style={{ position: "absolute", width: 126, height: 126, borderRadius: "50%", right: 26, bottom: -86, border: "2px solid rgba(255,255,255,.18)" }} />
      <div style={{ position: "relative", zIndex: 1, maxWidth: "70%" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, color: visual.accent, fontSize: 9, fontWeight: 900, letterSpacing: 1.1, marginBottom: 5 }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: visual.accent }} />
          {visual.eyebrow}
        </div>
        <div style={{ fontSize: 21, lineHeight: 1.05, fontWeight: 900, fontStyle: "italic", letterSpacing: "-.45px", textShadow: "0 2px 9px rgba(0,0,0,.2)" }}>{visual.title}</div>
        <div style={{ fontSize: 17, lineHeight: 1.12, fontWeight: 900, color: "#ffdc55", marginTop: 3 }}>{visual.headline}</div>
        <p style={{ color: "rgba(255,255,255,.9)", fontSize: 11, lineHeight: 1.42, fontWeight: 600, margin: "7px 0 0", maxWidth: 270 }}>{visual.description}</p>
      </div>
      <div aria-hidden="true" style={{
        position: "absolute", right: 12, bottom: 8, width: 100, height: 100,
        borderRadius: 28, display: "grid", placeItems: "center",
        background: "linear-gradient(145deg,rgba(255,255,255,.2),rgba(255,255,255,.055))",
        border: "1px solid rgba(255,255,255,.24)", boxShadow: "0 12px 24px rgba(0,0,0,.13)",
        transform: "rotate(-5deg)", fontSize: 57
      }}>{visual.icon}</div>
      <div aria-hidden="true" style={{ position: "absolute", right: 18, top: 12, border: "1px solid rgba(255,255,255,.26)", borderRadius: 20, padding: "4px 8px", color: "rgba(255,255,255,.72)", fontSize: 8, fontWeight: 800, letterSpacing: .7 }}>RIDE VERIFIED</div>
    </section>
  );
}
