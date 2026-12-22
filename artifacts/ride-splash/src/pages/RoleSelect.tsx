import { useLocation } from "wouter";

interface RoleSelectPageProps {
  mode: "login" | "register";
}

type AccountRole = "pengguna" | "mitra";

function AccountIcon({ role }: { role: AccountRole }) {
  if (role === "pengguna") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="8" r="3.7" stroke="currentColor" strokeWidth="1.8" />
        <path d="M4.8 20c.6-3.35 3.35-5.4 7.2-5.4s6.6 2.05 7.2 5.4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="7.5" width="17" height="12.5" rx="2.3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8.5 7.5V5.7A1.7 1.7 0 0 1 10.2 4h3.6a1.7 1.7 0 0 1 1.7 1.7v1.8M3.8 12h16.4M10 12v1.5h4V12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface AccountCardProps {
  role: AccountRole;
  title: string;
  category: string;
  description: string;
  action: string;
  onClick: () => void;
}

function AccountCard({ role, title, category, description, action, onClick }: AccountCardProps) {
  const isUser = role === "pengguna";
  const accent = isUser ? "#1769d2" : "#13834b";
  const border = isUser ? "#c8dcff" : "#c7ebd5";
  const background = isUser
    ? "linear-gradient(145deg, #f1f7ff 0%, #e7f0ff 100%)"
    : "linear-gradient(145deg, #f0fbf4 0%, #e5f7ec 100%)";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={action}
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 16,
        padding: 18,
        borderRadius: 20,
        border: `1.5px solid ${border}`,
        background,
        color: "#17253b",
        cursor: "pointer",
        textAlign: "left",
        boxShadow: "0 5px 16px rgba(20, 42, 70, 0.06)",
        fontFamily: "'Inter', sans-serif",
        WebkitAppearance: "none",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, width: "100%" }}>
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 17,
            background: isUser ? "#dceaff" : "#d8f4e2",
            color: accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <AccountIcon role={role} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: accent, fontSize: 10, fontWeight: 800, letterSpacing: "0.09em", marginBottom: 4 }}>
            {category}
          </div>
          <div style={{ color: "#17253b", fontSize: 19, lineHeight: 1.2, fontWeight: 800 }}>
            {title}
          </div>
          <div style={{ color: "#5b687a", fontSize: 13, lineHeight: 1.45, marginTop: 5 }}>
            {description}
          </div>
        </div>
        <div style={{ color: accent, fontSize: 26, fontWeight: 500, paddingLeft: 2 }} aria-hidden="true">›</div>
      </div>
      <div
        style={{
          width: "100%",
          minHeight: 47,
          borderRadius: 13,
          background: accent,
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          padding: "11px 14px",
          fontSize: 13,
          lineHeight: 1.3,
          fontWeight: 800,
          letterSpacing: "0.015em",
          textAlign: "center",
        }}
      >
        {action}
        <span style={{ fontSize: 18, lineHeight: 1 }} aria-hidden="true">›</span>
      </div>
    </button>
  );
}

