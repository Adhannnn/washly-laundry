import {
  DailyExpense,
  LaundryOrder,
  OrderItemRetail,
  ProductCategoryItem,
  StockMovement,
} from '../types';
import { toLocalDateString } from './formatters';
import { isPerfumeItem, isSoapItem } from './orderWorkflow';

const toSafeNumber = (val: unknown, fallback = 0): number => {
  if (val === null || val === undefined || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(num) ? num : fallback;
};

/**
 * Mendeteksi nama placeholder layanan lama yang dipakai untuk transaksi retail murni.
 */
export const isPureRetailServiceName = (name?: string | null): boolean => {
  if (!name || typeof name !== 'string') return false;
  const clean = name.toLowerCase().trim();
  if (!clean) return false;
  return (
    clean === 'retail' ||
    clean === 'penjualan retail' ||
    clean === 'penjualan retail / minuman' ||
    clean === 'retail / minuman' ||
    clean === 'kasir retail' ||
    clean.startsWith('penjualan retail')
  );
};

/**
 * Menormalkan daftar item retail (produk) pada suatu nota agar harga satuan, qty,
 * dan subtotal selalu presisi tanpa pernah tertukar dengan item jasa laundry.
 */
export const normalizeOrderRetailItems = (order: Partial<LaundryOrder> | any): OrderItemRetail[] => {
  if (!order) return [];

  const rawRetail =
    Array.isArray(order.retailItems) && order.retailItems.length > 0
      ? order.retailItems
      : Array.isArray(order.retail_items) && order.retail_items.length > 0
        ? order.retail_items
        : Array.isArray(order.items)
          ? order.items.filter((it: any) => it && (it.item_type === 'product' || it.itemType === 'product'))
          : [];

  return rawRetail
    .map((it: any): OrderItemRetail => {
      const quantity = Math.max(0, toSafeNumber(it?.quantity ?? it?.qty, 0));
      const rawUnitPrice = Math.max(
        0,
        toSafeNumber(
          it?.unitPrice ?? it?.unit_price ?? it?.selling_price ?? it?.sellingPrice ?? it?.price,
          0
        )
      );
      const rawTotalPrice = toSafeNumber(it?.totalPrice ?? it?.total_price ?? it?.subtotal, NaN);

      let unitPrice = rawUnitPrice;
      let totalPrice = Number.isFinite(rawTotalPrice) && rawTotalPrice >= 0 ? rawTotalPrice : 0;

      if (quantity > 0) {
        if (unitPrice > 0 && totalPrice <= 0) {
          totalPrice = Math.round(quantity * unitPrice);
        } else if (unitPrice <= 0 && totalPrice > 0) {
          unitPrice = totalPrice / quantity;
        }
      }

      return {
        itemId: String(it?.itemId ?? it?.product_id ?? it?.id ?? '').trim(),
        name: String(it?.name ?? it?.item_name ?? '').trim(),
        quantity,
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
        totalPrice: Number.isFinite(totalPrice) ? totalPrice : 0,
      };
    })
    .filter((it: OrderItemRetail) => it.name !== '' && it.quantity > 0 && Number.isFinite(it.totalPrice));
};

/**
 * Mendeteksi apakah nota merupakan transaksi retail murni (tanpa jasa cucian/laundry).
 */
export const isPureRetailOrder = (order: Partial<LaundryOrder> | any): boolean => {
  if (!order) return false;
  const orderType = String(order.orderType ?? order.order_type ?? '').toLowerCase().trim();
  if (orderType === 'retail_only') return true;

  const weightKg = toSafeNumber(order.weightKg ?? order.weight_kg, 0);
  if (weightKg > 0) return false;

  const rawServices =
    Array.isArray(order.selectedServices) && order.selectedServices.length > 0
      ? order.selectedServices
      : Array.isArray(order.items)
        ? order.items.filter((it: any) => it && (it.item_type === 'service' || it.itemType === 'service'))
        : [];

  const hasRealLaundryService = rawServices.some((s: any) => {
    const sName = String(s?.name ?? s?.item_name ?? '').trim();
    return sName !== '' && !isPureRetailServiceName(sName);
  });
  if (hasRealLaundryService) return false;

  const serviceName = String(order.serviceName ?? order.service_name ?? '').trim();
  const serviceType = String(order.serviceType ?? order.service_type ?? '').toLowerCase().trim();
  const retailItems = normalizeOrderRetailItems(order);

  if (isPureRetailServiceName(serviceName)) return true;
  if (retailItems.length > 0 && (rawServices.length === 0 || serviceType === 'custom' || serviceName === '')) {
    return true;
  }

  return false;
};

export interface OrderRetailSummary {
  items: OrderItemRetail[];
  revenue: number;
  itemCount: number;
  isPureRetail: boolean;
}

/**
 * Menghitung nominal penjualan retail & jumlah unit terjual dari satu nota secara konsisten.
 * - Transaksi dibatalkan (canceled) selalu bernilai 0.
 * - Jika nota memiliki rincian retailItems, nominal selalu mengikuti jumlah subtotal item retail
 *   agar 100% sinkron dengan riwayat item, laporan kategori, dan query SQL backend.
 */
export const getOrderRetailSummary = (order: Partial<LaundryOrder> | any): OrderRetailSummary => {
  if (!order || order.status === 'canceled' || order.production_status === 'canceled') {
    return { items: [], revenue: 0, itemCount: 0, isPureRetail: false };
  }

  const pureRetail = isPureRetailOrder(order);
  const items = normalizeOrderRetailItems(order);

  if (items.length > 0) {
    const revenue = items.reduce((sum, it) => sum + it.totalPrice, 0);
    const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);
    return { items, revenue, itemCount, isPureRetail: pureRetail };
  }

  // Fallback hanya untuk nota lama tanpa detail baris retailItems
  const explicitRetailTotal = Math.max(0, toSafeNumber(order.retailTotal ?? order.retail_total, 0));
  if (explicitRetailTotal > 0) {
    return { items: [], revenue: explicitRetailTotal, itemCount: 1, isPureRetail: pureRetail };
  }

  if (pureRetail) {
    const totalAmt = Math.max(0, toSafeNumber(order.totalAmount ?? order.total_amount, 0));
    if (totalAmt > 0) {
      return { items: [], revenue: totalAmt, itemCount: 1, isPureRetail: true };
    }
  }

  return { items: [], revenue: 0, itemCount: 0, isPureRetail: pureRetail };
};

