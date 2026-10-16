// Supabase Cloud Sync Integration (Optional 100% Free Tier)
// Supabase provides 500MB PostgreSQL, Realtime, & Auth forever on the Free Tier

import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL_KEY = 'washly_supabase_url';
const SUPABASE_KEY_KEY = 'washly_supabase_anon_key';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export const getSupabaseConfig = (): SupabaseConfig => {
  return {
    url: localStorage.getItem(SUPABASE_URL_KEY) || import.meta.env.VITE_SUPABASE_URL || '',
    anonKey: localStorage.getItem(SUPABASE_KEY_KEY) || import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  };
};

export const saveSupabaseConfig = (config: SupabaseConfig): void => {
  localStorage.setItem(SUPABASE_URL_KEY, config.url.trim());
  localStorage.setItem(SUPABASE_KEY_KEY, config.anonKey.trim());
};

export const getSupabaseClient = (): SupabaseClient | null => {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  try {
    return createClient(url, anonKey);
  } catch (e) {
    console.error('Supabase init error:', e);
    return null;
  }
};

export const SUPABASE_SQL_SCHEMA = `-- ==========================================
-- WASHLY LAUNDRY DATABASE SCHEMA (SUPABASE)
-- Free tier PostgreSQL database
-- ==========================================

-- 1. Table: Store Profile
CREATE TABLE IF NOT EXISTS store_profile (
  id TEXT PRIMARY KEY DEFAULT 'default',
  store_name TEXT NOT NULL,
  tagline TEXT,
  address TEXT,
  phone TEXT,
  owner_name TEXT,
  qris_image_url TEXT,
  bank_account_info TEXT,
  receipt_footer_message TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Table: Pricing Config
CREATE TABLE IF NOT EXISTS pricing_config (
  id TEXT PRIMARY KEY DEFAULT 'default',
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

-- 3. Table: Inventory Items
CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  sku TEXT,
  cost_price NUMERIC NOT NULL DEFAULT 0,
  selling_price NUMERIC NOT NULL DEFAULT 0,
  stock_quantity NUMERIC NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'pcs',
  min_stock_alert NUMERIC NOT NULL DEFAULT 5,
  auto_deduct_on_wash_kg NUMERIC DEFAULT 0,
  notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Table: Laundry Orders
CREATE TABLE IF NOT EXISTS laundry_orders (
  id TEXT PRIMARY KEY,
  invoice_no TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_address TEXT,
  service_type TEXT NOT NULL,
  service_name TEXT NOT NULL,
  weight_kg NUMERIC NOT NULL,
  unit_price NUMERIC NOT NULL,
  base_amount NUMERIC NOT NULL,
  is_express BOOLEAN DEFAULT FALSE,
  express_fee NUMERIC DEFAULT 0,
  drop_off_type TEXT DEFAULT 'customer_drop',
  drop_off_fee NUMERIC DEFAULT 0,
  soap_option TEXT DEFAULT 'shop_soap',
  soap_fee NUMERIC DEFAULT 0,
  perfume_option TEXT DEFAULT 'standard',
  perfume_fee NUMERIC DEFAULT 0,
  iron_option BOOLEAN DEFAULT TRUE,
  retail_items JSONB DEFAULT '[]'::jsonb,
  retail_total NUMERIC DEFAULT 0,
  subtotal NUMERIC NOT NULL,
  discount NUMERIC DEFAULT 0,
  total_amount NUMERIC NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  amount_paid NUMERIC DEFAULT 0,
  change NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'received',
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  estimated_completion_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- 5. Enable Realtime for live multi-cashier updates
ALTER PUBLICATION supabase_realtime ADD TABLE laundry_orders;
ALTER PUBLICATION supabase_realtime ADD TABLE inventory_items;
`;
