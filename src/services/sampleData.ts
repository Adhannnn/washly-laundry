// Sample initial data for Washly Laundry

import {
  PricingConfig,
  StoreProfile,
  InventoryItem,
  LaundryOrder,
  StockMovement,
  LaundryService,
  NotificationTemplate,
  DailyExpense,
  ProductCategoryItem,
  ServiceCategoryItem,
} from '../types';
import { toLocalDateString } from '../utils/formatters';

export const defaultServices: LaundryService[] = [
  {
    id: 'srv_cuci_setrika',
    code: 'KILO_WASH_IRON',
    name: 'Cuci Komplit (Cuci + Setrika)',
    category: 'kiloan',
    unit: 'kg',
    base_price: 7000,
    est_duration_minutes: 2880,
    est_duration_hours: 48,
    requires_ironing: true,
    pricing_model: 'per_kg',
    description: 'Pakaian dicuci bersih, dikeringkan, dan disetrika rapi wangi',
    is_active: true,
    sort_order: 1,
    badge: 'Paling Laris',
  },
  {
    id: 'srv_cuci_kering',
    code: 'KILO_WASH_DRY',
    name: 'Cuci Kering Lipat',
    category: 'kiloan',
    unit: 'kg',
    base_price: 5000,
    est_duration_minutes: 2880,
    est_duration_hours: 48,
    requires_ironing: false,
    pricing_model: 'per_kg',
    description: 'Dicuci bersih dan dikeringkan 100%, siap lipat rapi',
    is_active: true,
    sort_order: 2,
  },
  {
    id: 'srv_cuci_basah',
    code: 'KILO_WASH_WET',
    name: 'Cuci Basah',
    category: 'kiloan',
    unit: 'kg',
    base_price: 4000,
    est_duration_minutes: 1440,
    est_duration_hours: 24,
    requires_ironing: false,
    pricing_model: 'per_kg',
    description: 'Dicuci mesin bersih & diperas, dijemur mandiri',
    is_active: true,
    sort_order: 3,
  },
  {
    id: 'srv_setrika_aja',
    code: 'KILO_IRON_ONLY',
    name: 'Setrika Saja (Gosok)',
    category: 'kiloan',
    unit: 'kg',
    base_price: 4000,
    est_duration_minutes: 1440,
    est_duration_hours: 24,
    requires_ironing: true,
    pricing_model: 'per_kg',
    description: 'Pakaian bersih dari rumah disetrika rapi & wangi parfum',
    is_active: true,
    sort_order: 4,
  },
  {
    id: 'srv_bedcover_sm',
    code: 'SATUAN_BC_SM',
    name: 'Bedcover Kecil / Single',
    category: 'satuan',
    unit: 'pcs',
    base_price: 15000,
    est_duration_minutes: 2880,
    est_duration_hours: 48,
    requires_ironing: false,
    pricing_model: 'per_pcs',
    description: 'Pencucian bedcover ukuran single/anak bersih & wangi',
    is_active: true,
    sort_order: 5,
  },
  {
    id: 'srv_bedcover_lg',
    code: 'SATUAN_BC_LG',
    name: 'Bedcover Besar / King',
    category: 'satuan',
    unit: 'pcs',
    base_price: 25000,
    est_duration_minutes: 2880,
    est_duration_hours: 48,
    requires_ironing: false,
    pricing_model: 'per_pcs',
    description: 'Pencucian bedcover ukuran double/king besar bersih higienis',
    is_active: true,
    sort_order: 6,
  },
  {
    id: 'srv_selimut',
    code: 'SATUAN_BLANKET',
    name: 'Selimut Tebal',
    category: 'satuan',
    unit: 'pcs',
    base_price: 12000,
    est_duration_minutes: 2880,
    est_duration_hours: 48,
    requires_ironing: false,
    pricing_model: 'per_pcs',
    description: 'Pencucian selimut tebal/fleece lembut & wangi',
    is_active: true,
    sort_order: 7,
  },
  {
    id: 'srv_sepatu',
    code: 'SATUAN_SHOES',
    name: 'Cuci Sepatu Deep Clean',
    category: 'sepatu',
    unit: 'pasang',
    base_price: 30000,
    est_duration_minutes: 4320,
    est_duration_hours: 72,
    requires_ironing: false,
    pricing_model: 'per_pcs',
    description: 'Treatment deep cleaning sepatu segala jenis bahan',
    is_active: true,
    sort_order: 8,
  },
  {
    id: 'srv_karpet',
    code: 'SATUAN_CARPET',
    name: 'Cuci Karpet',
    category: 'karpet',
    unit: 'meter',
    base_price: 15000,
    est_duration_minutes: 4320,
    est_duration_hours: 72,
    requires_ironing: false,
    pricing_model: 'per_unit',
    description: 'Pembersihan karpet rumah / masjid per meter persegi',
    is_active: true,
    sort_order: 9,
  },
];

