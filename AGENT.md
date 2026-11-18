# 🤖 Washly Laundry - Agent Guidelines & Development Rules

Dokumen ini berisi panduan teknis, aturan arsitektur, standar keamanan, pengujian, serta alur Git (Git Workflow) untuk seluruh AI Agent dan engineer yang berkontribusi pada proyek **Washly Laundry**.

---

## 🏗️ 1. Arsitektur Multi-Environment (Production & Development)

Proyek ini menerapkan pemisahan lingkungan **Production** dan **Development** yang 100% terisolasi pada laptop server Debian menggunakan Docker Compose dan satu shared network `washly-net`:

| Komponen | 🔴 Production (`main`) | 🟡 Development (`develop`) |
|---|---|---|
| **Branch Git** | `main` | `develop` |
| **Frontend Live** | **`https://washlylaundry.my.id`** (Cloudflare Pages Prod) | **`https://dev.washlylaundry.my.id`** (Cloudflare Pages Dev) |
| **Docker Compose** | `docker-compose.yml` | `docker-compose.dev.yml` |
| **Backend Container** | `washly-backend` | `washly-backend-dev` |
| **Backend Port** | **`5000`** | **`5001`** |
| **Database Container** | `washly-postgres` | `washly-postgres-dev` |
| **Database Port** | **`5432`** | **`5433`** |
| **Nama Database** | `washly_db` | `washly_dev_db` |
| **Storage Volume** | `pgdata` | `pgdata_dev` |
| **Domain API Publik** | `https://api.washlylaundry.my.id` | `https://dev-api.washlylaundry.my.id` |
| **Docker Network** | `washly-net` (shared bridge) | `washly-net` (shared bridge) |

### Prinsip Utama Isolasi Data & Kolaborasi Tim:
1. **Frontend Hostname Auto-Detection:** Modul API client di frontend (`src/services/api.ts`) otomatis mengenali hostname tempat aplikasi dibuka:
   - Jika dibuka di **`dev.washlylaundry.my.id`** (atau preview branch `develop`), frontend otomatis menghubungkan panggilan API ke **`https://dev-api.washlylaundry.my.id`**.
   - Jika dibuka di **`washlylaundry.my.id`**, frontend langsung memanggil backend production **`https://api.washlylaundry.my.id`** secara langsung via Cloudflare Tunnel.
   - Jika dijalankan di **`localhost`**, frontend otomatis mengarah ke backend development lokal port `5001`.
2. **Zero Data Leaks:** Volume database development (`pgdata_dev`) **dilarang keras** dihubungkan atau dimount ke database production (`pgdata`). Eksperimen schema, drop table, atau seeding data uji coba hanya boleh dilakukan di development.
3. **Single Cloudflare Tunnel:** Container `washly-tunnel` terhubung ke shared network `washly-net` sehingga satu tunnel dapat merutekan:
   - `api.washlylaundry.my.id` $\rightarrow$ `http://washly-backend:5000`
   - `dev-api.washlylaundry.my.id` $\rightarrow$ `http://washly-backend-dev:5001`
4. **Kolaborasi Tim Tanpa Bentrok (Zero Conflicts):**
   - Developer/kolaborator frontend dapat langsung menguji UI tanpa perlu menginstall Go atau PostgreSQL lokal, cukup membuka `dev.washlylaundry.my.id` atau mengarahkan `VITE_API_URL` ke `dev-api`.
   - Seluruh anggota tim dilarang melakukan commit langsung (*direct commit*) ke branch `develop` atau `main`. Seluruh perubahan wajib melalui alur *Feature Branch* (`feature/<nama-fitur>`) dan Pull Request (PR).

---

## 🔐 2. Aturan Keamanan & Development Rules

### A. Autentikasi & RBAC (Role-Based Access Control)
1. **Zero External Auth Bloat:**
   - Gunakan pustaka standar Go (`crypto/hmac`, `crypto/sha256`, `crypto/subtle`, `crypto/rand`) dan `golang.org/x/crypto/scrypt`.
2. **Password Hashing:**
   - Gunakan **Scrypt standard** (N=16384, r=8, p=1, keyLen=64) dengan salt acak 16 byte.
   - Format penyimpanan `salt:hash` dalam representasi hex (kompatibel penuh byte-for-byte dengan hash database sebelumnya).
3. **Timing-Safe Comparison:**
   - Seluruh perbandingan rahasia (hash password, signature HMAC token) **wajib** menggunakan `crypto/subtle.ConstantTimeCompare` guna mencegah *timing attack*.
4. **Pengelolaan JWT & Secret:**
   - Lingkungan production: gunakan `JWT_SECRET` yang aman. Jika tidak disetel, wajib memiliki fallback aman tanpa merusak boot container.
   - Lingkungan development: gunakan `JWT_DEV_SECRET` terpisah.
