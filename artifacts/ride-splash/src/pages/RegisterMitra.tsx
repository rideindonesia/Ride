import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { CITIES } from "@/data/indonesian-cities";

const INDONESIAN_PROVINCES = [
  "Aceh",
  "Sumatera Utara",
  "Sumatera Barat",
  "Riau",
  "Jambi",
  "Sumatera Selatan",
  "Bengkulu",
  "Lampung",
  "Kepulauan Bangka Belitung",
  "Kepulauan Riau",
  "Daerah Khusus Jakarta",
  "Jawa Barat",
  "Jawa Tengah",
  "Daerah Istimewa Yogyakarta",
  "Jawa Timur",
  "Banten",
  "Bali",
  "Nusa Tenggara Barat",
  "Nusa Tenggara Timur",
  "Kalimantan Barat",
  "Kalimantan Tengah",
  "Kalimantan Selatan",
  "Kalimantan Timur",
  "Kalimantan Utara",
  "Sulawesi Utara",
  "Sulawesi Tengah",
  "Sulawesi Selatan",
  "Sulawesi Tenggara",
  "Gorontalo",
  "Sulawesi Barat",
  "Maluku",
  "Maluku Utara",
  "Papua Barat",
  "Papua Barat Daya",
  "Papua",
  "Papua Selatan",
  "Papua Tengah",
  "Papua Pegunungan",
] as const;
import { setWarungHandoff } from "@/lib/warungHandoff";

type Step = 1 | 2 | 3 | 4 | 5;

interface FormData {
  name: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  agreeTerms: boolean;
  serviceType: string;
  ktpFile: File | null;
  selfieKtpFile: File | null;
  simFile: File | null;
  certFile: File | null;
  vehiclePhotoFile: File | null;
  operatingCity: string;
  vehicleType: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleColor: string;
  plateNumber: string;
  serviceMode: string;
  routes: string;
}

const COMING_SOON_SERVICE_IDS = new Set(["laundry", "cleaning", "bangunan", "rental"]);

const SERVICES = [
  { id: "bengkel", label: "Bengkel Panggilan (jasa mekanik)", emoji: "🔧" },
  { id: "etowing", label: "E-Towing", emoji: "🚛" },
  { id: "elektronik", label: "Service Elektronik (jasa teknisi)", emoji: "💡" },
  { id: "pangkas", label: "Pangkas Rambut", emoji: "✂️" },
  { id: "cuci_kendaraan", label: "Cuci Kendaraan", emoji: "🚿" },
  { id: "inspeksi", label: "Inspeksi Kendaraan", emoji: "🔍" },
  { id: "ojol", label: "Ride Ojol (Antar Penumpang, Kirim, Belanja & Makan)", emoji: "🏍️" },
  { id: "gocar", label: "Ride Mobil (antar penumpang dalam kota)", emoji: "🚗" },
  { id: "travel", label: "RIDE Travel (travel antar kota)", emoji: "🚌" },
  { id: "warung", label: "Pendaftaran Merchant Warung & Toko", emoji: "🏪" },
  { id: "laundry", label: "Laundry Panggilan", emoji: "👕" },
  { id: "cleaning", label: "Cleaning Panggilan", emoji: "🧹" },
  { id: "bangunan", label: "Tukang Bangunan", emoji: "🏗️" },
  { id: "rental", label: "RIDE Rental", emoji: "🚘" },
];

const INITIAL_FORM: FormData = {
  name: "", phone: "", email: "", password: "", confirmPassword: "",
  agreeTerms: false, serviceType: "", ktpFile: null, selfieKtpFile: null,
  simFile: null, vehiclePhotoFile: null, certFile: null, operatingCity: "", vehicleType: "", vehicleBrand: "", vehicleModel: "", vehicleColor: "", plateNumber: "", serviceMode: "", routes: "",
};