/**
 * Mendeteksi apakah catatan pengeluaran kas termasuk Belanja / Restock Stok Retail.
 */
export const isRetailStockExpense = (expense?: Partial<DailyExpense> | null): boolean => {
  if (!expense) return false;
  const cat = String(expense.category || '').toLowerCase().trim();
  const catName = String(expense.categoryName || '').toLowerCase().trim();
  const notes = String(expense.notes || '').toLowerCase().trim();
  return (
    cat === 'retail_stock' ||
    cat.includes('retail') ||
    catName.includes('retail') ||
    notes.includes('retail')
  );
};

export interface RetailFinancialMetrics {
  todayDateStr: string;
  monthStr: string;
  todayRetailRevenue: number;
  todayRetailItemsCount: number;
  monthRetailRevenue: number;
  monthRetailItemsCount: number;
  totalRetailRevenue: number;
  totalRetailItemsCount: number;
  todayRetailExpense: number;
  monthRetailExpense: number;
  totalRetailExpense: number;
  todayRetailNetProfit: number;
  monthRetailNetProfit: number;
  totalRetailNetProfit: number;
  retailExpensesCount: number;
}

/**
 * Sumber kebenaran tunggal untuk seluruh metrik finansial Retail (Hari Ini WIB, Bulan Ini WIB,
 * Total Akumulasi, Belanja Stok Retail, dan Laba Bersih Retail).
 */
