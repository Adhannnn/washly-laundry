const express = require('express');
const router = express.Router();
const db = require('../db');

// Helper to generate Invoice Number
function generateInvoiceNo() {
  const d = new Date();
  const yy = d.getFullYear().toString().slice(-2);
  const mm = (d.getMonth() + 1).toString().padStart(2, '0');
  const dd = d.getDate().toString().padStart(2, '0');
  const rand = Math.floor(100 + Math.random() * 900);
  return `WSH-${yy}${mm}${dd}-${rand}`;
}

// 1. GET ALL ORDERS
router.get('/', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM laundry_orders ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching orders:', err);
    res.status(500).json({ error: 'Gagal mengambil data pesanan' });
  }
});

// 2. CREATE NEW LAUNDRY ORDER (WITH AUTO STOCK DEDUCTION)
router.post('/', async (req, res) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const b = req.body;
    const orderId = 'ord-' + Date.now();
    const invoiceNo = b.invoiceNo || generateInvoiceNo();

    const insertOrderSql = `
      INSERT INTO laundry_orders (
        id, invoice_no, customer_name, customer_phone, customer_address,
        service_type, service_name, weight_kg, unit_price, base_amount,
        is_express, express_fee, drop_off_type, drop_off_fee,
        soap_option, soap_fee, perfume_option, perfume_fee, iron_option,
        retail_items, retail_total, subtotal, discount, total_amount,
        payment_method, payment_status, amount_paid, change,
        status, notes, estimated_completion_at, completed_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19,
        $20, $21, $22, $23, $24, $25, $26, $27, $28,
        $29, $30, $31, $32
      ) RETURNING *;
    `;

    const values = [
      orderId,
      invoiceNo,
      b.customerName,
      b.customerPhone,
      b.customerAddress || null,
      b.serviceType,
      b.serviceName,
      b.weightKg || 0,
      b.unitPrice || 0,
      b.baseAmount || 0,
      b.isExpress || false,
      b.expressFee || 0,
      b.dropOffType || 'customer_drop',
      b.dropOffFee || 0,
      b.soapOption || 'shop_soap',
      b.soapFee || 0,
      b.perfumeOption || 'standard',
      b.perfumeFee || 0,
      b.ironOption !== undefined ? b.ironOption : true,
      JSON.stringify(b.retailItems || []),
      b.retailTotal || 0,
      b.subtotal || 0,
      b.discount || 0,
      b.totalAmount || 0,
      b.paymentMethod || 'cash',
      b.paymentStatus || 'paid',
      b.amountPaid || 0,
      b.change || 0,
      b.status || 'received',
      b.notes || null,
      b.estimatedCompletionAt || null,
      b.completedAt || null,
    ];

    const orderRes = await client.query(insertOrderSql, values);
    const newOrder = orderRes.rows[0];

    // A. Deduct retail items stock if any attached
    if (b.retailItems && b.retailItems.length > 0) {
      for (const item of b.retailItems) {
        // Reduce stock
        const updateStockSql = `
          UPDATE inventory_items
          SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = NOW()
          WHERE id = $2 RETURNING stock_quantity, name, selling_price;
        `;
        const stockRes = await client.query(updateStockSql, [item.quantity, item.itemId]);
        if (stockRes.rows.length > 0) {
          const itemData = stockRes.rows[0];
          // Record movement
          await client.query(
            `INSERT INTO stock_movements (id, item_id, item_name, type, quantity, remaining_stock, cost_or_price, notes, order_id)
             VALUES ($1, $2, $3, 'out_sale', $4, $5, $6, $7, $8)`,
            [
              'mov-' + Date.now() + Math.random().toString().slice(-4),
              item.itemId,
              itemData.name,
              item.quantity,
              itemData.stock_quantity,
              itemData.selling_price,
              `Penjualan kasir pada nota ${invoiceNo}`,
              orderId,
            ]
          );
        }
      }
    }

    // B. Deduct shop soap if customer uses shop soap
    if (b.soapOption === 'shop_soap' && b.weightKg > 0) {
      const soapQuery = await client.query(
        "SELECT id, name, stock_quantity, auto_deduct_on_wash_kg, cost_price FROM inventory_items WHERE category = 'soap' AND auto_deduct_on_wash_kg > 0 LIMIT 1"
      );
      if (soapQuery.rows.length > 0) {
        const soap = soapQuery.rows[0];
        const deductQty = parseFloat((b.weightKg * soap.auto_deduct_on_wash_kg).toFixed(2));
        if (deductQty > 0) {
          const updatedSoapRes = await client.query(
            `UPDATE inventory_items 
             SET stock_quantity = GREATEST(0, stock_quantity - $1), updated_at = NOW() 
             WHERE id = $2 RETURNING stock_quantity`,
            [deductQty, soap.id]
          );
          const newRemaining = updatedSoapRes.rows[0].stock_quantity;
          await client.query(
            `INSERT INTO stock_movements (id, item_id, item_name, type, quantity, remaining_stock, cost_or_price, notes, order_id)
             VALUES ($1, $2, $3, 'out_wash', $4, $5, $6, $7, $8)`,
            [
              'mov-' + Date.now() + Math.random().toString().slice(-4),
              soap.id,
              soap.name,
              deductQty,
              newRemaining,
              soap.cost_price,
              `Pemakaian sabun cuci ${b.weightKg} kg (Nota ${invoiceNo})`,
              orderId,
            ]
          );
        }
      }
    }

    await client.query('COMMIT');
    res.status(201).json(newOrder);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error creating order:', err);
    res.status(500).json({ error: 'Gagal menyimpan pesanan baru' });
  } finally {
    client.release();
  }
});

// 3. UPDATE ORDER STATUS
router.patch('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const completedAt = status === 'completed' ? new Date().toISOString() : null;
    const result = await db.query(
      `UPDATE laundry_orders 
       SET status = $1, completed_at = COALESCE($2, completed_at) 
       WHERE id = $3 RETURNING *`,
      [status, completedAt, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating order status:', err);
    res.status(500).json({ error: 'Gagal memperbarui status pesanan' });
  }
});

// 4. UPDATE ORDER PAYMENT SETTLE
router.patch('/:id/payment', async (req, res) => {
  try {
    const { paymentStatus, amountPaid, paymentMethod } = req.body;
    const orderCheck = await db.query('SELECT total_amount FROM laundry_orders WHERE id = $1', [req.params.id]);
    if (orderCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan' });
    }
    const totalAmount = parseFloat(orderCheck.rows[0].total_amount);
    const change = Math.max(0, (amountPaid || totalAmount) - totalAmount);

    const result = await db.query(
      `UPDATE laundry_orders 
       SET payment_status = $1, amount_paid = $2, change = $3, payment_method = $4 
       WHERE id = $5 RETURNING *`,
      [paymentStatus, amountPaid, change, paymentMethod, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating order payment:', err);
    res.status(500).json({ error: 'Gagal memperbarui status pembayaran' });
  }
});

// 5. DELETE ORDER
router.delete('/:id', async (req, res) => {
  try {
    await db.query('DELETE FROM laundry_orders WHERE id = $1', [req.params.id]);
    res.json({ success: true, message: 'Pesanan berhasil dihapus' });
  } catch (err) {
    console.error('Error deleting order:', err);
    res.status(500).json({ error: 'Gagal menghapus pesanan' });
  }
});

module.exports = router;