export default function RegisterMitra() {
  const [, navigate] = useLocation();
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormData>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const setField = <K extends keyof FormData>(key: K, value: FormData[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleBack = () => {
    if (step === 1) navigate("/register");
    else setStep(prev => (prev - 1) as Step);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const fd = new FormData();
      fd.append("name", form.name);
      fd.append("phone", form.phone);
      fd.append("email", form.email);
      fd.append("password", form.password);
      fd.append("serviceType", form.serviceType);
      // Travel uses the selected province as its operating area; no city is required.
      fd.append("operatingCity", form.serviceType === "travel" ? form.routes : form.operatingCity);
      if (["travel", "rental"].includes(form.serviceType)) fd.append("details", JSON.stringify({ vehicleType: form.serviceType === "travel" ? "Mobil" : form.vehicleType, vehicleBrand: form.vehicleBrand, vehicleModel: form.vehicleModel, plateNumber: form.plateNumber.toUpperCase(), serviceMode: form.serviceMode, routes: form.routes }));
      if (["gocar", "ojol"].includes(form.serviceType)) fd.append("details", JSON.stringify({
        vehicleType: form.serviceType === "gocar" ? "Mobil" : "Motor",
        vehicleBrand: form.vehicleBrand.trim(),
        vehicleModel: form.vehicleModel.trim(),
        vehicleColor: form.vehicleColor.trim(),
        plateNumber: form.plateNumber.trim().toUpperCase(),
      }));
      if (form.ktpFile) fd.append("ktp", form.ktpFile);
      if (form.selfieKtpFile) fd.append("selfieKtp", form.selfieKtpFile);
      if (form.simFile) fd.append("sim", form.simFile);
      if (form.certFile) fd.append("cert", form.certFile);
      if (form.vehiclePhotoFile) fd.append("vehiclePhoto", form.vehiclePhotoFile);

      const res = await fetch("/api/mitra/apply", { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json();
        setSubmitError(data.error ?? "Terjadi kesalahan");
        setSubmitting(false);
        return;
      }
      setStep(5);
    } catch {
      setSubmitError("Gagal menghubungi server. Coba lagi.");
    }
    setSubmitting(false);
  };

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "linear-gradient(180deg, #0d2137 0%, #1a3a5c 50%, #1c4a5a 100%)", overflow: "hidden" }}>
      <Header step={step} isTravel={form.serviceType === "travel"} onBack={step < 5 ? handleBack : undefined} />
      <div style={{ flex: 1, background: "#f0f4f8", borderRadius: "28px 28px 0 0", overflow: "auto" }}>
        {step === 1 && <Step1 form={form} setField={setField} onNext={() => setStep(2)} />}
        {step === 2 && <Step2 form={form} setField={setField} onNext={() => {
          if (form.serviceType === "warung") {
            const digits = form.phone.replace(/\D/g, "").replace(/^0+/, "").replace(/^62/, "");
            setWarungHandoff({
              ownerName: form.name,
              email: form.email,
              phone: "+62" + digits,
              password: form.password,
              confirmPassword: form.confirmPassword,
            });
            navigate("/register/merchant");
          } else setStep(3);
        }} onBack={() => setStep(1)} />}
        {step === 3 && <Step3 form={form} setField={setField} onNext={() => form.serviceType === "travel" ? (submitting ? undefined : handleSubmit()) : setStep(4)} onBack={() => setStep(2)} submitError={form.serviceType === "travel" ? submitError : null} submitting={submitting} />}
        {step === 4 && <Step4 form={form} setField={setField} onSubmit={handleSubmit} onBack={() => setStep(3)} submitting={submitting} error={submitError} />}
        {step === 5 && <Step5 form={form} onLogin={() => navigate("/login")} />}
      </div>
    </div>
  );
}

function Header({ step, isTravel, onBack }: { step: Step; isTravel: boolean; onBack?: () => void }) {
  return (
    <div style={{ paddingTop: 48, paddingBottom: 24, display: "flex", flexDirection: "column", alignItems: "center", position: "relative", flex: "0 0 auto" }}>
      {onBack && (
        <button
          onClick={onBack}
          style={{ position: "absolute", top: 48, left: 20, width: 44, height: 44, borderRadius: 14, background: "rgba(255,255,255,0.18)", border: "1.5px solid rgba(255,255,255,0.25)", color: "#fff", fontSize: 15, fontWeight: 700, fontFamily: "monospace", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", letterSpacing: "-1px", backdropFilter: "blur(4px)" }}
        >&lt;-</button>
      )}
      <svg width="52" height="58" viewBox="0 0 120 134" fill="none">
        <polygon points="60,4 112,33 112,101 60,130 8,101 8,33" stroke="rgba(100,200,200,0.7)" strokeWidth="3" fill="none" />
        <polygon points="60,18 98,40 98,94 60,116 22,94 22,40" stroke="rgba(80,180,180,0.5)" strokeWidth="2" fill="none" />
        <text x="60" y="78" textAnchor="middle" fill="rgba(255,255,255,0.9)" fontSize="38" fontWeight="700" fontFamily="'Inter', sans-serif">R</text>
      </svg>
      <div style={{ marginTop: 8, color: "#fff", fontSize: 18, fontWeight: 700, fontFamily: "'Inter', sans-serif" }}>Daftar Mitra</div>
      <StepIndicator current={step} isTravel={isTravel} />
    </div>
  );
}

function StepIndicator({ current, isTravel }: { current: Step; isTravel: boolean }) {
  // Travel has no separate Area Operasi step: step 3 sends the application.
  const steps: Step[] = isTravel ? [1, 2, 3, 5] : [1, 2, 3, 4, 5];
  return (
    <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 0 }}>
      {steps.map((s, i) => (
        <div key={s} style={{ display: "flex", alignItems: "center" }}>
          {i > 0 && (
            <div style={{ width: isTravel ? 36 : 28, height: 2, background: s <= current ? "#2ecc71" : "rgba(255,255,255,0.3)" }} />
          )}
          <div style={{
            width: 34, height: 34, borderRadius: "50%",
            display: "flex", alignItems: "center", justifyContent: "center",
            background: s < current ? "#2ecc71" : s === current ? "#fff" : "rgba(255,255,255,0.25)",
            border: "none",
            fontFamily: "'Inter', sans-serif", fontWeight: 700, fontSize: 14,
            color: s < current ? "#fff" : s === current ? "#1a3a5c" : "rgba(255,255,255,0.6)",
          }}>
            {s < current ? "✓" : isTravel ? steps.indexOf(s) + 1 : s}
          </div>
        </div>
      ))}
    </div>
  );
}

