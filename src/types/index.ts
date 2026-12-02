// Type definitions for Washly Laundry Dashboard

// 100% Configurable Laundry Service Model
export interface LaundryService {
  id: string;
  code: string;
  name: string;
  category: string; // e.g. 'kiloan', 'satuan', 'sepatu', 'karpet', dll
  unit: string;     // e.g. 'kg', 'pcs', 'meter', 'pasang', 'mesin'
  base_price: number;
  est_duration_minutes: number; // Primary unit: durasi estimasi selesai dalam Menit
  est_duration_hours?: number;  // Optional legacy backward compatibility
  requires_ironing?: boolean;
  pricing_model?: 'per_unit' | 'per_mesin' | 'per_kg' | 'per_pcs';
  description?: string;
  is_active: boolean;
  sort_order?: number;
  deleted_at?: string | null;
}

// Dynamic ServiceType (string ID of the service, e.g. 'srv_cuci_komplit' or custom ID)
export type ServiceType = string;

export type DropOffType = 'customer_drop' | 'courier_pickup' | 'delivery_home' | 'store_drop' | 'drop_off';

export type SoapOption = 'shop_soap' | 'bring_own';

export type PerfumeOption = 'standard' | 'extra' | 'none';

export type PaymentMethod = 'cash' | 'qris' | 'Scan Qris Sendiri' | '' | string;

export type PaymentStatus = 'paid' | 'unpaid';

export type OrderStatus = 
  | 'received'     // Masuk / Antrean
  | 'washing'      // Sedang Dicuci
  | 'drying'       // Sedang Dikeringkan
  | 'ironing'      // Sedang Disetrika
  | 'ready'        // Siap Diambil
  | 'completed'    // Selesai / Sudah Diambil
  | 'canceled';    // Dibatalkan

export type ProductCategory = 'soap' | 'beverage' | 'snack' | 'food' | 'supplies' | 'other' | string;

// Configurable Product Category (Retail Goods & Inventory)
export interface ProductCategoryItem {
  id: string;
  name: string;
  icon: string;
  description?: string;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

// Configurable Laundry Service Category (Kiloan, Satuan, Sepatu, dll)
export interface ServiceCategoryItem {
  id: string;
  name: string;
  icon: string;
  description?: string;
  sort_order?: number;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

// Kategori Pengeluaran Operasional Harian
export type ExpenseCategory =
  | 'detergent_chemical'  // Beli Deterjen / Sabun / Kimia
  | 'gas'                 // Beli Gas (LPG) / Boiler
  | 'electricity'         // Token Listrik
  | 'water'               // Air PDAM / Galon
  | 'salary'              // Gaji Karyawan / Uang Makan
  | 'maintenance'         // Servis Mesin / Perawatan
  | 'packaging'           // Plastik & Kresek / Hanger
  | 'other'               // Lain-lain
  | string;

export interface DailyExpense {
  id: string;
  date: string;               // YYYY-MM-DD
  category: string;
  categoryName?: string;
  amount: number;             // Nominal rupiah
  notes?: string;             // Catatan pengeluaran (misal: "Beli sabun 5 liter")
  recordedBy?: string;        // Kasir atau Admin yang mencatat
  createdAt: string;
  updatedAt?: string;
}

export interface PricingConfig {
  // Service rates per mesin (Flat maks 10 kg)
  wash_wet_flat?: number;        // Cuci (Cuci Basah) per mesin (Rp 10.000)
  dry_only_flat?: number;        // Kering (Hanya Mengeringkan) per mesin (Rp 10.000)
  wash_dry_flat?: number;        // Cuci + Kering per mesin (Rp 20.000)

  // Service rates murni per kg (Gosok / Setrika)
  iron_regular_per_kg?: number;  // Gosok Reguler 2 Hari (Rp 5.000/kg)
  iron_express_per_kg?: number;  // Gosok Express 1 Hari (Rp 6.000/kg)

  // Service rates Drop Off
  drop_off_wash_fee?: number;        // Drop Off Cuci (Rp 3.000)
  drop_off_dry_fee?: number;         // Drop Off Kering (Rp 3.000)
  drop_off_wash_dry_fee?: number;    // Drop Off Cuci Kering (Rp 5.000)

  // Legacy rates per kg (untuk kompatibilitas)
  wash_iron_per_kg: number;   // Cuci + Kering + Setrika (Komplit)
  wash_dry_per_kg: number;    // Cuci + Kering (Lipat)
  wash_wet_per_kg: number;    // Cuci Basah
  iron_only_per_kg: number;   // Setrika / Gosok Saja
  
  // Per piece rates
  bedcover?: number;
  bedcover_small: number;
  bedcover_large: number;
  blanket: number;

