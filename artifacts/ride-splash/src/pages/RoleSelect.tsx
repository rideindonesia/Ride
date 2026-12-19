import { useLocation } from "wouter";

interface RoleSelectPageProps {
  mode: "login" | "register";
}

export default function RoleSelect({ mode }: RoleSelectPageProps) {
  const [, navigate] = useLocation();
  const isLogin = mode === "login";

  const handleSelect = (role: "pengguna" | "mitra" | "merchant") => {
    navigate(`/${mode}/form?role=${role}`);
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#0d2137",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Top gradient section */}
      <div
        style={{
          background: "linear-gradient(180deg, #0d2137 0%, #1a3a5c 50%, #1c4a5a 100%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 56,
          paddingBottom: 40,
          flex: "0 0 auto",
          position: "relative",
          zIndex: 1,
        }}
      >
        {/* Hexagon logo */}
        <svg width="80" height="90" viewBox="0 0 120 134" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon
            points="60,4 112,33 112,101 60,130 8,101 8,33"
            stroke="rgba(100,200,200,0.7)"
            strokeWidth="3"
            fill="none"
          />
          <polygon
            points="60,18 98,40 98,94 60,116 22,94 22,40"
            stroke="rgba(80,180,180,0.5)"
            strokeWidth="2"
            fill="none"
          />
          <text
            x="60"
            y="78"
            textAnchor="middle"
            fill="rgba(255,255,255,0.9)"
            fontSize="38"
            fontWeight="700"
            fontFamily="'Inter', sans-serif"
          >
            R
          </text>
        </svg>

        {/* RIDE title */}
        <div
          style={{
            marginTop: 16,
            color: "rgba(100,200,200,0.9)",
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: "0.22em",
            fontFamily: "'Inter', sans-serif",
          }}
        >
          RIDE
        </div>

        {/* Subtitle */}
        <div
          style={{
            marginTop: 20,
            color: "rgba(255,255,255,0.75)",
            fontSize: 16,
            fontWeight: 400,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          {isLogin ? "Masuk sebagai siapa?" : "Daftar sebagai siapa?"}
        </div>
      </div>

      {/* Bottom white card */}
      <div
        style={{
          flex: 1,
          background: "#f0f4f8",
          borderRadius: "28px 28px 0 0",
          padding: "32px 20px 40px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          position: "relative",
          zIndex: 2,
        }}
      >
        {/* Pengguna card */}
        <button
          onClick={() => handleSelect("pengguna")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            background: "#ffffff",
            border: "none",
            borderRadius: 16,
            padding: "18px 20px",
            cursor: "pointer",
            textAlign: "left",
            boxShadow: "0 2px 8px rgba(0,0,0,0.07)",
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: "#e8f4f4",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="12" cy="7" r="4" fill="#5ba8a8" />
              <path d="M4 20c0-4 3.582-7 8-7s8 3 8 7" stroke="#5ba8a8" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </svg>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 16, color: "#1a2a3a", fontFamily: "'Inter', sans-serif" }}>
              Pengguna
            </div>
            <div style={{ marginTop: 3, fontSize: 13, color: "#7a8a9a", fontFamily: "'Inter', sans-serif" }}>
              Cari &amp; pesan layanan jasa
            </div>
          </div>
          <div style={{ color: "#7a8a9a", fontSize: 18 }}>›</div>
        </button>

        {/* Mitra card */}
        <button
          onClick={() => handleSelect("mitra")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            background: "linear-gradient(135deg, #1a3a5c 0%, #1a6060 100%)",
            border: "none",
            borderRadius: 16,
            padding: "18px 20px",
            cursor: "pointer",
            textAlign: "left",
            boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: "rgba(255,255,255,0.1)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              fontSize: 28,
            }}
          >
            🧑‍🔧
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 16, color: "#ffffff", fontFamily: "'Inter', sans-serif" }}>
              Mitra
            </div>
            <div style={{ marginTop: 3, fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "'Inter', sans-serif" }}>
              Terima order &amp; hasilkan uang
            </div>
          </div>
          <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 18 }}>›</div>
        </button>

        {/* Bottom link */}
        <div
          style={{
            marginTop: 8,
            textAlign: "center",
            fontSize: 14,
            color: "#7a8a9a",
            fontFamily: "'Inter', sans-serif",
          }}
        >
          {isLogin ? (
            <>
              Belum punya akun?{" "}
              <button
                onClick={() => navigate("/register")}
                style={{
                  background: "none",
                  border: "none",
                  color: "#1a8080",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                  fontFamily: "'Inter', sans-serif",
                }}
              >
                Daftar Sekarang
              </button>
            </>
          ) : (
            <>
              Sudah punya akun?{" "}
              <button
                onClick={() => navigate("/login")}
                style={{
                  background: "none",
                  border: "none",
                  color: "#1a8080",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                  fontFamily: "'Inter', sans-serif",
                }}
              >
                Masuk Sekarang
              </button>
            </>
          )}
        </div>

        {/* Contact support: visible on both login and registration selection pages */}
        <div
          style={{
            marginTop: "auto",
            paddingTop: 18,
            paddingBottom: 8,
            textAlign: "center",
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <div style={{ fontSize: 13, color: "#7a8a9a", fontWeight: 500, marginBottom: 12 }}>
            Kendala saat login / daftar? Hubungi kami:
          </div>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 22 }}>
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
      </div>
    </div>
  );
}
