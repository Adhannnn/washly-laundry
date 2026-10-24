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

  // Jika ada breakdown selectedServices
  if (order.selectedServices && order.selectedServices.length > 0) {
    return order.selectedServices.some((s) => {
      const id = s.id;
      const name = (s.name || '').toLowerCase();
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
  }

  // Fallback berdasarkan serviceType utama
  const st = order.serviceType;
  const sn = (order.serviceName || '').toLowerCase();

  if (['iron_only', 'iron_regular', 'iron_express', 'dry_only', 'drop_off_dry'].includes(st)) {
    return false;
  }

  return (
    ['wash_wet', 'wash_dry', 'wash_iron', 'drop_off_wash', 'drop_off_wash_dry', 'bedcover_small', 'bedcover_large', 'blanket'].includes(st) ||
    sn.includes('cuci') ||
    sn.includes('wash')
  );
};

/**
 * Mendeteksi apakah pesanan memerlukan proses pengeringan mesin (dryer).
 */
export const needsDrying = (order: LaundryOrder): boolean => {
  if (!order) return false;

  // Layanan cuci basah murni tidak perlu mesin pengering
  const sn = (order.serviceName || '').toLowerCase();
  if (
    (order.serviceType === 'wash_wet' || sn.includes('cuci basah')) &&
    !sn.includes('kering') &&
    !sn.includes('dry') &&
    (!order.selectedServices || order.selectedServices.length <= 1)
  ) {
    return false;
  }

  if (order.selectedServices && order.selectedServices.length > 0) {
    const hasDryer = order.selectedServices.some((s) => {
      const id = s.id;
      const name = (s.name || '').toLowerCase();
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

  const st = order.serviceType;

  if (['iron_only', 'iron_regular', 'iron_express', 'wash_wet', 'drop_off_wash'].includes(st)) {
    return false;
  }

  return (
    ['wash_dry', 'wash_iron', 'dry_only', 'drop_off_dry', 'drop_off_wash_dry', 'bedcover_small', 'bedcover_large', 'blanket'].includes(st) ||
    sn.includes('kering') ||
    sn.includes('dry')
  );
};

/**
 * Mendeteksi apakah pesanan memerlukan proses setrika/gosok.
 */
export const needsIroning = (order: LaundryOrder): boolean => {
  if (!order) return false;

  // 1. Cek breakdown selectedServices jika tersedia (sumber kebenaran paling akurat dari kasir)
  if (order.selectedServices && order.selectedServices.length > 0) {
    return order.selectedServices.some((s) => {
      const id = s.id;
      const name = (s.name || '').toLowerCase();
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
  }

  const st = order.serviceType || '';
  const sn = (order.serviceName || '').toLowerCase();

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
  return order.ironOption === true;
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