export const calculateRetailMetrics = (
  orders: LaundryOrder[],
  expenses: DailyExpense[] = [],
  referenceDate?: string | Date
): RetailFinancialMetrics => {
  const todayDateStr = toLocalDateString(referenceDate);
  const monthStr = todayDateStr.slice(0, 7);

  let todayRetailRevenue = 0;
  let todayRetailItemsCount = 0;
  let monthRetailRevenue = 0;
  let monthRetailItemsCount = 0;
  let totalRetailRevenue = 0;
  let totalRetailItemsCount = 0;

  for (const order of orders) {
    if (!order || order.status === 'canceled') continue;
    const { revenue, itemCount } = getOrderRetailSummary(order);
    if (revenue <= 0 && itemCount <= 0) continue;

    const orderDateStr = toLocalDateString(order.createdAt);
    const orderMonthStr = orderDateStr.slice(0, 7);

    totalRetailRevenue += revenue;
    totalRetailItemsCount += itemCount;

    if (orderDateStr === todayDateStr) {
      todayRetailRevenue += revenue;
      todayRetailItemsCount += itemCount;
    }

    if (orderMonthStr === monthStr) {
      monthRetailRevenue += revenue;
      monthRetailItemsCount += itemCount;
    }
  }

  let todayRetailExpense = 0;
  let monthRetailExpense = 0;
  let totalRetailExpense = 0;
  let retailExpensesCount = 0;

  for (const exp of expenses) {
    if (!isRetailStockExpense(exp)) continue;
    const amt = Math.max(0, toSafeNumber(exp.amount, 0));
    const expDateStr = toLocalDateString(exp.date || exp.createdAt);
    const expMonthStr = expDateStr.slice(0, 7);

    retailExpensesCount += 1;
    totalRetailExpense += amt;

    if (expDateStr === todayDateStr) {
      todayRetailExpense += amt;
    }
    if (expMonthStr === monthStr) {
      monthRetailExpense += amt;
    }
  }

  return {
    todayDateStr,
    monthStr,
    todayRetailRevenue,
    todayRetailItemsCount,
    monthRetailRevenue,
    monthRetailItemsCount,
    totalRetailRevenue,
    totalRetailItemsCount,
    todayRetailExpense,
    monthRetailExpense,
    totalRetailExpense,
    todayRetailNetProfit: todayRetailRevenue - todayRetailExpense,
    monthRetailNetProfit: monthRetailRevenue - monthRetailExpense,
    totalRetailNetProfit: totalRetailRevenue - totalRetailExpense,
    retailExpensesCount,
  };
};

const resolveCategoryText = (
  inventoryCategory?: string,
  productCategories: ProductCategoryItem[] = []
): string => {
  const raw = (inventoryCategory || '').trim();
  if (!raw) return '';
  const matched = productCategories.find(
    (c) => c.id.toLowerCase() === raw.toLowerCase() || c.name.toLowerCase() === raw.toLowerCase()
  );
  return matched ? `${raw} ${matched.name}`.trim() : raw;
};

const isBeverageRetailItem = (name: string, categoryText: string): boolean => {
  const n = name.toLowerCase();
  const c = categoryText.toLowerCase();
  return (
    c.includes('beverage') ||
    c.includes('minuman') ||
    c.includes('drink') ||
    n.includes('aqua') ||
    n.includes('mineral') ||
    n.includes('teh') ||
    n.includes('kopi') ||
    n.includes('larutan') ||
    n.includes('pocari') ||
    n.includes('cola') ||
    n.includes('fanta') ||
    n.includes('sprite') ||
    n.includes('jus') ||
    n.includes('nutrisari') ||
    n.includes('nescafe') ||
    n.includes('susu') ||
    n.includes('frestea') ||
    n.includes('pucuk') ||
    n.includes('cleo') ||
    n.includes('oasis') ||
    n.includes('ades') ||
    n.includes('floridina') ||
    n.includes('mizone') ||
    n.includes('isoplus') ||
    n.includes('golda') ||
    n.includes('good day') ||
    n.includes('kapal api') ||
    n.includes('minuman') ||
    n.includes('drink') ||
    n.includes('air putih')
  );
};

const isSoapCategoryText = (categoryText: string): boolean => {
  const c = categoryText.toLowerCase();
  return (
    c.includes('soap') ||
    c.includes('sabun') ||
    c.includes('detergent') ||
    c.includes('deterjen')
  );
};

const isPerfumeCategoryText = (categoryText: string): boolean => {
  const c = categoryText.toLowerCase();
  return (
    c.includes('perfume') ||
    c.includes('parfum') ||
    c.includes('pewangi') ||
    c.includes('softener') ||
    c.includes('pelicin') ||
    c.includes('pelembut')
  );
};

