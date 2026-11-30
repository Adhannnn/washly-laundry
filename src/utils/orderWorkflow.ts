import { DropOffWithdrawal, LaundryOrder, OrderStatus } from '../types';
import { toLocalDateString } from './formatters';

export interface WorkflowAction {
  nextStatus: OrderStatus | null;
  actionLabel: string;
}

/**
 * Pola regex standar untuk mendeteksi variasi kata Drop-Off / Titip:
 * - "drop off", "drop-off", "dropoff", "drop_off", "drop"
 * - "titip", "titipan"
 */
export const DROPOFF_REGEX = /\b(drop[\s_-]?off|drop_off|dropoff|titip(an)?)\b/i;

export const matchesDropOffText = (text?: string | null): boolean => {
  if (!text || typeof text !== 'string') return false;
  const clean = text.trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();
  // Opsi default 'customer_drop' adalah penanda antar sendiri, bukan layanan drop-off
  if (lower === 'customer_drop' || lower === 'none') return false;
  return DROPOFF_REGEX.test(clean) || lower.includes('drop_off') || lower.includes('drop off') || lower.includes('dropoff');
};

/**
 * Mendeteksi apakah pesanan memerlukan proses pencucian mesin.
 */
export const needsWashing = (order: LaundryOrder): boolean => {
  if (!order) return false;

  // 1. Cek breakdown selectedServices atau items dari database
  const items = order.selectedServices || (order as any).items || [];
  if (items.length > 0) {
    const hasWash = items.some((s: any) => {
      if (s.item_type === 'product') return false;
      const id = s.id || s.service_id || '';
      const name = (s.name || s.item_name || '').toLowerCase();
      return (
        id === 'wash_wet' ||
        id === 'wash_dry' ||
        id === 'wash_iron' ||
        id === 'drop_off_wash' ||
        id === 'drop_off_wash_dry' ||
        id === 'bedcover_small' ||
        id === 'bedcover_large' ||
        id === 'blanket' ||
        name.includes('cuci') ||
        name.includes('wash')
      );
    });
    if (hasWash) return true;
  }

  // 2. Fallback berdasarkan serviceType atau serviceName utama
  const st = (order.serviceType || (order as any).service_type || '').toLowerCase();
  const sn = (order.serviceName || (order as any).service_name || '').toLowerCase();

  if (['iron_only', 'iron_regular', 'iron_express', 'dry_only', 'drop_off_dry'].includes(st)) {
    return false;
  }

  const isDropOff = matchesDropOffText(st) || matchesDropOffText(sn);

  return (
    ['wash_wet', 'wash_dry', 'wash_iron', 'drop_off_wash', 'drop_off_wash_dry', 'bedcover_small', 'bedcover_large', 'blanket'].includes(st) ||
    sn.includes('cuci') ||
    sn.includes('wash') ||
    isDropOff
  );
};

/**
 * Helper internal untuk parsing angka numerik secara aman dan presisi.
 */
