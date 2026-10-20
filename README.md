# 🧺 Washly Laundry - Integrated Dashboard & Smart POS

Dashboard kasir dan manajemen operasional bisnis laundry terpadu yang dirancang khusus untuk memenuhi semua kebutuhan operasional **Washly Laundry**:
- Pencatatan transaksi kiloan & satuan dengan kalkulasi otomatis.
- Konfigurasi tarif fleksibel (**Configurable Pricing**) tanpa perlu ubah kode.
- Opsi layanan spesifik: Gosok/Setrika, Sabun Toko vs Sabun Sendiri, Drop-off / Antar-Jemput, Express Kilat.
- Pencatatan stok retail & operasional (Sabun cuci, pewangi, minuman dingin, snack, plastik laundry).
- Struk kasir thermal POS (58mm/80mm) & **Kirim Nota Langsung ke WhatsApp Pelanggan** dalam 1 klik.
- **100% Free Deployment** selamanya di Vercel atau Cloudflare Pages (tanpa biaya server atau database bulanan).

---

## ✨ Fitur Utama

### 1. 🧺 Kasir Laundry Terpadu (POS Kiloan & Satuan)
- **Kiloan & Satuan**: Hitung berat desimal (misal 3.5 kg) dengan tombol shortcut cepat (+0.5 kg, +1 kg, +3 kg, +5 kg).
- **Jenis Layanan**:
  - Cuci + Kering + Setrika (Komplit)
  - Cuci Kering (Lipat Rapi)
  - Cuci Basah (Peras Bersih)
  - Gosok / Setrika Saja
  - Bedcover Single & King/Queen
- **Opsi Cucian (Pain Points Terjawab)**:
  - **Gosok / Setrika**: Toggle ya atau tidak.
  - **Opsi Sabun**: Pelanggan bawa sabun sendiri (Rp 0) vs pakai sabun toko (+tarif per kg). Jika pakai sabun toko, stok cairan deterjen toko otomatis terpotong!
  - **Layanan Drop-off**: Antar sendiri ke outlet, kurir jemput ke rumah, atau antar balik ke rumah.
  - **Layanan Express (Kilat)**: Pengerjaan prioritas 6-8 jam dengan tarif surcharge per kg.
  - **Produk Tambahan**: Pelanggan bisa langsung beli minuman dingin (Aqua, Teh Pucuk) atau sabun sachet saat nitip cucian.
- **Metode Pembayaran**: Cash (dengan hitung uang diterima & kembalian), QRIS (scan barcode), atau Transfer Bank.
- **Status Bayar**: Bayar Sekarang (Lunas) atau Bayar Nanti (Saat Ambil).

### 2. 🧾 Nota WhatsApp & Struk Thermal POS
- **1-Click WhatsApp Receipt**: Menghasilkan pesan nota WhatsApp rapi dengan format nama pelanggan, no nota, rincian biaya, status lunas, estimasi selesai, dan link konfirmasi.
- **Notifikasi Cucian Selesai**: 1-klik kirim pesan WA: *"Halo Kak, cucian Anda sudah selesai & wangi, siap diambil di outlet!"*
- **Cetak Thermal Print**: Layout struk kasir standar 58mm / 80mm siap dicetak ke printer Bluetooth / USB.

### 3. 📦 Manajemen Stok & Inventaris (Minuman, Sabun & Makanan)
- Mendukung kategori: **Sabun & Pewangi**, **Minuman Dingin**, **Makanan/Snack**, dan **Plastik/Supplies Toko**.
- **Auto-deduct Deterjen**: Konfigurasi konsumsi sabun per kg (misal 0.05 liter per kg cucian). Setiap transaksi cuci selesai, stok sabun toko otomatis berkurang.
- **Alert Stok Menipis**: Peringatan otomatis jika stok berada di bawah batas minimum agar tidak kehabisan saat operasional.
- **Kasir Retail Cepat**: Khusus melayani tetangga atau pelanggan yang hanya beli minuman dingin atau sabun eceran tanpa laundry.
- **Riwayat Mutasi Stok**: Log audit lengkap stok masuk (restock), penjualan retail, dan pemakaian cuci laundry.

