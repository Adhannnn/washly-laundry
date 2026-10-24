import React, { useState } from 'react';
import {
  X,
  Printer,
  Send,
  CheckCircle2,
  Receipt,
  Tag,
  Plus,
  Minus,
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
  initialMode = 'receipt',
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'receipt' | 'tag'>(initialMode);
  const [totalBags, setTotalBags] = useState<number>(1);
  const [currentBag, setCurrentBag] = useState<number>(1);

  if (!order) return null;

  const waUrl = generateWhatsAppReceiptUrl(order, storeProfile);

  const handlePrint = () => {
    window.print();
  };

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

          {/* Mode Switcher Tab (Struk vs Label Tag) */}
          <div className="mt-3 inline-flex p-1 bg-slate-800/80 rounded-xl max-w-xs w-full border border-slate-700">
            <button
              onClick={() => setViewMode('receipt')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'receipt'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Receipt size={14} />
              <span>Struk Nota</span>
            </button>
            <button
              onClick={() => setViewMode('tag')}
              className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'tag'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Tag size={14} />
              <span>Label Tag Baju</span>
            </button>
          </div>
        </div>

        {/* View Mode 1: Printable Struk Kasir / Customer Receipt */}
        {viewMode === 'receipt' && (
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
        )}

        {/* View Mode 2: Printable Thermal Laundry Tag / Sticker Label */}
        {viewMode === 'tag' && (
          <div className="p-5 space-y-4 max-h-[55vh] overflow-y-auto bg-slate-50/50">
            {/* Bag Count Controller */}
            <div className="p-3 bg-cyan-50 border border-cyan-200 rounded-xl flex items-center justify-between text-xs">
              <span className="font-bold text-cyan-950">Jumlah Kantong / Bundel:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTotalBags((prev) => Math.max(1, prev - 1));
                    setCurrentBag((prev) => Math.min(prev, Math.max(1, totalBags - 1)));
                  }}
                  className="w-8 h-8 rounded-lg bg-white border border-cyan-300 text-cyan-900 font-black flex items-center justify-center hover:bg-cyan-100 transition-colors cursor-pointer"
                  aria-label="Kurangi kantong"
                >
                  <Minus size={15} strokeWidth={3} />
                </button>
                <span className="font-black text-base text-cyan-950 w-6 text-center">{totalBags}</span>
                <button
                  type="button"
                  onClick={() => setTotalBags((prev) => prev + 1)}
                  className="w-8 h-8 rounded-lg bg-white border border-cyan-300 text-cyan-900 font-black flex items-center justify-center hover:bg-cyan-100 transition-colors cursor-pointer"
                  aria-label="Tambah kantong"
                >
                  <Plus size={15} strokeWidth={3} />
                </button>
              </div>
            </div>

            {/* Bag selector if more than 1 */}
            {totalBags > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <span className="text-slate-500 font-semibold text-[11px]">Cetak Kantong:</span>
                {Array.from({ length: totalBags }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentBag(i + 1)}
                    className={`px-3 py-1 rounded-lg font-bold text-xs cursor-pointer transition-colors ${
                      currentBag === i + 1
                        ? 'bg-cyan-700 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    #{i + 1}
                  </button>
                ))}
              </div>
            )}

            {/* Actual Printable Thermal Tag */}
            <div
              id="thermal-laundry-tag"
              className="p-5 font-mono text-xs text-slate-900 space-y-3 bg-white border-2 border-dashed border-slate-300 rounded-xl shadow-xs"
            >
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <p className="font-black text-sm tracking-wider uppercase text-slate-900">
                  🧺 {storeProfile.storeName} - TAG CUCIAN
                </p>
                <p className="text-[10px] text-slate-500 uppercase font-semibold">TEMPEL DI PLASTIK / BUNDEL CUCIAN</p>
              </div>

              {/* Large Invoice No & Customer Name */}
              <div className="bg-slate-100 p-2.5 rounded-lg text-center space-y-0.5">
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">NOMOR NOTA</p>
                <p className="text-lg font-black text-slate-900 tracking-wider">
                  {order.invoiceNo}
                </p>
              </div>

              <div className="space-y-1.5 text-xs border-b border-dashed border-slate-300 pb-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Pelanggan:</span>
                  <span className="font-black text-sm uppercase text-slate-900">{order.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Telepon:</span>
                  <span className="font-bold">{order.customerPhone}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-bold">
                  <span>Berat Cucian:</span>
                  <span className="text-sm font-black text-cyan-800">
                    {order.weightKg > 0 ? `${order.weightKg} KG` : 'SATUAN'}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-slate-900">
                  <span>Bundel:</span>
                  <span className="px-2 py-0.5 bg-cyan-100 text-cyan-900 rounded font-black text-xs">
                    KANTONG {currentBag} DARI {totalBags}
                  </span>
                </div>
              </div>

              {/* Service & Critical Instructions */}
              <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-2">
                <div className="font-black text-slate-900">
                  LAYANAN: {order.serviceName.toUpperCase()}
                </div>
                <div className="space-y-0.5 pl-1 text-[10px]">
                  <p>• Gosok / Setrika: <strong>{order.ironOption ? 'YA (RAPI)' : 'TIDAK (LIPAT)'}</strong></p>
                  <p>• Sabun: <strong>{order.soapOption === 'shop_soap' ? 'SABUN TOKO (BELI RETAIL)' : 'BAWA SENDIRI / TANPA SABUN'}</strong></p>
                  {order.isExpress && (
                    <p className="font-black text-amber-900 bg-amber-100 px-1 py-0.5 rounded">
                      ⚡ PRIORITAS KILAT (EXPRESS)
                    </p>
                  )}
                  {order.notes && (
                    <p className="italic text-slate-700">Catatan: "{order.notes}"</p>
                  )}
                </div>
              </div>

              {/* Time Estimates */}
              <div className="text-[10px] text-slate-600 flex justify-between pt-1">
                <span>Tgl: {formatDateTime(order.createdAt)}</span>
                <span className="font-black text-slate-900">Siap: {formatDateTime(order.estimatedCompletionAt)}</span>
              </div>
            </div>
          </div>
        )}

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

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex-1 bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <Printer size={16} />
              <span>
                {viewMode === 'receipt'
                  ? 'Cetak Struk Thermal'
                  : `Cetak Label Tag (#${currentBag}/${totalBags})`}
              </span>
            </button>
            <button
              onClick={onClose}
              className="px-5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 font-bold py-3 rounded-xl text-xs sm:text-sm transition-all cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
