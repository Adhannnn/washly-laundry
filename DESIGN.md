# 🎨 Washly Laundry - Design System & Feature Specifications

Dokumen ini mendefinisikan panduan desain menyeluruh (*Design System*), identitas visual, kalibrasi *Anti-Slop*, ergonomi antarmuka kasir, serta spesifikasi kebutuhan fitur (*Feature Requirements*) untuk aplikasi **Washly Laundry System**.

---

## 🧼 1. Filosofi Desain & Karakter Brand

Washly Laundry dirancang dengan satu prinsip utama: **Cepat, Bersih, Terpercaya, dan Tanpa Hambatan (Frictionless POS)**.

Antarmuka ini dibangun untuk kasir yang bekerja cepat di outlet nyata—menimbang pakaian, melayani antrian pelanggan, menghitung kembalian uang tunai, dan mencetak struk thermal dalam hitungan detik.

### Jiwa Brand (Brand Personality)
- **Segar & Higienis:** Menggunakan spektrum warna air dan sabun bersih (Cyan, Sky, dan Emerald), bukan palet dashboard AI generik yang gelap atau ungu neon yang melelahkan mata.
- **Transparan & Teratur:** Struktur visual mengutamakan kontras angka dan status. Kasir langsung tahu apakah pesanan sudah lunas, pakaian sedang dikeringkan, atau stok deterjen menipis.
- **Uji Karakter (*The Swap Test*):** Jika logo Washly diganti, antarmuka ini tetap langsung dikenali sebagai sistem operasional laundromat modern: kalkulator kilogram real-time, status alur cuci multi-tahap, selector parfum/sabun, dan preview struk thermal 58mm/80mm.

---

## 🎛️ 2. Kalibrasi Design Dials (Antislop Part 3)

Sesuai standar `antislop`, antarmuka Washly dikalibrasi pada skala 1–5:

| Dial | Level | Penjelasan & Rationale |
| :--- | :---: | :--- |
| **ENERGY** | **2 / 5** | Tenang, stabil, dan tidak berisik. Kasir berinteraksi dengan layar ini selama 8–10 jam sehari. Warna latar slate lembut (`bg-slate-50`) mencegah mata lelah. |
| **RHYTHM** | **3 / 5** | Tata letak kartu grid konsisten dengan spasi 16–24px. Pemisahan visual tegas antara input transaksi, rincian pembayaran, dan tombol checkout utama. |
| **MOTION** | **2 / 5** | Halus dan bertujuan. Transisi modal cepat (150–200ms) agar kasir tidak terhambat. Animasi *confetti* perayaan hanya muncul saat checkout sukses tanpa mengganggu ritme kerja. |

---

## 🎨 3. Sistem Warna & Kontras

Palet warna dipilih secara cermat agar lolos standar aksesibilitas kontras WCAG AA/AAA:

```
[ Primary Cyan ]     [ Neutral Slate ]    [ Status Emerald ]   [ Warning Amber ]    [ Danger Rose ]
   #06b6d4 / #0284c7     #0f172a / #f8fafc    #10b981 / #059669    #f59e0b / #d97706    #ef4444 / #e11d48
   Kesegaran air        Teks & Latar         Lunas & Siap         Proses & Menipis     Belum Lunas & Hapus
```

### Panduan Penggunaan Token Warna:
- **Latar Belakang:** `bg-slate-50` (halaman utama), `bg-white` (kartu konten dan modal), `bg-slate-900` (halaman login untuk fokus visual).
- **Teks Utama:** `text-slate-900` (judul & label penting), `text-slate-600` (subteks dan meta info), `text-slate-400` (placeholder).
- **Indikator Finansial & Status:**
  - `bg-emerald-50 text-emerald-700 border-emerald-200`: Pesanan **LUNAS** atau cucian **SIAP DIAMBIL**.
  - `bg-amber-50 text-amber-700 border-amber-200`: Pesanan **DALAM PROSES** (Cuci / Kering / Setrika) atau stok menipis.
  - `bg-rose-50 text-rose-700 border-rose-200`: Tagihan **BELUM LUNAS** atau stok habis.
  - `bg-indigo-50 text-indigo-700 border-indigo-200`: Layanan **EXPRESS KILAT**.

---

## 🔤 4. Tipografi & Hierarki Visual

Menggunakan font modern sans-serif bersistem native (Inter / System UI) yang ringan di-render pada tablet murah:

- **Judul Halaman (H1):** `text-2xl font-bold tracking-tight text-slate-900`
- **Subjudul / Section (H2):** `text-lg font-semibold text-slate-800`
- **Body / Label:** `text-sm font-medium text-slate-700`
- **Data Nominal & Angka:** `font-bold tracking-tight tabular-nums` (memastikan digit harga Rupiah sejajar secara vertikal saat ditinjau).
- **Badge / Status Tag:** `text-xs font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider`

