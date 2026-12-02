// Utility functions for formatting currency, dates, and WhatsApp messages

import { LaundryOrder, StoreProfile } from '../types';
import { isIronServiceItem } from './orderWorkflow';
import { getPaymentMethodLabel } from './paymentMethods';

export const formatRupiah = (amount: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
};

export const formatNumber = (num: number): string => {
  if (num === null || num === undefined || isNaN(num)) return '0';
  return new Intl.NumberFormat('id-ID').format(num);
};

export const formatThousand = (val: number | string | undefined | null): string => {
  if (val === null || val === undefined || val === '') return '';
  const num = typeof val === 'number' ? val : parseInt(val.toString().replace(/\D/g, ''), 10);
  if (isNaN(num)) return '';
  return formatNumber(num);
};

export const parseThousand = (val: string | undefined | null): number => {
  if (!val) return 0;
  const digits = val.replace(/\D/g, '');
  return digits ? parseInt(digits, 10) : 0;
};

export const WIB_TIME_ZONE = 'Asia/Jakarta';
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export const formatDate = (dateInput: string | Date): string => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: WIB_TIME_ZONE,
  });
};

export const formatDateTime = (dateInput: string | Date): string => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: WIB_TIME_ZONE,
  });
};

const parseTimestampForWib = (dateInput: string | Date): number => {
  if (dateInput instanceof Date) {
    return dateInput.getTime();
  }
  const trimmed = dateInput.trim();
  if (!trimmed) return NaN;
  const isoLike = trimmed.includes(' ') && !trimmed.includes('T')
    ? trimmed.replace(' ', 'T')
    : trimmed;
  const hasTimezone = /(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(isoLike);
  const normalized = !hasTimezone && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(isoLike)
    ? `${isoLike}+07:00`
    : isoLike;
  return new Date(normalized).getTime();
};

/**
 * Mengonversi Date object atau string tanggal ke format YYYY-MM-DD sesuai waktu lokal toko (WIB / UTC+7).
 * Konsisten di semua perangkat/browser tanpa terpengaruh perbedaan timezone UTC vs lokal.
 */
export const toLocalDateString = (dateInput?: string | Date | null): string => {
  if (!dateInput) {
    const wib = new Date(Date.now() + WIB_OFFSET_MS);
    const year = wib.getUTCFullYear();
    const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
    const day = String(wib.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
  }

  const ts = parseTimestampForWib(dateInput);
  if (isNaN(ts)) return '';
  const wib = new Date(ts + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const month = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wib.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Mengonversi Date object atau string tanggal ke format YYYY-MM sesuai waktu lokal toko (WIB / UTC+7).
 */
export const toLocalMonthString = (dateInput?: string | Date | null): string => {
  if (!dateInput) {
    return toLocalDateString().slice(0, 7);
  }

  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed.slice(0, 7);
    }
  }

  const dateStr = toLocalDateString(dateInput);
  return dateStr ? dateStr.slice(0, 7) : '';
};

/**
 * Menggeser tanggal YYYY-MM-DD sebanyak deltaDays hari secara aman tanpa pergeseran timezone.
 */
export const shiftWibDateString = (dateStr: string, deltaDays: number): string => {
  const clean = toLocalDateString(dateStr);
  if (!clean) return toLocalDateString();
  const [y, m, d] = clean.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Mengembalikan batas tanggal awal dan akhir (YYYY-MM-DD) untuk bulan YYYY-MM tertentu.
 */
export const getWibMonthBounds = (monthStr?: string): { startDateStr: string; endDateStr: string } => {
  const targetMonth = monthStr && /^\d{4}-\d{2}$/.test(monthStr) ? monthStr : toLocalMonthString();
  const [y, m] = targetMonth.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    startDateStr: `${targetMonth}-01`,
    endDateStr: `${targetMonth}-${String(lastDay).padStart(2, '0')}`,
  };
};

export const normalizeWhatsApp = (phone?: string | null): string => {
  if (!phone) return '';
  let cleaned = phone.replace(/\D/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.slice(1);
  } else if (!cleaned.startsWith('62')) {
    cleaned = '62' + cleaned;
  }
  return cleaned;
};

export const generateWhatsAppReceiptUrl = (
  order: LaundryOrder,
  store: StoreProfile
): string => {
  const phone = normalizeWhatsApp(order.customerPhone);
  const statusBayar = order.paymentStatus === 'paid' ? '✅ LUNAS' : '⚠️ BELUM LUNAS (Bayar saat ambil)';
  
  const validRetailItems = (order.retailItems || []).map((it: any) => {
    const name = it.name || it.item_name || '';
    const qty = Number(it.quantity ?? it.qty ?? 0);
    const unitPrice = Number(it.unitPrice ?? it.unit_price ?? 0);
    const totalPrice = Number(it.totalPrice ?? it.subtotal ?? (qty * unitPrice));
    return { name, quantity: qty, unitPrice, totalPrice };
  }).filter((it) => it.name.trim() !== '' && it.quantity > 0 && !isNaN(it.totalPrice));

  let retailDetails = '';
  if (validRetailItems.length > 0) {
    retailDetails = '\n*Item Tambahan:*' + validRetailItems.map(
      item => `\n- ${item.name} (${item.quantity}x): ${formatRupiah(item.totalPrice)}`
    ).join('');
  }

  const rawWeight = order.weightKg ?? (order as any).weight_kg;
  const numWeight = Number(rawWeight);
  const orderWeight = !isNaN(numWeight) && numWeight > 0 ? numWeight : 0;
  const weightText = orderWeight > 0 ? `${orderWeight} kg` : '-';

  const rawIronWeight = order.ironWeightKg ?? (order as any).iron_weight_kg;
  const numIronWeight = Number(rawIronWeight);
  const hasIronWeight = rawIronWeight !== undefined && rawIronWeight !== null && !isNaN(numIronWeight) && numIronWeight > 0;
  const hasIronSvc = order.ironOption || (order.selectedServices && order.selectedServices.some(s => isIronServiceItem(s)));
  const ironWeightText = hasIronWeight ? `${numIronWeight} kg` : (weightText !== '-' ? weightText : '-');
  const ironWeightLine = hasIronSvc ? `\n• Timbangan Gosok: ${ironWeightText}` : '';

  const isMachine = ['wash_wet', 'dry_only', 'wash_dry'].includes(order.serviceType) || (order.serviceName || '').toLowerCase().includes('mesin');
  const isPcs = ['bedcover_small', 'bedcover_large', 'blanket'].includes(order.serviceType);
  const machineCount = Math.max(1, Math.ceil((orderWeight || 0) / 10));
  const qtyLabel = isMachine
    ? `${orderWeight > 0 ? `${orderWeight} kg • ` : ''}${machineCount} Mesin (Kapasitas maks. ${machineCount * 10} kg) @ ${formatRupiah(order.unitPrice)}/mesin`
    : isPcs
    ? `${orderWeight > 0 ? `${orderWeight} potong` : '-'} @ ${formatRupiah(order.unitPrice)}/potong`
    : `${weightText} @ ${formatRupiah(order.unitPrice)}/kg`;

  let serviceDetails = `• Layanan: ${order.serviceName}\n• Timbangan / Kuantitas: ${qtyLabel}\n• Berat Timbangan: ${weightText}${ironWeightLine}`;
  if (order.selectedServices && order.selectedServices.length > 0) {
    serviceDetails = '*LAYANAN DIPILIH:*' + order.selectedServices.map(
      s => {
        const isIron = isIronServiceItem(s);
        const svcWeight = isIron && hasIronWeight ? numIronWeight : (s.weightKg || orderWeight);
        const displayQty = s.qtyText || (
          s.pricingModel === 'per_kg' || (s.unit && s.unit.toLowerCase() === 'kg')
            ? `${svcWeight > 0 ? svcWeight : (s.quantity || 1)} kg`
            : `${s.quantity || 1}x`
        );
        return `\n- ${s.name} (${displayQty}): ${formatRupiah(s.amount || s.price * (s.quantity || 1))}`;
      }
    ).join('') + `\n• Berat Timbangan: ${weightText}${ironWeightLine}`;
  }

  const message = `*NOTA TRANSAKSI - ${store.storeName.toUpperCase()}*
${store.tagline ? `_${store.tagline}_\n` : ''}📍 ${store.address}
📞 WA: ${store.phone}
----------------------------------------
*No. Nota:* ${order.invoiceNo}
*Tanggal:* ${formatDateTime(order.createdAt)}
*Pelanggan:* ${order.customerName}
----------------------------------------
*DETAIL CUCIAN:*
${serviceDetails}
• Gosok/Setrika: ${hasIronSvc ? (hasIronWeight ? `Ya (${numIronWeight} kg)` : 'Ya') : (order.ironOption ? 'Ya' : 'Tidak')}
• Sabun: ${order.soapOption === 'shop_soap' ? 'Sabun Toko (Beli Retail)' : 'Bawa Sendiri / Tanpa Sabun'}
${retailDetails}
----------------------------------------
*RINCIAN BIAYA:*
• Biaya Cuci: ${formatRupiah(order.baseAmount)}
${order.soapFee > 0 ? `• Biaya Sabun: ${formatRupiah(order.soapFee)}\n` : ''}${order.dropOffFee > 0 ? `• Biaya Drop-off: ${formatRupiah(order.dropOffFee)}\n` : ''}${order.retailTotal > 0 ? `• Retail/Minuman: ${formatRupiah(order.retailTotal)}\n` : ''}${order.discount > 0 ? `• Diskon: -${formatRupiah(order.discount)}\n` : ''}*TOTAL:* *${formatRupiah(order.totalAmount)}*
${
  order.paymentStatus === 'paid'
    ? `*Metode Bayar:* ${getPaymentMethodLabel(order.paymentMethod, 'receipt')} (${statusBayar})`
    : `*Status Bayar:* ${statusBayar}`
}
----------------------------------------
*Estimasi Selesai:* ${formatDateTime(order.estimatedCompletionAt)}
${order.notes ? `*Catatan Khusus:* ${order.notes}\n` : ''}🔍 *Lacak Status Cucian Real-time:*\n${getOrderTrackingUrl(order.invoiceNo)}
${store.receiptFooterMessage || 'Terima kasih telah mempercayakan pakaian Anda kepada kami!'}
`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
};

export const getOrderTrackingUrl = (invoiceNo: string): string => {
  const origin = typeof window !== 'undefined' && window.location.origin
    ? window.location.origin
    : 'https://washlylaundry.my.id';
  return `${origin}/?track=${encodeURIComponent(invoiceNo)}`;
};

export const generateReadyWhatsAppUrl = (
  order: LaundryOrder,
  store: StoreProfile
): string => {
  const phone = normalizeWhatsApp(order.customerPhone);
  const statusBayar = order.paymentStatus === 'paid' 
    ? '✅ Sudah Lunas' 
    : `⚠️ Belum Lunas (Mohon siapkan uang pas: *${formatRupiah(order.totalAmount)}*)`;

  const notifWeight = Number(order.weightKg ?? (order as any).weight_kg ?? 0);
  const weightLabel = notifWeight > 0 ? `(*${notifWeight} kg* - ${order.serviceName})` : `(${order.serviceName})`;
  const message = `Halo Kak *${order.customerName}* 👋

Kabar gembira! Cucian pakaian Anda di *${store.storeName}* dengan No. Nota *${order.invoiceNo}* ${weightLabel} sudah *SELESAI & WANGI* ✨

Status Pembayaran: ${statusBayar}

Silakan diambil di outlet kami:
📍 ${store.address}

Terima kasih banyak! 🙏`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
};
