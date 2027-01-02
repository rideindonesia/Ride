export default function KebijakanKomisi() {
  const serviceParam = new URLSearchParams(window.location.search).get("service");
  const serviceType = serviceParam === "travel" ? "travel" : serviceParam === "rental" ? "rental" : "general";
  const title = serviceType === "travel" ? "Kebijakan Platform Fee RIDE Travel" : serviceType === "rental" ? "Kebijakan Platform Fee RIDE Rental" : "Kebijakan Platform & Komisi";
  const subtitle = serviceType === "travel" ? "Khusus Mitra RIDE Travel" : serviceType === "rental" ? "Khusus Mitra RIDE Rental" : "Khusus Mitra Layanan Umum RIDE";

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
          <div style={{ fontSize: 11, color: "#9aa5b4", marginBottom: 16 }}>Terakhir diperbarui: 25 Desember 2026</div>

          {serviceType === "general" && <>
            <p style={{ fontSize: 13, marginBottom: 20 }}>
              Kebijakan ini berlaku untuk mitra layanan umum RIDE, termasuk layanan jasa panggilan dan layanan perjalanan dalam kota yang ditagihkan melalui alur order mitra umum. Travel dan Rental memiliki dasar fee tersendiri sebagaimana dijelaskan pada dokumen khusus masing-masing.
            </p>

            <Section title="1. Platform Fee Layanan Umum">
              <p>Untuk layanan jasa panggilan seperti Ride Auto, Ride Service, Ride Wash, Ride Barber, Ride Inspection, dan Ride Towing, RIDE mengenakan platform fee <strong>5% dari Biaya Panggilan</strong>. Untuk layanan dalam kota/kurir — <strong>Ride Mobil, Ride Ojol, Ride Makan, Ride Kirim, dan Ride Belanja</strong> — platform fee adalah <strong>3% dari ongkos layanan</strong>. Persentase dihitung dari komponen ongkos layanan, bukan dari biaya jasa, harga makanan/barang, atau sparepart.</p>
              <p style={{ marginTop: 8 }}>Biaya jasa/ongkos kerja dan biaya sparepart/material yang ditetapkan mitra adalah <strong>100% hak mitra</strong>. RIDE tidak mengambil persentase dari kedua komponen tersebut.</p>
            </Section>

            <Section title="2. Biaya Layanan Pengguna">
              <p>Untuk <strong>Ride Mobil, Ride Ojol, Ride Makan, Ride Kirim, dan Ride Belanja</strong>, pengguna membayar biaya layanan <strong>Rp1.000 per pesanan</strong>. Untuk jasa panggilan umum dan Rental, biaya layanan tetap mengikuti pengaturan masing-masing yang saat ini Rp2.000. Biaya ini tampil terpisah dan <strong>bukan dasar penghitungan persentase platform fee</strong>.</p>
              <p style={{ marginTop: 8 }}>Karena pembayaran reguler diterima mitra terlebih dahulu, mitra wajib meneruskan biaya layanan kepada RIDE bersama platform fee: <strong>3% untuk lima layanan trip</strong> atau <strong>5% untuk jasa panggilan</strong>.</p>
            </Section>

            <Section title="3. Contoh Penghitungan Setoran Layanan Jasa Panggilan (5%)">
              <div style={{ background: "#f8faff", borderRadius: 12, padding: 14, fontFamily: "monospace", fontSize: 12, lineHeight: 2 }}>
                <div>Biaya Panggilan : Rp50.000</div>
                <div>Platform fee 5% : Rp2.500</div>
                <div>Biaya Layanan : Rp2.000</div>
                <div style={{ borderTop: "1px solid #dce5ef", marginTop: 6, paddingTop: 6, fontWeight: 800, color: "#b45309" }}>Total setoran ke RIDE : Rp4.500</div>
                <div style={{ marginTop: 8 }}>Biaya jasa mitra : Rp150.000</div>
                <div>Sparepart mitra : Rp80.000</div>
                <div style={{ borderTop: "1px solid #dce5ef", marginTop: 6, paddingTop: 6, fontWeight: 800, color: "#15803d" }}>Jasa + sparepart : Rp230.000 (100% mitra)</div>
              </div>
              <p style={{ marginTop: 10 }}>Pada contoh ini, total yang dibayar pengguna adalah Rp282.000. Mitra menyetorkan Rp4.500 kepada RIDE dan mempertahankan Rp277.500, terdiri dari 95% Biaya Panggilan serta 100% biaya jasa dan sparepart.</p>
              <div style={{ background: "#f0faf7", borderRadius: 12, padding: 14, marginTop: 12, fontSize: 12, lineHeight: 2 }}>
                <div><strong>Contoh layanan trip (3%)</strong></div>
                <div>Ongkos Ride Mobil/Ojol/Makan/Kirim/Belanja: Rp50.000</div>
                <div>Platform fee 3%: Rp1.500</div>
                <div>Biaya Layanan: Rp1.000</div>
                <div style={{ borderTop: "1px solid #dce5ef", marginTop: 6, paddingTop: 6, fontWeight: 800, color: "#15803d" }}>Total setoran mitra ke RIDE: Rp2.500</div>
                <div>Pengguna membayar ongkos + biaya layanan (di luar biaya barang/makanan bila ada).</div>
              </div>
            </Section>

            <Section title="4. Alur Pembayaran dan Setoran">
              <ol style={{ paddingLeft: 20 }}>
                <li>Pengguna membayar total yang tercantum pada rincian order kepada mitra menggunakan metode pembayaran yang dipilih.</li>
                <li>Mitra menerima Biaya Panggilan/ongkos layanan, biaya layanan, biaya jasa, dan biaya sparepart apabila ada.</li>
                <li>Mitra menyetorkan platform fee sesuai layanan (3% untuk Ride Mobil/Ojol/Makan/Kirim/Belanja atau 5% untuk jasa panggilan) ditambah biaya layanan sesuai ketentuan layanan.</li>
                <li>Setoran fee diakumulasi pada halaman Platform Fee. Mitra dapat mengirim pembayaran dan bukti transfer melalui aplikasi.</li>
                <li>RIDE memeriksa bukti pembayaran dan memperbarui status tagihan setelah diverifikasi.</li>
              </ol>
              <p style={{ marginTop: 8 }}>Biaya jasa dan sparepart tidak dipotong atau ditahan oleh RIDE. Mitra wajib mencantumkan biaya tersebut secara jujur dan memperoleh persetujuan pengguna sebelum pekerjaan atau pembelian dilakukan.</p>
            </Section>
          </>}

          {serviceType === "travel" && <>
            <p style={{ fontSize: 13, marginBottom: 20 }}>
              Dokumen ini khusus untuk mitra RIDE Travel. Perhitungan Travel tidak menggunakan rumus platform fee layanan umum berdasarkan Biaya Panggilan.
            </p>
            <Section title="1. Besaran Platform Fee Travel">
              <p>Platform fee RIDE Travel adalah <strong>5% dari nilai booking</strong> yang dibayar pengguna untuk pesanan Travel.</p>
              <ul>
                <li><strong>Jadwal Tetap:</strong> 5% dihitung dari harga per kursi dikalikan jumlah kursi yang dipesan.</li>
                <li><strong>Carter:</strong> 5% dihitung dari total nilai booking Carter.</li>
              </ul>
              <p style={{ marginTop: 8 }}>Platform fee Travel memiliki pencatatan dan alur pembayaran khusus. Jangan menggunakan rumus 5% dari Biaya Panggilan ditambah Rp2.000 yang berlaku untuk layanan umum.</p>
            </Section>
            <Section title="2. Transparansi Harga dan Booking">
              <p>Mitra wajib menetapkan harga jadwal atau Carter secara jelas sebelum layanan dipublikasikan. Jumlah penumpang, kursi, rute, waktu keberangkatan, dan total booking harus sesuai informasi yang ditampilkan kepada pengguna.</p>
              <p style={{ marginTop: 8 }}>Untuk Jadwal Tetap, dasar booking mengikuti harga per kursi dan jumlah kursi. Untuk Carter, dasar booking mengikuti total harga Carter yang dipublikasikan dan disetujui pengguna.</p>
            </Section>
            <Section title="3. Pembayaran Fee Travel">
              <p>Pembayaran booking dan penyetoran platform fee mengikuti instruksi serta status yang ditampilkan pada halaman pemesanan dan dashboard mitra Travel. Pesanan yang mensyaratkan verifikasi pembayaran hanya dapat diproses sesuai status verifikasi di aplikasi.</p>
              <p style={{ marginTop: 8 }}>Rincian booking, pembayaran, dan fee Travel ditangani terpisah dari tagihan platform fee layanan umum.</p>
            </Section>
            <Section title="4. Contoh Penghitungan">
              <div style={{ background: "#eff6ff", borderRadius: 12, padding: 14, fontSize: 12, lineHeight: 2 }}>
                <div>Harga per kursi: Rp100.000</div>
                <div>Jumlah kursi: 2</div>
                <div>Nilai booking: Rp200.000</div>
                <div style={{ borderTop: "1px solid #dbeafe", marginTop: 6, paddingTop: 6, color: "#1d4ed8", fontWeight: 800 }}>Platform fee Travel 5%: Rp10.000</div>
              </div>
              <p style={{ marginTop: 8 }}>Contoh di atas hanya ilustrasi perhitungan Jadwal Tetap. Nilai yang berlaku adalah nilai booking aktual yang tercatat di sistem.</p>
            </Section>
            <Section title="5. Aturan Operasional Travel">
              <ul>
                <li>Pastikan kendaraan, pengemudi, SIM, STNK, dan informasi rute sesuai data yang disetujui.</li>
                <li>Perbarui jadwal dan ketersediaan kursi secara akurat.</li>
                <li>Carter hanya untuk satu penumpang; setelah satu booking diterima, jadwal Carter dianggap penuh.</li>
                <li>Jalankan proses penjemputan, perjalanan, dan penyelesaian melalui fitur RIDE Travel.</li>
              </ul>
            </Section>
          </>}

          {serviceType === "rental" && <>
            <p style={{ fontSize: 13, marginBottom: 20 }}>
              Dokumen ini khusus untuk mitra RIDE Rental. Fee Rental menggunakan tarif dan dasar penghitungan sendiri, bukan rumus 5% dari Biaya Panggilan layanan umum.
            </p>
            <Section title="1. Besaran Platform Fee Rental">
              <p>Tarif khusus RIDE Rental saat ini menggunakan nilai bawaan <strong>15% dari Biaya Rental</strong>. Persentase yang berlaku mengikuti pengaturan Rental pada sistem Admin dan nilai yang ditampilkan pada rincian transaksi.</p>
              <p style={{ marginTop: 8 }}>Pada transaksi Rental yang menampilkan Biaya Layanan & Admin, komponen tetap tersebut dicatat terpisah dan ikut menjadi bagian setoran mitra kepada RIDE. Nilai yang berlaku ditampilkan di rincian transaksi; pengaturan saat ini adalah Rp2.000 per order.</p>
            </Section>
            <Section title="2. Dasar Penghitungan">
              <p>Persentase fee Rental dihitung dari nilai Biaya Rental pada pesanan. Biaya tersebut tidak dihitung sebagai Biaya Panggilan dan tidak menggunakan tarif 5% layanan umum.</p>
              <div style={{ background: "#f0fdf4", borderRadius: 12, padding: 14, fontSize: 12, lineHeight: 2, marginTop: 10 }}>
                <div>Contoh Biaya Rental: Rp300.000</div>
                <div>Fee Rental 15%: Rp45.000</div>
                <div>Biaya Layanan & Admin (jika tercantum): Rp2.000</div>
                <div style={{ borderTop: "1px solid #dcfce7", marginTop: 6, paddingTop: 6, color: "#15803d", fontWeight: 800 }}>Contoh setoran: Rp47.000</div>
              </div>
              <p style={{ marginTop: 8 }}>Contoh ini mengikuti tarif bawaan 15% dan biaya layanan Rental Rp2.000. Gunakan rincian di aplikasi apabila Admin mengubah tarif atau komponen biaya.</p>
            </Section>
            <Section title="3. Pembayaran dan Setoran">
              <p>Pengguna melakukan pembayaran sesuai instruksi yang tercantum pada pesanan Rental. Mitra bertanggung jawab menyetorkan fee Rental dan komponen tetap yang tercantum pada rincian transaksi melalui alur pembayaran yang disediakan RIDE.</p>
              <p style={{ marginTop: 8 }}>Riwayat setoran dan status verifikasi ditampilkan pada menu Platform Fee di akun mitra, apabila transaksi Rental menggunakan alur order mitra umum.</p>
            </Section>
            <Section title="4. Tanggung Jawab Mitra Rental">
              <ul>
                <li>Memastikan kondisi, dokumen, foto, dan informasi kendaraan sesuai data yang disetujui.</li>
                <li>Menampilkan harga, jenis rental, metode lepas kunci atau dengan driver, dan syarat sewa secara jelas.</li>
                <li>Memperbarui ketersediaan dan periode sewa agar tidak terjadi pemesanan ganda.</li>
                <li>Mendokumentasikan serah-terima dan pengembalian kendaraan serta kondisi kendaraan.</li>
              </ul>
            </Section>
          </>}

          <Section title={serviceType === "travel" ? "6. Perubahan dan Keberatan Fee" : serviceType === "rental" ? "5. Perubahan dan Keberatan Fee" : "5. Perubahan dan Keberatan Fee"}>
            <p>Perubahan tarif akan diinformasikan melalui aplikasi atau saluran komunikasi resmi RIDE sebelum diberlakukan. Periksa tarif pada rincian transaksi dan halaman Akun sebelum menyetujui pesanan.</p>
            <p style={{ marginTop: 8 }}>Jika terdapat selisih fee atau setoran, kirim nomor pesanan, rincian perhitungan, dan bukti pembayaran melalui menu bantuan atau email <strong>mitra@rideindonesia.com</strong>. RIDE akan meninjau data transaksi dan memberikan hasil pemeriksaan.</p>
          </Section>
          <Section title="Hubungi RIDE">
            <ul>
              <li>Email Mitra: <strong>mitra@rideindonesia.com</strong></li>
              <li>Telepon: <strong>+62 878 6821 5823</strong></li>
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
