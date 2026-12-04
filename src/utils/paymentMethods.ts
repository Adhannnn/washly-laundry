import type { LaundryOrder, OrderItemRetail, PaymentMethod, SelectedServiceItem } from '../types';

export const SELF_SCAN_QRIS_METHOD = 'Scan Qris Sendiri' as const;

const SELF_SCAN_QRIS_DENY_REGEX =
  /\b(dropp?(\s+off)?|drop[\s_-]?off|dropoff|titip(an)?|gosok|setrika|iron|express|kilat|plastik|kresek|hanger|bedcover|selimut|karpet|sepatu|helm|gorden|boneka|tas|jaket|jas|sabun|deterjen|pewangi|parfum|minuman|snack|retail|lipat|komplit|complete|satuan|antar|jemput|delivery)\b/i;

const SELF_SCAN_QRIS_META_DENY_REGEX =
  /\b(dropp?(\s+off)?|drop[\s_-]?off|dropoff|titip(an)?|gosok|setrika|iron|express|kilat|plastik|kresek|hanger|bedcover|selimut|karpet|sepatu|helm|gorden|boneka|tas|jaket|jas|sabun|deterjen|pewangi|parfum|minuman|snack|retail|lipat|komplit|complete|antar|jemput|delivery)\b/i;

const matchesDropOffTextLocal = (text?: string | null): boolean => {
  const clean = String(text || '').trim().toLowerCase();
  if (!clean || clean === 'customer_drop' || clean === 'none') return false;
  return (
    /\b(dropp?[\s_-]?off|drop_off|dropoff|titip(an)?)\b/i.test(clean) ||
    clean.includes('drop_off') ||
    clean.includes('drop off') ||
    clean.includes('dropoff')
  );
};

const isPureRetailServiceNameLocal = (name?: string | null): boolean => {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === 'retail' ||
    clean === 'penjualan retail' ||
    clean === 'penjualan retail / minuman' ||
    clean === 'retail / minuman' ||
    clean === 'penjualan minuman / retail'
  );
};

const SELF_SCAN_QRIS_ALLOWED_NAME_REGEX = /^(cuci\s+basah|cuci\s+kering|kering)(\s+(saja|aja))?$/i;

const SELF_SCAN_QRIS_BENIGN_TOKENS = new Set([
  'maks',
  'max',
  'kapasitas',
  'per',
  'sd',
  'hingga',
  'hanya',
  'mengeringkan',
  'reguler',
  'regular',
  'standar',
  'standard',
  'mandiri',
  'self',
  'service',
  'mesin',
  'kg',
  'menit',
  'mnt',
  'jam',
  'saja',
  'aja',
]);

const isBenignSelfScanQualifierToken = (token: string): boolean => {
  if (!token) return true;
  if (SELF_SCAN_QRIS_BENIGN_TOKENS.has(token)) return true;
  return /^\d+(?:[.,]\d+)?(?:kg|mesin|menit|mnt|jam)?$/i.test(token);
};

const SELF_SCAN_QRIS_ALLOWED_IDS = new Set([
  'wash_wet',
  'wash_dry',
  'dry_only',
  'srv_cuci_basah',
  'srv_cuci_kering',
  'srv_kering',
]);

export interface SelfScanQrisServiceCandidate {
  id?: string | null;
  service_id?: string | null;
  name?: string | null;
  item_name?: string | null;
  code?: string | null;
  category?: string | null;
  item_type?: string | null;
  itemType?: string | null;
  quantity?: number | null;
  qty?: number | null;
}

export interface SelfScanQrisEligibilityResult {
  eligible: boolean;
  reason?: string;
  ineligibleItems: string[];
}

export const isSelfScanQrisMethod = (method?: string | null): boolean => {
  const lower = String(method || '').trim().toLowerCase();
  if (!lower) return false;
  return (
    (lower.includes('qris') && (lower.includes('sendiri') || lower.includes('self'))) ||
    lower === 'scan_qris_sendiri' ||
    lower === 'self_scan_qris'
  );
};

export const isStoreQrisMethod = (method?: string | null): boolean => {
  const lower = String(method || '').trim().toLowerCase();
  if (!lower) return false;
  return lower.includes('qris') && !isSelfScanQrisMethod(lower);
};

export const isCashMethod = (method?: string | null): boolean => {
  const lower = String(method || '').trim().toLowerCase();
  if (!lower) return false;
  return !isSelfScanQrisMethod(lower) && !isStoreQrisMethod(lower);
};

export const isNonCashPaymentMethod = (method?: string | null): boolean => {
  return isStoreQrisMethod(method) || isSelfScanQrisMethod(method);
};