function Step1({ form, setField, onNext }: { form: FormData; setField: <K extends keyof FormData>(k: K, v: FormData[K]) => void; onNext: () => void }) {
  const [error, setError] = useState<string | null>(null);

  const validate = () => {
    if (!form.name.trim()) return "Nama lengkap wajib diisi";
    if (!form.phone.trim()) return "Nomor HP wajib diisi";
    if (!form.email.trim()) return "Email wajib diisi";
    if (form.password.length < 8) return "Password minimal 8 karakter";
    if (form.password !== form.confirmPassword) return "Password tidak cocok";
    if (!form.agreeTerms) return "Anda harus menyetujui syarat dan ketentuan";
    return null;
  };

  const handleNext = () => {
    const err = validate();
    if (err) { setError(err); return; }
    setError(null);
    onNext();
  };

  return (
    <div style={{ padding: "24px 20px 100px" }}>
      <SectionTitle>Data Diri</SectionTitle>
      <Card>
        <Field label="Nama Lengkap">
          <Input type="text" value={form.name} onChange={v => setField("name", v)} placeholder="Sesuai KTP" />
        </Field>
        <Field label="Nomor HP (WhatsApp)">
          <Input type="tel" value={form.phone} onChange={v => setField("phone", v)} placeholder="+62 812-xxxx-xxxx" />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={v => setField("email", v)} placeholder="email@contoh.com" />
        </Field>
        <Field label="Password">
          <Input type="password" value={form.password} onChange={v => setField("password", v)} placeholder="Min. 8 karakter" />
        </Field>
        <Field label="Konfirmasi Password">
          <Input type="password" value={form.confirmPassword} onChange={v => setField("confirmPassword", v)} placeholder="Ulangi password" />
        </Field>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", marginTop: 8 }}>
          <input type="checkbox" checked={form.agreeTerms} onChange={e => setField("agreeTerms", e.target.checked)}
            style={{ marginTop: 2, width: 18, height: 18, flexShrink: 0, accentColor: "#1a7a6a" }} />
          <span style={{ fontSize: 13, color: "#4a6a7a", fontFamily: "'Inter', sans-serif", lineHeight: 1.5 }}>
            Saya menyetujui Syarat Ketentuan Mitra dan Kebijakan Privasi
          </span>
        </label>
      </Card>
      {error && <ErrorMsg>{error}</ErrorMsg>}
      <BottomBar>
        <NextBtn onClick={handleNext}>Lanjut</NextBtn>
      </BottomBar>
    </div>
  );
}

