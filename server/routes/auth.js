const express = require('express');
const router = express.Router();
const db = require('../db');
const {
  hashPassword,
  verifyPassword,
  generateToken,
  authMiddleware,
  requireRole,
} = require('../utils/auth');

// 1. Login Endpoint
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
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
    const isPasswordValid = verifyPassword(password, user.password_hash);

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

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Password saat ini dan password baru wajib diisi.' });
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

    const isMatch = verifyPassword(currentPassword, userRes.rows[0].password_hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Password lama salah.' });
    }

    const newHash = hashPassword(newPassword);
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

    if (!username || !name || !password) {
      return res.status(400).json({ error: 'Username, Nama Lengkap, dan Password wajib diisi.' });
    }

    const cleanUsername = username.trim().toLowerCase();
    const existing = await db.query('SELECT id FROM users WHERE LOWER(username) = $1', [
      cleanUsername,
    ]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Username sudah digunakan, silakan pilih username lain.' });
    }

    const newId = `usr-${Date.now()}`;
    const passHash = hashPassword(password);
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