export const defaultServiceCategories: ServiceCategoryItem[] = [
  { id: 'kiloan', name: 'Kiloan', icon: '🧺', description: 'Layanan cuci pakaian harian kiloan', sort_order: 1, is_active: true },
  { id: 'satuan', name: 'Satuan', icon: '🛏️', description: 'Pakaian pesta, jas, selimut, per potong', sort_order: 2, is_active: true },
  { id: 'bedcover', name: 'Bedcover & Selimut', icon: '🛏️', description: 'Perawatan cuci khusus bedcover dan selimut tebal', sort_order: 3, is_active: true },
  { id: 'sepatu', name: 'Sepatu & Sandal', icon: '👟', description: 'Treatment deep clean sepatu segala bahan', sort_order: 4, is_active: true },
  { id: 'karpet', name: 'Karpet & Permadani', icon: '🏠', description: 'Pembersihan karpet rumah / masjid per m²', sort_order: 5, is_active: true },
  { id: 'helm', name: 'Helm', icon: '🪖', description: 'Cuci helm full face & half face anti bakteri', sort_order: 6, is_active: true },
  { id: 'gorden', name: 'Gorden', icon: '🪟', description: 'Cuci gorden & vitrase rumah atau kantor', sort_order: 7, is_active: true },
  { id: 'other', name: 'Lainnya', icon: '✨', description: 'Layanan khusus lainnya', sort_order: 8, is_active: true },
];

export const defaultProductCategories: ProductCategoryItem[] = [
  { id: 'soap', name: 'Sabun & Deterjen', icon: '🫧', description: 'Deterjen sachet/botol, pewangi, pelicin pakaian', sort_order: 1, is_active: true },
  { id: 'beverage', name: 'Minuman Dingin', icon: '🥤', description: 'Kopi, teh kemasan, air mineral dingin', sort_order: 2, is_active: true },
  { id: 'snack', name: 'Makanan / Snack', icon: '🍪', description: 'Camilan ringan, roti, biskuit', sort_order: 3, is_active: true },
  { id: 'supplies', name: 'Plastik & Perlengkapan', icon: '📦', description: 'Kantong plastik, kresek laundry, hanger', sort_order: 4, is_active: true },
  { id: 'other', name: 'Lain-lain', icon: '🏷️', description: 'Barang retail lainnya', sort_order: 5, is_active: true },
];

export const defaultStoreProfile: StoreProfile = {
  storeName: 'Washly Laundry & Care',
  tagline: 'Bersih, Wangi, Rapi, & Tepat Waktu',
  address: 'Jl. Melati Raya No. 18, Jakarta Selatan',
  phone: '081298765432',
  ownerName: 'Adhan',
  qrisImageUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=WASHLY_LAUNDRY_QRIS_STATIC_PAYMENT',
  bankAccountInfo: 'BCA: 8820-1928-33 a.n Washly Laundry',
  receiptFooterMessage: 'Barang yang tidak diambil lebih dari 30 hari di luar tanggung jawab laundry.',
};

export const defaultPricingConfig: PricingConfig = {
  wash_wet_flat: 10000,         // Cuci (Cuci Basah) 10.000 / 10 kg
  dry_only_flat: 10000,         // Kering (Hanya Mengeringkan) 10.000 / 10 kg
  wash_dry_flat: 20000,         // Cuci + Kering 20.000 / 10 kg
  iron_regular_per_kg: 5000,    // Gosok Reguler (2 Hari) 5.000/kg
  iron_express_per_kg: 6000,    // Gosok Express (1 Hari) 6.000/kg
  drop_off_wash_fee: 3000,      // Drop Off Cuci (Rp 3.000)
  drop_off_dry_fee: 3000,       // Drop Off Kering (Rp 3.000)
  drop_off_wash_dry_fee: 5000,  // Drop Off Cuci Kering (Rp 5.000)

  wash_iron_per_kg: 20000,   // Cuci + Kering + Setrika
  wash_dry_per_kg: 20000,    // Cuci + Kering (Lipat)
  wash_wet_per_kg: 10000,    // Cuci Basah
  iron_only_per_kg: 5000,    // Setrika / Gosok Saja
  
  bedcover_small: 15000,     // Bedcover single
  bedcover_large: 25000,     // Bedcover king/queen
  blanket: 12000,            // Selimut tebal

  express_surcharge_per_kg: 3000, // Biaya tambahan kilat
  shop_soap_fee_per_kg: 0,        // Sabun toko default gratis/sudah include
  perfume_extra_fee_per_kg: 1000, // Biaya parfum ekstra
  pickup_delivery_fee: 5000,      // Antar / Jemput
  min_weight_kg: 1,               // Minimal hitungan kg
};

