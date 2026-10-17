// Type definitions for Washly Laundry Dashboard

export type ServiceType = 'wash_iron' | 'wash_dry' | 'wash_wet' | 'iron_only' | 'bedcover_small' | 'bedcover_large' | 'blanket' | 'custom';

export type DropOffType = 'customer_drop' | 'courier_pickup' | 'delivery_home';

export type SoapOption = 'shop_soap' | 'bring_own';

export type PerfumeOption = 'standard' | 'extra' | 'none';

export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type PaymentStatus = 'paid' | 'unpaid';

export type OrderStatus = 
  | 'received'     // Masuk / Antrean
  | 'washing'      // Sedang Dicuci
  | 'drying'       // Sedang Dikeringkan
  | 'ironing'      // Sedang Disetrika
  | 'ready'        // Siap Diambil
  | 'completed'    // Selesai / Sudah Diambil
  | 'canceled';    // Dibatalkan

export type ProductCategory = 'soap' | 'beverage' | 'snack' | 'supplies' | 'other';

export interface PricingConfig {
  // Service rates per kg
  wash_iron_per_kg: number;   // Cuci + Kering + Setrika (Komplit)
  wash_dry_per_kg: number;    // Cuci + Kering (Lipat)
  wash_wet_per_kg: number;    // Cuci Basah
  iron_only_per_kg: number;   // Setrika / Gosok Saja
  
  // Per piece rates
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
  autoDeductOnWashKg?: number; // Jika sabun, berapa unit terpotong per kg cucian (misal 0.05 liter per kg)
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

export interface LaundryOrder {
  id: string;
  invoiceNo: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;

  // Layanan Laundry
  serviceType: ServiceType;
  serviceName: string;
  weightKg: number;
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


