# Washly Laundry - Backend API Performance Testing (k6)

Performance testing suite menggunakan [k6](https://k6.io/) untuk menguji performa, stabilitas, dan batas ketahanan API backend Washly Laundry.

> ⚠️ **PERINGATAN KEAMANAN KRUSIAL:**
> Pengujian beban (**load, stress, spike**) **DILARANG KERAS** dijalankan terhadap environment **PRODUCTION** (`api.washlylaundry.my.id` / `washlylaundry.my.id`).
> Skrip sudah dilengkapi sistem *safety guard* di `config.js` yang akan otomatis membatalkan eksekusi bila mendeteksi domain production. Jalankan pengujian hanya terhadap dev server (`https://dev-api.washlylaundry.my.id`) atau server staging/lokal Anda.

---

## 1. Daftar Skenario Pengujian

| Skenario | File | Karakteristik Beban | Tujuan Pengujian |
| :--- | :--- | :--- | :--- |
| **Smoke Test** | `tests/perf/smoke-test.js` | 1 VU (Virtual User), durasi 30 detik | Memverifikasi fungsionalitas dasar endpoint & pipeline sebelum uji beban besar |
| **Load Test** | `tests/perf/load-test.js` | Ramp-up 0 → 50 VU (2m), tahan di 50 VU (5m), ramp-down (30s) | Mengukur stabilitas server dan throughput di bawah beban operasional jam sibuk |
| **Stress Test** | `tests/perf/stress-test.js` | Bertahap naik: 50 VU (2m) → 100 VU (2m) → 150 VU (2m) → 200 VU (2m) → tahan 200 VU (3m) → selesai (1m) | Mencari batas kapasitas maksimal sistem (*breaking point*) dan ketahanan pool koneksi DB |
| **Spike Test** | `tests/perf/spike-test.js` | Baseline 10 VU (30s) → lonjakan mendadak ke 150 VU (10s) → tahan 150 VU (1m) → turun ke 10 VU (10s) → pemulihan (30s) | Menguji respon sistem terhadap lonjakan trafik ekstrem yang datang tiba-tiba |
| **Track Order Test** | `tests/perf/track-test.js` | 20 → 50 → 100 VU pelanggan simultan (~6 menit) | Uji khusus endpoint publik cek resi nota (`/api/track/:invoiceNo`) yang diakses pelanggan |

---

## 2. Kriteria Keberhasilan (Thresholds)

Semua skenario menerapkan ambang batas (*thresholds*) yang ketat. Jika salah satu nilai dilanggar, pengujian k6 dianggap **FAIL** (exit code non-zero):

1. **`p(95) http_req_duration < 500ms`**
   - 95% dari seluruh request harus selesai di bawah 500 milidetik.
2. **`http_req_failed < 1%`**
   - Tingkat kegagalan HTTP request (status code 4xx/5xx selain yang diharapkan) harus di bawah 1%.
3. **`checks > 99%`**
   - Validasi struktur JSON, status code, dan konsistensi data bisnis harus lulus di atas 99%.

---

## 3. Instalasi k6

Pilih salah satu metode instalasi berikut:

### macOS (via Homebrew)
```bash
brew install k6
```

### Linux (Debian / Ubuntu)
```bash
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

### Windows (via Winget atau Chocolatey)
```powershell
winget install k6 --source winget
# atau
choco install k6
```

### Docker (Tanpa Perlu Instalasi Lokal)
Jika sudah memiliki Docker, k6 dapat langsung dijalankan via image resmi `grafana/k6`.

---

## 4. Cara Menjalankan Tes

### A. Eksekusi Lokal (Menggunakan Binary k6)

Jalankan perintah dari *root* repository proyek:

```bash
# 1. Jalankan Smoke Test (30 detik)
k6 run tests/perf/smoke-test.js

# 2. Jalankan Load Test (~7.5 menit)
k6 run tests/perf/load-test.js

# 3. Jalankan Stress Test (~12 menit)
k6 run tests/perf/stress-test.js

# 4. Jalankan Spike Test (~2.5 menit)
k6 run tests/perf/spike-test.js

# 5. Jalankan Track Order / Cek Resi Pelanggan (~6 menit)
k6 run tests/perf/track-test.js
```

### B. Menyesuaikan Target URL & Akun Uji

Secara default, skrip menargetkan `https://dev-api.washlylaundry.my.id` dengan akun default dev. Anda dapat mengganti konfigurasi menggunakan environment variables k6 (`-e`):

```bash
# Menargetkan backend lokal (misal: port 8080)
k6 run -e BASE_URL=http://localhost:8080 tests/perf/smoke-test.js

# Menggunakan kredensial custom
k6 run \
  -e BASE_URL=https://dev-api.washlylaundry.my.id \
  -e WASHLY_USERNAME=admin \
  -e WASHLY_PASSWORD=rahasia123 \
  tests/perf/load-test.js
```

### C. Menjalankan via Docker

```bash
docker run --rm -i \
  -v "$(pwd)":/app -w /app \
  grafana/k6 run tests/perf/smoke-test.js
```

---

## 5. Alur Kerja & Endpoint yang Diuji

Setiap iterasi VU mensimulasikan aktivitas kasir/owner nyata dengan pola realistis:

1. **Autentikasi (Setup Phase)**:
   - Dilakukan 1 kali pada fungsi `setup()` via `POST /api/auth/login`.
   - Token JWT dibagikan ke seluruh Virtual Users (VU) untuk menghindari limitasi rate-limiting login.
2. **Read-Heavy Endpoints (100% iterasi)**:
   - `GET /api/store/summary` (Agregat omset harian, status cucian, dan piutang)
   - `GET /api/orders?page=1&limit=20` (Daftar antrean nota laundry terpaginasi)
   - `GET /api/customers` (Daftar master pelanggan CRM)
   - `GET /api/services` (Daftar katalog tarif layanan laundry)
   - `GET /api/inventory` (Stok barang retail & bahan baku outlet)
   - `GET /api/expenses` (Daftar pengeluaran kas operasional)
3. **Write Endpoints (Probabilistik & Terkendali)**:
   - `POST /api/orders` (~15% peluang per iterasi membuat nota kasir baru)
   - `POST /api/expenses` (~10% peluang per iterasi mencatat kas keluar harian)
4. **Pacing / Human Sleep**:
   - Terdapat jeda acak realistis (`0.3s - 1.5s`) antar request untuk mensimulasikan jeda berpikir pengguna nyata.

---

## 6. Cara Membaca Output & Hasil Pengujian

Setelah pengujian selesai, k6 akan menampilkan ringkasan metriks di terminal:

```text
✓ login status is 200
✓ login returns valid json
✓ get store summary status is 200
✓ get store summary returns valid body
✓ get orders status is 200
✓ get orders returns orders array
...

checks.........................: 100.00% ✓ 450      ✗ 0
http_req_duration..............: avg=72.1ms min=12.4ms med=54.2ms max=310.8ms p(90)=120.4ms p(95)=180.6ms
http_req_failed................: 0.00%   ✓ 0        ✗ 450
```

### Indikator Utama yang Perlu Diperiksa:

1. **`checks` (Harus > 99%)**:
   - Menunjukkan persentase validasi respons yang berhasil.
   - Jika ada centang merah (`✗`), periksa apakah server mengembalikan format JSON yang salah atau ada endpoint yang mengembalikan data kosong tak terduga.
2. **`http_req_duration p(95)` (Harus < 500ms)**:
   - Menunjukkan waktu respon dari 95% request tercepat.
   - Jika `p(95)` mendekati atau melebihi 500ms, database query mungkin membutuhkan index tambahan atau pool connection di backend Go perlu disesuaikan.
3. **`http_req_failed` (Harus < 1%)**:
   - Menunjukkan persentase error HTTP (status non-200/201).
   - Nilai di atas 1% pada saat stress test menandakan server mulai mengalami *exhaustion* (misal: timeout koneksi DB PostgreSQL atau CPU throttling).

---

## 7. Postman Collection & Performance Runner

Tersedia file koleksi Postman siap pakai di:
- `tests/perf/Washly_Laundry_API.postman_collection.json`
- `postman/Washly_Laundry_API.postman_collection.json`

### Struktur Koleksi Postman:
- **`0. Setup`**: Endpoint login (`POST /api/auth/login`) yang otomatis mengekstrak token JWT ke variabel `{{token}}`.
- **`1. Reads`**: Seluruh endpoint read-heavy (`dashboard`, `orders`, `customers`, `services`, `inventory`, `expenses`, `categories`, `store`, `auth`, `whatsapp`).
- **`2. Writes`**: Endpoint transaksi (`orders`, `expenses`, `customers`).

### Cara Menggunakan di Postman:
1. Buka aplikasi Postman, klik tombol **Import** di pojok kiri atas.
2. Pilih file `tests/perf/Washly_Laundry_API.postman_collection.json`.
3. Jalankan request `POST Login` di folder `0. Setup` satu kali agar variabel `{{token}}` terisi otomatis.
4. Klik kanan nama collection `Washly Laundry API - Performance` > pilih **Run collection**.
5. Pilih tab **Performance**, atur Virtual Users (misal: 5 - 20 VUs) dan durasi (misal: 2 - 5 menit), lalu klik **Run**.