export type RetailHistoryCategoryType = 'soap' | 'perfume' | 'beverage' | 'other';

/**
 * Mengklasifikasikan item retail untuk tab Riwayat Sabun, Pewangi & Minuman.
 * Tidak membuang item retail lain (fallback ke 'other') agar total nominal riwayat
 * selalu selaras 100% dengan Total Akumulasi Pendapatan Retail.
 */
export const classifyRetailHistoryCategory = (
  name: string,
  inventoryCategory?: string,
  productCategories: ProductCategoryItem[] = []
): { type: RetailHistoryCategoryType; label: string; icon: string } => {
  const categoryText = resolveCategoryText(inventoryCategory, productCategories);
  const item = { name, category: inventoryCategory };

  if (isSoapItem(item) || isSoapCategoryText(categoryText)) {
    return { type: 'soap', label: 'Sabun & Deterjen', icon: '🧼' };
  }
  if (isPerfumeItem(item) || isPerfumeCategoryText(categoryText) || (name || '').toLowerCase().includes('pelembut')) {
    return { type: 'perfume', label: 'Pewangi & Parfum', icon: '🌸' };
  }
  if (isBeverageRetailItem(name, categoryText)) {
    return { type: 'beverage', label: 'Minuman', icon: '🥤' };
  }
  return { type: 'other', label: 'Retail Lainnya', icon: '📦' };
};

/**
 * Mengklasifikasikan item retail untuk rekap kategori pada halaman Laporan Keuangan.
 */
export const classifyRetailReportCategory = (
  name: string,
  inventoryCategory?: string,
  productCategories: ProductCategoryItem[] = []
): { key: 'beverage' | 'soap' | 'snack' | 'other'; label: string; icon: string } => {
  const categoryText = resolveCategoryText(inventoryCategory, productCategories);
  const n = (name || '').toLowerCase();
  const c = categoryText.toLowerCase();

  if (isBeverageRetailItem(name || '', categoryText)) {
    return { key: 'beverage', label: 'Minuman & Minuman Dingin', icon: '🥤' };
  }
  if (
    isSoapItem({ name, category: inventoryCategory }) ||
    isPerfumeItem({ name, category: inventoryCategory }) ||
    isSoapCategoryText(categoryText) ||
    isPerfumeCategoryText(categoryText) ||
    n.includes('pelembut')
  ) {
    return { key: 'soap', label: 'Sabun & Deterjen Retail', icon: '🧼' };
  }
  if (
    c.includes('snack') ||
    c.includes('food') ||
    c.includes('makanan') ||
    n.includes('snack') ||
    n.includes('makanan') ||
    n.includes('chiki') ||
    n.includes('oreo') ||
    n.includes('mie') ||
    n.includes('indomie') ||
    n.includes('pop mie') ||
    n.includes('biskuit') ||
    n.includes('roti') ||
    n.includes('wafer') ||
    n.includes('keripik') ||
    n.includes('taro')
  ) {
    return { key: 'snack', label: 'Makanan & Snack', icon: '🍿' };
  }
  return { key: 'other', label: 'Barang Retail Lainnya', icon: '📦' };
};

/**
 * Menormalkan tipe mutasi stok dari backend PostgreSQL ('sale', 'purchase', 'usage', 'adjustment', dll)
 * ke tipe standar UI inventaris ('in' | 'out_sale' | 'out_wash' | 'adjustment').
 */
export const normalizeStockMovementType = (
  rawType?: string | null,
  rawQuantity?: number
): StockMovement['type'] => {
  const t = String(rawType || '').toLowerCase().trim();
  if (t === 'sale' || t === 'out_sale') return 'out_sale';
  if (t === 'purchase' || t === 'restock' || t === 'in' || t === 'return' || t === 'cancel_return') return 'in';
  if (t === 'usage' || t === 'out_wash') return 'out_wash';
  if (t === 'adjustment') {
    return typeof rawQuantity === 'number' && rawQuantity > 0 ? 'in' : 'adjustment';
  }
  return typeof rawQuantity === 'number' && rawQuantity > 0 ? 'in' : 'adjustment';
};
