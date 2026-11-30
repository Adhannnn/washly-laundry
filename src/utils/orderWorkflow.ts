import { DropOffWithdrawal, LaundryOrder, OrderStatus } from '../types';

export interface WorkflowAction {
  nextStatus: OrderStatus | null;
  actionLabel: string;
}

/**
 * Pola regex komprehensif untuk mendeteksi variasi kata Drop-Off:
 * - "drop off", "drop-off", "dropoff", "drop_off", "drop"
 * - "titip", "titipan"
 */
export const DROPOFF_REGEX = /\b(drop[\s_-]?off|drop_off|dropoff|drop|titip(an)?)\b/i;

export const matchesDropOffText = (text?: string | null): boolean => {
  if (!text || typeof text !== 'string') return false;
  const clean = text.trim();
  if (!clean) return false;
  // Opsi default 'customer_drop' adalah penanda antar sendiri, bukan layanan drop-off
  if (clean.toLowerCase() === 'customer_drop') return false;
  return DROPOFF_REGEX.test(clean);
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

  const isDropOff = st.includes('drop_off') || st.includes('dropoff') || sn.includes('drop off') || sn.includes('drop-off') || sn.includes('dropoff');

  return (
    ['wash_wet', 'wash_dry', 'wash_iron', 'drop_off_wash', 'drop_off_wash_dry', 'bedcover_small', 'bedcover_large', 'blanket'].includes(st) ||
    sn.includes('cuci') ||
    sn.includes('wash') ||
    isDropOff
  );
};

/**
 * Mendeteksi apakah pesanan bertipe Drop-Off (layanan titip/antar-jemput).
 */
export const isDropOffOrder = (order: Partial<LaundryOrder> | any): boolean => {
  if (!order) return false;

  const ot = (order.orderType || order.order_type || '').toLowerCase();
  if (ot === 'drop_off' || ot === 'dropoff' || matchesDropOffText(ot)) return true;

  const st = (order.serviceType || order.service_type || '').toLowerCase();
  const sn = (order.serviceName || order.service_name || '').toLowerCase();
  const sc = (order.serviceCategory || order.service_category || '').toLowerCase();
  const notes = (order.notes || '').toLowerCase();

  if (
    matchesDropOffText(st) ||
    matchesDropOffText(sn) ||
    matchesDropOffText(sc) ||
    matchesDropOffText(notes)
  ) {
    return true;
  }

  // Cek breakdown selectedServices atau items pesanan
  const items = order.selectedServices || order.items || [];
  if (Array.isArray(items) && items.length > 0) {
    const hasDropSvc = items.some((s: any) => {
      const sId = (s.id || s.service_id || '').toLowerCase();
      const sName = (s.name || s.item_name || '').toLowerCase();
      const sCat = (s.category || '').toLowerCase();
      const sCode = (s.code || '').toLowerCase();
      const sNotes = (s.notes || '').toLowerCase();
      return (
        matchesDropOffText(sId) ||
        matchesDropOffText(sName) ||
        matchesDropOffText(sCat) ||
        matchesDropOffText(sCode) ||
        matchesDropOffText(sNotes)
      );
    });
    if (hasDropSvc) return true;
  }

  // Lookup fallback ke data master layanan (services) jika ada service ID / code
  try {
    let serviceCache: any[] | null = null;
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem('washly_services');
      if (raw) {
        try {
          serviceCache = JSON.parse(raw);
        } catch {}
      }
    }
    if (Array.isArray(serviceCache) && serviceCache.length > 0) {
      if (st) {
        const foundSvc = serviceCache.find(
          (svc) => svc.id === st || svc.code === st || svc.name.toLowerCase() === sn
        );
        if (
          foundSvc &&
          (matchesDropOffText(foundSvc.name) ||
            matchesDropOffText(foundSvc.category) ||
            matchesDropOffText(foundSvc.code))
        ) {
          return true;
        }
      }
      if (Array.isArray(items) && items.length > 0) {
        for (const item of items) {
          const itId = item.id || item.service_id;
          const foundSvc = serviceCache.find((svc) => svc.id === itId || svc.code === itId);
          if (
            foundSvc &&
            (matchesDropOffText(foundSvc.name) ||
              matchesDropOffText(foundSvc.category) ||
              matchesDropOffText(foundSvc.code))
          ) {
            return true;
          }
        }
      }
    }
  } catch {}

  if (typeof order.dropOffFee === 'number' && order.dropOffFee > 0) return true;
  if (order.dropOffType && order.dropOffType !== 'customer_drop' && order.dropOffType !== 'none') return true;

  return false;
};