---

## 📱 5. Ergonomi Antarmuka Kasir (POS & Mobile First)

Kasir sering mengoperasikan sistem menggunakan tablet layar sentuh atau ponsel di meja resepsionis:

1. **Target Sentuh Minimum (Touch Targets):**
   - Seluruh tombol aksi, tombol angka quick-pay, dan selector layanan memiliki tinggi minimal **44px** (rekomendasi: `h-11` atau `h-12`).
2. **Kalkulator Kilogram & Quick-Cash:**
   - Tombol penambah/pengurang berat (`+` dan `-`) berukuran besar dan mudah ditekan.
   - Pilihan nominal uang pas (`Uang Pas`, `Rp 20.000`, `Rp 50.000`, `Rp 100.000`) untuk mempercepat perhitungan kembalian uang tunai.
3. **Sidebar Adaptif:**
   - Desktop: Terbuka penuh (lebar `w-64`).
   - Tablet: Dapat diciutkan (*collapse*) menjadi icon-only (`w-20`) untuk memperluas ruang input POS.
   - Mobile: Drawer overlay yang dapat dibuka/tutup via tombol menu hamburger.
4. **Zero Horizontal Scroll:** Seluruh tabel transaksi dan grid produk retail otomatis reflow atau membungkus konten (*wrap*) tanpa memicu pergeseran horizontal yang tidak diinginkan.

---

## 📋 6. Spesifikasi Kebutuhan Fitur (Feature Requirements)

### FR-01: Autentikasi & Role-Based Access Control (RBAC)
- **FR-01.1 Login Page:** Antarmuka login dengan validasi input, opsi *Remember Me*, tombol toggle intip password, serta rate limiter (5 percobaan/menit) untuk mencegah brute force.
- **FR-01.2 Role Separation:**
  - **👑 Owner (`admin`):** Akses penuh ke Finansial, Konfigurasi Tarif, Profil Toko, Backup/Restore, serta Manajemen Akun Kasir.
  - **👤 Kasir (`kasir`):** Terisolasi ke menu operasional (**Kasir Laundry**, **Kasir Retail**, **Pesanan**, **Pelanggan**). Navigasi ke dashboard ringkasan, inventaris, dan pengaturan toko disembunyikan dan dicegah di level routing.
- **FR-01.3 Session Management:** Token sesi native HMAC-SHA256 tersimpan aman dengan sinkronisasi local-first jika koneksi backend sementara offline.

### FR-02: Kasir Laundry POS (LaundryPOSTab)
- **FR-02.1 Identitas Pelanggan:** Autocomplete nama, nomor WhatsApp/telepon, dan alamat dari riwayat pelanggan sebelumnya.
- **FR-02.2 Pilihan Layanan Kiloan & Satuan:**
  - Cuci Kering Setrika, Cuci Kering Lipat, Cuci Basah, Setrika Saja.
  - Satuan: Bedcover Kecil, Bedcover Besar, Selimut.
  - Minimum berat cucian otomatis (default: 3 Kg).
- **FR-02.3 Pilihan Add-on:**
  - Deterjen: Sabun Toko / Bawa Sendiri.
  - Pewangi: Standar / Ekstra Wangi / Tanpa Parfum.
  - Antar-Jemput: Drop di Toko / Jemput & Antar ke Rumah.
  - Layanan Kilat: Toggle Express Service (estimasi selesai 8 jam vs reguler 48 jam).
- **FR-02.4 Kalkulator Pembayaran:** Perhitungan otomatis subtotal, diskon manual, surcharge express, metode bayar (Tunai, QRIS, Transfer), status bayar (Lunas / Belum Lunas), dan kembalian tunai.

### FR-03: Kasir Retail POS (RetailPOSTab)
- **FR-03.1 Penjualan Cepat:** Penjualan minuman botol/kaleng dingin, sabun sachet, snack, atau plastik laundry.
- **FR-03.2 Keranjang Instan:** Tambah/kurang kuantitas secara langsung dengan kalkulasi total belanja dan peringatan jika stok fisik di gudang tidak mencukupi.
- **FR-03.3 Quick Cash Checkout:** Pilihan pembayaran tunai dengan tombol nominal uang cepat serta kalkulasi kembalian otomatis.

### FR-04: Manajemen Pesanan & Pelacakan Cucian (OrderListTab)
- **FR-04.1 Alur Status Cucian (Order Lifecycle):**
  `Baru Diterima` ➔ `Sedang Dicuci` ➔ `Sedang Dikeringkan` ➔ `Sedang Disetrika` ➔ `Siap Diambil` ➔ `Selesai / Sudah Diambil`