5. **Role Separation (Owner vs Kasir):**
   - **👑 Owner (`admin`):** Akses penuh ke seluruh modul, omset/finansial, konfigurasi harga, profil toko, backup/restore, dan manajemen akun kasir.
   - **👤 Kasir (`kasir`):** Terisolasi hanya ke operasional harian (**Kasir POS Laundry**, **Kasir POS Retail**, **Daftar Pesanan**, dan **Data Pelanggan**). Dilarang keras mengakses ringkasan omset dan pengaturan toko.
6. **Proteksi Endpoint Backend:**
   - Seluruh route transaksi & data sensitif (`/api/orders`, `/api/inventory`, `/api/pricing`, `/api/store`) **wajib** dilindungi oleh `authMiddleware`.
   - Modifikasi konfigurasi (PUT `/api/pricing`, PUT `/api/store`, CRUD `/api/auth/users`) **wajib** diverifikasi dengan `requireRole(['owner'])`.
7. **Rate Limiting:**
   - Endpoint login (`/api/auth/login`) wajib menerapkan rate limiter untuk mencegah serangan *brute force*.
8. **ID Generation:**
   - Gunakan `uuid.New().String()` untuk ID unik entitas baru.

### B. Integritas Kode & TypeScript
1. **Single Source of Truth Types:**
   - Seluruh tipe data TypeScript **hanya** berada di `src/types/index.ts`.
   - **Dilarang keras** membuat berkas `src/types.ts` karena akan memicu konflik bayangan (*shadowing*) yang merusak seluruh import TypeScript.
2. **Defensive UI & Metric Fallbacks:**
   - Seluruh perhitungan angka desimal finansial/berat (misal `.toFixed()`) pada komponen UI **wajib** menggunakan optional chaining dan default fallback (misal `(summary?.todayKg || 0).toFixed(1)`) untuk mencegah *White Screen of Death*.
3. **Database Queries:**
   - **Wajib** menggunakan Parameterized Queries PostgreSQL (`$1`, `$2`, dll.).
   - **Dilarang** melakukan interpolasi string atau template literal di dalam SQL string untuk mencegah SQL Injection.

### C. Standar Desain, UI/UX & Kebersihan Kode (Wajib Antislop)
Seluruh AI Agent dan pengembang yang memodifikasi antarmuka (UI), salinan teks (*copywriting*), tata letak seluler (*mobile layout*), aksesibilitas (*human*), atau komentar kode **WAJIB** membaca dan menerapkan pedoman dari skills `antislop` yang terpasang di `.agents/skills/`:

1. **Anti-Slop Core Filter (`.agents/skills/antislop/SKILL.md`):**
   - **Purpose Test:** Setiap elemen visual (gradien, border glow, shadow, card layout) wajib memiliki tujuan fungsional nyata (*hierarchy*, *clarity*, *identity*). Dilarang menyematkan efek kosmetik klise ala AI generic.
   - **Liveliness Bar:** Desain harus terasa hidup, spesifik, dan khas untuk Washly Laundry, bukan sekadar template dashboard steril default.
2. **UI & Visual Design (`.agents/skills/antislop-ui/SKILL.md`):**
   - Hirarki visual jelas: jangan semua card/tombol berebut kontras dan perhatian.
   - Warna berbobot: hindari palet ungu-neon/cyan futuristik generik jika tidak selaras dengan identitas laundry yang bersih, segar, dan profesional.
3. **Copywriting & Teks Aplikasi (`.agents/skills/antislop-copywriting/SKILL.md`):**
   - Bahasa Indonesia natural, lugas, dan bersahabat.
   - **Dilarang menggunakan jargon AI klise:** "Solusi mutakhir", "Revolusioner", "Meningkatkan efisiensi bisnis Anda", "Menyeluruh", "Seamless". Gunakan istilah kasir riil seperti "Cetak Struk", "Simpan Pesanan", "Sisa Bayar".
4. **Manusia & Aksesibilitas (`.agents/skills/antislop-human/SKILL.md`):**
   - Kontras warna teks terhadap background wajib lolos standar keterbacaan mata manusia di berbagai kondisi cahaya outlet.
   - Navigasi keyboard dan fokus interaktif wajib tampak nyata (*visible focus rings*).
5. **Layout Mobile & Tablet POS (`.agents/skills/antislop-layoutmobile/SKILL.md`):**
   - Seluruh modul kasir (`laundry_pos` & `retail_pos`) harus responsif dan nyaman digunakan pada layar sentuh (touchscreen) ponsel hingga tablet kasir outlet.
   - Target sentuh tombol / input minimal **44x44px** agar tidak memicu salah tekan saat kasir melayani antrian pelanggan.
6. **Kebersihan Komentar Kode (`.agents/skills/antislop-code/SKILL.md`):**
   - Bersihkan komentar kode generik buatan AI yang tidak menambah informasi. Pertahankan komentar yang mendokumentasikan keputusan teknis non-trivial atau alasan keamanan.