function Step2({ form, setField, onNext, onBack }: { form: FormData; setField: <K extends keyof FormData>(k: K, v: FormData[K]) => void; onNext: () => void; onBack: () => void }) {
  const [error, setError] = useState<string | null>(null);

  const handleNext = () => {
    if (!form.serviceType) { setError("Pilih satu layanan"); return; }
    if (COMING_SOON_SERVICE_IDS.has(form.serviceType)) {
      setError("Layanan ini belum tersedia dan akan segera hadir.");
      return;
    }
    setError(null);
    onNext();
  };

  return (
    <div style={{ padding: "24px 20px 100px" }}>
      <SectionTitle>Pilih Layanan yang Dikuasai</SectionTitle>
      <div style={{ color: "#7a8a9a", fontSize: 13, fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>Pilih 1 layanan untuk akun mitra Anda</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        {SERVICES.map(svc => {
          const isComingSoon = COMING_SOON_SERVICE_IDS.has(svc.id);
          const isSelected = !isComingSoon && form.serviceType === svc.id;
          return (
            <button
              key={svc.id}
              type="button"
              disabled={isComingSoon}
              aria-disabled={isComingSoon}
              onClick={() => { if (!isComingSoon) setField("serviceType", svc.id); }}
              style={{
                padding: "16px 8px", borderRadius: 14,
                border: isComingSoon ? "2px solid #d1d5db" : isSelected ? "2.5px solid #1a7a6a" : "2px solid #e0eaf0",
                background: isComingSoon ? "#e5e7eb" : isSelected ? "rgba(26,122,106,0.07)" : "#fff",
                cursor: isComingSoon ? "not-allowed" : "pointer",
                opacity: isComingSoon ? 0.72 : 1,
                display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
                transition: "all 0.15s",
              }}
            >
              <span style={{ fontSize: 32, filter: isComingSoon ? "grayscale(1)" : "none", opacity: isComingSoon ? 0.65 : 1 }}>{svc.emoji}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: isComingSoon ? "#6b7280" : isSelected ? "#1a7a6a" : "#1a2a3a", fontFamily: "'Inter', sans-serif", textAlign: "center", lineHeight: 1.3 }}>
                {svc.label}
              </span>
              {isComingSoon && (
                <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: 0.35, color: "#6b7280", background: "#d1d5db", borderRadius: 6, padding: "4px 6px", textAlign: "center" }}>
                  SEGERA HADIR
                </span>
              )}
            </button>
          );
        })}
      </div>
      {form.serviceType === "warung" && (
        <div style={{ marginTop: 16, padding: "12px 14px", borderRadius: 12, background: "rgba(26,122,106,0.08)", border: "1px solid rgba(26,122,106,0.2)", fontSize: 13, color: "#1a7a6a", fontFamily: "'Inter', sans-serif", lineHeight: 1.5 }}>
          Data akun Anda sudah tersimpan. Klik <b>Lanjut</b> untuk melengkapi pendaftaran merchant, termasuk data usaha dan foto tempat usaha — tanpa perlu mengisi ulang data akun.
        </div>
      )}
      {error && <ErrorMsg>{error}</ErrorMsg>}
      <BottomBar>
        <BackBtn onClick={onBack}>Kembali</BackBtn>
        <NextBtn onClick={handleNext}>Lanjut</NextBtn>
      </BottomBar>
    </div>
  );
}

