export default function SyaratKetentuanMitra() {
  const serviceParam = new URLSearchParams(window.location.search).get("service");
  const serviceType = serviceParam === "travel" ? "travel" : serviceParam === "rental" ? "rental" : "general";
  const title = serviceType === "travel" ? "Perjanjian Kemitraan RIDE Travel" : serviceType === "rental" ? "Perjanjian Kemitraan RIDE Rental" : "Perjanjian Kemitraan RIDE";
  const subtitle = serviceType === "travel" ? "Syarat dan ketentuan mitra Travel" : serviceType === "rental" ? "Syarat dan ketentuan mitra Rental" : "Syarat dan ketentuan mitra layanan umum";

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
            Dengan menjadi mitra RIDE, Anda menyatakan telah membaca dan memahami ketentuan ini. Perjanjian berlaku sejak pendaftaran disetujui dan akun mitra diaktifkan. Ketentuan khusus di halaman ini mengikuti jenis layanan yang Anda daftarkan.
          </p>

          <Section title="1. Definisi">
            <ul>
              <li><strong>RIDE / Platform</strong> — aplikasi dan sistem layanan yang dikelola oleh PT Alvi Utama Karya.</li>
              <li><strong>Mitra</strong> — penyedia layanan independen yang pendaftarannya telah disetujui RIDE.</li>
              <li><strong>Pengguna</strong> — orang yang memesan layanan melalui RIDE.</li>
              <li><strong>Pesanan</strong> — permintaan layanan atau booking yang tercatat pada aplikasi.</li>
              <li><strong>Platform fee</strong> — kewajiban fee mitra kepada RIDE sesuai jenis layanan dan rincian transaksi.</li>
              <li><strong>Setoran fee</strong> — pembayaran mitra kepada RIDE untuk melunasi platform fee dan komponen tetap yang menjadi kewajiban mitra.</li>
            </ul>
          </Section>

          <Section title="2. Persyaratan dan Verifikasi">
            <ul>
              <li>Memberikan identitas, nomor telepon, dan informasi pendaftaran yang benar serta dapat diverifikasi.</li>
              <li>Memenuhi persyaratan usia, kompetensi, kendaraan, dokumen, dan wilayah layanan yang ditampilkan pada formulir pendaftaran.</li>
              <li>Menjaga agar dokumen identitas, dokumen kendaraan, izin mengemudi, dan informasi rekening yang diminta tetap sah dan akurat.</li>
              <li>Memberi tahu RIDE apabila terdapat perubahan data penting atau dokumen tidak lagi berlaku.</li>
            </ul>
          </Section>

          {serviceType === "general" && <>
            <Section title="3. Ketentuan Layanan Umum">
              <ul>
                <li>Mitra wajib memberikan layanan secara profesional, jujur, aman, dan sesuai keahlian yang didaftarkan.</li>
                <li>Mitra wajib menjelaskan estimasi biaya jasa dan sparepart kepada pengguna sebelum pekerjaan atau pembelian dilakukan.</li>
                <li>Biaya jasa/ongkos kerja dan sparepart/material ditetapkan mitra dan menjadi 100% hak mitra.</li>
                <li>Mitra tidak boleh menambah biaya yang belum disetujui pengguna.</li>
                <li>Mitra wajib memperbarui status pesanan melalui aplikasi dan menyelesaikan pesanan sesuai prosedur.</li>
              </ul>
            </Section>
            <Section title="4. Pembayaran dan Kewajiban Setoran">
              <SubTitle>4.1. Pembayaran oleh pengguna</SubTitle>
              <p>Untuk layanan umum, pengguna membayar total rincian pesanan langsung kepada mitra menggunakan metode yang dipilih pada pesanan. Total tersebut dapat terdiri dari Biaya Panggilan, Biaya Layanan & Admin Rp2.000, biaya jasa, dan biaya sparepart apabila ada.</p>
              <SubTitle>4.2. Kewajiban kepada RIDE</SubTitle>
              <p>Mitra wajib menyetorkan kepada RIDE sebesar <strong>5% dari Biaya Panggilan ditambah Biaya Layanan & Admin Rp2.000 per order</strong>. Nominal Rp2.000 dibayar pengguna sebagai komponen terpisah, diterima mitra bersama pembayaran order, lalu disetorkan mitra kepada RIDE. Nominal Rp2.000 bukan dasar penghitungan persentase 5%.</p>
              <SubTitle>4.3. Hak pendapatan mitra</SubTitle>
              <p>Biaya jasa dan sparepart adalah 100% hak mitra dan tidak dikenakan potongan persentase. Dari Biaya Panggilan, mitra mempertahankan 95% setelah platform fee 5% disetorkan. Mitra tidak menyetorkan persentase dari biaya jasa atau sparepart.</p>
              <SubTitle>4.4. Pembayaran setoran</SubTitle>
              <p>Setoran fee ditampilkan dan diakumulasi pada menu Platform Fee. Mitra melakukan transfer ke rekening RIDE yang tertera di aplikasi, mengunggah bukti pembayaran, dan menunggu verifikasi Admin. Pembayaran dapat dilakukan sebagian sesuai ketentuan yang tersedia pada menu tagihan.</p>
            </Section>
          </>}

          {serviceType === "travel" && <>
            <Section title="3. Ketentuan Khusus Mitra RIDE Travel">
              <ul>
                <li>Mitra bertanggung jawab atas kebenaran rute, kota asal dan tujuan, tanggal, waktu keberangkatan, tarif, dan kapasitas kursi.</li>
                <li>Kendaraan dan pengemudi yang digunakan harus sesuai data yang disetujui RIDE. SIM dan STNK yang diminta untuk verifikasi harus tetap berlaku.</li>
                <li>Mitra wajib memperbarui ketersediaan jadwal dan memproses penumpang melalui aplikasi.</li>
                <li>Carter hanya untuk satu penumpang. Setelah satu booking Carter diterima, jadwal dianggap penuh dan tidak menerima booking berikutnya.</li>
                <li>Mitra wajib menjalankan tahapan penjemputan, perjalanan, dan penyelesaian melalui RIDE Travel.</li>
              </ul>
            </Section>
            <Section title="4. Pembayaran dan Fee RIDE Travel">
              <p>Platform fee Travel sebesar <strong>5% dari nilai booking</strong>. Untuk Jadwal Tetap, nilai booking dihitung dari harga per kursi dikalikan jumlah kursi yang dipesan. Untuk Carter, nilai booking adalah total harga Carter.</p>
              <p style={{ marginTop: 8 }}>Travel menggunakan alur pembayaran dan pencatatan fee khusus. Pembayaran booking dan status verifikasinya mengikuti instruksi yang ditampilkan pada halaman pemesanan. Ketentuan layanan umum berupa 5% dari Biaya Panggilan ditambah Rp2.000 tidak digunakan sebagai rumus fee Travel.</p>
            </Section>
          </>}

          {serviceType === "rental" && <>
            <Section title="3. Ketentuan Khusus Mitra RIDE Rental">
              <ul>
                <li>Mitra wajib memastikan jenis kendaraan, merek, model, foto, nomor polisi, dan dokumen kendaraan sesuai data yang disetujui.</li>
                <li>Mitra wajib menjelaskan metode rental, termasuk lepas kunci atau dengan driver, serta syarat penggunaan kendaraan sebelum pesanan dikonfirmasi.</li>
                <li>Mitra wajib memperbarui ketersediaan kendaraan dan tidak menerima booking yang bertabrakan.</li>
                <li>Mitra wajib mendokumentasikan kondisi kendaraan pada saat serah-terima dan pengembalian.</li>
                <li>Mitra bertanggung jawab menjaga kelayakan kendaraan dan keabsahan dokumen selama kendaraan ditawarkan di RIDE Rental.</li>
              </ul>
            </Section>
            <Section title="4. Pembayaran dan Fee RIDE Rental">
              <p>RIDE Rental menggunakan tarif khusus. Nilai bawaan saat ini adalah <strong>15% dari Biaya Rental</strong>; tarif yang berlaku mengikuti pengaturan Rental di sistem Admin dan rincian transaksi.</p>
              <p style={{ marginTop: 8 }}>Biaya Layanan & Admin, apabila tercantum pada rincian transaksi, merupakan komponen tetap yang dicatat terpisah dan ikut menjadi kewajiban setoran mitra. Nilai yang berlaku ditampilkan di aplikasi; pengaturan saat ini Rp2.000 per order.</p>
              <p style={{ marginTop: 8 }}>Rumus fee layanan umum 5% dari Biaya Panggilan tidak digunakan untuk menghitung persentase fee Rental.</p>
            </Section>
          </>}

          <Section title={serviceType === "general" ? "5. Pengelolaan Pesanan" : "5. Pengelolaan Pesanan dan Pembatalan"}>
            <ul>
              <li>Mitra wajib menerima atau menolak pesanan melalui aplikasi dan tidak boleh memanipulasi status pesanan.</li>
              <li>Setelah menerima pesanan, mitra wajib menjalankan layanan sesuai jadwal dan rincian yang disepakati.</li>
              <li>Jika terjadi kendala atau pembatalan, mitra wajib memberikan alasan yang benar dan mengikuti prosedur di aplikasi.</li>
              <li>Mitra tidak boleh meminta biaya tambahan yang tidak tercantum atau tidak disetujui pengguna.</li>
            </ul>
          </Section>

          <Section title="6. Pembayaran di Luar Rincian Pesanan">
            <p>Metode pembayaran langsung dari pengguna kepada mitra yang memang ditampilkan atau diperbolehkan pada rincian pesanan bukan pelanggaran. Mitra dilarang menyembunyikan nilai transaksi, mengubah rincian secara tidak sah, atau mengarahkan pengguna melakukan pembayaran tambahan di luar kesepakatan untuk menghindari kewajiban fee kepada RIDE.</p>
          </Section>

          <Section title="7. Rating, Keselamatan, dan Perilaku">
            <ul>
              <li>Mitra wajib menjaga keselamatan diri, pengguna, pengemudi, penumpang, dan kendaraan selama layanan berlangsung.</li>
              <li>Mitra wajib menjaga komunikasi yang sopan dan tidak melakukan pelecehan, ancaman, diskriminasi, atau tindakan melanggar hukum.</li>
              <li>Pengguna dapat memberikan rating dan ulasan setelah layanan. Mitra dapat mengajukan keberatan melalui saluran bantuan RIDE.</li>
            </ul>
          </Section>

          <Section title="8. Penangguhan dan Pengakhiran Kemitraan">
            <p>RIDE dapat membatasi, menangguhkan, atau mengakhiri akses mitra apabila terdapat pelanggaran ketentuan, penyalahgunaan platform, penipuan, dokumen tidak valid, atau risiko keselamatan. Mitra dapat mengakhiri kemitraan dengan menghubungi RIDE setelah pesanan aktif, bukti transaksi, dan kewajiban setoran diselesaikan.</p>
          </Section>

          <Section title="9. Perubahan Ketentuan">
            <p>Perubahan material terhadap fee atau ketentuan kemitraan akan diinformasikan melalui aplikasi atau saluran komunikasi resmi RIDE sebelum berlaku. Ketentuan fee yang diterapkan pada suatu pesanan mengikuti rincian dan tarif yang berlaku ketika pesanan tersebut diproses, kecuali diinformasikan lain.</p>
          </Section>

          <Section title="10. Hukum dan Kontak">
            <p>Perjanjian ini tunduk pada hukum Republik Indonesia. Pertanyaan, keberatan, atau pengaduan dapat disampaikan melalui <strong>mitra@rideindonesia.com</strong> atau telepon <strong>+62 878 6821 5823</strong>.</p>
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
