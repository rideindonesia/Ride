export default function KebijakanPrivasiMitra() {
  const serviceParam = new URLSearchParams(window.location.search).get("service");
  const serviceType = serviceParam === "travel" ? "travel" : serviceParam === "rental" ? "rental" : "general";
  const title = serviceType === "travel" ? "Kebijakan Privasi Mitra Travel" : serviceType === "rental" ? "Kebijakan Privasi Mitra Rental" : "Kebijakan Privasi Mitra";
  const subtitle = serviceType === "travel" ? "Data mitra, kendaraan, pengemudi, dan perjalanan" : serviceType === "rental" ? "Data mitra, kendaraan, dan transaksi sewa" : "Untuk Mitra Layanan Umum RIDE";

  return (
    <div style={{ minHeight: "100vh", background: "#f4f7fb", fontFamily: "'Inter', sans-serif", overflowY: "auto" }}>
      <div style={{ background: "#fff", borderBottom: "1px solid #eef2f7", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={() => window.history.back()} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 22, padding: 0, color: "#1a2a3a" }}>←</button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: "#1a2a3a" }}>{title}</div>
          <div style={{ fontSize: 11, color: "#9aa5b4" }}>{subtitle}</div>
        </div>
      </div>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: "20px 16px 40px" }}>
        <div style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 2px 8px rgba(0,0,0,0.06)", lineHeight: 1.7, color: "#2d3748" }}>
          <div style={{ fontSize: 11, color: "#9aa5b4", marginBottom: 16 }}>Terakhir diperbarui: 23 Desember 2026</div>
          <p style={{ fontSize: 13, marginBottom: 20 }}>
            PT Alvi Utama Karya ("RIDE") menjelaskan melalui kebijakan ini jenis data mitra yang digunakan, tujuan pemrosesan, pihak yang dapat menerima data, serta pilihan dan hak mitra atas data pribadi.
          </p>

          <Section title="1. Data yang Dapat Kami Kumpulkan">
            <SubTitle>1.1. Data akun dan identitas</SubTitle>
            <ul>
              <li>Nama, nomor telepon, alamat email, foto profil, dan informasi akun.</li>
              <li>Kata sandi dalam bentuk hash kriptografis; kata sandi asli tidak ditampilkan sebagai teks biasa.</li>
              <li>Foto KTP/identitas, selfie atau foto verifikasi, serta dokumen lain yang diminta saat pendaftaran.</li>
              <li>Informasi rekening atau data pembayaran apabila diminta untuk keperluan transaksi atau administrasi.</li>
            </ul>
            <SubTitle>1.2. Data operasional dan transaksi</SubTitle>
            <ul>
              <li>Jenis layanan, wilayah operasional, informasi layanan, estimasi harga, foto, pesanan, status order, dan riwayat komunikasi terkait layanan.</li>
              <li>Rincian pembayaran, setoran platform fee, bukti transfer, status verifikasi, rating, ulasan, dan laporan bantuan.</li>
              <li>Riwayat login, alamat IP, informasi browser/perangkat yang dikirim saat login, serta log aktivitas yang diperlukan untuk keamanan dan pemecahan masalah.</li>
            </ul>
            {serviceType === "travel" && <>
              <SubTitle>1.3. Data khusus RIDE Travel</SubTitle>
              <ul>
                <li>Data kendaraan seperti jenis, merek, model, warna, nomor polisi, dan foto kendaraan.</li>
                <li>Data pengemudi, foto pengemudi, SIM, dan STNK yang diperlukan untuk verifikasi.</li>
                <li>Rute, jadwal, kapasitas, harga, booking penumpang, titik jemput dan tujuan, serta status perjalanan.</li>
                <li>Lokasi kendaraan selama perjalanan apabila fitur pelacakan aktif dan izin lokasi tersedia.</li>
              </ul>
            </>}
            {serviceType === "rental" && <>
              <SubTitle>1.3. Data khusus RIDE Rental</SubTitle>
              <ul>
                <li>Data kendaraan, jenis rental, merek/model, foto, nomor polisi, dan dokumen kendaraan yang diminta untuk verifikasi.</li>
                <li>Informasi ketersediaan kendaraan, tarif, durasi sewa, metode rental, dan rincian booking.</li>
                <li>Data serah-terima dan pengembalian kendaraan atau catatan kondisi kendaraan apabila direkam dalam proses layanan.</li>
              </ul>
            </>}
            {serviceType === "general" && <>
              <SubTitle>1.3. Data khusus layanan umum</SubTitle>
              <ul>
                <li>Jenis keahlian atau layanan, wilayah jangkauan, informasi pekerjaan, biaya jasa, material/sparepart, dan foto pendukung yang dikirim untuk suatu pesanan.</li>
                <li>Informasi lokasi perangkat untuk pencocokan mitra terdekat dan koordinasi order apabila izin lokasi diberikan.</li>
              </ul>
            </>}
          </Section>

          <Section title="2. Penggunaan Data Lokasi">
            <p>RIDE dapat memproses lokasi perangkat mitra untuk pencocokan mitra terdekat, perhitungan atau estimasi jarak, navigasi, serta koordinasi dan pelacakan pesanan yang sedang berlangsung. Lokasi hanya digunakan sesuai kebutuhan fitur dan izin perangkat yang diberikan.</p>
            <p style={{ marginTop: 8 }}>Jika izin lokasi latar belakang dan layanan lokasi mitra diaktifkan, pembaruan lokasi dapat berlangsung saat aplikasi tidak sedang terbuka melalui layanan lokasi latar depan Android yang menampilkan notifikasi. Saat mitra Offline atau keluar dari akun, pencocokan order baru dihentikan; apabila masih ada pesanan aktif, pembaruan lokasi dapat berlanjut sampai proses pesanan tersebut selesai. Ketersediaan dan ketepatan pembaruan bergantung pada izin perangkat, koneksi, dan pengaturan sistem operasi.</p>
            <p style={{ marginTop: 8 }}>Lokasi dapat ditampilkan kepada pengguna yang terkait dengan pesanan untuk membantu penjemputan, kedatangan, atau pelacakan perjalanan. RIDE tidak menggunakan lokasi mitra untuk iklan bertarget dalam layanan ini.</p>
          </Section>

          <Section title="3. Tujuan Penggunaan Data">
            <ul>
              <li>Memproses pendaftaran, verifikasi identitas, kendaraan, dan kelayakan layanan.</li>
              <li>Menampilkan profil dan layanan mitra yang relevan kepada pengguna.</li>
              <li>Mencocokkan pesanan, mengelola jadwal/booking, mendukung perjalanan, rental, dan komunikasi terkait order.</li>
              <li>Menghitung transaksi, platform fee, setoran, dan verifikasi bukti pembayaran.</li>
              <li>Mengirim notifikasi, menangani laporan, meningkatkan keamanan, mencegah penyalahgunaan, dan memenuhi kewajiban hukum.</li>
            </ul>
          </Section>

          <Section title="4. Pembagian Data">
            <SubTitle>4.1. Dengan pengguna</SubTitle>
            <p>Informasi profil dan layanan yang diperlukan untuk memilih atau menjalankan pesanan dapat ditampilkan kepada pengguna, seperti nama mitra, foto profil, jenis layanan, rating, dan informasi kendaraan/pengemudi yang relevan. Nomor telepon atau lokasi dibagikan hanya ketika diperlukan untuk koordinasi pesanan atau sesuai fitur yang digunakan.</p>
            <SubTitle>4.2. Penyedia layanan pendukung</SubTitle>
            <p>RIDE dapat menggunakan penyedia layanan pendukung untuk penyimpanan foto/dokumen, peta dan rute, pengiriman OTP/notifikasi, hosting, serta pemrosesan atau verifikasi pembayaran apabila digunakan. Data yang diperlukan dapat diproses oleh penyedia tersebut untuk menjalankan fungsi layanan, dengan pembatasan sesuai kebutuhan operasional dan ketentuan yang berlaku.</p>
            <SubTitle>4.3. Dokumen dan kewajiban hukum</SubTitle>
            <p>Dokumen identitas, SIM, STNK, dan dokumen verifikasi tidak ditampilkan sebagai konten publik. Dokumen tersebut dapat diakses oleh personel RIDE yang berwenang dan penyedia penyimpanan/pemrosesan yang diperlukan, atau diungkapkan apabila diwajibkan oleh hukum atau otoritas yang berwenang.</p>
            <p style={{ fontWeight: 700, color: "#1a7a4a", marginTop: 8 }}>RIDE tidak menjual data pribadi mitra kepada pihak lain untuk tujuan pemasaran.</p>
          </Section>

          <Section title="5. Keamanan Data">
            <p>RIDE menerapkan langkah teknis dan organisasi yang dirancang untuk membatasi akses serta melindungi data, termasuk penggunaan koneksi HTTPS, penyimpanan kata sandi dalam bentuk hash, pembatasan akses dokumen verifikasi, serta kontrol akses akun. Tidak ada metode penyimpanan atau transmisi elektronik yang dapat dijamin aman secara mutlak; mitra juga wajib menjaga kerahasiaan kata sandi dan perangkatnya.</p>
          </Section>

          <Section title="6. Penyimpanan dan Penghapusan Data">
            <p>Data disimpan selama diperlukan untuk mengelola akun, layanan, transaksi, keamanan, penyelesaian sengketa, dan kewajiban hukum atau pencatatan yang berlaku. Setelah tujuan pemrosesan berakhir, data akan dihapus atau dianonimkan apabila tidak lagi diperlukan, kecuali data tersebut masih wajib disimpan berdasarkan hukum, audit, atau penyelesaian kewajiban yang belum selesai.</p>
            <p style={{ marginTop: 8 }}>Karena kebutuhan penyimpanan dapat berbeda menurut jenis data dan kewajiban yang berlaku, kebijakan ini tidak menjanjikan jangka penghapusan tetap untuk seluruh dokumen atau transaksi.</p>
          </Section>

          <Section title="7. Hak Mitra">
            <p>Mitra dapat meminta akses, koreksi, pembaruan, salinan, atau penghapusan data pribadi sesuai ketentuan yang berlaku. Permintaan dapat memerlukan verifikasi identitas dan dapat dibatasi jika terdapat pesanan aktif, kewajiban pembayaran, sengketa, pencegahan penipuan, atau kewajiban penyimpanan berdasarkan hukum.</p>
            <p style={{ marginTop: 8 }}>Untuk permintaan atau keluhan terkait privasi, hubungi <strong>mitra@rideindonesia.com</strong>.</p>
          </Section>

          <Section title="8. Privasi Anak dan Persyaratan Mitra">
            <p>Pendaftaran mitra mengikuti persyaratan usia, identitas, dan kelayakan yang ditampilkan pada formulir serta ketentuan hukum yang berlaku. RIDE tidak bermaksud mengumpulkan data dari orang yang tidak memenuhi persyaratan pendaftaran mitra.</p>
          </Section>

          <Section title="9. Perubahan Kebijakan">
            <p>RIDE dapat memperbarui kebijakan ini untuk mencerminkan perubahan layanan, sistem, atau ketentuan hukum. Perubahan material akan diumumkan melalui aplikasi atau saluran komunikasi resmi. Versi terbaru dan tanggal pembaruannya akan ditampilkan pada halaman ini.</p>
          </Section>

          <Section title="10. Hubungi Kami">
            <ul>
              <li><strong>Email Mitra:</strong> mitra@rideindonesia.com</li>
              <li><strong>Email Umum:</strong> support@rideindonesia.com</li>
              <li><strong>Telepon:</strong> +62 878 6821 5823</li>
              <li><strong>Pengelola:</strong> PT Alvi Utama Karya</li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: "#1a2a3a", marginBottom: 8, borderLeft: "3px solid #0ea56a", paddingLeft: 10 }}>{title}</div>
      <div style={{ fontSize: 13, paddingLeft: 4 }}>{children}</div>
    </div>
  );
}

function SubTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 13, fontWeight: 700, color: "#2d3748", marginTop: 10, marginBottom: 4 }}>{children}</div>;
}