export const defaultInventory: InventoryItem[] = [
  {
    id: 'inv-1',
    name: 'Deterjen Cair Matic Premium',
    category: 'soap',
    sku: 'SOAP-001',
    costPrice: 18000,
    sellingPrice: 25000,
    stockQuantity: 18,
    unit: 'liter',
    minStockAlert: 5,
    autoDeductOnWashKg: 0.05,
    notes: 'Deterjen mesin cuci front load aroma floral',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-2',
    name: 'Pewangi & Softener Lavender',
    category: 'soap',
    sku: 'SOAP-002',
    costPrice: 15000,
    sellingPrice: 22000,
    stockQuantity: 12,
    unit: 'liter',
    minStockAlert: 4,
    notes: 'Aroma lavender tahan hingga 7 hari',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-3',
    name: 'Sabun Sachet Attack Plus',
    category: 'soap',
    sku: 'SOAP-003',
    costPrice: 1000,
    sellingPrice: 2000,
    stockQuantity: 45,
    unit: 'sachet',
    minStockAlert: 10,
    notes: 'Untuk dijual satuan ke pelanggan',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-4',
    name: 'Le Minerale 600ml Dingin',
    category: 'beverage',
    sku: 'BEV-001',
    costPrice: 2500,
    sellingPrice: 4000,
    stockQuantity: 24,
    unit: 'botol',
    minStockAlert: 6,
    notes: 'Di kulkas showcase kasir',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-5',
    name: 'Teh Pucuk Harum 350ml',
    category: 'beverage',
    sku: 'BEV-002',
    costPrice: 2800,
    sellingPrice: 4000,
    stockQuantity: 3,
    unit: 'botol',
    minStockAlert: 6,
    notes: 'Stok menipis, segera restock',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-6',
    name: 'Kopi Good Day Freeze Botol',
    category: 'beverage',
    sku: 'BEV-003',
    costPrice: 4500,
    sellingPrice: 7000,
    stockQuantity: 8,
    unit: 'botol',
    minStockAlert: 4,
    notes: 'Kopi dingin kasir',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-7',
    name: 'Chitato Sapi Panggang 68g',
    category: 'snack',
    sku: 'SNC-001',
    costPrice: 8500,
    sellingPrice: 11000,
    stockQuantity: 10,
    unit: 'pcs',
    minStockAlert: 3,
    notes: 'Snack etalase',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv-8',
    name: 'Plastik Jinjing Laundry 5kg',
    category: 'supplies',
    sku: 'SUP-001',
    costPrice: 20000,
    sellingPrice: 0,
    stockQuantity: 8,
    unit: 'pack',
    minStockAlert: 2,
    notes: '1 pack isi 50 lembar plastik laundry bening tebal',
    updatedAt: new Date().toISOString(),
  },
];

export const defaultStockMovements: StockMovement[] = [];

export const defaultOrders: LaundryOrder[] = [];