/**
 * Menghitung nilai pendapatan jasa Drop-Off dari suatu pesanan laundry.
 * Selaras dengan rumus Omset (nilai jasa laundry di luar retail) untuk pesanan Drop-Off.
 */
export const getOrderDropOffRevenue = (order: Partial<LaundryOrder> | any): number => {
  if (!order || order.status === 'canceled') return 0;
  if (!isDropOffOrder(order)) return 0;

  const total = Number(order.totalAmount ?? order.total_amount ?? 0);
  const retail = Number(order.retailTotal ?? order.retail_total ?? 0);
  const laundryRevenue = Math.max(0, total - retail);

  // 1. Jika pesanan bertipe Drop-Off secara keseluruhan (layanan utama, kurir antar-jemput, order_type, atau notes)
  const ot = (order.orderType || order.order_type || '').toLowerCase();
  const st = (order.serviceType || order.service_type || '').toLowerCase();
  const sn = (order.serviceName || order.service_name || '').toLowerCase();
  const sc = (order.serviceCategory || order.service_category || '').toLowerCase();
  const notes = (order.notes || '').toLowerCase();

  const isOverallDropOff =
    ot === 'drop_off' ||
    ot === 'dropoff' ||
    matchesDropOffText(ot) ||
    matchesDropOffText(st) ||
    matchesDropOffText(sn) ||
    matchesDropOffText(sc) ||
    matchesDropOffText(notes) ||
    (order.dropOffType && order.dropOffType !== 'customer_drop' && order.dropOffType !== 'none');

  if (isOverallDropOff) {
    return laundryRevenue > 0 ? laundryRevenue : total;
  }

  // 2. Jika pesanan campuran yang memiliki rincian add-on layanan Drop-Off
  const items = order.selectedServices || order.items || [];
  if (Array.isArray(items) && items.length > 0) {
    const dropServices = items.filter((s: any) => {
      const sId = (s.id || s.service_id || '').toLowerCase();
      const sName = (s.name || s.item_name || '').toLowerCase();
      const sCat = (s.category || '').toLowerCase();
      const sCode = (s.code || '').toLowerCase();
      const sNotes = (s.notes || '').toLowerCase();
      return (
        matchesDropOffText(sId) ||
        matchesDropOffText(sName) ||
        matchesDropOffText(sCat) ||
        matchesDropOffText(sCode) ||
        matchesDropOffText(sNotes)
      );
    });

    if (dropServices.length > 0) {
      const dropSum = dropServices.reduce(
        (sum: number, s: any) => sum + (Number(s.amount) || Number(s.subtotal) || Number(s.price) || 0),
        0
      );
      if (dropSum > 0) return dropSum;
    }
  }

  // 3. Jika terdapat dropOffFee eksplisit
  if (typeof order.dropOffFee === 'number' && order.dropOffFee > 0) {
    return order.dropOffFee;
  }

  return laundryRevenue > 0 ? laundryRevenue : total;
};

/**
 * Titik penanda (baseline cutoff) pembersihan saldo drop-off lama sebelum revisi.
 * Transaksi drop-off yang dibuat sebelum titik ini dianggap telah diselesaikan / diambil
 * secara manual sebelum fitur pencatatan otomatis diaktifkan.
 */
export const DROPOFF_RESET_BASELINE_ISO = '2026-11-27T00:50:00+07:00';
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
 * Pesanan sebelum titik reset baseline tidak dihitung (saldo awal bersih Rp 0).
 */
export const getActiveDropOffOrders = (
  orders: LaundryOrder[],
  withdrawals: DropOffWithdrawal[] = [],
  customBaselineIso?: string
): LaundryOrder[] => {
  const lastWithdrawalTs = getLastDropOffWithdrawalTimestamp(withdrawals, customBaselineIso);
  return orders.filter((order) => {
    if (order.status === 'canceled' || !isDropOffOrder(order)) return false;
    const orderTs = parseSafeTimestamp(order.createdAt);
    if (Number.isNaN(orderTs)) return false;
    return orderTs > lastWithdrawalTs;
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

  const isDropOff = st.includes('drop_off') || st.includes('dropoff') || sn.includes('drop off') || sn.includes('drop-off') || sn.includes('dropoff');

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


