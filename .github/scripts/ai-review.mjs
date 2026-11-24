import { execSync } from 'node:child_process';
import fs from 'node:fs';

async function run() {
  const apiKey = process.env.GEMINI_API_KEY;
  const prNumber = process.env.PR_NUMBER;
  const baseRef = process.env.BASE_REF || 'main';

  if (!apiKey) {
    console.log('⚠️ GEMINI_API_KEY tidak ditemukan di secrets. Melewati AI Code Review.');
    process.exit(0);
  }

  if (!prNumber) {
    console.log('⚠️ PR_NUMBER tidak ditemukan. Melewati AI Code Review.');
    process.exit(0);
  }

  console.log(`Mengambil diff untuk PR #${prNumber} terhadap origin/${baseRef}...`);

  // Ensure base branch is fetched
  try {
    execSync(`git fetch origin ${baseRef} --depth=50`, { stdio: 'inherit' });
  } catch (err) {
    console.warn('Fetch baseRef warning:', err.message);
  }

  let diff = '';
  try {
    diff = execSync(
      `git diff origin/${baseRef}...HEAD -- . ':(exclude)package-lock.json' ':(exclude)*.lock' ':(exclude)*.svg' ':(exclude)*.png' ':(exclude)*.jpg' ':(exclude)*.jpeg' ':(exclude)*.webp'`,
      { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 }
    );
  } catch (err) {
    console.error('Gagal mengambil git diff:', err);
    process.exit(1);
  }

  if (!diff || !diff.trim()) {
    console.log('ℹ️ Tidak ada perubahan kode (diff kosong). Melewati AI review.');
    process.exit(0);
  }

  // Limit diff to ~100,000 characters to ensure full coverage while staying well within Gemini limits
  if (diff.length > 100000) {
    const lastNewline = diff.lastIndexOf('\n', 100000);
    diff =
      diff.slice(0, lastNewline > 0 ? lastNewline : 100000) +
      '\n\n[... Catatan: Diff dipotong oleh reviewer runner karena melampaui batas payload 100k karakter. Jangan anggap potongan akhir ini sebagai file corrupt atau incomplete diff ...]\n';
  }

  const prompt = `Anda adalah "Jarwo AI", Senior Staff Software Engineer & Security Auditor untuk proyek Washly Laundry (Tech stack: React 19, TypeScript, Tailwind CSS, Vite, Go 1.24 Chi Router, PostgreSQL).

Tugas Anda:
Lakukan code review terhadap git diff dari Pull Request berikut secara teliti, konstruktif, dan objektif. Modul backend telah dimigrasikan dari Node.js ke Go (Golang) compiled binary untuk efisiensi memori dan arsitektur database ter-normalisasi.

ATURAN SEVERITY GATE & EVALUASI KEPARAHAN:
Evaluasi seluruh kode dan tentukan TINGKAT KEPARAHAN TERTINGGI (HIGHEST SEVERITY) dari temuan Anda:
- CRITICAL: Celah keamanan parah (SQL Injection, kredensial/rahasia bocor, command injection), potensi data loss permanen, atau fatal crash sistem. (Status Review: GAGAL)
- HIGH: Bug logika berat yang merusak alur aplikasi, komponen utama rusak/blank, unhandled exception fatal saat runtime, atau type error berbahaya. (Status Review: GAGAL)
- MEDIUM: Masalah performa, memory leak kecil, infinite re-render potensial, atau edge case input kosong yang belum ditangani. (Status Review: LOLOS)
- LOW: Saran clean code, styling minor, konsistensi penamaan variabel, typo komentar. (Status Review: LOLOS)
- NONE: Kode bersih, rapi, aman, dan tidak ditemukan bug sama sekali. (Status Review: LOLOS)

PENTING:
- Jika bagian akhir diff terpotong dengan tanda runner note, itu adalah batas payload review runner dan BUKAN EOF truncation atau incomplete code pada repo. Jangan laporkan pemotongan diff runner sebagai bug!
- Periksa logika bisnis, keamanan, dan kebenaran tipe data dengan teliti.

PENTING BANGET:
Wajib cantumkan tag ini di baris PALING PERTAMA dari teks review Anda:
[SEVERITY: CRITICAL | HIGH | MEDIUM | LOW | NONE]

Format output review WAJIB dalam Markdown rapi berbahasa Indonesia:

## 🤖 Jarwo AI Code Review

### 🚦 Ringkasan Gate & Status Keparahan
- **Tingkat Keparahan Tertinggi:** [CRITICAL / HIGH / MEDIUM / LOW / NONE]
- **Status Review:** [❌ GAGAL (Wajib Diperbaiki Sebelum Merge) / ✅ LOLOS (Aman di-merge)] *(Tulis "❌ GAGAL" jika CRITICAL/HIGH, atau "✅ LOLOS" jika MEDIUM/LOW/NONE)*

### 📋 Ringkasan Perubahan
(1-2 kalimat menjelaskan apa yang diubah/ditambahkan)

### 🌟 Hal Positif
- (Point-point kelebihan / implementasi yang bagus dari kode ini)

### ⚠️ Temuan & Isu (Sebutkan level keparahan tiap poin, contoh: [CRITICAL], [HIGH], [MEDIUM], atau [LOW])
- (Sebutkan temuan bug, celah keamanan, unhandled error, dll. JIKA TIDAK ADA MASALAH sama sekali, tulis: "✅ Kode bersih, tidak ditemukan potensi bug atau masalah keamanan!")

### 💡 Rekomendasi Peningkatan (Opsional)
- (Saran perbaikan performa, readability, atau best practices jika relevan)

---
*Reviewed automatically with Google Gemini AI for Washly Laundry.*

Berikut git diff yang perlu direview:
\`\`\`diff
${diff}
\`\`\`
`;

  console.log('Mengirim diff ke Google Gemini API...');

  const cleanApiKey = apiKey.trim();

  // 1. Panggil ModelService.ListModels untuk melihat daftar model yang tersedia
  console.log('🔍 Memeriksa daftar model yang tersedia via ModelService.ListModels...');
  let availableModels = [];
  try {
    const listRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanApiKey)}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanApiKey,
        },
      }
    );

    if (listRes.ok) {
      const listData = await listRes.json();
      availableModels = (listData.models || [])
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m) => m.name.replace('models/', ''));
      console.log('📋 Model yang aktif & mendukung generateContent:', availableModels.join(', '));
    } else {
      const errText = await listRes.text();
      console.error(`❌ [ListModels Error] HTTP ${listRes.status}: ${errText}`);
    }
  } catch (err) {
    console.error('❌ Gagal menghubungi ListModels endpoint:', err.message);
  }

  // Prioritaskan model modern yang cepat dan mendukung teks (hindari tts/image/audio)
  const validTextModels = availableModels.filter(
    (m) => !m.includes('tts') && !m.includes('image') && !m.includes('transcribe') && !m.includes('audio')
  );

  const preferredModels = [
    ...validTextModels.filter((m) => m.includes('flash')),
    ...validTextModels,
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemini-2.0-flash',
  ];
  const uniqueModels = [...new Set(preferredModels)];

  console.log('Target model urutan eksekusi:', uniqueModels.slice(0, 5).join(' -> '));

  let reviewMarkdown = null;

  for (const model of uniqueModels) {
    try {
      console.log(`Mencoba model ${model}...`);
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(cleanApiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': cleanApiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 8192,
            },
          }),
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`❌ [Gemini Error] Model ${model} HTTP ${response.status}: ${errorText}`);
        continue;
      }

      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      reviewMarkdown = parts.map((p) => p.text || '').join('').trim();
      const finishReason = data?.candidates?.[0]?.finishReason;
      console.log(`Finish reason model ${model}: ${finishReason}`);

      if (reviewMarkdown) {
        console.log(`✅ Sukses mendapatkan review dari ${model}!`);
        break;
      } else {
        console.warn(`Model ${model} tidak mengembalikan teks:`, JSON.stringify(data));
      }
    } catch (err) {
      console.error(`Error menghubungi ${model}:`, err.message);
    }
  }

  if (!reviewMarkdown) {
    console.error('❌ Gagal mendapatkan review dari Gemini API.');
    process.exit(1);
  }

  // Extract severity tag
  const severityMatch = reviewMarkdown.match(/\[SEVERITY:\s*(CRITICAL|HIGH|MEDIUM|LOW|NONE)\]/i);
  const severity = severityMatch ? severityMatch[1].toUpperCase() : 'NONE';

  // Bersihkan tag mentah dari markdown agar tampilan rapi
  const cleanReviewMarkdown = reviewMarkdown
    .replace(/\[SEVERITY:\s*(CRITICAL|HIGH|MEDIUM|LOW|NONE)\]/i, '')
    .trim();

  // Write review to temporary file
  const reviewFilePath = '/tmp/pr_ai_review.md';
  fs.writeFileSync(reviewFilePath, cleanReviewMarkdown, 'utf-8');

  console.log(`Memposting komentar review ke PR #${prNumber}...`);
  try {
    execSync(`gh pr comment ${prNumber} --body-file ${reviewFilePath}`, {
      stdio: 'inherit',
      env: process.env,
    });
    console.log('✅ Review berhasil diposting ke Pull Request!');
  } catch (err) {
    console.error('❌ Gagal memposting komentar ke PR via gh CLI:', err);
  }

  // Quality gate evaluation
  console.log('\n======================================================');
  console.log(`🔍 SEVERITY LEVEL TERDETEKSI: ${severity}`);
  console.log('======================================================');

  if (severity === 'CRITICAL' || severity === 'HIGH') {
    console.error(`\n🚨 [AI REVIEW QUALITY GATE FAILED] Terdeteksi isu berkategori ${severity}!`);
    console.error('❌ Pull Request ini digagalkan oleh Jarwo AI. Harap perbaiki kode sebelum melakukan merge.');
    process.exit(1);
  } else {
    console.log(`\n✅ [AI REVIEW QUALITY GATE PASSED] Tingkat keparahan: ${severity}. Kode aman untuk di-merge!`);
    process.exit(0);
  }
}

run().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
