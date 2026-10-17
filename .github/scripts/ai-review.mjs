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

  // Limit diff to ~25,000 characters to keep well within token limits and fast response
  if (diff.length > 25000) {
    diff = diff.slice(0, 25000) + '\n\n[... Diff dipotong karena terlalu panjang ...]';
  }

  const prompt = `Anda adalah "Jarwo AI", Senior Staff Software Engineer & Security Auditor untuk proyek Washly Laundry (Tech stack: React 19, TypeScript, Tailwind CSS, Vite, Node.js Express, PostgreSQL).

Tugas Anda:
Lakukan code review terhadap git diff dari Pull Request berikut secara teliti, konstruktif, dan ramah.

Format tanggapan WAJIB dalam Markdown rapi berbahasa Indonesia:

## 🤖 Jarwo AI Code Review

### 📋 Ringkasan Perubahan
(1-2 kalimat menjelaskan apa yang diubah/ditambahkan)

### 🌟 Hal Positif
- (Point-point kelebihan / hal baik dari kode ini)

### ⚠️ Temuan & Potensi Isu
- (Sebutkan jika ada bug, logic error, race condition, celah keamanan, unhandled error, atau typo. JIKA TIDAK ADA MASALAH sama sekali, tulis: "✅ Kode bersih, tidak ditemukan potensi bug atau masalah keamanan!")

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

  // Prioritaskan model flash yang tersedia, atau fallback default
  const preferredModels = [
    ...availableModels.filter((m) => m.includes('flash')),
    ...availableModels,
    'gemini-1.5-flash',
    'gemini-2.0-flash',
    'gemini-1.5-pro',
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
              maxOutputTokens: 4096,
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
      reviewMarkdown = data?.candidates?.[0]?.content?.parts?.[0]?.text;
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

  // Write review to temporary file
  const reviewFilePath = '/tmp/pr_ai_review.md';
  fs.writeFileSync(reviewFilePath, reviewMarkdown, 'utf-8');

  console.log(`Memposting komentar review ke PR #${prNumber}...`);
  try {
    execSync(`gh pr comment ${prNumber} --body-file ${reviewFilePath}`, {
      stdio: 'inherit',
      env: process.env,
    });
    console.log('✅ Review berhasil diposting ke Pull Request!');
  } catch (err) {
    console.error('❌ Gagal memposting komentar ke PR via gh CLI:', err);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