function Step3({ form, setField, onNext, onBack, submitError, submitting }: { form: FormData; setField: <K extends keyof FormData>(k: K, v: FormData[K]) => void; onNext: () => void; onBack: () => void; submitError?: string | null; submitting?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const ktpRef = useRef<HTMLInputElement>(null);
  const selfieRef = useRef<HTMLInputElement>(null);
  const simRef = useRef<HTMLInputElement>(null);
  const certRef = useRef<HTMLInputElement>(null);
  const vehiclePhotoRef = useRef<HTMLInputElement>(null);

  const handleNext = () => {
    if (!form.ktpFile) { setError("Foto KTP wajib diunggah"); return; }
    if (!form.selfieKtpFile) { setError("Foto diri wajib diunggah"); return; }
    if (["travel", "rental"].includes(form.serviceType)) {
      if (form.serviceType === "rental" && !form.vehicleType.trim()) { setError("Jenis kendaraan wajib diisi"); return; }
      if (!form.vehicleBrand.trim()) { setError("Merek kendaraan wajib diisi"); return; }
      if (!form.vehicleModel.trim()) { setError("Model kendaraan wajib diisi"); return; }
      if (!form.plateNumber.trim()) { setError("Nomor polisi wajib diisi"); return; }
      if (!form.vehiclePhotoFile) { setError("Foto kendaraan wajib diunggah"); return; }
      if (form.serviceType === "travel" && !INDONESIAN_PROVINCES.includes(form.routes as typeof INDONESIAN_PROVINCES[number])) { setError("Pilih provinsi wilayah layanan"); return; }
      if (form.serviceType === "rental" && !form.serviceMode.trim()) { setError("Jenis rental wajib diisi"); return; }
    }
    if (form.serviceType === "travel" && !form.certFile) { setError("STNK kendaraan wajib diunggah"); return; }
    if (["gocar", "ojol"].includes(form.serviceType)) {
      if (!form.vehicleBrand.trim()) { setError("Merek kendaraan wajib diisi"); return; }
      if (!form.vehicleModel.trim()) { setError("Model / tipe kendaraan wajib diisi"); return; }
      if (!form.vehicleColor.trim()) { setError("Warna kendaraan wajib diisi"); return; }
      if (!form.plateNumber.trim()) { setError("Nomor polisi wajib diisi"); return; }
    }
    if (form.serviceType === "gocar" && !form.vehiclePhotoFile) { setError("Foto mobil tampak depan wajib diunggah"); return; }
    if (form.serviceType === "ojol" && !form.vehiclePhotoFile) { setError("Foto motor tampak depan wajib diunggah"); return; }
    setError(null);
    onNext();
  };

  const docs = [
    { key: "ktpFile" as const, label: "KTP", tag: "ID", desc: "Foto KTP yang jelas", required: true, ref: ktpRef, file: form.ktpFile },
    { key: "selfieKtpFile" as const, label: "Foto Diri", tag: "Selfie", desc: "Foto diri yang jelas", required: true, ref: selfieRef, file: form.selfieKtpFile },
    { key: "simFile" as const, label: "SIM C / SIM A", tag: "SIM", desc: "Jika mendaftar layanan towing", required: false, ref: simRef, file: form.simFile },
    ...(form.serviceType === "travel"
      ? [{ key: "certFile" as const, label: "STNK Kendaraan", tag: "STNK", desc: "STNK kendaraan yang didaftarkan (wajib)", required: true, ref: certRef, file: form.certFile }]
      : form.serviceType === "rental"
        ? [{ key: "certFile" as const, label: "Legalitas Badan Usaha", tag: "LEGAL", desc: "NIB atau dokumen legalitas usaha (opsional)", required: false, ref: certRef, file: form.certFile }]
        : ["gocar", "ojol"].includes(form.serviceType)
          ? [{ key: "vehiclePhotoFile" as const, label: form.serviceType === "gocar" ? "Foto Mobil Tampak Depan" : "Foto Motor Tampak Depan", tag: form.serviceType === "gocar" ? "MOBIL" : "MOTOR", desc: form.serviceType === "gocar" ? "Foto bagian depan mobil yang jelas" : "Foto bagian depan motor yang jelas", required: true, ref: vehiclePhotoRef, file: form.vehiclePhotoFile }]
          : [{ key: "certFile" as const, label: "Sertifikat Keahlian", tag: "Cert", desc: "Sertifikat pendukung (opsional)", required: false, ref: certRef, file: form.certFile }]),
  ];

  return (
    <div style={{ padding: "24px 20px 100px" }}>
      <SectionTitle>Upload Dokumen</SectionTitle>
      <div style={{ color: "#7a8a9a", fontSize: 13, fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>Dokumen untuk proses verifikasi</div>
      {["travel", "rental"].includes(form.serviceType) && (
        <Card>
          <SectionTitle>{form.serviceType === "travel" ? "Data Armada Travel" : "Data Kendaraan Rental"}</SectionTitle>
          <div style={{ color: "#7a8a9a", fontSize: 13, fontFamily: "'Inter', sans-serif", marginBottom: 12 }}>Seluruh data kendaraan wajib diisi</div>
          {form.serviceType === "rental" && <Field label="Jenis Kendaraan *"><Input value={form.vehicleType} onChange={v => setField("vehicleType", v)} placeholder="Mobil / Motor" /></Field>}
          <Field label="Merek Kendaraan *"><Input value={form.vehicleBrand} onChange={v => setField("vehicleBrand", v)} placeholder="Toyota, Honda, dll." /></Field>
          <Field label="Model Kendaraan *"><Input value={form.vehicleModel} onChange={v => setField("vehicleModel", v)} placeholder="Avanza, Innova, dll." /></Field>
          <Field label="Nomor Polisi *"><Input value={form.plateNumber} onChange={v => setField("plateNumber", v.toUpperCase())} placeholder="KT 1234 VC" /></Field>
          {form.serviceType === "travel"
            ? <Field label="Rute / Wilayah Layanan *">
                <select
                  value={form.routes}
                  onChange={e => setField("routes", e.target.value)}
                  style={{ width: "100%", padding: "13px 14px", borderRadius: 10, border: "1.5px solid #d0dce8", fontSize: 15, fontFamily: "'Inter', sans-serif", outline: "none", background: "#f8fafc", color: form.routes ? "#1a2a3a" : "#7a8a9a" }}
                >
                  <option value="">Pilih provinsi</option>
                  {INDONESIAN_PROVINCES.map(province => <option key={province} value={province}>{province}</option>)}
                </select>
              </Field>
            : <Field label="Jenis Rental *"><Input value={form.serviceMode} onChange={v => setField("serviceMode", v)} placeholder="Lepas kunci / Dengan driver / Keduanya" /></Field>}
        </Card>
      )}
      {["gocar", "ojol"].includes(form.serviceType) && (
        <Card>
          <SectionTitle>Data Kendaraan {form.serviceType === "gocar" ? "Mobil" : "Motor"}</SectionTitle>
          <div style={{ color: "#7a8a9a", fontSize: 13, fontFamily: "'Inter', sans-serif", marginBottom: 4 }}>
            Data ini wajib diisi dan akan ditampilkan kepada pengguna saat memesan layanan.
          </div>
          <Field label="Merek Kendaraan *">
            <Input value={form.vehicleBrand} onChange={v => setField("vehicleBrand", v)} placeholder="Toyota, Honda, Yamaha, dll." />
          </Field>
          <Field label="Model / Tipe Kendaraan *">
            <Input value={form.vehicleModel} onChange={v => setField("vehicleModel", v)} placeholder={form.serviceType === "gocar" ? "Avanza, Xenia, Brio, dll." : "Vario, Beat, NMAX, dll."} />
          </Field>
          <Field label="Warna Kendaraan *">
            <Input value={form.vehicleColor} onChange={v => setField("vehicleColor", v)} placeholder="Hitam, putih, merah, dll." />
          </Field>
          <Field label="Nomor Polisi *">
            <Input value={form.plateNumber} onChange={v => setField("plateNumber", v.toUpperCase())} placeholder="KT 1234 BB" />
          </Field>
        </Card>
      )}
      {["travel", "rental"].includes(form.serviceType) && (
        <Card>
          <div style={{ padding: "14px 0" }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: "#1a2a3a", fontFamily: "'Inter', sans-serif" }}>Foto Kendaraan <span style={{ color: "#e74c3c", fontSize: 12 }}>*wajib</span></div>
            <div style={{ fontSize: 12, color: "#7a8a9a", margin: "4px 0 10px", fontFamily: "'Inter', sans-serif" }}>Unggah foto kendaraan yang jelas dari bagian depan atau sudut 3/4. Foto ini diperiksa admin dan ditampilkan kepada pengguna.</div>
            {form.vehiclePhotoFile && <div style={{ fontSize: 11, color: "#1a7a6a", marginBottom: 8 }}>✓ {form.vehiclePhotoFile.name}</div>}
            <input ref={vehiclePhotoRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }} onChange={e => { const file = e.target.files?.[0]; if (file) setField("vehiclePhotoFile", file); }} />
            <button type="button" onClick={() => vehiclePhotoRef.current?.click()} style={{ padding: "8px 16px", borderRadius: 10, border: "none", background: "#1a3a5c", color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>Upload Foto Kendaraan</button>
          </div>
        </Card>
      )}
      <Card>
        {docs.map((doc, idx) => (
          <div key={doc.key} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 0", borderBottom: idx < docs.length - 1 ? "1px solid #e8f0f8" : "none" }}>
            <div style={{ width: 44, height: 44, borderRadius: 10, background: "rgba(26,122,106,0.1)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: "#1a7a6a", fontFamily: "'Inter', sans-serif" }}>{doc.tag}</span>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: "#1a2a3a", fontFamily: "'Inter', sans-serif" }}>
                {doc.label} {doc.required && <span style={{ color: "#e74c3c", fontSize: 12 }}>*wajib</span>}
              </div>
              <div style={{ fontSize: 12, color: "#7a8a9a", fontFamily: "'Inter', sans-serif" }}>{doc.desc}</div>
              {doc.file && <div style={{ fontSize: 11, color: "#1a7a6a", marginTop: 2, fontFamily: "'Inter', sans-serif" }}>✓ {doc.file.name}</div>}
            </div>
            <input ref={doc.ref} type="file" accept={doc.key === "vehiclePhotoFile" ? "image/*" : "image/*,application/pdf"} style={{ display: "none" }}
              onChange={e => { const f = e.target.files?.[0]; if (f) setField(doc.key, f); }} />
            <button
              onClick={() => doc.ref.current?.click()}
              style={{ padding: "8px 16px", borderRadius: 10, border: "none", background: "#1a3a5c", color: "#fff", fontWeight: 600, fontSize: 13, fontFamily: "'Inter', sans-serif", cursor: "pointer", flexShrink: 0 }}
            >Upload</button>
          </div>
        ))}
      </Card>
      {(error || submitError) && <ErrorMsg>{error || submitError}</ErrorMsg>}
      <BottomBar>
        <BackBtn onClick={onBack}>Kembali</BackBtn>
        <NextBtn onClick={handleNext} disabled={!!submitting}>{submitting ? "Mengirim..." : form.serviceType === "travel" ? "Kirim Pendaftaran" : "Lanjut"}</NextBtn>
      </BottomBar>
    </div>
  );
}

function Step4({ form, setField, onSubmit, onBack, submitting, error }: {
  form: FormData;
  setField: <K extends keyof FormData>(k: K, v: FormData[K]) => void;
  onSubmit: () => void;
  onBack: () => void;
  submitting: boolean;
  error: string | null;
}) {
  const [query, setQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);

  const filtered = query.trim().length >= 2
    ? CITIES.filter(c => c.toLowerCase().includes(query.toLowerCase())).slice(0, 8)
    : [];

  const handleSelect = (city: string) => {
    setField("operatingCity", city);
    setQuery(city);
    setShowDropdown(false);
  };

  const isTravel = form.serviceType === "travel";
  const canSubmit = !!(isTravel ? form.routes : form.operatingCity) && !submitting;

  return (
    <div style={{ padding: "24px 20px 100px" }}>
      <SectionTitle>Area Operasi</SectionTitle>
      {isTravel ? (
        <Card>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#1a7a6a", fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>
            Provinsi Wilayah Layanan
          </div>
          <div style={{ padding: "12px 14px", borderRadius: 10, border: "1.5px solid #d0dce8", background: "#f8fafc", color: "#1a2a3a", fontSize: 15 }}>
            {form.routes}
          </div>
          <div style={{ color: "#7a8a9a", fontSize: 12, marginTop: 8 }}>
            Pendaftaran RIDE Travel menggunakan provinsi sebagai wilayah layanan. Anda tidak perlu memilih kota atau kabupaten.
          </div>
        </Card>
      ) : (
        <Card>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#1a7a6a", fontFamily: "'Inter', sans-serif", marginBottom: 8 }}>
            Cari Kota / Kabupaten
          </div>
          <div style={{ position: "relative" }}>
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setShowDropdown(true); setField("operatingCity", ""); }}
              onFocus={() => setShowDropdown(true)}
              placeholder="Ketik nama kota atau kabupaten..."
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1.5px solid #d0dce8", fontSize: 15, fontFamily: "'Inter', sans-serif", outline: "none", background: "#fff", color: "#1a2a3a" }}
            />
            {showDropdown && filtered.length > 0 && (
              <div style={{ position: "absolute", top: "100%", left: 0, right: 0, background: "#fff", borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,0.12)", zIndex: 100, overflow: "hidden", maxHeight: 240, overflowY: "auto", marginTop: 4 }}>
                {filtered.map(city => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => handleSelect(city)}
                    style={{ display: "block", width: "100%", padding: "12px 16px", textAlign: "left", background: "none", border: "none", cursor: "pointer", fontSize: 14, fontFamily: "'Inter', sans-serif", color: "#1a2a3a", borderBottom: "1px solid #f0f4f8" }}
                  >
                    {city}
                  </button>
                ))}
                <div style={{ padding: "8px 16px", fontSize: 12, color: "#7a8a9a", fontFamily: "'Inter', sans-serif", textAlign: "center" }}>
                  {CITIES.length} kota tersedia
                </div>
              </div>
            )}
          </div>
          {form.operatingCity && (
            <div style={{ marginTop: 10, padding: "10px 14px", borderRadius: 10, background: "rgba(26,122,106,0.08)", fontSize: 14, fontWeight: 600, color: "#1a7a6a", fontFamily: "'Inter', sans-serif" }}>
              ✓ {form.operatingCity}
            </div>
          )}
        </Card>
      )}
      {error && <ErrorMsg>{error}</ErrorMsg>}
      <BottomBar>
        <BackBtn onClick={onBack}>Kembali</BackBtn>
        <button
          onClick={onSubmit}
          disabled={!canSubmit}
          style={{ flex: 1, padding: "16px", borderRadius: 14, border: "none", background: canSubmit ? "linear-gradient(135deg, #1a3a5c 0%, #1a7a6a 100%)" : "#b0c4d0", color: "#fff", fontWeight: 700, fontSize: 16, fontFamily: "'Inter', sans-serif", cursor: canSubmit ? "pointer" : "not-allowed" }}
        >
          {submitting ? "Mengirim..." : "Kirim Pendaftaran"}
        </button>
      </BottomBar>
    </div>
  );
}

function Step5({ form, onLogin }: { form: FormData; onLogin: () => void }) {
  const serviceLabel = SERVICES.find(s => s.id === form.serviceType)?.label ?? form.serviceType;

  return (
    <div style={{ padding: "40px 20px 40px" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <div style={{ width: 88, height: 88, borderRadius: "50%", background: "rgba(255,200,50,0.15)", border: "3px solid #f39c12", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: 24, fontWeight: 800, color: "#1a2a3a", fontFamily: "'Inter', sans-serif" }}>OK</span>
        </div>
        <div style={{ fontSize: 20, fontWeight: 700, color: "#f39c12", fontFamily: "'Inter', sans-serif" }}>Pendaftaran Diterima!</div>
        <div style={{ fontSize: 14, color: "#7a8a9a", textAlign: "center", lineHeight: 1.6, fontFamily: "'Inter', sans-serif" }}>
          Dokumen Anda sedang diverifikasi. Kami akan menghubungi via WhatsApp dalam 1×24 jam.
        </div>
      </div>

      <div style={{ marginTop: 28, background: "#fff", borderRadius: 16, padding: "20px" }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: "#1a2a3a", fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>Status Verifikasi:</div>
        {[
          { label: "Data Diri", status: "Lengkap", color: "#2ecc71" },
          { label: "Layanan", status: serviceLabel, color: "#2ecc71" },
          { label: "Dokumen", status: "Dalam Review", color: "#f39c12" },
          { label: form.serviceType === "travel" ? "Provinsi Layanan" : "Area Operasi", status: form.serviceType === "travel" ? form.routes : form.operatingCity, color: "#2ecc71" },
        ].map(row => (
          <div key={row.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #f0f4f8" }}>
            <span style={{ fontSize: 14, color: "#1a2a3a", fontFamily: "'Inter', sans-serif" }}>{row.label}</span>
            <span style={{ fontSize: 12, fontWeight: 700, fontFamily: "'Inter', sans-serif", color: "#fff", background: row.color, borderRadius: 20, padding: "3px 12px" }}>
              {row.status}
            </span>
          </div>
        ))}
      </div>

      <button
        onClick={onLogin}
        style={{ marginTop: 28, width: "100%", padding: "16px", borderRadius: 14, border: "none", background: "linear-gradient(135deg, #1a3a5c 0%, #1a7a6a 100%)", color: "#fff", fontWeight: 700, fontSize: 16, fontFamily: "'Inter', sans-serif", cursor: "pointer" }}
      >
        Kembali ke Login
      </button>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 18, fontWeight: 700, color: "#1a2a3a", fontFamily: "'Inter', sans-serif", marginBottom: 16 }}>{children}</div>;
}

function Card({ children }: { children: React.ReactNode }) {
  return <div style={{ background: "#fff", borderRadius: 16, padding: "20px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", display: "flex", flexDirection: "column", gap: 14 }}>{children}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 13, fontWeight: 600, color: "#1a7a6a", fontFamily: "'Inter', sans-serif", display: "block", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

function Input({ type, value, onChange, placeholder }: { type: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      style={{ width: "100%", padding: "13px 14px", borderRadius: 10, border: "1.5px solid #d0dce8", fontSize: 15, fontFamily: "'Inter', sans-serif", outline: "none", background: "#f8fafc", color: "#1a2a3a" }} />
  );
}

function ErrorMsg({ children }: { children: React.ReactNode }) {
  return <div style={{ marginTop: 12, color: "#c0392b", fontSize: 13, fontFamily: "'Inter', sans-serif", textAlign: "center" }}>{children}</div>;
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, padding: "16px 20px 28px", background: "#f0f4f8", borderTop: "1px solid #e0eaf0", display: "flex", gap: 12 }}>
      {children}
    </div>
  );
}

function BackBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{ padding: "16px 20px", borderRadius: 14, border: "1.5px solid #d0dce8", background: "#fff", color: "#1a3a5c", fontWeight: 700, fontSize: 16, fontFamily: "'Inter', sans-serif", cursor: "pointer" }}>
      {children}
    </button>
  );
}

function NextBtn({ onClick, children, disabled = false }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{ flex: 1, padding: "16px", borderRadius: 14, border: "none", background: disabled ? "#9ab1b9" : "linear-gradient(135deg, #1a3a5c 0%, #1a7a6a 100%)", color: "#fff", fontWeight: 700, fontSize: 16, fontFamily: "'Inter', sans-serif", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.75 : 1 }}>
      {children}
    </button>
  );
}