- **FR-04.2 Filter Multi-Kriteria:** Filter berdasarkan status pengerjaan, status pembayaran (Lunas vs Belum Lunas), serta pencarian nomor nota atau nama pelanggan.
- **FR-04.3 Pelunasan Tagihan Susulan:** Modal pelunasan tagihan bagi pelanggan yang membayar saat pengambilan cucian dengan opsi ubah metode pembayaran.
- **FR-04.4 Cetak Ulang Nota:** Tombol akses cepat untuk membuka modal struk kapan saja.

### FR-05: Struk Pembayaran & Integrasi WhatsApp (ReceiptModal)
- **FR-05.1 Format Thermal:** Tampilan struk bersih ramah kertas thermal 58mm/80mm mencakup nomor invoice, tanggal estimasi, rincian kiloan/add-on, total bayar, status lunas, QRIS toko, dan pesan kaki nota.
- **FR-05.2 Cetak Fisik:** Fungsi cetak satu-klik (`window.print()`) yang secara otomatis memformat dokumen hanya pada area struk kasir.
- **FR-05.3 Kirim Struk WhatsApp:** Tombol direct link WhatsApp (`https://wa.me/...`) yang otomatis memformat pesan konfirmasi pesanan, rincian biaya, dan status pengerjaan cucian.

### FR-06: Database & CRM Pelanggan (CustomerListTab)
- **FR-06.1 Direktori Pelanggan:** Daftar lengkap pelanggan hasil agregasi otomatis dari seluruh transaksi laundry.
- **FR-06.2 Metrik Loyalitas:** Menampilkan frekuensi pesanan, total pengeluaran kumulatif, total kilogram cucian, dan tanggal order terakhir.
- **FR-06.3 Riwayat Transaksi per Pelanggan:** Klik pada pelanggan membuka seluruh riwayat nomor nota yang pernah mereka buat.

### FR-07: Manajemen Inventaris & Peringatan Stok (InventoryTab)
- **FR-07.1 Kategori Barang:** Deterjen & Kimia, Pewangi, Kemasan & Plastik, Retail & Minuman, Operasional.
- **FR-07.2 Pencatatan Mutasi:** Restock Masuk, Keluar untuk Operasional Laundry, Terjual Retail, atau Penyesuaian Fisik (Opname).
- **FR-07.3 Minimum Stock Alert:** Badge visual warna merah/amber saat sisa stok barang menyentuh ambang batas minimum.

### FR-08: Ringkasan Finansial & Dashboard (OverviewTab)
- **FR-08.1 Metrik Finansial Utama:**
  - Pendapatan hari ini & bulan berjalan.
  - Total volume cucian (Kilogram) hari ini & bulan ini.
  - Jumlah order aktif (dalam proses pengerjaan) & siap diambil.
  - Total piutang (tagihan belum lunas) yang perlu ditagih saat pengambilan.
- **FR-08.2 Breakdown Pembayaran:** Perbandingan omset uang tunai (*Cash*) vs pembayaran non-tunai (*QRIS & Transfer*).
- **FR-08.3 Tren Transaksi Mingguan:** Grafik batang visual ringkas 7 hari terakhir.

### FR-09: Pengaturan & Profil Toko (SettingsTab)
- **FR-09.1 Konfigurasi Tarif Dinamis:** Pengaturan harga per kg untuk seluruh paket cuci, bedcover, selimut, minimum kg, surcharge express, sabun toko, dan biaya delivery.
- **FR-09.2 Profil & Branding Outlet:** Nama toko, tagline, alamat outlet, nomor telepon WhatsApp, rekening bank, footer nota, dan link gambar QRIS dinamis.
- **FR-09.3 Pencadangan Data (Backup & Restore):** Ekspor seluruh database ke berkas `.json` lokal dan pemulihan data (*import*) tanpa ketergantungan server pihak ketiga.
- **FR-09.4 Akun & Keamanan Kasir:** Owner dapat membuat akun kasir baru, mereset password kasir, serta kasir dapat mengganti password mandiri.

---

## ✍️ 7. Standar Copywriting & Tone of Voice

Sesuai `antislop-copywriting`, gaya bahasa pada seluruh antarmuka Washly Laundry mengedepankan:

- **Ringkas & Operasional:** Gunakan label aksi yang tegas dan akrab di telinga kasir Indonesia.
  - ✅ *"Simpan & Cetak Struk"*, *"Terima Pembayaran"*, *"Sisa Bayar"*, *"Stok Menipis"*.
  - ❌ *"Lakukan inisiasi pemrosesan transaksi komprehensif"*.
- **Tanpa AI Hype:** Dilarang menggunakan kata klise seperti *"revolusioner"*, *"mutakhir"*, *"solusi all-in-one terbaik"*, *"menyeluruh"*, *"seamless"*.
- **Konfirmasi Jelas:** Dialog hapus atau reset selalu menyebutkan nama objek yang terpengaruh, misal: *"Hapus akun kasir 'Rina' (@rina_kasir)?"*.
