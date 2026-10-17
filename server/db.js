const { Pool } = require('pg');
require('dotenv').config();

// Create connection pool to PostgreSQL
const pool = new Pool(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.PGHOST || 'localhost',
        port: parseInt(process.env.PGPORT || '5432', 10),
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || 'postgres',
        database: process.env.PGDATABASE || 'washly_db',
      }
);

// Automatic Table Creation and Migration
async function initDb() {
  const client = await pool.connect();
  try {
    console.log('🔄 Initializing PostgreSQL database tables for Washly Laundry...');

    await client.query(`
      -- 1. Store Profile Table
      CREATE TABLE IF NOT EXISTS store_profile (
        id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
        store_name VARCHAR(255) NOT NULL,
        tagline TEXT,
        address TEXT,
        phone VARCHAR(50),
        owner_name VARCHAR(100),
        qris_image_url TEXT,
        bank_account_info TEXT,
        receipt_footer_message TEXT,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- 2. Pricing Config Table
      CREATE TABLE IF NOT EXISTS pricing_config (
        id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
        wash_iron_per_kg NUMERIC NOT NULL DEFAULT 7000,
        wash_dry_per_kg NUMERIC NOT NULL DEFAULT 5000,
        wash_wet_per_kg NUMERIC NOT NULL DEFAULT 4000,
        iron_only_per_kg NUMERIC NOT NULL DEFAULT 4000,
        bedcover_small NUMERIC NOT NULL DEFAULT 15000,
        bedcover_large NUMERIC NOT NULL DEFAULT 25000,
        blanket NUMERIC NOT NULL DEFAULT 12000,
        express_surcharge_per_kg NUMERIC NOT NULL DEFAULT 3000,
        shop_soap_fee_per_kg NUMERIC NOT NULL DEFAULT 1000,
        perfume_extra_fee_per_kg NUMERIC NOT NULL DEFAULT 1000,
        pickup_delivery_fee NUMERIC NOT NULL DEFAULT 5000,
        min_weight_kg NUMERIC NOT NULL DEFAULT 2,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- 3. Inventory Items Table
      CREATE TABLE IF NOT EXISTS inventory_items (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category VARCHAR(50) NOT NULL,
        sku VARCHAR(50),
        cost_price NUMERIC NOT NULL DEFAULT 0,
        selling_price NUMERIC NOT NULL DEFAULT 0,
        stock_quantity NUMERIC NOT NULL DEFAULT 0,
        unit VARCHAR(50) NOT NULL DEFAULT 'pcs',
        min_stock_alert NUMERIC NOT NULL DEFAULT 5,
        auto_deduct_on_wash_kg NUMERIC DEFAULT 0,
        notes TEXT,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- 4. Stock Movements Log
      CREATE TABLE IF NOT EXISTS stock_movements (
        id VARCHAR(100) PRIMARY KEY,
        item_id VARCHAR(100) REFERENCES inventory_items(id) ON DELETE CASCADE,
        item_name VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        quantity NUMERIC NOT NULL,
        remaining_stock NUMERIC NOT NULL,
        cost_or_price NUMERIC NOT NULL,
        notes TEXT,
        order_id VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );

      -- 5. Laundry Orders Table
      CREATE TABLE IF NOT EXISTS laundry_orders (
        id VARCHAR(100) PRIMARY KEY,
        invoice_no VARCHAR(100) UNIQUE NOT NULL,
        customer_name VARCHAR(255) NOT NULL,
        customer_phone VARCHAR(50) NOT NULL,
        customer_address TEXT,
        service_type VARCHAR(50) NOT NULL,
        service_name VARCHAR(255) NOT NULL,
        weight_kg NUMERIC NOT NULL,
        unit_price NUMERIC NOT NULL,
        base_amount NUMERIC NOT NULL,
        is_express BOOLEAN DEFAULT FALSE,
        express_fee NUMERIC DEFAULT 0,
        drop_off_type VARCHAR(50) DEFAULT 'customer_drop',
        drop_off_fee NUMERIC DEFAULT 0,
        soap_option VARCHAR(50) DEFAULT 'shop_soap',
        soap_fee NUMERIC DEFAULT 0,
        perfume_option VARCHAR(50) DEFAULT 'standard',
        perfume_fee NUMERIC DEFAULT 0,
        iron_option BOOLEAN DEFAULT TRUE,
        retail_items JSONB DEFAULT '[]'::jsonb,
        retail_total NUMERIC DEFAULT 0,
        subtotal NUMERIC NOT NULL,
        discount NUMERIC DEFAULT 0,
        total_amount NUMERIC NOT NULL,
        payment_method VARCHAR(50) NOT NULL DEFAULT 'cash',
        payment_status VARCHAR(50) NOT NULL DEFAULT 'unpaid',
        amount_paid NUMERIC DEFAULT 0,
        change NUMERIC DEFAULT 0,
        status VARCHAR(50) NOT NULL DEFAULT 'received',
        notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        estimated_completion_at TIMESTAMP WITH TIME ZONE,
        completed_at TIMESTAMP WITH TIME ZONE
      );

      -- 6. Users & Authentication Table
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(100) PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        name VARCHAR(100) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'cashier', -- 'owner' | 'cashier'
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    // Seed default store profile if empty
    const profileRes = await client.query('SELECT COUNT(*) FROM store_profile');
    if (parseInt(profileRes.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO store_profile (id, store_name, tagline, address, phone, owner_name, receipt_footer_message)
        VALUES ('default', 'Washly Laundry & Care', 'Bersih, Wangi, Rapi, & Tepat Waktu', 'Jl. Melati Raya No. 18, Jakarta Selatan', '081298765432', 'Budi Santoso', 'Barang yang tidak diambil lebih dari 30 hari di luar tanggung jawab laundry.')
      `);
    }

    // Seed default pricing if empty
    const pricingRes = await client.query('SELECT COUNT(*) FROM pricing_config');
    if (parseInt(pricingRes.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO pricing_config (id, wash_iron_per_kg, wash_dry_per_kg, wash_wet_per_kg, iron_only_per_kg, bedcover_small, bedcover_large, blanket, express_surcharge_per_kg, shop_soap_fee_per_kg, perfume_extra_fee_per_kg, pickup_delivery_fee, min_weight_kg)
        VALUES ('default', 7000, 5000, 4000, 4000, 15000, 25000, 12000, 3000, 1000, 1000, 5000, 2)
      `);
    }

    // Seed sample inventory if empty
    const invRes = await client.query('SELECT COUNT(*) FROM inventory_items');
    if (parseInt(invRes.rows[0].count, 10) === 0) {
      await client.query(`
        INSERT INTO inventory_items (id, name, category, sku, cost_price, selling_price, stock_quantity, unit, min_stock_alert, auto_deduct_on_wash_kg, notes)
        VALUES 
          ('inv-1', 'Deterjen Cair Matic Premium', 'soap', 'SOAP-001', 18000, 25000, 20, 'liter', 5, 0.05, 'Deterjen mesin cuci front load aroma floral'),
          ('inv-2', 'Pewangi & Softener Lavender', 'soap', 'SOAP-002', 15000, 22000, 15, 'liter', 4, 0, 'Aroma lavender tahan 7 hari'),
          ('inv-3', 'Sabun Sachet Attack Plus', 'soap', 'SOAP-003', 1000, 2000, 50, 'sachet', 10, 0, 'Untuk dijual eceran'),
          ('inv-4', 'Le Minerale 600ml Dingin', 'beverage', 'BEV-001', 2500, 4000, 24, 'botol', 6, 0, 'Kulkas showcase kasir'),
          ('inv-5', 'Teh Pucuk Harum 350ml', 'beverage', 'BEV-002', 2800, 4000, 4, 'botol', 6, 0, 'Stok menipis'),
          ('inv-6', 'Chitato Sapi Panggang 68g', 'snack', 'SNC-001', 8500, 11000, 12, 'pcs', 3, 0, 'Snack etalase'),
          ('inv-7', 'Plastik Jinjing Laundry 5kg', 'supplies', 'SUP-001', 20000, 0, 10, 'pack', 2, 0, 'Plastik packing transparan');
      `);
    }

    // Seed default users if empty
    const userRes = await client.query('SELECT COUNT(*) FROM users');
    if (parseInt(userRes.rows[0].count, 10) === 0) {
      const { hashPassword } = require('./utils/auth');
      const adminPassHash = await hashPassword('washly123');
      const kasirPassHash = await hashPassword('kasir123');

      await client.query(
        `INSERT INTO users (id, username, password_hash, name, role)
         VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)`,
        [
          'usr-admin', 'admin', adminPassHash, 'Owner Washly', 'owner',
          'usr-kasir', 'kasir', kasirPassHash, 'Kasir Outlet', 'cashier',
        ]
      );
      console.log('👤 Default accounts created: admin (owner) & kasir (cashier).');
    }

    console.log('✅ PostgreSQL database ready & migrations verified.');
  } catch (err) {
    console.error('❌ Database migration error:', err);
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  initDb,
};
