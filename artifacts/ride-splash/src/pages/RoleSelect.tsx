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
  singleLineDescription?: boolean;
  action: string;
  onClick: () => void;
}

function AccountCard({ role, title, category, description, singleLineDescription = false, action, onClick }: AccountCardProps) {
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
        gap: 10,
        padding: 14,
        borderRadius: 16,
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
      <div style={{ display: "flex", alignItems: "center", gap: 11, width: "100%" }}>
        <div
          style={{
            width: 50,
            height: 50,
            borderRadius: 15,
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
          <div style={{ color: "#17253b", fontSize: 18, lineHeight: 1.2, fontWeight: 800 }}>
            {title}
          </div>
          <div
            style={{
              color: "#5b687a",
              fontSize: singleLineDescription ? 11 : 12,
              lineHeight: 1.4,
              marginTop: 4,
              ...(singleLineDescription
                ? { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }
                : { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }),
            }}
          >
            {description}
          </div>
        </div>
              </div>
      <div
        style={{
          width: "100%",
          minHeight: 42,
          borderRadius: 11,
          background: accent,
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          padding: "9px 12px",
          fontSize: 12,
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
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <AccountCard
            role="pengguna"
            category="PELANGGAN"
            title="Pengguna"
            description={isLogin
              ? "Pesan layanan dan lihat riwayat pesanan."
              : "Cari dan pesan layanan RIDE."}
            singleLineDescription={!isLogin}
            action={isLogin ? "MASUK SEBAGAI PENGGUNA" : "DAFTAR SEBAGAI PENGGUNA"}
            onClick={() => handleSelect("pengguna")}
          />
          <AccountCard
            role="mitra"
            category="PENYEDIA LAYANAN"
            title="Mitra"
            description={isLogin
              ? "Kelola layanan dan terima pesanan."
              : "Tawarkan jasa dan terima pesanan RIDE."}
            action={isLogin ? "MASUK SEBAGAI MITRA" : "DAFTAR SEBAGAI MITRA"}
            onClick={() => handleSelect("mitra")}
          />
        </section>

        <div
          style={{
            marginTop: 12,
            padding: "11px 13px",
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
            <div style={{ color: "#183e79", fontSize: 12, lineHeight: 1.35, fontWeight: 800 }}>
              Masih bingung memilih?
            </div>
            <div style={{ marginTop: 2, color: "#53657c", fontSize: 11, lineHeight: 1.4 }}>
              Pengguna adalah pemesan layanan. Mitra adalah penyedia jasa yang menerima pesanan.
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 16,
            padding: "13px 14px",
            borderRadius: 15,
            border: "1px solid #dce5ef",
            background: "#ffffff",
            textAlign: "center",
            boxShadow: "0 3px 12px rgba(20, 42, 70, 0.04)",
          }}
        >
          <div style={{ color: "#24364b", fontSize: 13, lineHeight: 1.35, fontWeight: 800 }}>
            {isLogin ? "Belum punya akun RIDE?" : "Sudah punya akun RIDE?"}
          </div>
          <div style={{ marginTop: 4, color: "#697789", fontSize: 11, lineHeight: 1.45 }}>
            {isLogin
              ? "Buat akun baru sebagai Pengguna atau bergabung sebagai Mitra."
              : "Masuk dengan akun yang sudah Anda daftarkan sebagai Pengguna atau Mitra."}
          </div>
          <button
            type="button"
            onClick={() => navigate(isLogin ? "/register" : "/login")}
            style={{
              marginTop: 9,
              minHeight: 36,
              padding: "8px 14px",
              border: "none",
              borderRadius: 10,
              background: "#167b70",
              color: "#ffffff",
              fontWeight: 800,
              fontSize: 11,
              letterSpacing: "0.025em",
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            {isLogin ? "DAFTAR AKUN BARU" : "MASUK KE AKUN"}
            <span aria-hidden="true">　›</span>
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
          <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-start", gap: 26 }}>
            <a
              href="https://wa.me/6287868215823?text=Halo%20Tim%20RIDE%2C%20saya%20mengalami%20kendala%20saat%20login%2Fdaftar."
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Hubungi RIDE melalui WhatsApp"
              title="WhatsApp RIDE"
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, color: "#7a8a9a", textDecoration: "none", fontSize: 10 }}
            >
              <span style={{ width: 38, height: 38, borderRadius: 12, background: "#25D366", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="23" height="23" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path d="M16 3.5C9.1 3.5 3.5 9.05 3.5 15.9c0 2.25.61 4.45 1.77 6.37L3.5 28.5l6.4-1.68a12.5 12.5 0 0 0 6.1 1.58h.01c6.86 0 12.49-5.56 12.49-12.4A12.42 12.42 0 0 0 16 3.5Z" stroke="#fff" strokeWidth="2" strokeLinejoin="round"/>
                  <path d="M12.25 10.3c-.28-.62-.58-.63-.85-.64h-.72c-.25 0-.66.09-1 .47-.34.38-1.3 1.27-1.3 3.09s1.33 3.59 1.52 3.84c.19.25 2.57 4.12 6.35 5.61 3.14 1.24 3.78.99 4.46.93.68-.06 2.2-.9 2.51-1.77.31-.87.31-1.61.22-1.77-.09-.16-.34-.25-.71-.44-.37-.19-2.2-1.08-2.54-1.2-.34-.13-.59-.19-.84.19-.25.38-.96 1.2-1.18 1.45-.22.25-.43.28-.8.09-.37-.19-1.56-.57-2.98-1.81-1.1-.97-1.84-2.17-2.06-2.54-.22-.38-.02-.58.17-.76.17-.17.37-.44.56-.66.19-.22.25-.38.37-.63.12-.25.06-.47-.03-.66-.09-.19-.82-2.01-1.15-2.75Z" fill="#fff"/>
                </svg>
              </span>
              <span>WhatsApp</span>
            </a>

            <a
              href="https://www.instagram.com/rideinovasi.digital?evlk=MTVoYjF5OXFsdGxmbA=="
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Kunjungi Instagram RIDE"
              title="Instagram RIDE"
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, color: "#7a8a9a", textDecoration: "none", fontSize: 10 }}
            >
              <span style={{ width: 38, height: 38, borderRadius: 12, background: "linear-gradient(135deg, #7B2FF7 0%, #E1306C 52%, #FF9A3C 100%)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="23" height="23" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="5" stroke="#fff" strokeWidth="2"/>
                  <circle cx="12" cy="12" r="4" stroke="#fff" strokeWidth="2"/>
                  <circle cx="17.5" cy="6.8" r="1.2" fill="#fff"/>
                </svg>
              </span>
              <span>Instagram</span>
            </a>

            <a
              href="https://www.tiktok.com/@rideindonesia"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Kunjungi TikTok RIDE Indonesia"
              title="TikTok RIDE Indonesia"
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, color: "#7a8a9a", textDecoration: "none", fontSize: 10 }}
            >
              <span style={{ width: 38, height: 38, borderRadius: 12, background: "#111827", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg width="23" height="23" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                  <path d="M14 3v11.1a4.1 4.1 0 1 1-3.4-4.04" stroke="#25F4EE" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" transform="translate(-.8 .5)"/>
                  <path d="M14 3v11.1a4.1 4.1 0 1 1-3.4-4.04" stroke="#FE2C55" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" transform="translate(.8 -.3)"/>
                  <path d="M14 3v11.1a4.1 4.1 0 1 1-3.4-4.04" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M14 3c.25 2.25 1.5 3.7 3.8 4.15" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"/>
                </svg>
              </span>
              <span>TikTok</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
