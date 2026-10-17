const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('../db');
const {
  hashPassword,
  verifyPassword,
  generateToken,
  authMiddleware,
  requireRole,
} = require('../utils/auth');

// Lightweight In-Memory Rate Limiter for Login (5 attempts per minute per IP)
const loginAttempts = new Map();

function loginRateLimiter(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute window
  const maxAttempts = 5;

  const record = loginAttempts.get(ip);
  if (record && now < record.resetTime) {
    if (record.count >= maxAttempts) {
      const waitSeconds = Math.ceil((record.resetTime - now) / 1000);
      return res.status(429).json({
        error: `Terlalu banyak percobaan login. Harap tunggu ${waitSeconds} detik sebelum mencoba lagi.`,
      });
    }
    record.count++;
  } else {
    loginAttempts.set(ip, { count: 1, resetTime: now + windowMs });
  }

  if (loginAttempts.size > 5000) {
    for (const [key, val] of loginAttempts.entries()) {
      if (now > val.resetTime) loginAttempts.delete(key);
    }
  }

  next();
}

// 1. Login Endpoint
router.post('/login', loginRateLimiter, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username dan password wajib diisi berupa string.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    const result = await db.query(
      'SELECT id, username, password_hash, name, role FROM users WHERE LOWER(username) = $1',
      [cleanUsername]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const user = result.rows[0];
    const isPasswordValid = await verifyPassword(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const token = generateToken({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
    });

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
      },
      message: `Selamat datang kembali, ${user.name}!`,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server saat login.' });
  }
});

// 2. Get Current Authenticated User (Session Check)
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, username, name, role, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Get /me error:', err);
    res.status(500).json({ error: 'Gagal memverifikasi sesi login.' });
  }
});

// 3. Change Password
router.put('/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (
      !currentPassword ||
      !newPassword ||
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string'
    ) {
      return res.status(400).json({ error: 'Password saat ini dan password baru wajib diisi berupa teks.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    }

    const userRes = await db.query('SELECT password_hash FROM users WHERE id = $1', [
      req.user.id,
    ]);

    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }

    const isMatch = await verifyPassword(currentPassword, userRes.rows[0].password_hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Password lama salah.' });
    }

    const newHash = await hashPassword(newPassword);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.user.id]);

    res.json({ message: 'Password berhasil diperbarui!' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Gagal memperbarui password.' });
  }
});

// 4. List All Users (Owner Only)
router.get('/users', authMiddleware, requireRole(['owner']), async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, username, name, role, created_at FROM users ORDER BY role ASC, created_at ASC'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('List users error:', err);
    res.status(500).json({ error: 'Gagal mengambil daftar pengguna.' });
  }
});

// 5. Create New User (Owner Only)
router.post('/users', authMiddleware, requireRole(['owner']), async (req, res) => {
  try {
    const { username, name, password, role } = req.body;

    if (
      !username ||
      !name ||
      !password ||
      typeof username !== 'string' ||
      typeof name !== 'string' ||
      typeof password !== 'string'
    ) {
      return res.status(400).json({ error: 'Username, Nama Lengkap, dan Password wajib diisi berupa teks.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    const existing = await db.query('SELECT id FROM users WHERE LOWER(username) = $1', [
      cleanUsername,
    ]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Username sudah digunakan, silakan pilih username lain.' });
    }

    const newId = `usr-${crypto.randomUUID()}`;
    const passHash = await hashPassword(password);
    const assignedRole = role === 'owner' ? 'owner' : 'cashier';

    await db.query(
      'INSERT INTO users (id, username, password_hash, name, role) VALUES ($1, $2, $3, $4, $5)',
      [newId, cleanUsername, passHash, name.trim(), assignedRole]
    );

    res.status(201).json({
      id: newId,
      username: cleanUsername,
      name: name.trim(),
      role: assignedRole,
      message: `Akun ${name.trim()} berhasil dibuat!`,
    });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ error: 'Gagal membuat pengguna baru.' });
  }
});

// 6. Delete User (Owner Only)
router.delete('/users/:id', authMiddleware, requireRole(['owner']), async (req, res) => {
  try {
    const { id } = req.params;

    if (id === req.user.id) {
      return res.status(400).json({ error: 'Anda tidak bisa menghapus akun Anda sendiri.' });
    }

    const result = await db.query('DELETE FROM users WHERE id = $1 RETURNING id, username', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    }

    res.json({ message: `Akun ${result.rows[0].username} berhasil dihapus.` });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: 'Gagal menghapus pengguna.' });
  }
});

module.exports = router;
