package database

import (
	"context"
	"fmt"
	"log"

	"github.com/Adhannnn/washly-laundry/server/internal/config"
	"github.com/Adhannnn/washly-laundry/server/internal/utils"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

func InitTables(ctx context.Context, pool *pgxpool.Pool, cfg *config.Config) error {
	log.Println("🔄 Checking and migrating database schema...")

	ddl := `
	-- 1. Users Table
	CREATE TABLE IF NOT EXISTS users (
		id VARCHAR(50) PRIMARY KEY,
		username VARCHAR(50) UNIQUE NOT NULL,
		password_hash VARCHAR(255) NOT NULL,
		full_name VARCHAR(100) NOT NULL,
		role VARCHAR(20) NOT NULL DEFAULT 'cashier',
		is_active BOOLEAN DEFAULT TRUE,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- Backward-compatibility column migrations for existing users table
	ALTER TABLE users ADD COLUMN IF NOT EXISTS name VARCHAR(255);
	ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255);
	ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
	ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
	ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

	-- 2. Customers Table
	CREATE TABLE IF NOT EXISTS customers (
		id VARCHAR(50) PRIMARY KEY,
		name VARCHAR(255) NOT NULL,
		phone VARCHAR(50) UNIQUE NOT NULL,
		address TEXT,
		notes TEXT,
		total_orders INT DEFAULT 0,
		total_spent NUMERIC(12, 2) DEFAULT 0,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);
	CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

	-- 3. Services Table (100% Configurable Laundry Services)
	CREATE TABLE IF NOT EXISTS services (
		id VARCHAR(50) PRIMARY KEY,
		code VARCHAR(50) UNIQUE NOT NULL,
		name VARCHAR(255) NOT NULL,
		category VARCHAR(50) NOT NULL,
		unit VARCHAR(20) NOT NULL,
		base_price NUMERIC(12, 2) NOT NULL,
		est_duration_hours INT NOT NULL DEFAULT 24,
		est_duration_minutes INT NOT NULL DEFAULT 1440,
		requires_ironing BOOLEAN DEFAULT FALSE,
		pricing_model VARCHAR(20) DEFAULT 'per_unit',
		description TEXT DEFAULT '',
		is_active BOOLEAN DEFAULT TRUE,
		sort_order INT DEFAULT 0,
		deleted_at TIMESTAMPTZ,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 4. Service Add-ons Table (Perfumes, Soaps, Express, Delivery)
	CREATE TABLE IF NOT EXISTS service_addons (
		id VARCHAR(50) PRIMARY KEY,
		name VARCHAR(100) NOT NULL,
		type VARCHAR(50) NOT NULL,
		price NUMERIC(12, 2) NOT NULL DEFAULT 0,
		price_type VARCHAR(20) NOT NULL DEFAULT 'flat',
		is_active BOOLEAN DEFAULT TRUE,
		sort_order INT DEFAULT 0,
		created_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 5. Products Table (Retail Goods & Raw Materials)
	CREATE TABLE IF NOT EXISTS products (
		id VARCHAR(50) PRIMARY KEY,
		sku VARCHAR(50) UNIQUE,
		barcode VARCHAR(50),
		name VARCHAR(255) NOT NULL,
		category VARCHAR(50) NOT NULL,
		unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
		cost_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
		selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
		current_stock NUMERIC(12, 2) NOT NULL DEFAULT 0,
		min_stock_alert NUMERIC(12, 2) NOT NULL DEFAULT 5,
		is_active BOOLEAN DEFAULT TRUE,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 6. Orders Table (Unified Laundry & Retail Header)
	CREATE TABLE IF NOT EXISTS orders (
		id VARCHAR(50) PRIMARY KEY,
		invoice_no VARCHAR(100) UNIQUE NOT NULL,
		customer_id VARCHAR(50) REFERENCES customers(id) ON DELETE SET NULL,
		customer_name VARCHAR(255) NOT NULL,
		customer_phone VARCHAR(50) NOT NULL,
		customer_address TEXT,
		cashier_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
		cashier_name VARCHAR(100) NOT NULL,
		order_type VARCHAR(20) NOT NULL DEFAULT 'laundry_only',
		production_status VARCHAR(50) NOT NULL DEFAULT 'received',
		payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
		payment_method VARCHAR(50) DEFAULT 'cash',
		subtotal NUMERIC(12, 2) NOT NULL,
		discount_amount NUMERIC(12, 2) DEFAULT 0,
		total_amount NUMERIC(12, 2) NOT NULL,
		amount_paid NUMERIC(12, 2) DEFAULT 0,
		change_amount NUMERIC(12, 2) DEFAULT 0,
		iron_option BOOLEAN DEFAULT FALSE,
		soap_option VARCHAR(50) DEFAULT 'shop_soap',
		perfume_option VARCHAR(50) DEFAULT 'standard',
		drop_off_type VARCHAR(50) DEFAULT 'customer_drop',
		is_express BOOLEAN DEFAULT FALSE,
		notes TEXT,
		rack_location VARCHAR(50),
		wa_notification_sent BOOLEAN DEFAULT FALSE,
		wa_notification_sent_at TIMESTAMPTZ,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		estimated_completion_at TIMESTAMPTZ,
		completed_at TIMESTAMPTZ
	);
	CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(production_status);
	CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);

	-- Backward-compatibility column migrations for existing orders table
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT 'cash';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS iron_option BOOLEAN DEFAULT FALSE;
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS soap_option VARCHAR(50) DEFAULT 'shop_soap';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS perfume_option VARCHAR(50) DEFAULT 'standard';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS drop_off_type VARCHAR(50) DEFAULT 'customer_drop';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_express BOOLEAN DEFAULT FALSE;

	-- 7. Order Items Table
	CREATE TABLE IF NOT EXISTS order_items (
		id VARCHAR(50) PRIMARY KEY,
		order_id VARCHAR(50) REFERENCES orders(id) ON DELETE CASCADE,
		item_type VARCHAR(20) NOT NULL,
		service_id VARCHAR(50) REFERENCES services(id) ON DELETE SET NULL,
		product_id VARCHAR(50) REFERENCES products(id) ON DELETE SET NULL,
		item_name VARCHAR(255) NOT NULL,
		qty NUMERIC(10, 2) NOT NULL,
		unit VARCHAR(20) NOT NULL,
		unit_cost_price NUMERIC(12, 2) DEFAULT 0,
		unit_price NUMERIC(12, 2) NOT NULL,
		subtotal NUMERIC(12, 2) NOT NULL,
		notes TEXT,
		created_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 8. Order Item Add-ons Table
	CREATE TABLE IF NOT EXISTS order_item_addons (
		id VARCHAR(50) PRIMARY KEY,
		order_item_id VARCHAR(50) REFERENCES order_items(id) ON DELETE CASCADE,
		addon_id VARCHAR(50) REFERENCES service_addons(id) ON DELETE SET NULL,
		addon_name VARCHAR(100) NOT NULL,
		price NUMERIC(12, 2) NOT NULL,
		created_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 9. Order Payments Table (Supports Cash, QRIS, DP, Split Payment)
	CREATE TABLE IF NOT EXISTS order_payments (
		id VARCHAR(50) PRIMARY KEY,
		order_id VARCHAR(50) REFERENCES orders(id) ON DELETE CASCADE,
		payment_method VARCHAR(50) NOT NULL,
		amount NUMERIC(12, 2) NOT NULL,
		reference_no VARCHAR(100),
		received_by_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
		paid_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 10. Stock Mutations Ledger
	CREATE TABLE IF NOT EXISTS stock_mutations (
		id VARCHAR(50) PRIMARY KEY,
		product_id VARCHAR(50) REFERENCES products(id) ON DELETE CASCADE,
		mutation_type VARCHAR(30) NOT NULL,
		qty_change NUMERIC(12, 2) NOT NULL,
		remaining_stock NUMERIC(12, 2) NOT NULL,
		reference_id VARCHAR(100),
		notes TEXT,
		created_by_user_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
		created_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 11. Store Profile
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
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 12. Compatibility Pricing Config Table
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
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 13. Configurable Notification Templates Table (WhatsApp Status Stepper)
	CREATE TABLE IF NOT EXISTS notification_templates (
		id VARCHAR(50) PRIMARY KEY,
		status VARCHAR(50) UNIQUE NOT NULL,
		title VARCHAR(100) NOT NULL,
		template TEXT NOT NULL,
		is_active BOOLEAN NOT NULL DEFAULT TRUE,
		sort_order INT NOT NULL DEFAULT 0,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 14. Daily Expenses Table (Kas Keluar Operasional Outlet)
	CREATE TABLE IF NOT EXISTS expenses (
		id VARCHAR(50) PRIMARY KEY,
		date DATE NOT NULL DEFAULT CURRENT_DATE,
		category VARCHAR(50) NOT NULL,
		amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
		notes TEXT DEFAULT '',
		recorded_by VARCHAR(100) DEFAULT '',
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 15. Configurable Product Categories Table (Retail & Inventory)
	CREATE TABLE IF NOT EXISTS product_categories (
		id VARCHAR(50) PRIMARY KEY,
		name VARCHAR(100) NOT NULL,
		icon VARCHAR(20) NOT NULL DEFAULT '📦',
		description VARCHAR(255) DEFAULT '',
		sort_order INT DEFAULT 0,
		is_active BOOLEAN DEFAULT TRUE,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	-- 16. Configurable Service Categories Table (Laundry Services)
	CREATE TABLE IF NOT EXISTS service_categories (
		id VARCHAR(50) PRIMARY KEY,
		name VARCHAR(100) NOT NULL,
		icon VARCHAR(20) NOT NULL DEFAULT '✨',
		description VARCHAR(255) DEFAULT '',
		sort_order INT DEFAULT 0,
		is_active BOOLEAN DEFAULT TRUE,
		created_at TIMESTAMPTZ DEFAULT NOW(),
		updated_at TIMESTAMPTZ DEFAULT NOW()
	);

	CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
	CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
	CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
	CREATE INDEX IF NOT EXISTS idx_order_payments_order_id ON order_payments(order_id);
	CREATE INDEX IF NOT EXISTS idx_order_payments_paid_at ON order_payments(paid_at);
	CREATE INDEX IF NOT EXISTS idx_customers_name_lower ON customers(LOWER(name));
	CREATE INDEX IF NOT EXISTS idx_stock_mutations_product_id ON stock_mutations(product_id);
	CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status);
	CREATE INDEX IF NOT EXISTS idx_product_categories_sort ON product_categories(sort_order);
	CREATE INDEX IF NOT EXISTS idx_service_categories_sort ON service_categories(sort_order);
	`

	if _, err := pool.Exec(ctx, ddl); err != nil {
		return fmt.Errorf("failed executing database migration DDL: %w", err)
	}

	// Backfill indexes and columns for existing databases
	_, _ = pool.Exec(ctx, `
		CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
		CREATE INDEX IF NOT EXISTS idx_order_payments_order_id ON order_payments(order_id);
		CREATE INDEX IF NOT EXISTS idx_order_payments_paid_at ON order_payments(paid_at);
		CREATE INDEX IF NOT EXISTS idx_customers_name_lower ON customers(LOWER(name));
		CREATE INDEX IF NOT EXISTS idx_stock_mutations_product_id ON stock_mutations(product_id);
		CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON orders(payment_status);
	`)

	// Backfill user fields for existing databases
	_, _ = pool.Exec(ctx, `
		UPDATE users SET full_name = COALESCE(NULLIF(full_name, ''), name, username) WHERE full_name IS NULL OR full_name = '';
		UPDATE users SET name = COALESCE(NULLIF(name, ''), full_name, username) WHERE name IS NULL OR name = '';
		UPDATE users SET is_active = TRUE WHERE is_active IS NULL;
		ALTER TABLE services ADD COLUMN IF NOT EXISTS requires_ironing BOOLEAN DEFAULT FALSE;
		ALTER TABLE services ADD COLUMN IF NOT EXISTS pricing_model VARCHAR(20) DEFAULT 'per_unit';
		ALTER TABLE services ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
		ALTER TABLE services ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
		ALTER TABLE services ADD COLUMN IF NOT EXISTS est_duration_minutes INT DEFAULT 1440;
		UPDATE services SET est_duration_minutes = COALESCE(NULLIF(est_duration_hours * 60, 0), 1440) WHERE est_duration_minutes IS NULL OR est_duration_minutes = 0;
		ALTER TABLE customers ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
		-- Auto-clean all customer phone numbers (strip hyphens and spaces to pure digits)
		UPDATE customers SET phone = REPLACE(REPLACE(phone, '-', ''), ' ', '') WHERE phone LIKE '%-%' OR phone LIKE '% %';
	`)

	// Seed default users if empty
	var userCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM users").Scan(&userCount); err == nil && userCount == 0 {
		adminHash, _ := utils.HashPassword(cfg.DefaultOwnerPass)
		cashierHash, _ := utils.HashPassword(cfg.DefaultCashierPass)

		adminID := uuid.New().String()
		cashierID := uuid.New().String()

		_, _ = pool.Exec(ctx, `
			INSERT INTO users (id, username, password_hash, full_name, role)
			VALUES ($1, 'admin', $2, 'Owner Toko', 'owner'),
			       ($3, 'kasir', $4, 'Kasir Washly', 'cashier')
		`, adminID, adminHash, cashierID, cashierHash)
		log.Println("🌱 Seeded initial admin and cashier accounts")
	}

	// Seed default store profile if empty
	var storeCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM store_profile").Scan(&storeCount); err == nil && storeCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO store_profile (id, store_name, tagline, address, phone, owner_name, receipt_footer_message)
			VALUES ('default', 'Washly Laundry & Care', 'Bersih, Wangi, Rapi, & Tepat Waktu', 'Jl. Melati Raya No. 18, Jakarta Selatan', '081298765432', 'Adhan', 'Barang yang tidak diambil lebih dari 30 hari di luar tanggung jawab laundry.')
		`)
		log.Println("🌱 Seeded default store profile")
	}

	// Seed default services if empty
	var serviceCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM services").Scan(&serviceCount); err == nil && serviceCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO services (id, code, name, category, unit, base_price, est_duration_hours, est_duration_minutes, requires_ironing, pricing_model, description, sort_order)
			VALUES 
			  ('srv_cuci_setrika', 'KILO_WASH_IRON', 'Cuci Komplit (Cuci + Setrika)', 'kiloan', 'kg', 7000, 48, 2880, TRUE, 'per_kg', 'Pakaian dicuci bersih, dikeringkan, dan disetrika rapi wangi', 1),
			  ('srv_cuci_kering', 'KILO_WASH_DRY', 'Cuci Kering Lipat', 'kiloan', 'kg', 5000, 48, 2880, FALSE, 'per_kg', 'Dicuci bersih dan dikeringkan 100%, siap lipat rapi', 2),
			  ('srv_cuci_basah', 'KILO_WASH_WET', 'Cuci Basah', 'kiloan', 'kg', 4000, 24, 1440, FALSE, 'per_kg', 'Dicuci mesin bersih & diperas, dijemur mandiri', 3),
			  ('srv_setrika_aja', 'KILO_IRON_ONLY', 'Setrika Saja (Gosok)', 'kiloan', 'kg', 4000, 24, 1440, TRUE, 'per_kg', 'Pakaian bersih dari rumah disetrika rapi & wangi parfum', 4),
			  ('srv_bedcover_sm', 'SATUAN_BC_SM', 'Bedcover Kecil / Single', 'satuan', 'pcs', 15000, 48, 2880, FALSE, 'per_pcs', 'Pencucian bedcover ukuran single/anak bersih & wangi', 5),
			  ('srv_bedcover_lg', 'SATUAN_BC_LG', 'Bedcover Besar / King', 'satuan', 'pcs', 25000, 48, 2880, FALSE, 'per_pcs', 'Pencucian bedcover ukuran double/king besar bersih higienis', 6),
			  ('srv_selimut', 'SATUAN_BLANKET', 'Selimut Tebal', 'satuan', 'pcs', 12000, 48, 2880, FALSE, 'per_pcs', 'Pencucian selimut tebal/fleece lembut & wangi', 7),
			  ('srv_sepatu', 'SATUAN_SHOES', 'Cuci Sepatu Deep Clean', 'sepatu', 'pasang', 30000, 72, 4320, FALSE, 'per_pcs', 'Treatment deep cleaning sepatu segala jenis bahan', 8),
			  ('srv_karpet', 'SATUAN_CARPET', 'Cuci Karpet', 'karpet', 'meter', 15000, 72, 4320, FALSE, 'per_unit', 'Pembersihan karpet rumah / masjid per meter persegi', 9)
		`)
		log.Println("🌱 Seeded configurable laundry services")
	}

	// Seed default service add-ons if empty
	var addonCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM service_addons").Scan(&addonCount); err == nil && addonCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO service_addons (id, name, type, price, price_type, sort_order)
			VALUES 
			  ('adn_parfum_sakura', 'Parfum Sakura Blossom', 'perfume', 1000, 'per_unit', 1),
			  ('adn_parfum_ocean', 'Parfum Ocean Fresh', 'perfume', 1000, 'per_unit', 2),
			  ('adn_parfum_lavender', 'Parfum Lavender Dream', 'perfume', 1000, 'per_unit', 3),
			  ('adn_sabun_toko', 'Sabun Deterjen Toko', 'soap', 1000, 'per_unit', 4),
			  ('adn_express_surcharge', 'Layanan Express Prioritas', 'express', 3000, 'per_unit', 5),
			  ('adn_antar_jemput', 'Ongkos Antar Jemput', 'delivery', 5000, 'flat', 6)
		`)
		log.Println("🌱 Seeded configurable service add-ons")
	}

	// Seed default products if empty
	var productCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM products").Scan(&productCount); err == nil && productCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO products (id, sku, name, category, unit, cost_price, selling_price, current_stock, min_stock_alert)
			VALUES 
			  ('prd_deterjen_1l', 'RET-DET-1L', 'Deterjen Cair Botol 1L', 'retail_goods', 'botol', 12000, 18000, 24, 5),
			  ('prd_parfum_250ml', 'RET-PRF-250', 'Parfum Laundry Semprot 250ml', 'retail_goods', 'botol', 10000, 16000, 30, 5),
			  ('prd_hanger_10', 'RET-HNG-10', 'Hanger Baju Plastik (Isi 10)', 'retail_goods', 'pack', 8000, 13000, 15, 3),
			  ('prd_raw_deterjen_drum', 'RAW-DET-20L', 'Deterjen Konsentrat Drum 20L', 'raw_material', 'liter', 150000, 0, 40, 10),
			  ('prd_raw_parfum_jerigen', 'RAW-PRF-5L', 'Pewangi Konsentrat Jerigen 5L', 'raw_material', 'liter', 120000, 0, 15, 5)
		`)
		log.Println("🌱 Seeded retail products and raw materials")
	}

	// Seed default pricing_config if empty
	var pricingCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM pricing_config").Scan(&pricingCount); err == nil && pricingCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO pricing_config (id, wash_iron_per_kg, wash_dry_per_kg, wash_wet_per_kg, iron_only_per_kg, bedcover_small, bedcover_large, blanket, express_surcharge_per_kg, shop_soap_fee_per_kg, perfume_extra_fee_per_kg, pickup_delivery_fee, min_weight_kg)
			VALUES ('default', 7000, 5000, 4000, 4000, 15000, 25000, 12000, 3000, 1000, 1000, 5000, 2)
		`)
		log.Println("🌱 Seeded compatibility pricing config")
	}

	// Seed default notification templates if empty
	var templateCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM notification_templates").Scan(&templateCount); err == nil && templateCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO notification_templates (id, status, title, template, is_active, sort_order)
			VALUES 
			  ('tmpl_received', 'received', 'Pesanan Masuk / Diterima', '🧺 *{store_name}* - Pesanan Diterima\n\nHalo Kak *{customer_name}*,\nPesanan laundry Anda dengan No. Nota *#{invoice_no}* telah kami terima dan masuk antrean proses.\n\n📋 *Layanan:* {service_name}\n📦 *Rincian:* {items}\n💰 *Total:* Rp {total_amount} ({payment_status})\n\n📍 *Lacak Status Cucian:*\n{tracking_url}\n\nTerima kasih telah mempercayakan pakaian Anda di {store_name}! 🙏', TRUE, 1),
			  ('tmpl_washing', 'washing', 'Proses Pencucian (Washing)', '🧼 *{store_name}* - Pakaian Sedang Dicuci\n\nHalo Kak *{customer_name}*,\nPakaian Anda untuk No. Nota *#{invoice_no}* sedang dalam proses pencucian bersih dan higienis.\n\n📋 *Layanan:* {service_name}\n📍 *Lacak Status:*\n{tracking_url}', TRUE, 2),
			  ('tmpl_drying', 'drying', 'Proses Pengeringan (Drying)', '💨 *{store_name}* - Pakaian Sedang Dikeringkan\n\nHalo Kak *{customer_name}*,\nPakaian Anda (Nota *#{invoice_no}*) sedang dalam proses pengeringan mesin agar kering tuntas & higienis.\n\n📋 *Layanan:* {service_name}\n📍 *Lacak Status:*\n{tracking_url}', TRUE, 3),
			  ('tmpl_ironing', 'ironing', 'Proses Setrika / Gosok', '✨ *{store_name}* - Pakaian Sedang Disetrika\n\nHalo Kak *{customer_name}*,\nPakaian Anda (Nota *#{invoice_no}*) sedang disetrika rapi dan disemprot parfum wangi tahan lama.\n\n📋 *Layanan:* {service_name}\n📍 *Lacak Status:*\n{tracking_url}', TRUE, 4),
			  ('tmpl_ready', 'ready', 'Cucian Siap Diambil (Ready)', '🧺 *{store_name}* - Cucian Selesai & Siap Diambil! ✨\n\nHalo Kak *{customer_name}*,\nKabar gembira! Pesanan laundry Anda dengan No. Nota *#{invoice_no}* sudah selesai diproses, rapi, dan siap diambil.\n\n📋 *Layanan:* {service_name}\n📦 *Rincian Cucian:* {items}\n💰 *Total Tagihan:* Rp {total_amount}\n💳 *Status Pembayaran:* {payment_status}{rack_location}\n\n📍 *Lokasi Pengambilan:*\n{store_address}\nWhatsApp Toko: {store_phone}\n\nSilakan tunjukkan nomor nota #{invoice_no} kepada kasir saat pengambilan. Terima kasih! 🙏', TRUE, 5),
			  ('tmpl_completed', 'completed', 'Pesanan Selesai / Diambil', '🎉 *{store_name}* - Pesanan Telah Diambil\n\nHalo Kak *{customer_name}*,\nTerima kasih telah mengambil cucian Anda dengan No. Nota *#{invoice_no}*.\nSemoga puas dengan hasil cucian dan pelayanan kami. Sampai jumpa di cucian berikutnya! ✨🙏', TRUE, 6),
			  ('tmpl_canceled', 'canceled', 'Pesanan Dibatalkan', '⚠️ *{store_name}* - Pesanan Dibatalkan\n\nHalo Kak *{customer_name}*,\nPesanan laundry Anda dengan No. Nota *#{invoice_no}* telah dibatalkan.\nJika ada pertanyaan lebih lanjut, silakan hubungi kami di {store_phone}. Terima kasih.', FALSE, 7)
		`)
		log.Println("🌱 Seeded default notification templates")
	}

	// Seed default product categories if empty
	var prodCatCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM product_categories").Scan(&prodCatCount); err == nil && prodCatCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO product_categories (id, name, icon, description, sort_order)
			VALUES 
			  ('soap', 'Sabun & Deterjen', '🫧', 'Deterjen sachet/botol, pewangi, pelicin pakaian', 1),
			  ('beverage', 'Minuman', '🥤', 'Kopi, teh kemasan, air mineral dingin', 2),
			  ('snack', 'Makanan / Snack', '🍪', 'Camilan ringan, roti, biskuit', 3),
			  ('supplies', 'Plastik & Perlengkapan', '📦', 'Kantong plastik, kresek laundry, hanger', 4),
			  ('other', 'Lain-lain', '🏷️', 'Barang retail lainnya', 5)
			ON CONFLICT (id) DO NOTHING
		`)
		log.Println("🌱 Seeded configurable product categories")
	}

	// Seed default service categories if empty
	var srvCatCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM service_categories").Scan(&srvCatCount); err == nil && srvCatCount == 0 {
		_, _ = pool.Exec(ctx, `
			INSERT INTO service_categories (id, name, icon, description, sort_order)
			VALUES 
			  ('kiloan', 'Kiloan', '🧺', 'Layanan cuci harian dihitung per kilogram', 1),
			  ('satuan', 'Satuan', '🛏️', 'Pakaian formal, jas, gaun, dan bedcover per potong', 2),
			  ('bedcover', 'Bedcover & Selimut', '🛏️', 'Perawatan cuci khusus bedcover dan selimut tebal', 3),
			  ('sepatu', 'Sepatu & Sandal', '👟', 'Treatment cuci sepatu segala jenis bahan', 4),
			  ('karpet', 'Karpet & Permadani', '🏠', 'Cuci karpet rumah dan masjid dihitung per m²', 5),
			  ('helm', 'Helm', '🪖', 'Pencucian helm full face & half face anti bakteri', 6),
			  ('gorden', 'Gorden', '🪟', 'Cuci gorden & vitrase rumah atau kantor', 7),
			  ('other', 'Lainnya', '✨', 'Layanan khusus lainnya', 8)
			ON CONFLICT (id) DO NOTHING
		`)
		log.Println("🌱 Seeded configurable service categories")
	}

	// Migrate legacy tables if they exist (backward compatibility & zero data loss)
	_, _ = pool.Exec(ctx, `
		DO $$
		BEGIN
			IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'laundry_orders') THEN
				-- Migrate legacy customers
				INSERT INTO customers (id, name, phone, address, total_orders, total_spent, created_at)
				SELECT 
					'cst_' || md5(customer_phone),
					customer_name,
					customer_phone,
					MAX(customer_address),
					COUNT(*),
					COALESCE(SUM(total_amount), 0),
					MIN(created_at)
				FROM laundry_orders
				WHERE customer_phone IS NOT NULL AND customer_phone != ''
				GROUP BY customer_phone, customer_name
				ON CONFLICT (phone) DO NOTHING;

				-- Migrate legacy orders
				INSERT INTO orders (
					id, invoice_no, customer_name, customer_phone, customer_address,
					cashier_name, order_type, production_status, payment_status,
					subtotal, discount_amount, total_amount, amount_paid, change_amount,
					notes, created_at, estimated_completion_at, completed_at
				)
				SELECT 
					id, invoice_no, customer_name, customer_phone, customer_address,
					'Kasir Toko', 'laundry_only', status, payment_status,
					subtotal, discount, total_amount, amount_paid, change,
					notes, created_at, estimated_completion_at, completed_at
				FROM laundry_orders
				ON CONFLICT (id) DO NOTHING;
			END IF;

			IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'inventory_items') THEN
				-- Migrate legacy inventory items
				INSERT INTO products (id, name, category, unit, cost_price, selling_price, current_stock, min_stock_alert, is_active, updated_at)
				SELECT 
					id, name, category, unit, cost_price, selling_price, stock_quantity, min_stock_alert, TRUE, updated_at
				FROM inventory_items
				ON CONFLICT (id) DO NOTHING;
			END IF;
		END $$;
	`)

	log.Println("✅ Database schema migration and seeding finished successfully")
	return nil
}
