import React from 'react';
import {
  X,
  Send,
  CheckCircle2,
} from 'lucide-react';
import { LaundryOrder, StoreProfile } from '../../types';
import {
  formatRupiah,
  formatDateTime,
  generateWhatsAppReceiptUrl,
} from '../../utils/formatters';

interface ReceiptModalProps {
  order: LaundryOrder | null;
  storeProfile: StoreProfile;
  initialMode?: 'receipt' | 'tag';
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  storeProfile,
  onClose,
}) => {
  if (!order) return null;

  const waUrl = generateWhatsAppReceiptUrl(order, storeProfile);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Header / Success Badge */}
        <div className="bg-slate-900 p-5 text-white text-center relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto mb-2">
            <CheckCircle2 size={22} strokeWidth={2.5} />
          </div>
          <h3 className="text-base font-black tracking-tight">Transaksi Berhasil Dicatat</h3>
          <p className="text-xs text-slate-400 font-mono mt-0.5">
            {order.invoiceNo}
          </p>
        </div>

        {/* Printable Struk Kasir / Customer Receipt */}
        <div
          id="thermal-receipt"
          className="p-5 font-mono text-xs text-slate-800 space-y-3.5 max-h-[55vh] overflow-y-auto bg-slate-50/50"
        >
          <div className="text-center space-y-0.5 pb-1">
            <h4 className="font-black text-sm tracking-tight text-slate-900">
              {storeProfile.storeName}
            </h4>
            <p className="text-[11px] text-slate-600">{storeProfile.address}</p>
            <p className="text-[11px] text-slate-600">WhatsApp: {storeProfile.phone}</p>
          </div>

          <div className="border-t border-b border-dashed border-slate-300 py-2.5 space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">No. Nota:</span>
              <span className="font-bold text-slate-900">{order.invoiceNo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tanggal:</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pelanggan:</span>
              <span className="font-bold text-slate-900">{order.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">WhatsApp:</span>
              <span>{order.customerPhone}</span>
            </div>
          </div>

          {/* Service items */}
          <div className="space-y-1.5">
            {order.selectedServices && order.selectedServices.length > 0 ? (
              order.selectedServices.map((svc, idx) => (
                <div key={idx} className="pb-1 border-b border-slate-200/60 last:border-0 last:pb-0">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{svc.name}</span>
                    <span className="tabular-nums">{formatRupiah(svc.amount)}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 pl-2">
                    • Kuantitas: {svc.qtyText} @ {formatRupiah(svc.price)}
                  </div>
                </div>
              ))
            ) : (
              <>
                <div className="flex justify-between font-bold text-slate-900">
                  <span>{order.serviceName}</span>
                  <span className="tabular-nums">{formatRupiah(order.baseAmount)}</span>
                </div>
                <div className="text-[11px] text-slate-600 pl-2">
                  {['wash_wet', 'dry_only', 'wash_dry'].includes(order.serviceType)
                    ? `• Kuantitas: ${Math.max(1, Math.round(order.weightKg / 10))} Mesin (Maks. ${order.weightKg} kg) @ ${formatRupiah(order.unitPrice)}/mesin`
                    : ['bedcover_small', 'bedcover_large', 'blanket'].includes(order.serviceType)
                    ? `• Kuantitas: ${order.weightKg} potong @ ${formatRupiah(order.unitPrice)}/potong`
                    : `• Berat: ${order.weightKg} kg @ ${formatRupiah(order.unitPrice)}/kg`}
                </div>
              </>
            )}
            <div className="text-[11px] text-slate-600 pl-2">
              • Gosok/Setrika: {order.ironOption ? 'Ya (Setrika Rapi)' : 'Tidak (Lipat Saja)'}
            </div>
            {order.soapFee > 0 || ['wash_wet', 'wash_dry'].includes(order.serviceType) ? (
              <div className="text-[11px] text-slate-600 pl-2">
                • Sabun: {order.soapOption === 'shop_soap' ? 'Sabun Toko (Beli Retail)' : 'Bawa Sendiri / Tanpa Sabun'}
              </div>
            ) : null}
            {order.dropOffFee > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-600 pl-2">• Layanan Drop-off / Jemput</span>
                <span className="font-bold tabular-nums">{formatRupiah(order.dropOffFee)}</span>
              </div>
            )}
            {order.expressFee > 0 && (
              <div className="flex justify-between text-[11px] text-amber-900 font-bold">
                <span className="pl-2">• Layanan Kilat (Express Prioritas)</span>
                <span className="tabular-nums">+{formatRupiah(order.expressFee)}</span>
              </div>
            )}

            {/* Retail items if any */}
            {order.retailItems && order.retailItems.length > 0 && (
              <div className="pt-2 border-t border-slate-200">
                <div className="font-bold text-slate-800 text-[11px] mb-1">Produk Retail / Tambahan:</div>
                {order.retailItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] pl-2 text-slate-700">
                    <span>
                      {item.name} ({item.quantity}x)
                    </span>
                    <span className="font-bold tabular-nums">{formatRupiah(item.totalPrice)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Total & Payment details */}
          <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1">
            <div className="flex justify-between text-base font-black text-slate-900">
              <span>TOTAL TAGIHAN:</span>
              <span className="tabular-nums">{formatRupiah(order.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Metode Pembayaran:</span>
              <span className="uppercase font-bold">{order.paymentMethod}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Status:</span>
              <span
                className={`font-black px-1.5 py-0.5 rounded text-[11px] ${
                  order.paymentStatus === 'paid'
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {order.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM LUNAS (BAYAR SAAT AMBIL)'}
              </span>
            </div>
            {order.paymentStatus === 'paid' && order.paymentMethod === 'cash' && (
              <>
                <div className="flex justify-between text-slate-700 pt-1">
                  <span>Uang Diterima:</span>
                  <span className="tabular-nums font-bold">{formatRupiah(order.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-emerald-900 font-black">
                  <span>Kembalian:</span>
                  <span className="tabular-nums">{formatRupiah(order.change)}</span>
                </div>
              </>
            )}
          </div>

          <div className="border-t border-dashed border-slate-300 pt-2 text-center text-[11px] text-slate-500 leading-relaxed">
            <p className="font-bold text-slate-700">
              Estimasi Selesai: {formatDateTime(order.estimatedCompletionAt)}
            </p>
            <p className="mt-1">{storeProfile.receiptFooterMessage}</p>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="p-4 bg-white border-t border-slate-200 flex flex-col gap-2.5">
          {/* WhatsApp Direct Send Button */}
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all text-center cursor-pointer shadow-xs"
          >
            <Send size={16} />
            <span>Kirim Nota ke WhatsApp Pelanggan</span>
          </a>

          <button
            onClick={onClose}
            className="w-full bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 font-bold py-3 px-4 rounded-xl text-xs sm:text-sm transition-all cursor-pointer text-center"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
