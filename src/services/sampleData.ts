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

export const defaultServices: LaundryService[] = [];

export const defaultServiceCategories: ServiceCategoryItem[] = [];

export const defaultProductCategories: ProductCategoryItem[] = [];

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

export const defaultInventory: InventoryItem[] = [];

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