const toSafeNum = (val: any, fallback = 0): number => {
  if (val === null || val === undefined || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(num) ? num : fallback;
};

/**
 * Menghitung nilai nominal jasa Drop-Off dari suatu pesanan laundry secara presisi.
 * HANYA menghitung nominal jasa Drop-Off yang valid:
 * 1. Mengakumulasi subtotal item layanan Drop-Off (bukan produk retail) dari rincian selectedServices / items.
 * 2. Atau mengambil nominal dropOffFee eksplisit pada pesanan.
 * 3. Tidak pernah mengambil total tagihan laundry atau kuantitas layanan lain.
 */
export const getOrderDropOffRevenue = (order: Partial<LaundryOrder> | any): number => {
  if (!order || order.status === 'canceled') return 0;

  // 1. Cek rincian selectedServices atau items pesanan
  const items = order.selectedServices || (order as any).selected_services || (order as any).items || [];
  if (Array.isArray(items) && items.length > 0) {
    const dropServices = items.filter((s: any) => {
      if (!s) return false;
      // Retail products (sabun, deterjen, pewangi, minuman, snack) BUKAN jasa drop-off
      if (s.item_type === 'product' || s.itemType === 'product') return false;

      const sId = String(s.id || s.service_id || '').toLowerCase();
      const sName = String(s.name || s.item_name || '').toLowerCase();
      const sCat = String(s.category || '').toLowerCase();
      const sCode = String(s.code || '').toLowerCase();

      return (
        matchesDropOffText(sId) ||
        matchesDropOffText(sName) ||
        matchesDropOffText(sCat) ||
        matchesDropOffText(sCode)
      );
    });

    if (dropServices.length > 0) {
      return dropServices.reduce((sum: number, s: any) => {
        const qty = Math.max(1, toSafeNum(s.quantity ?? s.qty, 1));
        const price = Math.max(0, toSafeNum(s.price ?? s.unit_price ?? s.unitPrice, 0));
        let amount = toSafeNum(s.amount ?? s.subtotal, NaN);
        if (!Number.isFinite(amount) || amount <= 0) {
          amount = qty * price;
        }
        return sum + (Number.isFinite(amount) && amount > 0 ? amount : 0);
      }, 0);
    }
  }

  // 2. Jika terdapat dropOffFee eksplisit pada pesanan
  const dropOffFee = toSafeNum(order.dropOffFee ?? (order as any).drop_off_fee, 0);
  if (dropOffFee > 0) {
    return dropOffFee;
  }

  // 3. Fallback jika tidak ada item drop-off terpisah namun header pesanan menandai Drop-Off
  const sn = String(order.serviceName || (order as any).service_name || '').toLowerCase();
  const st = String(order.serviceType || (order as any).service_type || '').toLowerCase();
  if (matchesDropOffText(sn) || matchesDropOffText(st)) {
    const unitPrice = toSafeNum(order.unitPrice ?? (order as any).unit_price, 0);
    if (unitPrice > 0) return unitPrice;
    const baseAmount = toSafeNum(order.baseAmount ?? (order as any).base_amount, 0);
    if (baseAmount > 0) return baseAmount;
  }

  return 0;
};

/**
 * Menampilkan ringkasan seluruh paket layanan pesanan secara lengkap dan detail.
 * Menggabungkan seluruh item layanan aktif (selain produk retail seperti sabun & pewangi),
 * mencegah nama layanan terpukul rata menjadi Cuci Basah jika pesanan sebenarnya mencakup Cuci Kering atau multi-paket.
 */
export const getOrderDropOffServiceDisplay = (order: Partial<LaundryOrder> | any): string => {
  if (!order) return '-';

  const rawServices = (order.selectedServices || (order as any).selected_services || (order as any).items || []);
  if (Array.isArray(rawServices) && rawServices.length > 0) {
    const serviceItems = rawServices.filter((s: any) => {
      if (!s) return false;
      const itemType = s.item_type || s.itemType;
      return itemType !== 'product';
    });

    if (serviceItems.length > 0) {
      return serviceItems.map((s: any) => {
        const name = String(s.name || s.item_name || '').trim();
        const qty = toSafeNum(s.quantity ?? s.qty, 1);
        return qty > 1 ? `${qty}x ${name}` : name;
      }).filter(Boolean).join(' + ');
    }
  }

  return order.serviceName || (order as any).service_name || 'Layanan Laundry';
};

/**
 * Mendeteksi apakah pesanan bertipe Drop-Off.
 * Pesanan dianggap Drop-Off jika memiliki nominal jasa Drop-Off yang valid (> 0).
 */
export const isDropOffOrder = (order: Partial<LaundryOrder> | any): boolean => {
  if (!order || order.status === 'canceled') return false;
  return getOrderDropOffRevenue(order) > 0;
};

/**
 * Titik penanda (baseline cutoff) pembersihan saldo drop-off lama sebelum revisi.
 * Transaksi drop-off yang dibuat sebelum titik ini dianggap telah diselesaikan / diambil
 * secara manual sebelum fitur pencatatan otomatis diaktifkan.
 */
export const DROPOFF_RESET_BASELINE_ISO = '2026-11-28T00:00:00+07:00';
export const DROPOFF_RESET_BASELINE_TS = new Date(DROPOFF_RESET_BASELINE_ISO).getTime();

export const DROPOFF_STORAGE_KEYS = {
  RESET_CHECKPOINT: 'washly_dropoff_reset_checkpoint',
} as const;

/**
 * Helper untuk parsing tanggal pesanan / penarikan menjadi epoch timestamp (ms) yang aman & robust.
 */
export const parseSafeTimestamp = (dateInput?: string | number | Date | null): number => {
  if (!dateInput) return NaN;
  if (typeof dateInput === 'number') return dateInput;
  if (dateInput instanceof Date) return dateInput.getTime();
  if (typeof dateInput === 'string') {
    const s = dateInput.trim();
    if (!s) return NaN;
    // Standardize ISO string jika spasi memisahkan tanggal dan jam
    const normalized = s.includes(' ') && !s.includes('T') ? s.replace(' ', 'T') : s;
    const ts = new Date(normalized).getTime();
    if (!Number.isNaN(ts)) return ts;
  }
  return new Date(dateInput as any).getTime();
};

/**
 * Mengambil checkpoint baseline reset yang tersimpan di localStorage atau fallback ke konstanta global.
 * Menjamin sinkronisasi yang 100% konsisten antara storage.ts, OverviewTab, dan DropOffCommissionTab.
 */
export const getDropOffResetCheckpoint = (): string => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = window.localStorage.getItem(DROPOFF_STORAGE_KEYS.RESET_CHECKPOINT);
      if (saved && !Number.isNaN(new Date(saved).getTime())) {
        return saved;
      }
    } catch {}
  }
  return DROPOFF_RESET_BASELINE_ISO;
};

