const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireRole } = require('../utils/auth');

// 1. GET PRICING CONFIG
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM pricing_config WHERE id = 'default' LIMIT 1"
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pengaturan tarif belum dibuat' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error fetching pricing:', err);
    res.status(500).json({ error: 'Gagal mengambil konfigurasi tarif' });
  }
});

// 2. UPDATE PRICING CONFIG (CONFIGURABLE PRICING - OWNER ONLY)
router.put('/', requireRole(['owner']), async (req, res) => {
  try {
    const b = req.body;
    const query = `
      INSERT INTO pricing_config (
        id, wash_iron_per_kg, wash_dry_per_kg, wash_wet_per_kg, iron_only_per_kg,
        bedcover_small, bedcover_large, blanket, express_surcharge_per_kg,
        shop_soap_fee_per_kg, perfume_extra_fee_per_kg, pickup_delivery_fee, min_weight_kg, updated_at
      ) VALUES (
        'default', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW()
      ) ON CONFLICT (id) DO UPDATE SET
        wash_iron_per_kg = EXCLUDED.wash_iron_per_kg,
        wash_dry_per_kg = EXCLUDED.wash_dry_per_kg,
        wash_wet_per_kg = EXCLUDED.wash_wet_per_kg,
        iron_only_per_kg = EXCLUDED.iron_only_per_kg,
        bedcover_small = EXCLUDED.bedcover_small,
        bedcover_large = EXCLUDED.bedcover_large,
        blanket = EXCLUDED.blanket,
        express_surcharge_per_kg = EXCLUDED.express_surcharge_per_kg,
        shop_soap_fee_per_kg = EXCLUDED.shop_soap_fee_per_kg,
        perfume_extra_fee_per_kg = EXCLUDED.perfume_extra_fee_per_kg,
        pickup_delivery_fee = EXCLUDED.pickup_delivery_fee,
        min_weight_kg = EXCLUDED.min_weight_kg,
        updated_at = NOW()
      RETURNING *;
    `;

    const values = [
      b.wash_iron_per_kg,
      b.wash_dry_per_kg,
      b.wash_wet_per_kg,
      b.iron_only_per_kg,
      b.bedcover_small,
      b.bedcover_large,
      b.blanket,
      b.express_surcharge_per_kg,
      b.shop_soap_fee_per_kg,
      b.perfume_extra_fee_per_kg,
      b.pickup_delivery_fee,
      b.min_weight_kg,
    ];

    const result = await db.query(query, values);
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating pricing:', err);
    res.status(500).json({ error: 'Gagal memperbarui konfigurasi tarif' });
  }
});

module.exports = router;