export const defaultNotificationTemplates: NotificationTemplate[] = [
  {
    id: 'tmpl_received',
    status: 'received',
    title: 'Pesanan Masuk / Diterima',
    template: `🧺 *{store_name}* - Pesanan Diterima

Halo Kak *{customer_name}*,
Pesanan laundry Anda dengan No. Nota *#{invoice_no}* telah kami terima dan masuk antrean proses.

📋 *Layanan:* {service_name}
📦 *Rincian:* {items}
💰 *Total:* Rp {total_amount} ({payment_status})

📍 *Lacak Status Cucian:*
{tracking_url}

Terima kasih telah mempercayakan pakaian Anda di {store_name}! 🙏`,
    is_active: true,
    sort_order: 1,
  },
  {
    id: 'tmpl_washing',
    status: 'washing',
    title: 'Proses Pencucian (Washing)',
    template: `🧼 *{store_name}* - Pakaian Sedang Dicuci

Halo Kak *{customer_name}*,
Pakaian Anda untuk No. Nota *#{invoice_no}* sedang dalam proses pencucian bersih dan higienis.

📋 *Layanan:* {service_name}
📍 *Lacak Status:*
{tracking_url}`,
    is_active: true,
    sort_order: 2,
  },
  {
    id: 'tmpl_drying',
    status: 'drying',
    title: 'Proses Pengeringan (Drying)',
    template: `💨 *{store_name}* - Pakaian Sedang Dikeringkan

Halo Kak *{customer_name}*,
Pakaian Anda (Nota *#{invoice_no}*) sedang dalam proses pengeringan mesin agar kering tuntas & higienis.

📋 *Layanan:* {service_name}
📍 *Lacak Status:*
{tracking_url}`,
    is_active: true,
    sort_order: 3,
  },
  {
    id: 'tmpl_ironing',
    status: 'ironing',
    title: 'Proses Setrika / Gosok',
    template: `✨ *{store_name}* - Pakaian Sedang Disetrika

Halo Kak *{customer_name}*,
Pakaian Anda (Nota *#{invoice_no}*) sedang disetrika rapi dan disemprot parfum wangi tahan lama.

📋 *Layanan:* {service_name}
📍 *Lacak Status:*
{tracking_url}`,
    is_active: true,
    sort_order: 4,
  },
  {
    id: 'tmpl_ready',
    status: 'ready',
    title: 'Cucian Siap Diambil (Ready)',
    template: `🧺 *{store_name}* - Cucian Selesai & Siap Diambil! ✨

Halo Kak *{customer_name}*,
Kabar gembira! Pesanan laundry Anda dengan No. Nota *#{invoice_no}* sudah selesai diproses, rapi, dan siap diambil.

📋 *Layanan:* {service_name}
📦 *Rincian Cucian:* {items}
💰 *Total Tagihan:* Rp {total_amount}
💳 *Status Pembayaran:* {payment_status}{rack_location}

📍 *Lokasi Pengambilan:*
{store_address}
WhatsApp Toko: {store_phone}

Silakan tunjukkan nomor nota #{invoice_no} kepada kasir saat pengambilan. Terima kasih! 🙏`,
    is_active: true,
    sort_order: 5,
  },
  {
    id: 'tmpl_completed',
    status: 'completed',
    title: 'Pesanan Selesai / Diambil',
    template: `🎉 *{store_name}* - Pesanan Telah Diambil

Halo Kak *{customer_name}*,
Terima kasih telah mengambil cucian Anda dengan No. Nota *#{invoice_no}*.
Semoga puas dengan hasil cucian dan pelayanan kami. Sampai jumpa di cucian berikutnya! ✨🙏`,
    is_active: true,
    sort_order: 6,
  },
  {
    id: 'tmpl_canceled',
    status: 'canceled',
    title: 'Pesanan Dibatalkan',
    template: `⚠️ *{store_name}* - Pesanan Dibatalkan

Halo Kak *{customer_name}*,
Pesanan laundry Anda dengan No. Nota *#{invoice_no}* telah dibatalkan.
Jika ada pertanyaan lebih lanjut, silakan hubungi kami di {store_phone}. Terima kasih.`,
    is_active: false,
    sort_order: 7,
  },
];
// Format helper for sample dates (today and yesterday)
const todayIso = toLocalDateString();
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayIso = toLocalDateString(yesterday);

export const defaultExpenses: DailyExpense[] = [
  {
    id: 'exp-1',
    date: todayIso,
    category: 'detergent_chemical',
    amount: 50000,
    notes: 'Beli sabun cuci cair matic 5 liter',
    recordedBy: 'Kasir Outlet',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'exp-gas',
    date: todayIso,
    category: 'gas',
    amount: 22000,
    notes: 'Beli tabung gas LPG 3kg untuk mesin pengering',
    recordedBy: 'Kasir Outlet',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'exp-2',
    date: todayIso,
    category: 'electricity',
    amount: 100000,
    notes: 'Beli token listrik PLN outlet',
    recordedBy: 'Admin Owner',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'exp-3',
    date: yesterdayIso,
    category: 'water',
    amount: 35000,
    notes: 'Isi ulang air galon untuk setrika uap',
    recordedBy: 'Kasir Outlet',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'exp-4',
    date: yesterdayIso,
    category: 'packaging',
    amount: 40000,
    notes: 'Beli plastik packing laundry 5kg (2 pack)',
    recordedBy: 'Kasir Outlet',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
];