/**
 * Menyimpan checkpoint baseline reset baru ke localStorage jika diperlukan.
 */
export const setDropOffResetCheckpoint = (checkpointIso: string): void => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(DROPOFF_STORAGE_KEYS.RESET_CHECKPOINT, checkpointIso);
    } catch (e) {
      console.warn('[orderWorkflow] Gagal menyimpan checkpoint reset drop-off:', e);
    }
  }
};

/**
 * Mengambil timestamp (ms) dari penarikan uang drop-off terakhir atau titik reset baseline.
 * Selalu mengembalikan nilai >= DROPOFF_RESET_BASELINE_TS sehingga saldo lama tidak nyangkut.
 */
export const getLastDropOffWithdrawalTimestamp = (
  withdrawals: DropOffWithdrawal[] = [],
  customBaselineIso?: string
): number => {
  const baselineIso = customBaselineIso || getDropOffResetCheckpoint();
  let maxTs: number = parseSafeTimestamp(baselineIso);
  if (Number.isNaN(maxTs) || maxTs <= 0) {
    maxTs = DROPOFF_RESET_BASELINE_TS;
  }

  for (const w of withdrawals) {
    const rawTs = w.createdAt ? parseSafeTimestamp(w.createdAt) : NaN;
    let ts: number;
    if (!Number.isNaN(rawTs) && rawTs > 0) {
      ts = rawTs;
    } else if (w.date && typeof w.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.date.trim())) {
      const [y, m, d] = w.date.trim().split('-').map(Number);
      // Fallback untuk catatan legacy tanpa jam: gunakan awal hari (bukan 23:59:59) agar transaksi baru di hari yang sama tidak terblokir
      ts = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    } else if (w.date) {
      ts = parseSafeTimestamp(w.date);
    } else {
      continue;
    }

    if (!Number.isNaN(ts) && ts > maxTs) {
      maxTs = ts;
    }
  }
  return maxTs;
};

/**
 * Mengembalikan daftar pesanan Drop-Off aktif (belum ditarik oleh karyawan).
 * Tidak reset otomatis tiap pergantian hari; hanya reset setelah penarikan dilakukan.
 * Pesanan sebelum titik reset baseline atau pesanan yang sudah ditarik tidak dihitung.
 */
export const getActiveDropOffOrders = (
  orders: LaundryOrder[],
  withdrawals: DropOffWithdrawal[] = [],
  customBaselineIso?: string
): LaundryOrder[] => {
  const baselineIso = customBaselineIso || getDropOffResetCheckpoint();
  let baselineTs = parseSafeTimestamp(baselineIso);
  if (Number.isNaN(baselineTs) || baselineTs <= 0) {
    baselineTs = DROPOFF_RESET_BASELINE_TS;
  }

  return orders.filter((order) => {
    if (!order || order.status === 'canceled' || !isDropOffOrder(order)) return false;
    const orderTs = parseSafeTimestamp(order.createdAt);
    if (Number.isNaN(orderTs) || orderTs <= 0) return false;
    if (orderTs < baselineTs) return false;
    // Jika pesanan sudah pernah ditarik / dicairkan, jangan dimasukkan ke pesanan aktif
    if (isOrderWithdrawn(order, withdrawals)) return false;
    return true;
  });
};

/**
 * Menghitung total omset Drop-Off aktif yang belum ditarik oleh karyawan.
 */
