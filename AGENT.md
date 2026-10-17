# 🤖 Washly Laundry - Agent Guidelines & Development Rules

Dokumen ini berisi panduan teknis, aturan arsitektur, standar keamanan, pengujian, serta alur Git (Git Workflow) untuk seluruh AI Agent dan engineer yang berkontribusi pada proyek **Washly Laundry**.

---

## 🏗️ 1. Arsitektur & Tech Stack

Proyek ini dibangun menggunakan arsitektur **Local-First & 100% Free Deployment**:

- **Frontend:**
  - React 19, TypeScript, Tailwind CSS, Vite.
  - Hosted di **Vercel** (`https://washly-laundry.vercel.app`).
  - Mendukung mode offline (*Local-First Storage*) via `localStorage` jika backend sedang tidak terjangkau.
- **Backend:**
  - Node.js (Express), PostgreSQL 16 Alpine.
  - Berjalan di laptop server via **Docker Compose**.
  - **IP Backend LAN:** `http://192.168.1.10:5000` (agar tablet kasir & perangkat di jaringan Wi-Fi toko dapat terhubung langsung).
  - Dilengkapi Cloudflare Tunnel untuk akses publik jika diperlukan.
- **CI/CD Pipeline:**
  - GitHub Actions dengan **Self-Hosted Runner** di laptop (`raffa-laptop`).
  - AI Code Review otomatis: **Jarwo AI** (Google Gemini).

---

## 🔐 2. Aturan Keamanan & Development Rules

### A. Autentikasi & RBAC (Role-Based Access Control)
1. **Zero External Auth Bloat:**
   - Dilarang menginstal package berat seperti `bcrypt` atau `jsonwebtoken` yang memerlukan kompilasi native C++ di Docker.
   - Gunakan pustaka bawaan `node:crypto`.
2. **Password Hashing:**
   - Gunakan **Scrypt asinkron** (`util.promisify(crypto.scrypt)`) dengan salt acak 16 byte.
   - **Dilarang** menggunakan `crypto.scryptSync` pada route request agar tidak memblokir Node.js *event loop* (DoS hazard).
3. **Timing-Safe Comparison:**
   - Seluruh perbandingan rahasia (hash password, signature HMAC token) **wajib** menggunakan `crypto.timingSafeEqual` guna mencegah *timing attack*.
4. **Pengelolaan JWT & Secret:**
   - Jangan pernah menyertakan fallback hardcoded string untuk `JWT_SECRET` di dalam kode maupun `docker-compose.yml`.
   - Di mode development/test: gunakan ephemeral secret acak (`crypto.randomBytes(32).toString('hex')`).
   - Di mode production: wajib throw fatal error jika `process.env.JWT_SECRET` tidak disetel.
5. **Role Separation (Owner vs Kasir):**
   - **👑 Owner (`admin`):** Akses penuh ke seluruh modul, omset/finansial, pengaturan harga, profil toko, backup/restore, dan manajemen akun kasir.
   - **👤 Kasir (`kasir`):** Terisolasi hanya ke operasional harian (**Kasir POS Laundry**, **Kasir POS Retail**, **Daftar Pesanan**, dan **Data Pelanggan**). Dilarang keras mengakses ringkasan omset dan pengaturan toko.
6. **Proteksi Endpoint Backend:**
   - Seluruh route inti (`/api/orders`, `/api/inventory`, `/api/pricing`, `/api/store`) **wajib** dilindungi oleh `authMiddleware`.
   - Modifikasi sensitif (PUT `/api/pricing`, PUT `/api/store`, CRUD `/api/auth/users`) **wajib** diverifikasi dengan `requireRole(['owner'])`.
7. **Rate Limiting:**
   - Endpoint login (`/api/auth/login`) wajib menerapkan rate limiter untuk mencegah serangan *brute force*.
8. **ID Generation:**
   - Gunakan `crypto.randomUUID()` untuk ID unik user/entitas, jangan hanya mengandalkan `Date.now()`.

### B. Integritas Kode & TypeScript
1. **Single Source of Truth Types:**
   - Seluruh tipe data TypeScript **hanya** berada di `src/types/index.ts`.
   - **Dilarang keras** membuat berkas `src/types.ts` karena akan memicu konflik bayangan (*shadowing*) yang merusak seluruh import TypeScript.
2. **Database Queries:**
   - **Wajib** menggunakan Parameterized Queries PostgreSQL (`$1`, `$2`, dll.).
   - **Dilarang** melakukan interpolasi string atau template literal di dalam SQL string untuk mencegah SQL Injection.

---

## 🧪 3. Standar Pengujian & Validasi Lokal (Local Testing)