export const normalizePaymentMethod = (
  raw?: string | null,
  paymentStatus?: string | null
): PaymentMethod => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return paymentStatus === 'unpaid' ? '' : paymentStatus === 'paid' ? 'cash' : '';
  }
  if (isSelfScanQrisMethod(trimmed)) return SELF_SCAN_QRIS_METHOD;
  if (isStoreQrisMethod(trimmed)) return 'qris';
  const lower = trimmed.toLowerCase();
  if (lower.includes('cash') || lower.includes('tunai')) return 'cash';
  return paymentStatus === 'unpaid' ? '' : 'cash';
};

export const getPaymentMethodLabel = (
  method?: string | null,
  variant: 'short' | 'receipt' | 'excel' = 'short'
): string => {
  if (isSelfScanQrisMethod(method)) {
    return SELF_SCAN_QRIS_METHOD;
  }
  if (isStoreQrisMethod(method)) {
    return 'QRIS';
  }
  const trimmed = String(method || '').trim();
  if (!trimmed) return '-';
  if (variant === 'receipt') return 'TUNAI';
  if (variant === 'excel') return 'Tunai (Cash)';
  return 'Tunai';
};

const normalizeAllowedServiceName = (rawName: string): string => {
  let normalized = rawName
    .toLowerCase()
    .trim()
    .replace(/^\d+\s*x\s+/i, '')
    .replace(/\bcuci\s*\(\s*(?:cuci\s+)?(basah|kering)\s*\)/gi, 'cuci $1')
    .replace(/\(([^()]*)\)/g, (full, inner: string) => {
      const tokens = inner
        .toLowerCase()
        .split(/[\s/,.-]+/)
        .filter(Boolean);
      if (tokens.length > 0 && tokens.every(isBenignSelfScanQualifierToken)) {
        return ' ';
      }
      return full;
    })
    .replace(/[+&/_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\bcuci\s+dan\s+kering\b/gi, 'cuci kering');

  const words = normalized.split(' ').filter(Boolean);
  while (words.length > 1 && isBenignSelfScanQualifierToken(words[words.length - 1])) {
    words.pop();
  }
  normalized = words.join(' ').trim();
  return normalized;
};

/**
 * Validasi 1 layanan apakah termasuk salah satu dari 3 layanan khusus Scan Qris Sendiri:
 * - Cuci basah
 * - Cuci kering (termasuk Cuci + Kering)
 * - Kering
 */
export const isSelfScanQrisEligibleService = (service?: SelfScanQrisServiceCandidate | null): boolean => {
  if (!service) return false;
  if (service.item_type === 'product' || service.itemType === 'product') return false;

  const rawName = String(service.name || service.item_name || '').trim();
  const rawId = String(service.id || service.service_id || '').trim();
  const rawCode = String(service.code || '').trim();
  const rawCategory = String(service.category || '').trim();

  if (
    matchesDropOffTextLocal(rawName) ||
    matchesDropOffTextLocal(rawId) ||
    matchesDropOffTextLocal(rawCode) ||
    matchesDropOffTextLocal(rawCategory)
  ) {
    return false;
  }

  if (
    SELF_SCAN_QRIS_DENY_REGEX.test(rawName) ||
    SELF_SCAN_QRIS_META_DENY_REGEX.test(rawId) ||
    SELF_SCAN_QRIS_META_DENY_REGEX.test(rawCode) ||
    SELF_SCAN_QRIS_META_DENY_REGEX.test(rawCategory)
  ) {
    return false;
  }

  if (rawName) {
    const normalized = normalizeAllowedServiceName(rawName);
    return SELF_SCAN_QRIS_ALLOWED_NAME_REGEX.test(normalized);
  }

  if (rawId) {
    return SELF_SCAN_QRIS_ALLOWED_IDS.has(rawId.toLowerCase());
  }

  return false;
};

/**
 * Validasi penuh di level pesanan/nota:
 * Scan Qris Sendiri HANYA aktif jika:
 * 1. Minimal 1 layanan dipilih.
 * 2. Seluruh layanan pada nota hanya Cuci basah, Cuci kering, dan/atau Kering.
 * 3. Tidak ada layanan lain (Drop Off, Gosok, Plastik, Express, dsb) dan tidak ada produk retail.
 */
export const checkSelfScanQrisEligibility = (params: {
  selectedServices?: Array<SelectedServiceItem | SelfScanQrisServiceCandidate>;
  retailItems?: Array<OrderItemRetail | { quantity?: number; qty?: number; name?: string }>;
  orderType?: string | null;
  serviceName?: string | null;
  serviceType?: string | null;
  dropOffFee?: number | null;
  expressFee?: number | null;
  isExpress?: boolean | null;
  ironOption?: boolean | null;
}): SelfScanQrisEligibilityResult => {
  const orderType = String(params.orderType || '').trim().toLowerCase();
  if (orderType === 'retail_only') {
    return {
      eligible: false,
      reason: 'Scan Qris Sendiri tidak berlaku untuk transaksi produk retail.',
      ineligibleItems: ['Produk Retail'],
    };
  }
  if (orderType === 'drop_off' || Number(params.dropOffFee || 0) > 0) {
    return {
      eligible: false,
      reason: 'Scan Qris Sendiri tidak berlaku untuk layanan Drop Off.',
      ineligibleItems: ['Layanan Drop Off'],
    };
  }
  if (Number(params.expressFee || 0) > 0) {
    return {
      eligible: false,
      reason: 'Scan Qris Sendiri tidak berlaku untuk layanan Express.',
      ineligibleItems: ['Layanan Express'],
    };
  }
  if (params.ironOption) {
    return {
      eligible: false,
      reason: 'Scan Qris Sendiri tidak berlaku untuk layanan Gosok / Setrika.',
      ineligibleItems: ['Layanan Gosok / Setrika'],
    };
  }

  const activeRetail = (params.retailItems || []).filter((item) => {
    const qty = Number((item as any).quantity ?? (item as any).qty ?? 0);
    return qty > 0;
  });
  if (activeRetail.length > 0) {
    return {
      eligible: false,
      reason: 'Scan Qris Sendiri tidak tersedia jika nota memuat produk retail.',
      ineligibleItems: activeRetail.map((item) => String((item as any).name || 'Produk Retail')),
    };
  }

  const activeServices = (params.selectedServices || []).filter((svc) => {
    if (!svc) return false;
    if ((svc as any).item_type === 'product' || (svc as any).itemType === 'product') return false;
    const qty = Number((svc as any).quantity ?? (svc as any).qty ?? 1);
    return qty > 0;
  });

  if (activeServices.length > 0) {
    const ineligible = activeServices
      .filter((svc) => !isSelfScanQrisEligibleService(svc))
      .map((svc) => String((svc as any).name || (svc as any).item_name || (svc as any).id || 'Layanan lain'));

    if (ineligible.length > 0) {
      return {
        eligible: false,
        reason: 'Hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja.',
        ineligibleItems: ineligible,
      };
    }

    return {
      eligible: true,
      ineligibleItems: [],
    };
  }

  // Fallback untuk pesanan lama yang tidak memiliki array selectedServices
  const fallbackName = String(params.serviceName || '').trim();
  if (!fallbackName || isPureRetailServiceNameLocal(fallbackName)) {
    return {
      eligible: false,
      reason: 'Pilih layanan Cuci basah, Cuci kering, atau Kering terlebih dahulu.',
      ineligibleItems: [],
    };
  }

  if (isSelfScanQrisEligibleService({ name: fallbackName, id: params.serviceType })) {
    return { eligible: true, ineligibleItems: [] };
  }

  // Normalize "Cuci + Kering" before splitting multi-service combined strings on "+"
  const safeCombined = fallbackName.replace(/cuci\s*\+\s*kering/gi, 'Cuci kering');
  const parts = safeCombined
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return {
      eligible: false,
      reason: 'Pilih layanan Cuci basah, Cuci kering, atau Kering terlebih dahulu.',
      ineligibleItems: [],
    };
  }

  const ineligibleParts = parts.filter((part) => !isSelfScanQrisEligibleService({ name: part }));
  if (ineligibleParts.length > 0) {
    return {
      eligible: false,
      reason: 'Hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja.',
      ineligibleItems: ineligibleParts,
    };
  }

  return { eligible: true, ineligibleItems: [] };
};

export const checkOrderSelfScanQrisEligibility = (
  order?: Partial<LaundryOrder> | null
): SelfScanQrisEligibilityResult => {
  if (!order) {
    return {
      eligible: false,
      reason: 'Data pesanan tidak tersedia.',
      ineligibleItems: [],
    };
  }
  return checkSelfScanQrisEligibility({
    selectedServices: order.selectedServices,
    retailItems: order.retailItems,
    orderType: order.orderType ?? order.order_type,
    serviceName: order.serviceName,
    serviceType: order.serviceType,
    dropOffFee: order.dropOffFee,
    expressFee: order.expressFee,
    isExpress: order.isExpress,
    ironOption: order.ironOption,
  });
};