export const getActiveDropOffRevenue = (
  orders: LaundryOrder[],
  withdrawals: DropOffWithdrawal[] = [],
  customBaselineIso?: string
): number => {
  return getActiveDropOffOrders(orders, withdrawals, customBaselineIso).reduce(
    (sum, order) => sum + getOrderDropOffRevenue(order),
    0
  );
};

export interface DropOffPeriodInfo {
  startTs: number;
  startDate: Date;
  endDate: Date;
  startDateFormatted: string;
  endDateFormatted: string;
  periodText: string;
}

/**
 * Format tanggal dalam format singkat Indonesia: "28 Nov 2026"
 */
export const formatDropOffDateShort = (dateInput: Date | number | string): string => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Mengembalikan informasi rentang periode aktif perhitungan Drop-Off:
 * 1. Jika ada transaksi drop-off aktif belum ditarik: mengikuti tanggal transaksi aktif tersebut (misal "30 Nov 2026").
 * 2. Jika seluruh transaksi sudah ditarik (saldo Rp 0): otomatis berganti ke tanggal penarikan terakhir / hari ini.
 */
export const getActiveDropOffPeriod = (
  withdrawals: DropOffWithdrawal[] = [],
  activeOrdersInput?: LaundryOrder[] | string,
  customBaselineIso?: string,
  endDateInput?: Date | number | string
): DropOffPeriodInfo => {
  let activeOrders: LaundryOrder[] = [];
  let baseline = customBaselineIso;
  let endInput = endDateInput;

  if (Array.isArray(activeOrdersInput)) {
    activeOrders = activeOrdersInput;
  } else if (typeof activeOrdersInput === 'string') {
    baseline = activeOrdersInput;
  }

  // 1. Jika ada transaksi aktif yang belum dicairkan, tampilkan rentang transaksi aktif tersebut
  if (activeOrders.length > 0) {
    const orderTimestamps = activeOrders
      .map((o) => parseSafeTimestamp(o.createdAt))
      .filter((ts) => !Number.isNaN(ts) && ts > 0);

    if (orderTimestamps.length > 0) {
      const minTs = Math.min(...orderTimestamps);
      const maxTs = Math.max(...orderTimestamps);
      const minDate = new Date(minTs);
      const maxDate = new Date(maxTs);

      const startDateFormatted = formatDropOffDateShort(minDate);
      const endDateFormatted = formatDropOffDateShort(maxDate);

      const periodText =
        startDateFormatted === endDateFormatted
          ? startDateFormatted
          : `${startDateFormatted} s.d. ${endDateFormatted}`;

      return {
        startTs: minTs,
        startDate: minDate,
        endDate: maxDate,
        startDateFormatted,
        endDateFormatted,
        periodText,
      };
    }
  }

  // 2. Jika tidak ada transaksi aktif (saldo Rp 0 / baru saja diambil):
  // Periode otomatis bergeser ke cutoff penarikan terakhir atau hari ini (bukan mengunci ke tanggal lama sebelum penarikan)
  const now = endInput ? new Date(endInput) : new Date();
  const nowFmt = formatDropOffDateShort(now);

  if (withdrawals.length > 0) {
    const lastWithdrawalTs = getLastDropOffWithdrawalTimestamp(withdrawals, baseline);
    const lastDate =
      !Number.isNaN(lastWithdrawalTs) && lastWithdrawalTs > 0
        ? new Date(lastWithdrawalTs)
        : now;
    const lastDateFmt = formatDropOffDateShort(lastDate);
    const periodText = lastDateFmt === nowFmt ? nowFmt : `${lastDateFmt} s.d. ${nowFmt}`;

    return {
      startTs: lastDate.getTime(),
      startDate: lastDate,
      endDate: now,
      startDateFormatted: lastDateFmt,
      endDateFormatted: nowFmt,
      periodText,
    };
  }

  // 3. Fallback jika belum pernah ada penarikan sama sekali
  const startTs = getLastDropOffWithdrawalTimestamp(withdrawals, baseline);
  const startDate = new Date(startTs);
  const startDateFormatted = formatDropOffDateShort(startDate);
  const periodText =
    startDateFormatted === nowFmt
      ? nowFmt
      : `${startDateFormatted} s.d. ${nowFmt}`;

  return {
    startTs,
    startDate,
    endDate: now,
    startDateFormatted,
    endDateFormatted: nowFmt,
    periodText,
  };
};

