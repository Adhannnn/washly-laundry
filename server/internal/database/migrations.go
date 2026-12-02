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
		phone VARCHAR(50) UNIQUE,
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
		tracking_token VARCHAR(32) UNIQUE,
		customer_id VARCHAR(50) REFERENCES customers(id) ON DELETE SET NULL,
		customer_name VARCHAR(255) NOT NULL,
		customer_phone VARCHAR(50) DEFAULT '',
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
	CREATE INDEX IF NOT EXISTS idx_orders_payment_method ON orders(payment_method);

	-- Backward-compatibility column migrations for existing orders table
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_token VARCHAR(32);
	CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_tracking_token ON orders(tracking_token);
	ALTER TABLE orders ALTER COLUMN customer_phone DROP NOT NULL;
	ALTER TABLE orders ALTER COLUMN customer_phone SET DEFAULT '';
	ALTER TABLE customers ALTER COLUMN phone DROP NOT NULL;
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT 'cash';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS iron_option BOOLEAN DEFAULT FALSE;
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS soap_option VARCHAR(50) DEFAULT 'shop_soap';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS perfume_option VARCHAR(50) DEFAULT 'standard';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS drop_off_type VARCHAR(50) DEFAULT 'customer_drop';
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_express BOOLEAN DEFAULT FALSE;
	ALTER TABLE orders ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(10, 2) DEFAULT 0;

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

	-- 17. Drop-Off Withdrawals Ledger (Akumulasi & Penarikan Uang Drop-Off Karyawan)
	CREATE TABLE IF NOT EXISTS drop_off_withdrawals (
		id VARCHAR(50) PRIMARY KEY,
		amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
		recipient_name VARCHAR(150) NOT NULL,
		date DATE NOT NULL DEFAULT CURRENT_DATE,
		notes TEXT DEFAULT '',
		expense_id VARCHAR(50) REFERENCES expenses(id) ON DELETE SET NULL,
		created_at TIMESTAMPTZ DEFAULT NOW()
	);

	CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
	CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
	CREATE INDEX IF NOT EXISTS idx_dropoff_withdrawals_created_at ON drop_off_withdrawals(created_at DESC);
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
		ALTER TABLE drop_off_withdrawals ADD COLUMN IF NOT EXISTS start_date DATE;
		ALTER TABLE drop_off_withdrawals ADD COLUMN IF NOT EXISTS end_date DATE;
		ALTER TABLE drop_off_withdrawals ADD COLUMN IF NOT EXISTS period_text VARCHAR(100);
		ALTER TABLE drop_off_withdrawals ADD COLUMN IF NOT EXISTS total_dropoff NUMERIC(12, 2) DEFAULT 0;
		ALTER TABLE drop_off_withdrawals ADD COLUMN IF NOT EXISTS order_count INT DEFAULT 0;
		ALTER TABLE drop_off_withdrawals ADD COLUMN IF NOT EXISTS order_ids TEXT[];
		-- Auto-clean all customer phone numbers (strip hyphens and spaces to pure digits)
		UPDATE customers SET phone = REPLACE(REPLACE(phone, '-', ''), ' ', '') WHERE phone LIKE '%-%' OR phone LIKE '% %';
		-- Normalisasi data lama yang terlanjur memuat typo "Dropp" (dua huruf p) pada item layanan & katalog
		UPDATE order_items SET item_name = REGEXP_REPLACE(item_name, '(?i)\bdropp\b', 'Drop', 'g') WHERE item_name ~* '\bdropp\b';
		UPDATE services SET name = REGEXP_REPLACE(name, '(?i)\bdropp\b', 'Drop', 'g'), code = REPLACE(code, 'DROPP', 'DROP') WHERE name ~* '\bdropp\b' OR code LIKE '%DROPP%';
	`)

	// Normalisasi & backfill seluruh data retail historis (Sabun, Pewangi, Minuman & produk lainnya) secara idempoten
	backfillHistoricalRetailData(ctx, pool)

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

	// Clean up legacy pre-seeded default services, add-ons, products, and categories so database is 100% configurable from scratch
	_, _ = pool.Exec(ctx, `
		DELETE FROM services WHERE id IN (
			'srv_cuci_setrika', 'srv_cuci_kering', 'srv_cuci_basah', 'srv_setrika_aja',
			'srv_bedcover_sm', 'srv_bedcover_lg', 'srv_selimut', 'srv_sepatu', 'srv_karpet'
		);
		DELETE FROM service_addons WHERE id IN (
			'adn_parfum_sakura', 'adn_parfum_ocean', 'adn_parfum_lavender',
			'adn_sabun_toko', 'adn_express_surcharge', 'adn_antar_jemput'
		);
		DELETE FROM products WHERE id IN (
			'prd_deterjen_1l', 'prd_parfum_250ml', 'prd_hanger_10',
			'prd_raw_deterjen_drum', 'prd_raw_parfum_jerigen'
		);
		DELETE FROM product_categories WHERE id IN ('soap', 'beverage', 'snack', 'supplies', 'other');
		DELETE FROM service_categories WHERE id IN ('kiloan', 'satuan', 'bedcover', 'sepatu', 'karpet', 'helm', 'gorden', 'other');
	`)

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

	// Backfill tracking_token for existing orders if empty
	orderRows, err := pool.Query(ctx, `SELECT id FROM orders WHERE tracking_token IS NULL OR tracking_token = ''`)
	if err == nil {
		type orderBackfill struct {
			id    string
			token string
		}
		var backfills []orderBackfill
		for orderRows.Next() {
			var oid string
			if err := orderRows.Scan(&oid); err == nil {
				backfills = append(backfills, orderBackfill{id: oid, token: utils.GenerateSecureToken(12)})
			}
		}
		orderRows.Close()
		for _, bf := range backfills {
			_, _ = pool.Exec(ctx, `UPDATE orders SET tracking_token = $1 WHERE id = $2`, bf.token, bf.id)
		}
		if len(backfills) > 0 {
			log.Printf("🔒 Generated secure tracking tokens for %d existing orders", len(backfills))
		}
	}

	log.Println("✅ Database schema migration and seeding finished successfully")
	return nil
}

// backfillHistoricalRetailData normalizes and recovers legacy retail order_items, order_type,
// and stock_mutations idempotently so all historical Sabun, Pewangi, Minuman, and other retail
// transactions are accurately read without double-counting or altering laundry/drop-off services.
func backfillHistoricalRetailData(ctx context.Context, pool *pgxpool.Pool) {
	steps := []struct {
		name string
		sql  string
	}{
		{
			name: "normalize-retail-item-type",
			sql: `
				UPDATE order_items
				SET item_type = 'product'
				WHERE (LOWER(TRIM(item_type)) IN ('product', 'retail', 'barang', 'produk') AND item_type != 'product')
				   OR (item_type != 'product' AND product_id IS NOT NULL);
			`,
		},
		{
			name: "reclassify-service-items-matching-products",
			sql: `
				UPDATE order_items oi
				SET item_type = 'product',
				    product_id = COALESCE(oi.product_id, matched.id),
				    unit_cost_price = CASE WHEN COALESCE(oi.unit_cost_price, 0) = 0 THEN COALESCE(matched.cost_price, 0) ELSE oi.unit_cost_price END
				FROM (
					SELECT DISTINCT ON (LOWER(TRIM(name))) id, LOWER(TRIM(name)) AS norm_name, cost_price
					FROM products
					ORDER BY LOWER(TRIM(name)), is_active DESC, updated_at DESC
				) matched
				WHERE oi.item_type = 'service'
				  AND LOWER(TRIM(oi.item_name)) = matched.norm_name
				  AND NOT (oi.item_name ~* '(cuci|kering|setrika|gosok|drop|titip|bedcover|selimut|karpet|sepatu|helm|gorden|kilo|mesin|express|kilat|reguler|laundry|lipat|antar|jemput|paket|komplit|satuan|wash|dry|iron)');
			`,
		},
		{
			name: "reclassify-pure-retail-soap-perfume-beverage-service-items",
			sql: `
				UPDATE order_items oi
				SET item_type = 'product'
				WHERE oi.item_type = 'service'
				  AND NOT (
					LOWER(TRIM(oi.item_name)) IN ('retail', 'penjualan retail', 'penjualan retail / minuman', 'retail / minuman', 'kasir retail')
					OR LOWER(TRIM(oi.item_name)) LIKE 'penjualan retail%'
				  )
				  AND oi.item_name ~* '(sabun|deterjen|detergent|rinso|daia|soklin|so\s*klin|attack|boom|vanish|pewangi|parfum|perfume|softener|pelembut|pelicin|downy|molto|kispray|trika|aqua|le\s*minerale|minerale|air\s*mineral|teh\s*botol|teh\s*pucuk|frestea|pocari|larutan|nutrisari|nescafe|minuman)'
				  AND NOT (oi.item_name ~* '(cuci|kering|setrika|gosok|drop|titip|bedcover|selimut|karpet|sepatu|helm|gorden|kilo|mesin|express|kilat|reguler|laundry|lipat|antar|jemput|paket|komplit|satuan|wash|dry|iron)');
			`,
		},
		{
			name: "backfill-missing-product-id-by-name",
			sql: `
				UPDATE order_items oi
				SET product_id = matched.id,
				    unit_cost_price = CASE WHEN COALESCE(oi.unit_cost_price, 0) = 0 THEN COALESCE(matched.cost_price, 0) ELSE oi.unit_cost_price END
				FROM (
					SELECT DISTINCT ON (LOWER(TRIM(name))) id, LOWER(TRIM(name)) AS norm_name, cost_price
					FROM products
					ORDER BY LOWER(TRIM(name)), is_active DESC, updated_at DESC
				) matched
				WHERE oi.item_type = 'product'
				  AND oi.product_id IS NULL
				  AND LOWER(TRIM(oi.item_name)) = matched.norm_name;
			`,
		},
		{
			name: "delete-duplicate-pure-retail-placeholder-services",
			sql: `
				DELETE FROM order_items oi
				WHERE oi.item_type = 'service'
				  AND (
					LOWER(TRIM(oi.item_name)) IN ('retail', 'penjualan retail', 'penjualan retail / minuman', 'retail / minuman', 'kasir retail')
					OR LOWER(TRIM(oi.item_name)) LIKE 'penjualan retail%'
				  )
				  AND EXISTS (
					SELECT 1 FROM order_items p
					WHERE p.order_id = oi.order_id AND p.item_type = 'product'
				  );
			`,
		},
		{
			name: "convert-orphan-pure-retail-placeholder-services",
			sql: `
				UPDATE order_items oi
				SET item_type = 'product',
				    qty = CASE WHEN oi.qty <= 0 THEN 1 ELSE oi.qty END,
				    unit = CASE WHEN COALESCE(oi.unit, '') = '' OR LOWER(oi.unit) = 'paket' THEN 'pcs' ELSE oi.unit END
				WHERE oi.item_type = 'service'
				  AND (
					LOWER(TRIM(oi.item_name)) IN ('retail', 'penjualan retail', 'penjualan retail / minuman', 'retail / minuman', 'kasir retail')
					OR LOWER(TRIM(oi.item_name)) LIKE 'penjualan retail%'
				  )
				  AND NOT EXISTS (
					SELECT 1 FROM order_items p
					WHERE p.order_id = oi.order_id AND p.item_type = 'product'
				  );
			`,
		},
		{
			name: "repair-zero-unit-price-from-subtotal",
			sql: `
				UPDATE order_items
				SET unit_price = subtotal / qty
				WHERE item_type = 'product' AND unit_price = 0 AND subtotal > 0 AND qty > 0;
			`,
		},
		{
			name: "repair-zero-subtotal-from-unit-price",
			sql: `
				UPDATE order_items
				SET subtotal = qty * unit_price
				WHERE item_type = 'product' AND subtotal = 0 AND unit_price > 0 AND qty > 0;
			`,
		},
		{
			name: "recover-single-zero-priced-product-from-order-gap",
			sql: `
				WITH order_gaps AS (
					SELECT
						o.id AS order_id,
						GREATEST(0, COALESCE(NULLIF(o.subtotal, 0), o.total_amount + COALESCE(o.discount_amount, 0))
							- COALESCE((SELECT SUM(oi2.subtotal) FROM order_items oi2 WHERE oi2.order_id = o.id AND oi2.subtotal > 0), 0)
						) AS gap,
						(SELECT COUNT(*) FROM order_items oi3 WHERE oi3.order_id = o.id AND oi3.item_type = 'product' AND oi3.unit_price = 0 AND oi3.subtotal = 0 AND oi3.qty > 0) AS zero_prod_count
					FROM orders o
					WHERE o.production_status != 'canceled'
				)
				UPDATE order_items oi
				SET subtotal = og.gap,
				    unit_price = og.gap / oi.qty
				FROM order_gaps og
				WHERE oi.order_id = og.order_id
				  AND oi.item_type = 'product'
				  AND oi.unit_price = 0
				  AND oi.subtotal = 0
				  AND oi.qty > 0
				  AND og.zero_prod_count = 1
				  AND og.gap > 0;
			`,
		},
		{
			name: "recover-zero-priced-products-from-catalog-by-id",
			sql: `
				UPDATE order_items oi
				SET unit_price = p.selling_price,
				    subtotal = oi.qty * p.selling_price,
				    unit_cost_price = CASE WHEN COALESCE(oi.unit_cost_price, 0) = 0 THEN COALESCE(p.cost_price, 0) ELSE oi.unit_cost_price END
				FROM products p
				WHERE oi.item_type = 'product'
				  AND oi.product_id = p.id
				  AND oi.unit_price = 0
				  AND oi.subtotal = 0
				  AND oi.qty > 0
				  AND p.selling_price > 0;
			`,
		},
		{
			name: "recover-zero-priced-products-from-catalog-by-name",
			sql: `
				UPDATE order_items oi
				SET unit_price = matched.selling_price,
				    subtotal = oi.qty * matched.selling_price,
				    unit_cost_price = CASE WHEN COALESCE(oi.unit_cost_price, 0) = 0 THEN COALESCE(matched.cost_price, 0) ELSE oi.unit_cost_price END
				FROM (
					SELECT DISTINCT ON (LOWER(TRIM(name))) LOWER(TRIM(name)) AS norm_name, selling_price, cost_price
					FROM products
					WHERE selling_price > 0
					ORDER BY LOWER(TRIM(name)), is_active DESC, updated_at DESC
				) matched
				WHERE oi.item_type = 'product'
				  AND oi.product_id IS NULL
				  AND oi.unit_price = 0
				  AND oi.subtotal = 0
				  AND oi.qty > 0
				  AND LOWER(TRIM(oi.item_name)) = matched.norm_name;
			`,
		},
		{
			name: "recover-deleted-product-prices-on-pure-retail-orders",
			sql: `
				WITH pure_retail_gaps AS (
					SELECT
						o.id AS order_id,
						GREATEST(0, COALESCE(NULLIF(o.subtotal, 0), o.total_amount + COALESCE(o.discount_amount, 0))
							- COALESCE((SELECT SUM(oi2.subtotal) FROM order_items oi2 WHERE oi2.order_id = o.id AND oi2.subtotal > 0), 0)
						) AS gap,
						COALESCE((SELECT SUM(oi3.qty) FROM order_items oi3 WHERE oi3.order_id = o.id AND oi3.item_type = 'product' AND oi3.unit_price = 0 AND oi3.subtotal = 0 AND oi3.qty > 0), 0) AS zero_qty_sum
					FROM orders o
					WHERE o.production_status != 'canceled'
					  AND NOT EXISTS (SELECT 1 FROM order_items s WHERE s.order_id = o.id AND s.item_type != 'product')
				)
				UPDATE order_items oi
				SET subtotal = ROUND((prg.gap * (oi.qty / prg.zero_qty_sum))::numeric, 2),
				    unit_price = ROUND((prg.gap / prg.zero_qty_sum)::numeric, 2)
				FROM pure_retail_gaps prg
				WHERE oi.order_id = prg.order_id
				  AND oi.item_type = 'product'
				  AND oi.unit_price = 0
				  AND oi.subtotal = 0
				  AND oi.qty > 0
				  AND prg.zero_qty_sum > 0
				  AND prg.gap > 0;
			`,
		},
		{
			name: "reconstruct-wiped-retail-items-from-stock-mutations",
			sql: `
				INSERT INTO order_items (id, order_id, item_type, product_id, item_name, qty, unit, unit_cost_price, unit_price, subtotal, notes, created_at)
				SELECT
					'itm_bf_mut_' || LEFT(md5(o.id || ':' || sm_agg.product_id), 24),
					o.id,
					'product',
					p.id,
					p.name,
					sm_agg.net_sold_qty,
					COALESCE(NULLIF(p.unit, ''), 'pcs'),
					COALESCE(p.cost_price, 0),
					COALESCE(p.selling_price, 0),
					sm_agg.net_sold_qty * COALESCE(p.selling_price, 0),
					'Backfill otomatis dari mutasi stok penjualan',
					o.created_at
				FROM orders o
				JOIN (
					SELECT
						reference_id,
						product_id,
						SUM(CASE WHEN LOWER(TRIM(mutation_type)) IN ('sale', 'out_sale') AND qty_change < 0 THEN -qty_change ELSE 0 END)
						- SUM(CASE WHEN LOWER(TRIM(mutation_type)) IN ('in', 'return', 'cancel_return') AND qty_change > 0 THEN qty_change ELSE 0 END) AS net_sold_qty
					FROM stock_mutations
					WHERE reference_id IS NOT NULL AND reference_id != '' AND product_id IS NOT NULL
					GROUP BY reference_id, product_id
				) sm_agg ON sm_agg.reference_id = o.invoice_no AND sm_agg.net_sold_qty > 0
				JOIN products p ON p.id = sm_agg.product_id
				WHERE o.production_status != 'canceled'
				  AND NOT EXISTS (
					SELECT 1 FROM order_items existing
					WHERE existing.order_id = o.id AND existing.item_type = 'product'
				  )
				ON CONFLICT (id) DO NOTHING;
			`,
		},
		{
			name: "backfill-historical-shop-soap-or-perfume-gap",
			sql: `
				INSERT INTO order_items (id, order_id, item_type, product_id, item_name, qty, unit, unit_cost_price, unit_price, subtotal, notes, created_at)
				SELECT
					'itm_bf_soap_' || LEFT(md5(o.id), 24),
					o.id,
					'product',
					NULL,
					CASE
						WHEN LOWER(COALESCE(o.soap_option, '')) = 'shop_soap' THEN 'Sabun Toko'
						ELSE 'Parfum Ekstra Toko'
					END,
					1,
					'pcs',
					0,
					gap_data.gap,
					gap_data.gap,
					'Backfill otomatis item sabun/parfum toko historis',
					o.created_at
				FROM orders o
				JOIN (
					SELECT
						o2.id AS order_id,
						COALESCE(NULLIF(o2.subtotal, 0), o2.total_amount + COALESCE(o2.discount_amount, 0))
						- COALESCE((SELECT SUM(oi2.subtotal) FROM order_items oi2 WHERE oi2.order_id = o2.id AND oi2.item_type = 'service'), 0) AS gap,
						COALESCE((SELECT SUM(oi2.subtotal) FROM order_items oi2 WHERE oi2.order_id = o2.id AND oi2.item_type = 'service'), 0) AS svc_sum
					FROM orders o2
					WHERE o2.production_status != 'canceled'
				) gap_data ON gap_data.order_id = o.id
				WHERE o.production_status != 'canceled'
				  AND COALESCE(o.is_express, FALSE) = FALSE
				  AND LOWER(COALESCE(o.drop_off_type, 'customer_drop')) IN ('customer_drop', '', 'none')
				  AND LOWER(COALESCE(o.order_type, '')) NOT LIKE '%drop%'
				  AND (LOWER(COALESCE(o.soap_option, '')) = 'shop_soap' OR LOWER(COALESCE(o.perfume_option, '')) = 'extra')
				  AND gap_data.svc_sum > 0
				  AND gap_data.gap >= 500
				  AND NOT EXISTS (
					SELECT 1 FROM order_items existing
					WHERE existing.order_id = o.id AND existing.item_type = 'product'
				  )
				ON CONFLICT (id) DO NOTHING;
			`,
		},
		{
			name: "backfill-itemless-pure-retail-orders",
			sql: `
				INSERT INTO order_items (id, order_id, item_type, product_id, item_name, qty, unit, unit_cost_price, unit_price, subtotal, notes, created_at)
				SELECT
					'itm_bf_ret_' || LEFT(md5(o.id), 24),
					o.id,
					'product',
					NULL,
					'Penjualan Retail',
					1,
					'pcs',
					0,
					COALESCE(NULLIF(o.subtotal, 0), o.total_amount),
					COALESCE(NULLIF(o.subtotal, 0), o.total_amount),
					'Backfill otomatis nota retail historis',
					o.created_at
				FROM orders o
				WHERE o.production_status != 'canceled'
				  AND o.order_type = 'retail_only'
				  AND COALESCE(NULLIF(o.subtotal, 0), o.total_amount) > 0
				  AND NOT EXISTS (SELECT 1 FROM order_items existing WHERE existing.order_id = o.id)
				ON CONFLICT (id) DO NOTHING;
			`,
		},
		{
			name: "normalize-legacy-pure-retail-order-headers",
			sql: `
				UPDATE orders o
				SET order_type = 'retail_only',
				    production_status = CASE WHEN o.production_status = 'received' THEN 'completed' ELSE o.production_status END,
				    completed_at = CASE WHEN o.production_status = 'received' AND o.completed_at IS NULL THEN o.created_at ELSE o.completed_at END
				WHERE COALESCE(o.weight_kg, 0) <= 0
				  AND EXISTS (SELECT 1 FROM order_items p WHERE p.order_id = o.id AND p.item_type = 'product')
				  AND NOT EXISTS (SELECT 1 FROM order_items s WHERE s.order_id = o.id AND s.item_type != 'product')
				  AND (o.order_type != 'retail_only' OR o.production_status = 'received');
			`,
		},
		{
			name: "normalize-stock-mutation-types",
			sql: `
				UPDATE stock_mutations SET mutation_type = 'out_sale' WHERE LOWER(TRIM(mutation_type)) = 'sale';
				UPDATE stock_mutations SET mutation_type = 'in' WHERE LOWER(TRIM(mutation_type)) IN ('purchase', 'restock', 'return', 'cancel_return');
				UPDATE stock_mutations SET mutation_type = 'out_wash' WHERE LOWER(TRIM(mutation_type)) = 'usage';
			`,
		},
		{
			name: "normalize-self-scan-qris-payment-method",
			sql: `
				UPDATE orders
				SET payment_method = 'Scan Qris Sendiri'
				WHERE payment_method IS NOT NULL
				  AND payment_method != 'Scan Qris Sendiri'
				  AND (
					(LOWER(TRIM(payment_method)) LIKE '%qris%' AND (LOWER(TRIM(payment_method)) LIKE '%sendiri%' OR LOWER(TRIM(payment_method)) LIKE '%self%'))
					OR LOWER(TRIM(payment_method)) IN ('scan_qris_sendiri', 'self_scan_qris')
				  );

				UPDATE order_payments
				SET payment_method = 'Scan Qris Sendiri'
				WHERE payment_method IS NOT NULL
				  AND payment_method != 'Scan Qris Sendiri'
				  AND (
					(LOWER(TRIM(payment_method)) LIKE '%qris%' AND (LOWER(TRIM(payment_method)) LIKE '%sendiri%' OR LOWER(TRIM(payment_method)) LIKE '%self%'))
					OR LOWER(TRIM(payment_method)) IN ('scan_qris_sendiri', 'self_scan_qris')
				  );
			`,
		},
	}

	for _, step := range steps {
		if _, err := pool.Exec(ctx, step.sql); err != nil {
			log.Printf("⚠️ Retail backfill step %q warning: %v", step.name, err)
		}
	}
}
