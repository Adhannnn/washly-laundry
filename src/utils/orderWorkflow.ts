import { LaundryOrder, OrderStatus } from '../types';

export interface WorkflowAction {
  nextStatus: OrderStatus | null;
  actionLabel: string;
}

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
  if (ot === 'drop_off' || ot === 'dropoff' || ot.includes('drop')) return true;

  const st = (order.serviceType || order.service_type || '').toLowerCase();
  const sn = (order.serviceName || order.service_name || '').toLowerCase();
  if (
    st.includes('drop_off') ||
    st.includes('dropoff') ||
    st.includes('drop_') ||
    sn.includes('drop off') ||
    sn.includes('drop-off') ||
    sn.includes('dropoff')
  ) {
    return true;
  }

  // Check selectedServices or items
  const items = order.selectedServices || order.items || [];
  if (Array.isArray(items) && items.length > 0) {
    const hasDropSvc = items.some((s: any) => {
      const sId = (s.id || s.service_id || '').toLowerCase();
      const sName = (s.name || s.item_name || '').toLowerCase();
      const sCat = (s.category || '').toLowerCase();
      return (
        sId.includes('drop_off') ||
        sId.includes('dropoff') ||
        sCat.includes('drop') ||
        sName.includes('drop off') ||
        sName.includes('drop-off') ||
        sName.includes('dropoff')
      );
    });
    if (hasDropSvc) return true;
  }

  if (typeof order.dropOffFee === 'number' && order.dropOffFee > 0) return true;
  if (order.dropOffType && order.dropOffType !== 'customer_drop') return true;

  return false;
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