/**
 * Format rentang tanggal singkat untuk tampilan label:
 * Contoh: "28 Nov 2026 s.d. 30 Nov 2026" atau "30 Nov 2026" jika tanggal sama.
 */
export const formatDateRangeDisplay = (startDateStr: string, endDateStr: string): string => {
  if (!startDateStr && !endDateStr) return '-';
  if (!startDateStr) return formatDropOffDateShort(endDateStr);
  if (!endDateStr) return formatDropOffDateShort(startDateStr);

  const startFmt = formatDropOffDateShort(startDateStr);
  const endFmt = formatDropOffDateShort(endDateStr);

  return startFmt === endFmt ? startFmt : `${startFmt} s.d. ${endFmt}`;
};

/**
 * Parsing batas waktu rentang tanggal dari awal hari 00:00:00.000 s.d. akhir hari 23:59:59.999
 * Berdasarkan waktu lokal toko (WIB).
 */
export const parseDateRangeBounds = (
  startDateStr: string,
  endDateStr: string
): { startTs: number; endTs: number; startDateStr: string; endDateStr: string; periodText: string } => {
  const safeStart = startDateStr?.trim() || toLocalDateString();
  const safeEnd = endDateStr?.trim() || safeStart;

  // Pastikan urutan tanggal valid (jika start > end, tukar secara otomatis)
  const [sy, sm, sd] = safeStart.split('-').map(Number);
  const [ey, em, ed] = safeEnd.split('-').map(Number);

  let rawStartTs = new Date(sy, sm - 1, sd, 0, 0, 0, 0).getTime();
  let rawEndTs = new Date(ey, em - 1, ed, 23, 59, 59, 999).getTime();

  let resolvedStartStr = safeStart;
  let resolvedEndStr = safeEnd;

  if (rawStartTs > rawEndTs) {
    const tempTs = rawStartTs;
    rawStartTs = new Date(ey, em - 1, ed, 0, 0, 0, 0).getTime();
    rawEndTs = new Date(sy, sm - 1, sd, 23, 59, 59, 999).getTime();
    resolvedStartStr = safeEnd;
    resolvedEndStr = safeStart;
  }

  const periodText = formatDateRangeDisplay(resolvedStartStr, resolvedEndStr);

  return {
    startTs: rawStartTs,
    endTs: rawEndTs,
    startDateStr: resolvedStartStr,
    endDateStr: resolvedEndStr,
    periodText,
  };
};

/**
 * Mengambil daftar pesanan Drop-Off yang valid dalam rentang tanggal tertentu (00:00:00 s.d. 23:59:59).
 */
export const getDropOffOrdersByDateRange = (
  orders: LaundryOrder[],
  startDateStr: string,
  endDateStr: string
): LaundryOrder[] => {
  const { startTs, endTs } = parseDateRangeBounds(startDateStr, endDateStr);

  return orders.filter((order) => {
    if (!order || order.status === 'canceled') return false;
    if (!isDropOffOrder(order)) return false;

    const orderTs = parseSafeTimestamp(order.createdAt);
    if (Number.isNaN(orderTs) || orderTs <= 0) return false;

    return orderTs >= startTs && orderTs <= endTs;
  });
};

/**
 * Mengecek apakah suatu pesanan drop-off sudah pernah dicairkan / diambil oleh karyawan.
 * Mencegah transaksi yang sudah ditarik terhitung ulang di pengambilan berikutnya.
 */
export const isOrderWithdrawn = (
  order: LaundryOrder,
  withdrawals: DropOffWithdrawal[]
): boolean => {
  if (!order || !order.id) return false;
  const orderTs = parseSafeTimestamp(order.createdAt);

  for (const w of withdrawals) {
    // 1. Cek daftar orderIds yang tersimpan spesifik di catatan penarikan
    if (Array.isArray(w.orderIds) && w.orderIds.length > 0) {
      if (w.orderIds.includes(order.id)) {
        return true;
      }
      continue;
    }

    // 2. Jika waktu pesanan dibuat setelah waktu penarikan, pesanan belum ditarik oleh penarikan ini
    const wTs = parseSafeTimestamp(w.createdAt || w.date);
    if (!Number.isNaN(wTs) && orderTs > wTs) {
      continue;
    }

    // 3. Cek apakah tanggal pesanan berada dalam cakupan startDate & endDate penarikan
    const orderDate = toLocalDateString(order.createdAt);
    if (w.startDate && w.endDate && orderDate) {
      if (orderDate >= w.startDate && orderDate <= w.endDate) {
        return true;
      }
    } else if (!Number.isNaN(wTs) && orderTs <= wTs) {
      // 4. Fallback penarikan legacy sebelum fitur rentang tanggal
      return true;
    }
  }

  return false;
};