export default function RoleSelect({ mode }: RoleSelectPageProps) {
  const [, navigate] = useLocation();
  const isLogin = mode === "login";

  const handleSelect = (role: AccountRole) => {
    navigate(`/${mode}/form?role=${role}`);
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        minHeight: 0,
        overflowY: "auto",
        overflowX: "hidden",
        background: "#f7f9fc",
        fontFamily: "'Inter', sans-serif",
        color: "#17253b",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <header
        style={{
          background: "linear-gradient(145deg, #102b49 0%, #1b4568 100%)",
          padding: "calc(env(safe-area-inset-top, 0px) + 28px) 22px 54px",
          textAlign: "center",
          color: "#fff",
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              background: "#16836f",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 23,
              fontWeight: 800,
              boxShadow: "0 5px 16px rgba(0,0,0,0.18)",
            }}
            aria-hidden="true"
          >
            R
          </div>
          <span style={{ color: "#fff", fontSize: 25, fontWeight: 800, letterSpacing: "0.06em" }}>RIDE</span>
        </div>
        <div style={{ marginTop: 23, fontSize: 25, lineHeight: 1.2, fontWeight: 800 }}>
          {isLogin ? "Selamat Datang Kembali" : "Bergabung dengan RIDE"}
        </div>
        <div style={{ marginTop: 9, color: "rgba(255,255,255,0.82)", fontSize: 14, lineHeight: 1.5 }}>
          {isLogin
            ? "Pilih jenis akun yang sudah Anda daftarkan."
            : "Pilih jenis akun sesuai tujuan Anda."}
        </div>
      </header>

      <main
        style={{
          maxWidth: 560,
          margin: "-28px auto 0",
          padding: "0 16px calc(env(safe-area-inset-bottom, 0px) + 26px)",
          position: "relative",
        }}
      >
        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <AccountCard
            role="pengguna"
            category="PELANGGAN"
            title="Pengguna"
            description={isLogin
              ? "Untuk pelanggan yang ingin memesan layanan dan melihat riwayat pesanan."
              : "Saya ingin mencari, memesan, dan menggunakan layanan RIDE."}
            action={isLogin ? "MASUK SEBAGAI PENGGUNA" : "DAFTAR SEBAGAI PENGGUNA"}
            onClick={() => handleSelect("pengguna")}
          />
          <AccountCard
            role="mitra"
            category="PENYEDIA LAYANAN"
            title="Mitra"
            description={isLogin
              ? "Untuk mitra terdaftar yang ingin mengelola layanan dan menerima pesanan."
              : "Saya ingin menawarkan jasa dan menerima pesanan melalui RIDE."}
            action={isLogin ? "MASUK SEBAGAI MITRA" : "DAFTAR SEBAGAI MITRA"}
            onClick={() => handleSelect("mitra")}
          />
        </section>

        <div
          style={{
            marginTop: 16,
            padding: "14px 15px",
            borderRadius: 15,
            background: "#eaf1ff",
            border: "1px solid #d8e5ff",
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
          }}
        >
          <div style={{ color: "#1769d2", fontSize: 18, lineHeight: 1, fontWeight: 800 }} aria-hidden="true">ⓘ</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: "#183e79", fontSize: 13, lineHeight: 1.4, fontWeight: 800 }}>
              Masih bingung memilih?
            </div>
            <div style={{ marginTop: 3, color: "#53657c", fontSize: 12, lineHeight: 1.5 }}>
              Pengguna adalah pemesan layanan. Mitra adalah penyedia jasa yang menerima pesanan.
            </div>
          </div>
        </div>

        <div style={{ marginTop: 19, textAlign: "center", color: "#697789", fontSize: 13 }}>
          {isLogin ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
          <button
            type="button"
            onClick={() => navigate(isLogin ? "/register" : "/login")}
            style={{
              background: "none",
              border: "none",
              padding: "4px 2px",
              color: "#167b70",
              fontWeight: 800,
              fontSize: 13,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {isLogin ? "Daftar Sekarang" : "Masuk Sekarang"}
          </button>
        </div>

        <div
          style={{
            marginTop: 22,
            paddingTop: 17,
            borderTop: "1px solid #e2e8f0",
            textAlign: "center",
          }}
        >
          <div style={{ color: "#7a8797", fontSize: 12, fontWeight: 600, marginBottom: 12 }}>
            Butuh bantuan saat masuk atau mendaftar?
          </div>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 22 }}>
            <a
              href="https://wa.me/6287868215823?text=Halo%20Tim%20RIDE%2C%20saya%20mengalami%20kendala%20saat%20login%2Fdaftar."
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Hubungi RIDE melalui WhatsApp"
              style={{ color: "#18845b", fontSize: 12, fontWeight: 700, textDecoration: "none" }}
            >
              WhatsApp
            </a>
            <a
              href="https://www.instagram.com/rideinovasi.digital?evlk=MTVoYjF5OXFsdGxmbA=="
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Kunjungi Instagram RIDE"
              style={{ color: "#b33b76", fontSize: 12, fontWeight: 700, textDecoration: "none" }}
            >
              Instagram
            </a>
            <a
              href="https://www.tiktok.com/@rideindonesia"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Kunjungi TikTok RIDE Indonesia"
              style={{ color: "#26364a", fontSize: 12, fontWeight: 700, textDecoration: "none" }}
            >
              TikTok
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