---

## 🧪 3. Standar Pengujian & Validasi Lokal (Local Testing)

Sebelum melakukan commit atau push, AI Agent / pengembang **wajib** menjalankan pengujian berikut:

### 1. Validasi Frontend & TypeScript
```bash
npm run lint && npm run build
```
- Linter dan `tsc -b` harus lulus dengan **0 errors**.

### 2. Validasi Backend Go (Vet, Unit Tests, Build)
```bash
cd server
go vet ./...
go test -v ./...
go build -o /dev/null ./cmd/api
```
- Seluruh paket Go harus lolos `go vet`, unit tests PASS 100%, dan kompilasi binary sukses tanpa error.

---

## 🚀 4. Struktur CI/CD Pipeline (`.github/workflows/pipeline.yml`)

Pipeline dirancang otomatis dengan pemisahan branch deployment:

```mermaid
flowchart TD
  subgraph Triggers ["Branch Push Events"]
    pushDev["Push ke 'develop'"]
    pushMain["Push ke 'main'"]
  end

  subgraph Testing ["CI Validation (Parallel)"]
    feCheck["FE 1. Check & Lint"] --> feBuild["FE 2. Build Production"]
    beCheck["BE 1. Check & Validate (Go)"] --> beBuild["BE 2. Container Build Test"]
  end

  pushDev --> Testing
  pushMain --> Testing

  subgraph Dev_Deployment ["Development Deployment"]
    feDeployDev["FE 3. Vercel Preview Deploy"]
    beDeployDev["BE 3. Deploy to Laptop (Port 5001 / DB washly_dev_db)"]
  end

  subgraph Prod_Deployment ["Production Deployment"]
    feDeployProd["FE 3. Vercel Production Deploy"]
    beDeployProd["BE 3. Deploy to Laptop (Port 5000 / DB washly_db)"]
  end

  feBuild -->|branch: develop| feDeployDev
  beBuild -->|branch: develop| beDeployDev

  feBuild -->|branch: main| feDeployProd
  beBuild -->|branch: main| beDeployProd
```

- **Branch `develop`:** Otomatis deploy ke container development (`washly-backend-dev` port 5001, database `washly_dev_db`).
- **Branch `main`:** Otomatis deploy ke container production (`washly-backend` port 5000, database `washly_db`).

---

## 🤖 5. Quality Gate: Jarwo AI Code Review

Setiap Pull Request otomatis dianalisis oleh **Jarwo AI** (`.github/scripts/ai-review.mjs`):
- **Tingkat Keparahan:** `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`, `NONE`.
- **Kebijakan Gate:** Jika terdeteksi `CRITICAL` atau `HIGH`, status review otomatis **GAGAL (`exit 1`)** dan PR dilarang dimerge sampai diperbaiki.

---

## 📦 6. Alur Git & Cara Development (Dual-Branch Workflow)

Seluruh pengembangan fitur baru **wajib** menggunakan branch `develop` sebagai basis:

### Langkah 1: Buat Feature Branch dari `develop`
```bash
git checkout develop
git pull origin develop
git checkout -b feature/<nama-fitur>
```

### Langkah 2: Kembangkan Fitur & Uji Lokal
Pastikan seluruh linting dan build lulus:
```bash
npm run lint && npm run build
cd server && go vet ./... && go test -v ./... && cd ..
```

### Langkah 3: Commit dan Push ke GitHub
```bash
git add .
git commit -m "feat(<scope>): penjelasan fitur"
git push origin feature/<nama-fitur>
```

### Langkah 4: Buka Pull Request ke `develop`
```bash
gh pr create --base develop --title "feat(<scope>): judul PR" --body "Rincian perubahan"
```
Setelah PR lolos review dan dimerge ke `develop`, CI/CD otomatis mendeploy perubahan ke **Development Container** (Port 5001).

### Langkah 5: Rilis ke Production (`main`)
Setelah fitur diuji tuntas di development:
```bash
gh pr create --base main --head develop --title "release: rilis fitur ke production" --body "Fitur telah teruji di development"
```
Setelah dimerge ke `main`, CI/CD otomatis mendeploy perubahan ke **Production Container** (Port 5000) dan Vercel Production.

---

## 🛡️ 7. Antislop Skill Pointers

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, or code comments work, read these installed skill files directly (use these paths even if a same-named global skill exists):
- Core filter, always on: `antislop`: `.agents/skills/antislop/SKILL.md`
- UI / visual: `antislop-ui`: `.agents/skills/antislop-ui/SKILL.md`
- Copy & text: `antislop-copywriting`: `.agents/skills/antislop-copywriting/SKILL.md`
- People: `antislop-human`: `.agents/skills/antislop-human/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.agents/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.agents/skills/antislop-code/SKILL.md`
Before starting, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->