export interface PeriodDropOffCommissionResult {
  totalPeriodDropOff: number;      // 100% total omset drop-off pada rentang tanggal
  remainingDropOff: number;        // Sisa omset drop-off yang belum ditarik (menjadi 0 saat sudah diambil)
  employeeShare: number;           // 50% hasil bagi 2 untuk hak karyawan
  outletShare: number;             // 50% untuk kas operasional toko
  orderCount: number;              // Jumlah seluruh pesanan drop-off dalam periode
  withdrawnCount: number;          // Jumlah pesanan yang sudah dicairkan
  unwithdrawnCount: number;        // Jumlah pesanan yang belum dicairkan
  alreadyWithdrawnAmount: number;  // Nominal yang sudah dicairkan pada periode ini
  remainingEmployeeShare: number;  // Sisa hak karyawan yang belum dicairkan
  isFullyWithdrawn: boolean;       // Status apakah sudah lunas dicairkan
  periodText: string;              // "28 Nov 2026 s.d. 30 Nov 2026"
  startDateStr: string;
  endDateStr: string;
  orders: LaundryOrder[];          // Seluruh pesanan drop-off dalam periode
  unwithdrawnOrders: LaundryOrder[];// Pesanan yang belum dicairkan
}

/**
 * Menghitung detail komisi Drop-Off pada rentang tanggal terpilih:
 * - Menghitung total omset murni drop-off
 * - Menghitung hasil bagi 2 (50% Karyawan & 50% Toko)
 * - Menghitung status apakah sudah ditarik atau belum secara presisi
 */
export const calculatePeriodDropOffCommission = (
  orders: LaundryOrder[],
  withdrawals: DropOffWithdrawal[],
  startDateStr: string,
  endDateStr: string
): PeriodDropOffCommissionResult => {
  const { startDateStr: resStart, endDateStr: resEnd, periodText } = parseDateRangeBounds(startDateStr, endDateStr);
  const periodOrders = getDropOffOrdersByDateRange(orders, resStart, resEnd);

  // Total Omset Drop-Off (100%)
  const totalPeriodDropOff = periodOrders.reduce((sum, o) => sum + getOrderDropOffRevenue(o), 0);

  // Hasil Bagi 2: 50% Karyawan & 50% Toko (pembulatan bulat presisi tanpa desimal sen)
  const employeeShare = Math.round(totalPeriodDropOff / 2);
  const outletShare = totalPeriodDropOff - employeeShare;

  // Identifikasi pesanan yang belum ditarik
  const unwithdrawnOrders = periodOrders.filter((o) => !isOrderWithdrawn(o, withdrawals));
  const unwithdrawnGross = unwithdrawnOrders.reduce((sum, o) => sum + getOrderDropOffRevenue(o), 0);
  const remainingEmployeeShare = Math.round(unwithdrawnGross / 2);

  // Nominal yang sudah ditarik
  const alreadyWithdrawnAmount = Math.max(0, employeeShare - remainingEmployeeShare);
  const isFullyWithdrawn = totalPeriodDropOff > 0 && remainingEmployeeShare <= 0;

  return {
    totalPeriodDropOff,
    remainingDropOff: isFullyWithdrawn ? 0 : unwithdrawnGross,
    employeeShare,
    outletShare,
    orderCount: periodOrders.length,
    withdrawnCount: periodOrders.length - unwithdrawnOrders.length,
    unwithdrawnCount: unwithdrawnOrders.length,
    alreadyWithdrawnAmount,
    remainingEmployeeShare,
    isFullyWithdrawn,
    periodText,
    startDateStr: resStart,
    endDateStr: resEnd,
    orders: periodOrders,
    unwithdrawnOrders,
  };
};

/**
 * Mendeteksi apakah pesanan memerlukan proses pengeringan mesin (dryer).
 */
