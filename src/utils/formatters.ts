// Utility functions for formatting currency, dates, and WhatsApp messages

import { LaundryOrder, StoreProfile } from '../types';

export const formatRupiah = (amount: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);
};

export const formatNumber = (num: number): string => {
  return new Intl.NumberFormat('id-ID').format(num);
};

export const formatDate = (dateInput: string | Date): string => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateTime = (dateInput: string | Date): string => {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const normalizeWhatsApp = (phone: string): string => {
  let cleaned = phone.replace(/\D/g, '');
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
  
  let retailDetails = '';
  if (order.retailItems && order.retailItems.length > 0) {
    retailDetails = '\n*Item Tambahan:*' + order.retailItems.map(
      item => `\n- ${item.name} (${item.quantity}x): ${formatRupiah(item.totalPrice)}`
    ).join('');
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
• Layanan: ${order.serviceName}
• Berat: ${order.weightKg} kg @ ${formatRupiah(order.unitPrice)}/kg
• Gosok/Setrika: ${order.ironOption ? 'Ya' : 'Tidak (Hanya Cuci/Lipat)'}
• Sabun: ${order.soapOption === 'shop_soap' ? 'Sabun Toko' : 'Bawa Sendiri'}
• Drop-off / Kirim: ${
    order.dropOffType === 'customer_drop'
      ? 'Antar Sendiri'
      : order.dropOffType === 'courier_pickup'
      ? 'Jemput Toko'
      : 'Antar ke Rumah'
  }
• Express: ${order.isExpress ? 'Ya (Kilat)' : 'Reguler'}
${retailDetails}
----------------------------------------
*RINCIAN BIAYA:*
• Biaya Cuci: ${formatRupiah(order.baseAmount)}
${order.soapFee > 0 ? `• Biaya Sabun: ${formatRupiah(order.soapFee)}\n` : ''}${order.dropOffFee > 0 ? `• Biaya Drop-off: ${formatRupiah(order.dropOffFee)}\n` : ''}${order.expressFee > 0 ? `• Biaya Express: ${formatRupiah(order.expressFee)}\n` : ''}${order.retailTotal > 0 ? `• Retail/Minuman: ${formatRupiah(order.retailTotal)}\n` : ''}${order.discount > 0 ? `• Diskon: -${formatRupiah(order.discount)}\n` : ''}*TOTAL:* *${formatRupiah(order.totalAmount)}*
*Metode Bayar:* ${order.paymentMethod.toUpperCase()} (${statusBayar})
----------------------------------------
*Estimasi Selesai:* ${formatDateTime(order.estimatedCompletionAt)}
${order.notes ? `*Catatan Khusus:* ${order.notes}\n` : ''}
${store.receiptFooterMessage || 'Terima kasih telah mempercayakan pakaian Anda kepada kami!'}
`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
};

export const generateReadyWhatsAppUrl = (
  order: LaundryOrder,
  store: StoreProfile
): string => {
  const phone = normalizeWhatsApp(order.customerPhone);
  const statusBayar = order.paymentStatus === 'paid' 
    ? '✅ Sudah Lunas' 
    : `⚠️ Belum Lunas (Mohon siapkan uang pas: *${formatRupiah(order.totalAmount)}*)`;

  const message = `Halo Kak *${order.customerName}* 👋

Kabar gembira! Cucian pakaian Anda di *${store.storeName}* dengan No. Nota *${order.invoiceNo}* (*${order.weightKg} kg* - ${order.serviceName}) sudah *SELESAI & WANGI* ✨

Status Pembayaran: ${statusBayar}

Silakan diambil di outlet kami:
📍 ${store.address}

Terima kasih banyak! 🙏`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
};
