const express = require('express');
const router = express.Router();
const db = require('../db');

// 1. GET ALL INVENTORY
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM inventory_items ORDER BY name ASC'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching inventory:', err);
    res.status(500).json({ error: 'Gagal mengambil data inventaris' });
  }
});

// 2. ADD NEW INVENTORY ITEM
router.post('/', async (req, res) => {
  try {
    const b = req.body;
    const id = 'inv-' + Date.now();
    const sku = b.sku || 'SKU-' + Date.now().toString().slice(-4);

    const result = await db.query(
      `INSERT INTO inventory_items (
        id, name, category, sku, cost_price, selling_price, stock_quantity,
        unit, min_stock_alert, auto_deduct_on_wash_kg, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [
        id,
        b.name,
        b.category,
        sku,
        b.costPrice || 0,
        b.sellingPrice || 0,
        b.stockQuantity || 0,
        b.unit || 'pcs',
        b.minStockAlert || 5,
        b.autoDeductOnWashKg || 0,
        b.notes || null,
      ]
    );

    // Initial movement log if stock > 0
    if (b.stockQuantity > 0) {
      await db.query(
        `INSERT INTO stock_movements (id, item_id, item_name, type, quantity, remaining_stock, cost_or_price, notes)
         VALUES ($1, $2, $3, 'in', $4, $5, $6, 'Stok awal barang baru')`,
        [
          'mov-' + Date.now(),
          id,
          b.name,
          b.stockQuantity,
          b.stockQuantity,
          b.costPrice || 0,
        ]
      );
    }

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error adding inventory item:', err);
    res.status(500).json({ error: 'Gagal menambahkan barang baru' });
  }
});

// 3. RESTOCK OR ADJUST STOCK
router.post('/:id/adjust', async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const { delta, type, notes } = req.body; // delta can be positive or negative
    const itemId = req.params.id;

    const itemCheck = await client.query('SELECT * FROM inventory_items WHERE id = $1', [itemId]);
    if (itemCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Barang tidak ditemukan' });
    }
    const item = itemCheck.rows[0];
    const newQty = Math.max(0, parseFloat(item.stock_quantity) + parseFloat(delta));

    const updateRes = await client.query(
      'UPDATE inventory_items SET stock_quantity = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [newQty, itemId]
    );

    // Record movement
    await client.query(
      `INSERT INTO stock_movements (id, item_id, item_name, type, quantity, remaining_stock, cost_or_price, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        'mov-' + Date.now(),
        itemId,
        item.name,
        type || (delta > 0 ? 'in' : 'adjustment'),
        Math.abs(delta),
        newQty,
        item.cost_price,
        notes || (delta > 0 ? 'Restock barang' : 'Penyesuaian stok'),
      ]
    );

    await client.query('COMMIT');
    res.json(updateRes.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error adjusting stock:', err);
    res.status(500).json({ error: 'Gagal menyesuaikan stok' });
  } finally {
    client.release();
  }
});

// 4. GET ALL STOCK MOVEMENTS
router.get('/movements', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM stock_movements ORDER BY created_at DESC LIMIT 200'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching stock movements:', err);
    res.status(500).json({ error: 'Gagal mengambil riwayat mutasi' });
  }
});

// 5. DELETE INVENTORY ITEM
router.delete('/:id', async (req, res) => {
  try {
    await db.query('DELETE FROM inventory_items WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Barang berhasil dihapus' });
  } catch (err) {
    console.error('Error deleting inventory item:', err);
    res.status(500).json({ error: 'Gagal menghapus barang' });
  }
});

module.exports = router;
