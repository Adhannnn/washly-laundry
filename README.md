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

## 🖥️ Backend Multi-Environment: Production vs Development (Go + PostgreSQL)

Server laptop menjalankan dua lingkungan terisolasi 100% menggunakan Docker Compose dan shared network `washly-net`:11

| Komponen | 🔴 Production | 🟡 Development |
|---|---|---|
| **Branch Git** | `main` | `develop` |
| **Frontend Web** | **`https://washlylaundry.my.id`** | **`https://dev.washlylaundry.my.id`** |
| **Public API** | `https://api.washlylaundry.my.id` | `https://dev-api.washlylaundry.my.id` |
| **Compose File** | `docker-compose.yml` | `docker-compose.dev.yml` |
| **Backend Port** | `5000` | `5001` |
| **Database Port** | `5432` (`washly_db`) | `5433` (`washly_dev_db`) |
| **Storage Volume** | `pgdata` | `pgdata_dev` |

### 1. Menjalankan Container Production
```bash
docker compose -f docker-compose.yml up -d
```

### 2. Menjalankan Container Development
```bash
docker compose -f docker-compose.dev.yml up -d
```

### 3. Alur Auto-Deploy CI/CD
- **Push ke `develop`:** CI/CD otomatis mendeploy perubahan ke container **Development** (Port 5001, DB `washly_dev_db`).
- **Push ke `main`:** CI/CD otomatis mendeploy perubahan ke container **Production** (Port 5000, DB `washly_db`).

---

## 🛠️ Menjalankan Frontend di Komputer Lokal

```bash
# 1. Install dependencies
npm install

# 2. Jalankan server development Vite
npm run dev

# 3. Buka browser di http://localhost:5173
```
