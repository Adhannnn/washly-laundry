const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireRole } = require('../utils/auth');

// 1. GET STORE PROFILE
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM store_profile WHERE id = 'default' LIMIT 1"
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Profil toko belum diisi' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching store profile:', err);
    res.status(500).json({ error: 'Gagal mengambil data profil toko' });
  }
});

// 2. UPDATE STORE PROFILE (OWNER ONLY)
router.put('/', requireRole(['owner']), async (req, res) => {
  try {
    const b = req.body;
    const query = `
      INSERT INTO store_profile (
        id, store_name, tagline, address, phone, owner_name,
        qris_image_url, bank_account_info, receipt_footer_message, updated_at
      ) VALUES (
        'default', $1, $2, $3, $4, $5, $6, $7, $8, NOW()
      ) ON CONFLICT (id) DO UPDATE SET
        store_name = EXCLUDED.store_name,
        tagline = EXCLUDED.tagline,
        address = EXCLUDED.address,
        phone = EXCLUDED.phone,
        owner_name = EXCLUDED.owner_name,
        qris_image_url = EXCLUDED.qris_image_url,
        bank_account_info = EXCLUDED.bank_account_info,
        receipt_footer_message = EXCLUDED.receipt_footer_message,
        updated_at = NOW()
      RETURNING *;
    `;

    const values = [
      b.storeName || b.store_name,
      b.tagline,
      b.address,
      b.phone,
      b.ownerName || b.owner_name,
      b.qrisImageUrl || b.qris_image_url || null,
      b.bankAccountInfo || b.bank_account_info || null,
      b.receiptFooterMessage || b.receipt_footer_message || null,
    ];

    const result = await db.query(query, values);
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating store profile:', err);
    res.status(500).json({ error: 'Gagal memperbarui profil toko' });
  }
});

// 3. GET DASHBOARD SUMMARY METRICS
router.get('/summary', async (req, res) => {
  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = new Date().toISOString().slice(0, 7);

    // Query orders metrics
    const ordersRes = await db.query('SELECT * FROM laundry_orders WHERE status != $1', ['canceled']);
    const inventoryRes = await db.query('SELECT stock_quantity, min_stock_alert FROM inventory_items');

    let todayRevenue = 0;
    let monthRevenue = 0;
    let todayKg = 0;
    let monthKg = 0;
    let cashRevenue = 0;
    let qrisRevenue = 0;
    let unpaidOrdersCount = 0;
    let unpaidTotalAmount = 0;
    let activeOrdersCount = 0;
    let readyOrdersCount = 0;

    ordersRes.rows.forEach(order => {
      const orderDate = new Date(order.created_at).toISOString().slice(0, 10);
      const orderMonth = new Date(order.created_at).toISOString().slice(0, 7);
      const amount = parseFloat(order.total_amount) || 0;
      const kg = parseFloat(order.weight_kg) || 0;

      if (order.payment_status === 'paid') {
        if (orderDate === todayStr) {
          todayRevenue += amount;
          todayKg += kg;
        }
        if (orderMonth === monthStr) {
          monthRevenue += amount;
          monthKg += kg;
        }
        if (order.payment_method === 'cash') {
          cashRevenue += amount;
        } else if (order.payment_method === 'qris') {
          qrisRevenue += amount;
        }
      } else {
        unpaidOrdersCount++;
        unpaidTotalAmount += amount;
      }

      if (['received', 'washing', 'drying', 'ironing'].includes(order.status)) {
        activeOrdersCount++;
      } else if (order.status === 'ready') {
        readyOrdersCount++;
      }
    });

    const lowStockItemsCount = inventoryRes.rows.filter(
      item => parseFloat(item.stock_quantity) <= parseFloat(item.min_stock_alert)
    ).length;

    res.json({
      todayRevenue,
      monthRevenue,
      todayKg,
      monthKg,
      activeOrdersCount,
      readyOrdersCount,
      unpaidOrdersCount,
      unpaidTotalAmount,
      lowStockItemsCount,
      cashRevenue,
      qrisRevenue,
    });
  } catch (err) {
    console.error('Error calculating dashboard summary:', err);
    res.status(500).json({ error: 'Gagal menghitung ringkasan metrik dashboard' });
  }
});

module.exports = router;
