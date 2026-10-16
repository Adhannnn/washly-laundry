import React from 'react';
import {
  X,
  Printer,
  Send,
  CheckCircle2,
  Share2,
  Download,
  Check,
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
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  storeProfile,
  onClose,
}) => {
  if (!order) return null;

  const waUrl = generateWhatsAppReceiptUrl(order, storeProfile);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header / Success Badge */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-6 text-white text-center relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
          >
            <X size={18} />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center mx-auto mb-2 text-white shadow-inner">
            <CheckCircle2 size={30} strokeWidth={2.5} />
          </div>
          <h3 className="text-xl font-black">Transaksi Berhasil!</h3>
          <p className="text-xs text-emerald-100 mt-0.5 font-mono">
            {order.invoiceNo}
          </p>
        </div>

        {/* Printable Struk Body */}
        <div id="thermal-receipt" className="p-6 font-mono text-xs text-slate-800 space-y-4">
          <div className="text-center space-y-0.5">
            <h4 className="font-bold text-sm tracking-tight">{storeProfile.storeName}</h4>
            <p className="text-[11px] text-slate-500">{storeProfile.address}</p>
            <p className="text-[11px] text-slate-500">WA: {storeProfile.phone}</p>
          </div>

          <div className="border-t border-b border-dashed border-slate-300 py-2.5 space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">Nota:</span>
              <span className="font-bold">{order.invoiceNo}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Tgl:</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Pelanggan:</span>
              <span className="font-bold">{order.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">No. WA:</span>
              <span>{order.customerPhone}</span>
            </div>
          </div>

          {/* Service items */}
          <div className="space-y-1.5">
            <div className="flex justify-between font-bold">
              <span>{order.serviceName}</span>
              <span>{formatRupiah(order.baseAmount)}</span>
            </div>
            <div className="text-[11px] text-slate-500 pl-2">
              • Berat: {order.weightKg} kg @ {formatRupiah(order.unitPrice)}
            </div>
            <div className="text-[11px] text-slate-500 pl-2">
              • Gosok/Setrika: {order.ironOption ? 'Ya' : 'Tidak (Lipat)'}
            </div>
            <div className="text-[11px] text-slate-500 pl-2">
              • Sabun: {order.soapOption === 'shop_soap' ? 'Sabun Toko' : 'Bawa Sendiri'}
            </div>
            {order.dropOffFee > 0 && (
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-600 pl-2">• Layanan Drop-off/Jemput</span>
                <span>{formatRupiah(order.dropOffFee)}</span>
              </div>
            )}
            {order.expressFee > 0 && (
              <div className="flex justify-between text-[11px] text-amber-700 font-semibold">
                <span className="pl-2">• Layanan Kilat (Express)</span>
                <span>{formatRupiah(order.expressFee)}</span>
              </div>
            )}

            {/* Retail items if any */}
            {order.retailItems && order.retailItems.length > 0 && (
              <div className="pt-1.5 border-t border-slate-100">
                <div className="font-semibold text-slate-700">Barang Retail:</div>
                {order.retailItems.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] pl-2 text-slate-600">
                    <span>
                      {item.name} ({item.quantity}x)
                    </span>
                    <span>{formatRupiah(item.totalPrice)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Total & Payment details */}
          <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
            <div className="flex justify-between text-sm font-black">
              <span>TOTAL:</span>
              <span>{formatRupiah(order.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Metode:</span>
              <span className="uppercase font-semibold">{order.paymentMethod}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Status Bayar:</span>
              <span className={`font-bold ${order.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                {order.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM LUNAS'}
              </span>
            </div>
            {order.paymentStatus === 'paid' && order.paymentMethod === 'cash' && (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>Bayar:</span>
                  <span>{formatRupiah(order.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-slate-600 font-semibold">
                  <span>Kembali:</span>
                  <span>{formatRupiah(order.change)}</span>
                </div>
              </>
            )}
          </div>

          <div className="border-t border-dashed border-slate-300 pt-2 text-center text-[10px] text-slate-500 leading-tight">
            <p>Estimasi Selesai: {formatDateTime(order.estimatedCompletionAt)}</p>
            <p className="mt-1">{storeProfile.receiptFooterMessage}</p>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col gap-2">
          {/* WhatsApp Direct Send Button */}
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-colors text-center"
          >
            <Send size={15} />
            <span>Kirim Nota ke WhatsApp Pelanggan</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Printer size={15} />
              <span>Cetak Struk Thermal</span>
            </button>
            <button
              onClick={onClose}
              className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold py-2.5 px-3 rounded-xl text-xs transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