export const needsDrying = (order: LaundryOrder): boolean => {
  if (!order) return false;

  const items = order.selectedServices || (order as any).items || [];
  const sn = (order.serviceName || (order as any).service_name || '').toLowerCase();
  const st = order.serviceType || (order as any).service_type || '';

  // Layanan cuci basah murni tidak perlu mesin pengering
  if (
    (st === 'wash_wet' || sn.includes('cuci basah')) &&
    !sn.includes('kering') &&
    !sn.includes('dry')
  ) {
    return false;
  }

  // 1. Cek breakdown selectedServices atau items dari database
  if (items.length > 0) {
    const hasDryer = items.some((s: any) => {
      if (s.item_type === 'product') return false;
      const id = s.id || s.service_id || '';
      const name = (s.name || s.item_name || '').toLowerCase();
      return (
        id === 'dry_only' ||
        id === 'wash_dry' ||
        id === 'wash_iron' ||
        id === 'drop_off_dry' ||
        id === 'drop_off_wash_dry' ||
        id === 'bedcover_small' ||
        id === 'bedcover_large' ||
        id === 'blanket' ||
        name.includes('kering') ||
        name.includes('dry')
      );
    });
    if (hasDryer) return true;
  }

  if (['iron_only', 'iron_regular', 'iron_express', 'wash_wet', 'drop_off_wash'].includes(st)) {
    return false;
  }

  const isDropOff = matchesDropOffText(st) || matchesDropOffText(sn);

  return (
    ['wash_dry', 'wash_iron', 'dry_only', 'drop_off_dry', 'drop_off_wash_dry', 'bedcover_small', 'bedcover_large', 'blanket'].includes(st) ||
    sn.includes('kering') ||
    sn.includes('dry') ||
    isDropOff
  );
};

/**
 * Mendeteksi apakah pesanan memerlukan proses setrika/gosok.
 */
export const needsIroning = (order: LaundryOrder): boolean => {
  if (!order) return false;

  const items = order.selectedServices || (order as any).items || [];
  // 1. Cek breakdown selectedServices atau items dari database jika tersedia (sumber kebenaran paling akurat dari kasir)
  if (items.length > 0) {
    const hasIron = items.some((s: any) => {
      if (s.item_type === 'product') return false;
      const id = s.id || s.service_id || '';
      const name = (s.name || s.item_name || '').toLowerCase();
      return (
        id === 'iron_regular' ||
        id === 'iron_express' ||
        id === 'iron_only' ||
        id === 'wash_iron' ||
        name.includes('setrika') ||
        name.includes('gosok') ||
        name.includes('iron')
      );
    });
    if (hasIron) return true;
  }

  const st = order.serviceType || (order as any).service_type || '';
  const sn = (order.serviceName || (order as any).service_name || '').toLowerCase();

  // 2. Jika jenis layanan secara eksplisit hanya cuci / kering / drop off tanpa kata setrika/gosok
  const isExplicitNonIronService =
    ['wash_wet', 'dry_only', 'wash_dry', 'drop_off_wash', 'drop_off_dry', 'drop_off_wash_dry'].includes(st) &&
    !sn.includes('setrika') &&
    !sn.includes('gosok') &&
    !sn.includes('iron');

  if (isExplicitNonIronService) {
    return false;
  }

  // 3. Cek apakah kode service atau nama layanan mencantumkan setrika/gosok
  if (
    ['iron_regular', 'iron_express', 'iron_only', 'wash_iron'].includes(st) ||
    sn.includes('setrika') ||
    sn.includes('gosok') ||
    sn.includes('iron')
  ) {
    return true;
  }

  // 4. Fallback ke properti boolean ironOption
  const ironOpt = order.ironOption ?? (order as any).iron_option;
  return ironOpt === true;
};

/**
 * Mengembalikan urutan langkah proses produksi yang harus dilalui oleh pesanan.
 */
export const getOrderWorkflowSteps = (order: LaundryOrder): OrderStatus[] => {
  const steps: OrderStatus[] = ['received'];

  const wash = needsWashing(order);
  const dry = needsDrying(order);
  const iron = needsIroning(order);

  if (wash) steps.push('washing');
  if (dry) steps.push('drying');
  if (iron) steps.push('ironing');

  steps.push('ready');
  steps.push('completed');

  return steps;
};

/**
 * Mendapatkan status berikutnya serta label tombol aksi cepat yang dinamis sesuai jenis layanan.
 */