  // Add-ons & options
  express_surcharge_per_kg: number;  // Biaya layanan kilat / express per kg
  shop_soap_fee_per_kg: number;      // Biaya sabun toko per kg (0 jika gratis)
  perfume_extra_fee_per_kg: number;  // Biaya parfum ekstra per kg
  pickup_delivery_fee: number;       // Biaya antar jemput flat
  min_weight_kg: number;             // Minimal timbangan kg (misal 2 atau 3 kg)
}

export interface StoreProfile {
  storeName: string;
  tagline: string;
  address: string;
  phone: string;            // Nomor WhatsApp toko
  ownerName: string;
  qrisImageUrl?: string;    // Foto QRIS jika ada
  bankAccountInfo?: string; // Info rekening (BCA, Mandiri, dll)
  receiptFooterMessage: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: ProductCategory;
  sku: string;
  costPrice: number;        // Harga modal / beli
  sellingPrice: number;     // Harga jual ke pelanggan
  stockQuantity: number;    // Sisa stok saat ini
  unit: string;             // 'botol', 'sachet', 'liter', 'pcs', 'pack'
  minStockAlert: number;    // Peringatan stok menipis
  notes?: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  itemId: string;
  itemName: string;
  type: 'in' | 'out_sale' | 'out_wash' | 'adjustment';
  quantity: number;
  remainingStock: number;
  costOrPrice: number;
  notes: string;
  createdAt: string;
  orderId?: string;
}

export interface OrderItemRetail {
  itemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface SelectedServiceItem {
  id: ServiceType;
  name: string;
  category?: string;
  code?: string;
  price: number;
  amount: number;
  quantity?: number;
  qtyText: string;
  pricingModel?: 'per_mesin' | 'per_kg' | 'per_pcs';
  unit?: string;
  weightKg?: number;
}

export interface LaundryOrder {
  id: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;

  // Tipe & Layanan Laundry
  orderType?: string;
  order_type?: string;
  serviceType: ServiceType;
  serviceName: string;
  selectedServices?: SelectedServiceItem[];
  weightKg: number;
  weight_kg?: number;
  ironWeightKg?: number;
  iron_weight_kg?: number;
  unitPrice: number;         // Harga per kg saat transaksi
  baseAmount: number;        // weightKg * unitPrice

  // Opsi & Addons
  isExpress: boolean;
  expressFee: number;
  dropOffType: DropOffType;
  dropOffFee: number;
  soapOption: SoapOption;
  soapFee: number;
  perfumeOption: PerfumeOption;
  perfumeFee: number;
  ironOption: boolean;       // Gosok atau tidak
  
  // Barang Retail Tambahan (cth beli minuman/sabun saat laundry)
  retailItems: OrderItemRetail[];
  retailTotal: number;

  // Total Finansial
  subtotal: number;
  discount: number;
  totalAmount: number;

  // Pembayaran
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  change: number;

  // Status & Tracking
  status: OrderStatus;
  notes?: string;
  rackLocation?: string;
  waNotificationSent?: boolean;
  waNotificationSentAt?: string;

  // Waktu
  createdAt: string;
  estimatedCompletionAt: string;
  completedAt?: string;
}

export interface RetailSale {
  id: string;
  invoiceNo: string;
  customerName?: string;
  items: OrderItemRetail[];
  totalAmount: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  change: number;
  createdAt: string;
}

export interface DashboardSummary {
  todayExpense: number;
  monthExpense: number;
  todayNetProfit: number;
  monthNetProfit: number;
  todayRevenue: number;
  monthRevenue: number;
  todayKg: number;
  monthKg: number;
  activeOrdersCount: number;
  readyOrdersCount: number;
  unpaidOrdersCount: number;
  unpaidTotalAmount: number;
  lowStockItemsCount: number;
  cashRevenue: number;
  qrisRevenue: number;
  selfScanQrisRevenue?: number;
  todayUnpaidRevenue?: number;
  todayDropOffOrdersCount?: number;
  todayDropOffRevenue?: number;
  monthDropOffOrdersCount?: number;
  monthDropOffRevenue?: number;
  activeDropOffOrdersCount?: number;
  activeDropOffRevenue?: number;
  todayRetailRevenue?: number;
  todayRetailQty?: number;
  monthRetailRevenue?: number;
  monthRetailQty?: number;
  totalRetailRevenue?: number;
  totalRetailQty?: number;
  todayRetailExpense?: number;
  totalRetailExpense?: number;
}

export interface CustomerSummary {
  name: string;
  phone: string;
  address?: string;
  orderCount: number;
  totalKg: number;
  totalSpent: number;
  lastOrderDate: string;
  hasActiveOrder: boolean;
  orders: LaundryOrder[];
}

export type UserRole = 'owner' | 'cashier';

export interface UserSession {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  token: string;
}

export interface WhatsAppStatus {
  connected: boolean;
  status: 'WORKING' | 'SCAN_QR_CODE' | 'STARTING' | 'STOPPED' | 'FAILED' | 'OFFLINE';
  phone?: string;
  sessionName?: string;
  error?: string;
  timestamp?: string;
}

export interface NotificationTemplate {
  id: string;
  status: OrderStatus;
  title: string;
  template: string;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type SettingsSubTab = 'pricing' | 'profile' | 'printer' | 'whatsapp' | 'backup' | 'account';

// Pencatatan Penarikan / Pencairan Komisi Drop-Off Karyawan
export interface DropOffWithdrawal {
  id: string;
  amount: number;               // Nominal yang diambil oleh karyawan (hasil bagi 2 / 50%)
  recipientName: string;
  date: string;                 // YYYY-MM-DD
  createdAt: string;            // ISO Datetime
  notes?: string;
  expenseId?: string;           // Referensi ke DailyExpense yang dicatat otomatis
  startDate?: string;           // YYYY-MM-DD (awal periode yang dicakup)
  endDate?: string;             // YYYY-MM-DD (akhir periode yang dicakup)
  periodText?: string;          // Teks periode (misal: "28 Nov 2026 s.d. 30 Nov 2026")
  totalPeriodDropOff?: number;  // Total omset drop-off periode tersebut (100%)
  orderCount?: number;          // Jumlah pesanan drop-off yang dicakup
  orderIds?: string[];          // Daftar ID pesanan yang dicairkan
}