### 4. ⚙️ Tarif Fleksibel (Configurable Pricing)
Semua tarif dapat diubah sewaktu-waktu di tab **Pengaturan Tarif**:
- Tarif Cuci Komplit, Cuci Kering, Cuci Basah, Setrika Saja per kg.
- Biaya sabun toko per kg.
- Biaya kurir antar jemput / drop-off flat.
- Surcharge kilat / express per kg.
- Tarif satuan bedcover dan selimut.
- Minimal berat timbangan (misal minimal 2 kg).

---

## 🚀 Panduan Deployment 100% FREE

Aplikasi ini dapat di-host secara gratis selamanya dengan uptime 99.99%.

### Opsi 1: Deploy Frontend ke Vercel (100% Free)
1. Hubungkan repository GitHub ke [vercel.com](https://vercel.com) atau jalankan:
   ```bash
   npx vercel
   ```
2. Tekan **Enter** untuk menyetujui opsi default.
3. Anda akan mendapatkan URL gratis selamanya: `https://washly-laundry.vercel.app`.

---

## 🖥️ Menghubungkan Backend Go (Golang) + PostgreSQL di Laptop Pribadi

Jika Anda memiliki laptop yang selalu aktif via SSH dengan PostgreSQL yang sudah berjalan:

### 1. Jalankan Backend Go di Laptop via Docker

**Opsi Docker (Paling Praktis):**
```bash
# Jalankan container di background
docker compose up -d

# Cek logs
docker compose logs -f
```

*Atau tanpa Docker (langsung Go):*
```bash
cd server
go run ./cmd/api
```
*Backend Go akan otomatis mendeteksi database PostgreSQL Anda, mengeksekusi migrasi tabel dan seeding awal, serta berjalan dengan penggunaan RAM ultra-rendah (~15 MB).*

### 2. Buka Akses Publik Gratis via Cloudflare Tunnel
Agar frontend di Vercel atau kasir dari HP di luar rumah bisa mengakses backend tanpa port forward router:
```bash
# Install cloudflared jika belum ada (brew install cloudflared / choco install cloudflared)
cloudflared tunnel --url http://localhost:5000
```
Salin URL publik yang muncul (contoh: `https://washly-api.trycloudflare.com`).

### 3. Sambungkan ke Frontend
Buka menu **Pengaturan $\rightarrow$ Deployment 100% Free** di dashboard, masukkan URL Cloudflare Tunnel tersebut, lalu klik **Simpan & Tes Ping**. Selesai! Data Anda sekarang tersimpan langsung di database PostgreSQL laptop Anda.

---

## ☁️ Sinkronisasi Multi-Perangkat (Cloud Sync Gratis)

Secara default, Washly Laundry menggunakan penyimpanan **Local-First** (tersimpan aman di memori browser perangkat kasir dan dapat bekerja secara offline 100% tanpa internet).

Jika pemilik ingin kasir di laptop dan kasir di HP tersinkronisasi secara realtime:
1. Buat akun gratis di [supabase.com](https://supabase.com) (Free Tier 500MB PostgreSQL selamanya).
2. Salin skema SQL yang telah disediakan di tab **Pengaturan $\rightarrow$ Deployment 100% Free** dan jalankan di SQL Editor Supabase.
3. Masukkan `Project URL` dan `Anon Key` ke dalam form pengaturan. Semua perangkat akan langsung tersinkronisasi otomatis.

---

## 🛠️ Menjalankan di Komputer Lokal

```bash
# 1. Masuk ke folder proyek
cd washly_laundry

# 2. Jalankan server development
npm run dev

# 3. Buka browser di http://localhost:5173
```
CI/CD Pipeline Test