export const getNextOrderStatus = (order: LaundryOrder): WorkflowAction => {
  const steps = getOrderWorkflowSteps(order);
  const currentIndex = steps.indexOf(order.status);

  // Jika status tidak ada di urutan (atau sudah completed/canceled)
  if (currentIndex === -1 || currentIndex >= steps.length - 1) {
    return { nextStatus: null, actionLabel: 'Selesai' };
  }

  const nextStatus = steps[currentIndex + 1];

  let actionLabel = 'Lanjut';
  switch (nextStatus) {
    case 'washing':
      actionLabel = 'Mulai Cuci';
      break;
    case 'drying':
      actionLabel = order.status === 'received' ? 'Mulai Keringkan' : 'Ke Pengering';
      break;
    case 'ironing':
      actionLabel = 'Mulai Setrika';
      break;
    case 'ready':
      actionLabel = 'Siap Diambil';
      break;
    case 'completed':
      actionLabel = 'Selesai / Diambil';
      break;
  }

  return { nextStatus, actionLabel };
};

/**
 * Helper untuk mendeteksi apakah item retail termasuk kategori Sabun / Deterjen
 */
export const isSoapItem = (item?: { name?: string; category?: string } | null): boolean => {
  if (!item) return false;
  const c = (item.category || '').toLowerCase();
  const n = (item.name || '').toLowerCase();
  return (
    c === 'soap' || c === 'sabun' || c === 'detergent' || c === 'deterjen' ||
    n.includes('sabun') || n.includes('deterjen') || n.includes('detergent') ||
    n.includes('rinso') || n.includes('daia') || n.includes('boom') ||
    n.includes('attack') || n.includes('softergent') || n.includes('vanish') ||
    n.includes('soklin') || n.includes('bukrim')
  );
};

/**
 * Helper untuk mendeteksi apakah item retail termasuk kategori Pewangi / Parfum / Softener
 */
export const isPerfumeItem = (item?: { name?: string; category?: string } | null): boolean => {
  if (!item) return false;
  if (isSoapItem(item)) return false;
  const c = (item.category || '').toLowerCase();
  const n = (item.name || '').toLowerCase();
  return (
    c === 'perfume' || c === 'parfum' || c === 'pewangi' || c === 'softener' || c === 'pelicin' ||
    n.includes('parfum') || n.includes('pewangi') || n.includes('pelicin') ||
    n.includes('downy') || n.includes('molto') || n.includes('kispray') ||
    n.includes('softener') || n.includes('trika') || n.includes('rapika') ||
    n.includes('comfort')
  );
};

/**
 * Mengurutkan produk retail dengan prioritas mutlak:
 * 1. Sabun / Deterjen paling depan (diurutkan A-Z)
 * 2. Pewangi / Parfum posisi kedua (diurutkan A-Z)
 * 3. Produk lainnya (Minuman, Snack, dll) di belakangnya diurutkan abjad (A-Z)
 */
export const sortRetailProductsWithSoapAndPerfumePriority = <T extends { name?: string; category?: string }>(
  items: T[]
): T[] => {
  return [...items].sort((a, b) => {
    const aSoap = isSoapItem(a);
    const bSoap = isSoapItem(b);
    if (aSoap && !bSoap) return -1;
    if (!aSoap && bSoap) return 1;

    const aPerfume = isPerfumeItem(a);
    const bPerfume = isPerfumeItem(b);
    if (aPerfume && !bPerfume) return -1;
    if (!aPerfume && bPerfume) return 1;

    return (a.name || '').localeCompare(b.name || '', 'id', { sensitivity: 'base' });
  });
};

/**
 * Helper untuk mendeteksi apakah suatu layanan adalah layanan Gosok / Setrika
 * (misalnya Gosok Reguler, Gosok Express, Setrika Saja, dll)
 */
export const isIronServiceItem = (
  s?: { id?: string; name?: string; category?: string; code?: string; description?: string } | null
): boolean => {
  if (!s) return false;
  const id = (s.id || '').toLowerCase();
  const name = (s.name || '').toLowerCase();
  const category = (s.category || '').toLowerCase();
  const code = (s.code || '').toLowerCase();
  const description = (s.description || '').toLowerCase();

  return (
    id === 'iron_regular' ||
    id === 'iron_express' ||
    id === 'iron_only' ||
    name.includes('gosok') ||
    name.includes('setrika') ||
    category.includes('gosok') ||
    category.includes('setrika') ||
    code.includes('gosok') ||
    code.includes('setrika') ||
    description.includes('gosok') ||
    description.includes('setrika')
  );
};


