import {
  DailyExpense,
  InventoryItem,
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

const LAUNDRY_SERVICE_KEYWORD_REGEX =
  /\b(cuci|kering|setrika|gosok|drop|titip|bedcover|selimut|karpet|sepatu|helm|gorden|kilo|mesin|express|kilat|reguler|laundry|lipat|antar|jemput|paket|komplit|satuan|wash|dry|iron)\b/i;

const PURE_RETAIL_ITEM_KEYWORD_REGEX =
  /(sabun|deterjen|detergent|rinso|daia|soklin|so\s*klin|attack|boom|vanish|pewangi|parfum|perfume|softener|pelembut|pelicin|downy|molto|kispray|trika|aqua|le\s*minerale|minerale|air\s*mineral|teh\s*botol|teh\s*pucuk|frestea|pocari|larutan|nutrisari|nescafe|minuman)/i;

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
 * Mendeteksi item produk retail (Sabun, Pewangi, Minuman, atau nama yang cocok dengan katalog Stok)
 * yang pada data historis pernah tersimpan dengan item_type = 'service'.
 * Menjamin layanan cucian/laundry & drop-off tidak pernah ikut terklasifikasi sebagai retail.
 */
export const isMisclassifiedRetailServiceName = (
  name?: string | null,
  inventory: InventoryItem[] = []
): boolean => {
  if (!name || typeof name !== 'string') return false;
  const clean = name.trim();
  if (!clean || isPureRetailServiceName(clean) || LAUNDRY_SERVICE_KEYWORD_REGEX.test(clean)) return false;

  const lower = clean.toLowerCase();
  if (inventory.length > 0 && inventory.some((inv) => inv.name && inv.name.toLowerCase().trim() === lower)) {
    return true;
  }
  return PURE_RETAIL_ITEM_KEYWORD_REGEX.test(clean);
};

const isRawRetailOrderItem = (it: any): boolean => {
  if (!it) return false;
  const t = String(it.item_type ?? it.itemType ?? '').toLowerCase().trim();
  if (t === 'product' || t === 'retail' || t === 'barang' || t === 'produk') return true;
  if (it.product_id && String(it.product_id).trim() !== '') return true;
  return false;
};

const findInventoryMatch = (
  itemId: string,
  name: string,
  inventory: InventoryItem[] = []
): InventoryItem | undefined => {
  if (inventory.length === 0) return undefined;
  const cleanId = itemId.trim();
  const cleanIdLower = cleanId.toLowerCase();
  const cleanNameLower = name.toLowerCase().trim();
  return (
    (cleanId ? inventory.find((inv) => inv.id === cleanId || (inv.sku || '').toLowerCase() === cleanIdLower) : undefined) ||
    (cleanNameLower ? inventory.find((inv) => (inv.name || '').toLowerCase().trim() === cleanNameLower) : undefined)
  );
};

const computeRealLaundryServiceSum = (
  order: Partial<LaundryOrder> | any,
  inventory: InventoryItem[] = []
): number => {
  if (!order) return 0;

  const rawServices =
    Array.isArray(order.selectedServices) && order.selectedServices.length > 0
      ? order.selectedServices
      : Array.isArray(order.items)
        ? order.items.filter((it: any) => it && !isRawRetailOrderItem(it))
        : [];

  if (rawServices.length > 0) {
    return rawServices.reduce((sum: number, s: any) => {
      const sName = String(s?.name ?? s?.item_name ?? '').trim();
      if (!sName || isPureRetailServiceName(sName) || isMisclassifiedRetailServiceName(sName, inventory)) {
        return sum;
      }
      const amt = toSafeNumber(s?.amount ?? s?.subtotal, 0);
      if (amt > 0) return sum + amt;
      const qty = Math.max(0, toSafeNumber(s?.quantity ?? s?.qty, 0));
      const price = Math.max(0, toSafeNumber(s?.price ?? s?.unit_price ?? s?.unitPrice, 0));
      return sum + qty * price;
    }, 0);
  }

  const serviceName = String(order.serviceName ?? order.service_name ?? '').trim();
  if (isPureRetailServiceName(serviceName) || isMisclassifiedRetailServiceName(serviceName, inventory)) {
    return 0;
  }

  return Math.max(0, toSafeNumber(order.baseAmount ?? order.base_amount, 0));
};

/**
 * Menormalkan daftar item retail (produk) pada suatu nota agar harga satuan, qty,
 * dan subtotal selalu presisi — termasuk memulihkan item historis yang sempat tersimpan
 * dengan unit_price = 0 / subtotal = 0 atau salah tipe item_type = 'service'.
 */
export const normalizeOrderRetailItems = (
  order: Partial<LaundryOrder> | any,
  inventory: InventoryItem[] = []
): OrderItemRetail[] => {
  if (!order) return [];

  const rawRetail: any[] =
    Array.isArray(order.retailItems) && order.retailItems.length > 0
      ? [...order.retailItems]
      : Array.isArray(order.retail_items) && order.retail_items.length > 0
        ? [...order.retail_items]
        : Array.isArray(order.items)
          ? order.items.filter((it: any) => isRawRetailOrderItem(it))
          : [];

  // Sertakan item retail (Sabun/Pewangi/Minuman/produk stok) yang sempat tersimpan di array items/selectedServices
  const existingKeys = new Set<string>();
  rawRetail.forEach((it: any) => {
    const kId = String(it?.id ?? it?.itemId ?? it?.product_id ?? '').trim().toLowerCase();
    const kName = String(it?.name ?? it?.item_name ?? '').trim().toLowerCase();
    if (kId) existingKeys.add(`id:${kId}`);
    if (kName) existingKeys.add(`name:${kName}`);
  });

  const extraCandidates = [
    ...(Array.isArray(order.items) ? order.items.filter((it: any) => it && !isRawRetailOrderItem(it)) : []),
    ...(Array.isArray(order.selectedServices) ? order.selectedServices : []),
  ];
  for (const cand of extraCandidates) {
    const cName = String(cand?.name ?? cand?.item_name ?? '').trim();
    if (!cName || !isMisclassifiedRetailServiceName(cName, inventory)) continue;
    const cId = String(cand?.id ?? cand?.itemId ?? cand?.product_id ?? '').trim().toLowerCase();
    const cNameKey = cName.toLowerCase();
    if ((cId && existingKeys.has(`id:${cId}`)) || existingKeys.has(`name:${cNameKey}`)) continue;
    existingKeys.add(`name:${cNameKey}`);
    rawRetail.push(cand);
  }

  const normalized = rawRetail
    .map((it: any): OrderItemRetail => {
      const quantity = Math.max(0, toSafeNumber(it?.quantity ?? it?.qty, 0));
      const rawUnitPrice = Math.max(
        0,
        toSafeNumber(
          it?.unitPrice ?? it?.unit_price ?? it?.selling_price ?? it?.sellingPrice ?? it?.price,
          0
        )
      );
      const rawTotalPrice = toSafeNumber(it?.totalPrice ?? it?.total_price ?? it?.subtotal ?? it?.amount, NaN);

      let itemId = String(it?.itemId ?? it?.product_id ?? it?.id ?? '').trim();
      const name = String(it?.name ?? it?.item_name ?? '').trim();
      let unitPrice = rawUnitPrice;
      let totalPrice = Number.isFinite(rawTotalPrice) && rawTotalPrice >= 0 ? rawTotalPrice : 0;

      if (quantity > 0) {
        if (unitPrice > 0 && totalPrice <= 0) {
          totalPrice = Math.round(quantity * unitPrice);
        } else if (unitPrice <= 0 && totalPrice > 0) {
          unitPrice = totalPrice / quantity;
        } else if (unitPrice <= 0 && totalPrice <= 0) {
          const matchedInv = findInventoryMatch(itemId, name, inventory);
          if (matchedInv) {
            if (!itemId) itemId = matchedInv.id;
            if (matchedInv.sellingPrice > 0) {
              unitPrice = matchedInv.sellingPrice;
              totalPrice = Math.round(quantity * matchedInv.sellingPrice);
            }
          }
        }
      }

      return {
        itemId,
        name,
        quantity,
        unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
        totalPrice: Number.isFinite(totalPrice) ? totalPrice : 0,
      };
    })
    .filter((it: OrderItemRetail) => it.name !== '' && it.quantity > 0 && Number.isFinite(it.totalPrice));

  // Pulihkan harga item retail historis (unit_price=0 & subtotal=0) dari selisih subtotal nota jika masih ada yang Rp 0
  const zeroPricedIndices: number[] = [];
  normalized.forEach((it, idx) => {
    if (it.totalPrice <= 0 && it.quantity > 0) {
      zeroPricedIndices.push(idx);
    }
  });

  if (zeroPricedIndices.length > 0) {
    const orderSubtotal = Math.max(
      toSafeNumber(order.subtotal, 0),
      toSafeNumber(order.totalAmount ?? order.total_amount, 0) +
        Math.max(0, toSafeNumber(order.discount ?? order.discount_amount, 0))
    );
    const realServiceSum = computeRealLaundryServiceSum(order, inventory);
    const pricedRetailSum = normalized.reduce((sum, it) => sum + it.totalPrice, 0);
    const gap = Math.max(0, orderSubtotal - realServiceSum - pricedRetailSum);

    if (gap > 0) {
      if (zeroPricedIndices.length === 1) {
        const target = normalized[zeroPricedIndices[0]];
        target.totalPrice = gap;
        target.unitPrice = gap / target.quantity;
      } else if (realServiceSum === 0 && toSafeNumber(order.weightKg ?? order.weight_kg, 0) <= 0) {
        const zeroQtyTotal = zeroPricedIndices.reduce((sum, idx) => sum + normalized[idx].quantity, 0);
        if (zeroQtyTotal > 0) {
          let remainingGap = gap;
          zeroPricedIndices.forEach((idx, pos) => {
            const target = normalized[idx];
            const share =
              pos === zeroPricedIndices.length - 1
                ? remainingGap
                : Math.round((gap * target.quantity) / zeroQtyTotal);
            target.totalPrice = Math.max(0, share);
            target.unitPrice = target.totalPrice / target.quantity;
            remainingGap = Math.max(0, remainingGap - target.totalPrice);
          });
        }
      }
    }
  }

  return normalized;
};

/**
 * Mendeteksi apakah nota merupakan transaksi retail murni (tanpa jasa cucian/laundry).
 */
export const isPureRetailOrder = (
  order: Partial<LaundryOrder> | any,
  inventory: InventoryItem[] = []
): boolean => {
  if (!order) return false;
  const orderType = String(order.orderType ?? order.order_type ?? '').toLowerCase().trim();
  if (orderType === 'retail_only') return true;

  const weightKg = toSafeNumber(order.weightKg ?? order.weight_kg, 0);
  if (weightKg > 0) return false;

  const rawServices =
    Array.isArray(order.selectedServices) && order.selectedServices.length > 0
      ? order.selectedServices
      : Array.isArray(order.items)
        ? order.items.filter((it: any) => it && !isRawRetailOrderItem(it))
        : [];

  const hasRealLaundryService = rawServices.some((s: any) => {
    const sName = String(s?.name ?? s?.item_name ?? '').trim();
    return (
      sName !== '' &&
      !isPureRetailServiceName(sName) &&
      !isMisclassifiedRetailServiceName(sName, inventory)
    );
  });
  if (hasRealLaundryService) return false;

  const serviceName = String(order.serviceName ?? order.service_name ?? '').trim();
  const serviceType = String(order.serviceType ?? order.service_type ?? '').toLowerCase().trim();
  const hasRetailItems =
    (Array.isArray(order.retailItems) && order.retailItems.length > 0) ||
    (Array.isArray(order.retail_items) && order.retail_items.length > 0) ||
    (Array.isArray(order.items) && order.items.some((it: any) => isRawRetailOrderItem(it))) ||
    rawServices.some((s: any) => isMisclassifiedRetailServiceName(String(s?.name ?? s?.item_name ?? ''), inventory));

  if (isPureRetailServiceName(serviceName) || isMisclassifiedRetailServiceName(serviceName, inventory)) {
    return true;
  }
  if (hasRetailItems && (rawServices.length === 0 || serviceType === 'custom' || serviceName === '')) {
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
 * - Mendukung seluruh sumber transaksi: Kasir Retail Toko, tambahan retail Kasir Laundry,
 *   perubahan Edit Nota, item retail historis yang sempat berharga Rp 0 / salah kategori,
 *   serta biaya Sabun Toko / Parfum Ekstra historis tanpa double-counting.
 */
export const getOrderRetailSummary = (
  order: Partial<LaundryOrder> | any,
  inventory: InventoryItem[] = []
): OrderRetailSummary => {
  if (!order || order.status === 'canceled' || order.production_status === 'canceled') {
    return { items: [], revenue: 0, itemCount: 0, isPureRetail: false };
  }

  const pureRetail = isPureRetailOrder(order, inventory);
  const items = normalizeOrderRetailItems(order, inventory);

  if (items.length > 0) {
    let revenue = items.reduce((sum, it) => sum + it.totalPrice, 0);
    const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);
    if (revenue <= 0 && pureRetail) {
      const totalAmt = Math.max(0, toSafeNumber(order.totalAmount ?? order.total_amount, 0));
      if (totalAmt > 0) revenue = totalAmt;
    }
    return { items, revenue, itemCount, isPureRetail: pureRetail };
  }

  // Fallback untuk nota lama tanpa detail baris retailItems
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

  // Fallback historis untuk pesanan laundry dengan biaya Sabun Toko / Parfum Ekstra terpisah
  const legacyItems: OrderItemRetail[] = [];
  const soapFee = Math.max(0, toSafeNumber(order.soapFee ?? order.soap_fee, 0));
  const perfumeFee = Math.max(0, toSafeNumber(order.perfumeFee ?? order.perfume_fee, 0));
  if (soapFee > 0) {
    legacyItems.push({
      itemId: 'legacy-soap-toko',
      name: 'Sabun Toko',
      quantity: 1,
      unitPrice: soapFee,
      totalPrice: soapFee,
    });
  }
  if (perfumeFee > 0) {
    legacyItems.push({
      itemId: 'legacy-perfume-toko',
      name: 'Parfum Ekstra Toko',
      quantity: 1,
      unitPrice: perfumeFee,
      totalPrice: perfumeFee,
    });
  }
  if (legacyItems.length > 0) {
    const revenue = legacyItems.reduce((sum, it) => sum + it.totalPrice, 0);
    return { items: legacyItems, revenue, itemCount: legacyItems.length, isPureRetail: false };
  }

  // Fallback historis untuk pesanan memakai Sabun Toko / Parfum Ekstra yang nominalnya tersimpan di subtotal nota
  const soapOpt = String(order.soapOption ?? order.soap_option ?? '').toLowerCase().trim();
  const perfumeOpt = String(order.perfumeOption ?? order.perfume_option ?? '').toLowerCase().trim();
  const dropOffType = String(order.dropOffType ?? order.drop_off_type ?? 'customer_drop').toLowerCase().trim();
  const orderType = String(order.orderType ?? order.order_type ?? '').toLowerCase().trim();
  const isExpress = Boolean(order.isExpress ?? order.is_express);

  if (
    !isExpress &&
    (dropOffType === '' || dropOffType === 'customer_drop' || dropOffType === 'none') &&
    !orderType.includes('drop') &&
    (soapOpt === 'shop_soap' || perfumeOpt === 'extra')
  ) {
    const realServiceSum = computeRealLaundryServiceSum(order, inventory);
    const orderSubtotal = Math.max(
      toSafeNumber(order.subtotal, 0),
      toSafeNumber(order.totalAmount ?? order.total_amount, 0) +
        Math.max(0, toSafeNumber(order.discount ?? order.discount_amount, 0))
    );
    const gap = orderSubtotal - realServiceSum;
    if (realServiceSum > 0 && gap >= 500) {
      const label = soapOpt === 'shop_soap' ? 'Sabun Toko' : 'Parfum Ekstra Toko';
      const syntheticItem: OrderItemRetail = {
        itemId: soapOpt === 'shop_soap' ? 'legacy-soap-toko' : 'legacy-perfume-toko',
        name: label,
        quantity: 1,
        unitPrice: gap,
        totalPrice: gap,
      };
      return { items: [syntheticItem], revenue: gap, itemCount: 1, isPureRetail: false };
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
  referenceDate?: string | Date,
  inventory: InventoryItem[] = []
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
    const { revenue, itemCount } = getOrderRetailSummary(order, inventory);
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