Sebelum melakukan commit atau push, AI Agent / pengembang **wajib** menjalankan seluruh pengujian berikut:

### 1. Validasi Frontend & TypeScript
```bash
npm run lint && npm run build
```
- Linter dan `tsc -b` harus lulus dengan **0 errors**.

### 2. Validasi Sintaks Backend
```bash
node --check server/index.js
node --check server/db.js
node --check server/utils/auth.js
node --check server/routes/auth.js
node --check server/routes/orders.js
node --check server/routes/inventory.js
node --check server/routes/pricing.js
node --check server/routes/store.js
```
- Seluruh berkas backend harus valid tanpa syntax error.

---

## 🚀 4. Struktur CI/CD Pipeline (`.github/workflows/pipeline.yml`)

Pipeline dirancang berantai (*child stages*) agar visualisasi proses di GitHub Actions dan Jenkins jelas:

```mermaid
flowchart TD
  subgraph Frontend_Pipeline ["🌐 Frontend Pipeline"]
    FE1["FE 1. Check & Lint"] --> FE2["FE 2. Build Production"] --> FE3["FE 3. Deploy to Vercel"]
  end

  subgraph Backend_Pipeline ["⚙️ Backend Pipeline"]
    BE1["BE 1. Check & Validate"] --> BE2["BE 2. Container Build Test"] --> BE3["BE 3. Deploy to Server Laptop"]
  end
```

- **FE 3 (Vercel):** Terpicu saat branch `main` diperbarui. Vercel otomatis mendeploy aplikasi web ke `washly-laundry.vercel.app`.
- **BE 3 (Self-Hosted Runner):** Berjalan di laptop server (`raffa-laptop`). Otomatis melakukan `docker compose build washly-backend` dan restart kontainer dengan migrasi database otomatis.

---

## 🤖 5. Quality Gate: Jarwo AI Code Review

Setiap Pull Request ke `main` otomatis dianalisis oleh **Jarwo AI** (`.github/scripts/ai-review.mjs`):

- **Tingkat Keparahan:**
  - `CRITICAL`: Celah keamanan fatal, hardcoded secret, SQL Injection, backdoor.
  - `HIGH`: Bug logika berat, unhandled exception, DoS / blocking event loop, route tanpa proteksi.
  - `MEDIUM`: Rate limiting, potensi race condition, edge case input.
  - `LOW`: Clean code, minor styling, penamaan variabel.
  - `NONE`: Kode bersih & aman.
- **Kebijakan Gate:**
  - Jika severity terdeteksi **CRITICAL** atau **HIGH**, status review otomatis **GAGAL (`exit 1`)** dan PR **dilarang dimerge** sampai diperbaiki.

---

## 📦 6. Alur Git & Cara Push (Git Workflow)

Seluruh perubahan kode **wajib** mengikuti alur *Feature Branch*:

### Langkah 1: Buat Feature Branch Baru
Pastikan branch `main` bersih dan terbaru, lalu buat branch baru:
```bash
git checkout main
git pull origin main
git checkout -b feature/<nama-fitur>
```

### Langkah 2: Kembangkan & Lakukan Testing Lokal
Pastikan lolos linting dan build sebelum commit:
```bash
npm run lint && npm run build
node --check server/index.js server/db.js server/utils/auth.js server/routes/auth.js
```

### Langkah 3: Commit dan Push ke GitHub
```bash
git add .
git commit -m "feat(<scope>): penjelasan singkat fitur"
git push origin feature/<nama-fitur>
```

### Langkah 4: Buka Pull Request & Pantau AI Review
Gunakan GitHub CLI (`gh`):
```bash
gh pr create --base main --title "feat(<scope>): judul PR" --body "Penjelasan perubahan"
```
Pantau proses pengecekan dan komentar dari Jarwo AI:
```bash
# Pantau status checks
gh pr checks <PR_NUMBER> --watch

# Baca feedback dan temuan AI Review
gh pr view <PR_NUMBER> --comments
```

### Langkah 5: Perbaiki Temuan (Jika Gagal)
Jika Jarwo AI menandai **CRITICAL** atau **HIGH**, lakukan perbaikan, lalu commit & push ulang pada branch yang sama:
```bash
git add .
git commit -m "fix(security): resolve AI review findings"
git push origin feature/<nama-fitur>
```

### Langkah 6: Merge ke `main` & Sync Lokal
Setelah semua checks dan Jarwo AI berstatus hijau (lolos):
```bash
gh pr merge <PR_NUMBER> --squash
git checkout main
git pull origin main
```
Pipeline pada `main` akan otomatis mendeploy frontend ke Vercel dan backend ke laptop server.
