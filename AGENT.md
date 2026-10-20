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
  - **Go (Golang 1.24+) Compiled Binary**, Chi router (`go-chi/chi/v5`), pgxpool (`jackc/pgx/v5`), PostgreSQL 16 Alpine.
  - Sangat hemat sumber daya: RAM footprint ~15 MB (turun drastis dari 80+ MB), waktu boot < 0.1 detik, 0% CPU idle.
  - Berjalan di laptop Debian server via **Docker Compose** (Multi-stage build, scratch/alpine runner ~15 MB image).
  - **IP Backend LAN:** `http://192.168.1.10:5000` (agar tablet kasir & perangkat di jaringan Wi-Fi toko dapat terhubung langsung).
  - Dilengkapi Cloudflare Tunnel untuk akses publik jika diperlukan.
- **CI/CD Pipeline:**
  - GitHub Actions dengan **Self-Hosted Runner** di laptop (`raffa-laptop`).
  - AI Code Review otomatis: **Jarwo AI** (Google Gemini).

---

## 🔐 2. Aturan Keamanan & Development Rules

### A. Autentikasi & RBAC (Role-Based Access Control)
1. **Zero External Auth Bloat:**
   - Gunakan pustaka standar Go (`crypto/hmac`, `crypto/sha256`, `crypto/subtle`, `crypto/rand`) dan `golang.org/x/crypto/scrypt`.
2. **Password Hashing:**
   - Gunakan **Scrypt standard** (N=16384, r=8, p=1, keyLen=64) dengan salt acak 16 byte.
   - Format penyimpanan `salt:hash` dalam hex representation (kompatibel penuh byte-for-byte dengan hash database sebelumnya).
3. **Timing-Safe Comparison:**
   - Seluruh perbandingan rahasia (hash password, signature HMAC token) **wajib** menggunakan `crypto/subtle.ConstantTimeCompare` guna mencegah *timing attack*.
4. **Pengelolaan JWT & Secret:**
   - Jangan pernah menyertakan fallback hardcoded string untuk `JWT_SECRET` di lingkungan production.
   - Di mode development/test: gunakan ephemeral secret default yang aman.
   - Di mode production: wajib throw fatal error jika `JWT_SECRET` tidak disetel.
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

### C. Standar Desain, UI/UX & Kebersihan Kode (Wajib Antislop)
Seluruh AI Agent dan pengembang yang memodifikasi antarmuka (UI), salinan teks (*copywriting*), tata letak seluler (*mobile layout*), aksesibilitas (*human*), atau komentar kode **WAJIB** membaca dan menerapkan pedoman dari skills `antislop` yang terpasang di `.agents/skills/`:

1. **Anti-Slop Core Filter (`.agents/skills/antislop/SKILL.md`):**
   - **Purpose Test:** Setiap elemen visual (gradien, border glow, shadow, card layout) wajib memiliki tujuan fungsional nyata (*hierarchy*, *clarity*, *identity*). Dilarang menyematkan efek kosmetik klise ala AI generic.
   - **Liveliness Bar:** Desain harus terasa hidup, spesifik, dan khas untuk Washly Laundry, bukan sekadar template dashboard steril default.
2. **UI & Visual Design (`.agents/skills/antislop-ui/SKILL.md`):**
   - Hirarki visual jelas: jangan semua card/tombol berebut kontras dan perhatian.
   - Warna berbobot: hindari palet ungu-neon/cyan futuristik generik jika tidak selaras dengan identitas laundry yang bersih, segar, dan profesional.
   - Komponen fungsional: micro-interactions & transisi harus halus, bertujuan memandu alur kasir/owner, bukan animasi berlebihan.
3. **Copywriting & Teks Aplikasi (`.agents/skills/antislop-copywriting/SKILL.md`):**
   - Bahasa Indonesia natural, lugas, dan bersahabat.
   - **Dilarang menggunakan jargon AI klise:** "Solusi mutakhir", "Revolusioner", "Meningkatkan efisiensi bisnis Anda", "Menyeluruh", "Seamless". Gunakan istilah kasir riil seperti "Cetak Struk", "Simpan Pesanan", "Sisa Bayar".
   - CTA (Call to Action) jelas, to the point, dan mencerminkan aksi kasir sesungguhnya.
4. **Manusia & Aksesibilitas (`.agents/skills/antislop-human/SKILL.md`):**
   - Kontras warna teks terhadap background wajib lolos standar keterbacaan mata manusia di berbagai kondisi cahaya outlet.
   - Navigasi keyboard dan fokus interaktif wajib tampak nyata (*visible focus rings*).
5. **Layout Mobile & Tablet POS (`.agents/skills/antislop-layoutmobile/SKILL.md`):**
   - Seluruh modul kasir (`laundry_pos` & `retail_pos`) harus responsif dan nyaman digunakan pada layar sentuh (touchscreen) ponsel hingga tablet kasir outlet.
   - Target sentuh tombol / input minimal **44x44px** agar tidak memicu salah tekan saat kasir melayani antrian pelanggan.
   - Zero horizontal overflow: dilarang ada scrollbar horizontal liar di perangkat mobile.
6. **Kebersihan Komentar Kode (`.agents/skills/antislop-code/SKILL.md`):**
   - Bersihkan komentar kode generik buatan AI yang tidak menambah informasi (misal: `// render button`, `// handle click`).
   - Pertahankan komentar yang mendokumentasikan keputusan teknis non-trivial, aturan bisnis, atau alasan keamanan.

---

## 🧪 3. Standar Pengujian & Validasi Lokal (Local Testing)

Sebelum melakukan commit atau push, AI Agent / pengembang **wajib** menjalankan seluruh pengujian berikut:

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
- Seluruh paket Go harus lolos `go vet`, unit tests harus PASS 100%, dan kompilasi binary binary harus sukses tanpa peringatan (*zero warnings/errors*).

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

