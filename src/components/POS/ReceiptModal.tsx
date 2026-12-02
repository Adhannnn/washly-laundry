import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Printer,
  Send,
  CheckCircle2,
  Bluetooth,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { LaundryOrder, StoreProfile } from '../../types';
import {
  formatRupiah,
  formatDateTime,
  generateWhatsAppReceiptUrl,
} from '../../utils/formatters';
import { isIronServiceItem } from '../../utils/orderWorkflow';
import { isPureRetailOrder } from '../../utils/retailMetrics';
import { getPaymentMethodLabel } from '../../utils/paymentMethods';
import { printerService, PrinterState } from '../../services/printerService';
import { notify } from '../../services/notification';

interface ReceiptModalProps {
  order: LaundryOrder | null;
  storeProfile: StoreProfile;
  initialMode?: 'receipt' | 'tag'; // Kept for backward compatibility
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  storeProfile,
  onClose,
}) => {
  const [printerState, setPrinterState] = useState<PrinterState>(() => printerService.getState());
  const [isBluetoothPrinting, setIsBluetoothPrinting] = useState<boolean>(false);
  const [printError, setPrintError] = useState<string | null>(null);
  const [printSuccess, setPrintSuccess] = useState<boolean>(false);
  const autoPrintTriggered = useRef<boolean>(false);

  useEffect(() => {
    const unsubscribe = printerService.subscribe((state) => {
      setPrinterState(state);
    });
    return unsubscribe;
  }, []);

  const handleBluetoothPrint = async () => {
    if (!order) return;

    if (!printerService.isConnected()) {
      try {
        await printerService.connect();
      } catch (err: any) {
        if (err.name === 'NotFoundError') return;
        setPrintError(err.message || 'Gagal menyambungkan ke printer Bluetooth.');
        notify('error', 'Gagal Terhubung', err.message || 'Periksa koneksi Bluetooth printer.');
        return;
      }
    }

    setIsBluetoothPrinting(true);
    setPrintError(null);
    try {
      await printerService.printOrderReceipt(order, storeProfile);
      setPrintSuccess(true);
      notify('success', 'Struk Dicetak', `Nota ${order.invoiceNo} berhasil dicetak ke printer Eppos.`);
      setTimeout(() => setPrintSuccess(false), 3500);
    } catch (err: any) {
      setPrintError(err.message || 'Gagal mengirim instruksi cetak ke printer.');
      notify('error', 'Gagal Mencetak', err.message || 'Pastikan printer Eppos menyala.');
    } finally {
      setIsBluetoothPrinting(false);
    }
  };

  // Trigger auto-print once on mount if auto-print preference is enabled
  useEffect(() => {
    if (order && !autoPrintTriggered.current) {
      autoPrintTriggered.current = true;
      if (printerService.getState().autoPrint) {
        if (printerService.isConnected()) {
          handleBluetoothPrint();
        } else {
          setPrintError('Printer Bluetooth belum terhubung. Sambungkan printer Eppos untuk mencetak otomatis.');
        }
      }
    }
  }, [order]);

  // Close modal with Escape key for keyboard accessibility
  useEffect(() => {
    if (!order) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const waUrl = generateWhatsAppReceiptUrl(order, storeProfile);

  const handleSystemPrint = () => {
    document.body.classList.add('print-thermal-receipt');
    const styleEl = document.createElement('style');
    styleEl.id = 'thermal-receipt-page-style';
    styleEl.innerHTML = '@media print { @page { size: 58mm auto !important; margin: 0 !important; } }';
    document.head.appendChild(styleEl);

    const cleanup = () => {
      document.body.classList.remove('print-thermal-receipt');
      styleEl.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 2000);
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

          {/* Connection Pill in Header */}
          <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-300">
            {printerState.connected ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>Eppos Terhubung: {printerState.deviceName}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-400 bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                <span>Bluetooth Eppos Belum Terhubung</span>
              </span>
            )}
          </div>
        </div>

        {/* Print Feedback Alerts */}
        {printError && (
          <div className="m-3 p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="text-rose-600 shrink-0" />
              <span>{printError}</span>
            </div>
            {!printerState.connected && (
              <button
                type="button"
                onClick={handleBluetoothPrint}
                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-bold shrink-0 cursor-pointer"
              >
                Sambungkan
              </button>
            )}
          </div>
        )}

        {printSuccess && (
          <div className="m-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            <span>Struk nota berhasil dikirim ke printer Eppos!</span>
          </div>
        )}

        {/* Printable Struk Kasir / Customer Receipt (58mm Optimized) */}
        <div
          id="thermal-receipt"
          className="p-5 font-mono text-xs text-slate-800 space-y-2.5 max-h-[55vh] overflow-y-auto bg-slate-50/50"
        >
          <div className="text-center space-y-0.5 pb-1">
            <h4 className="font-black text-sm tracking-tight text-slate-900">
              {storeProfile.storeName || 'WASHLY LAUNDRY'}
            </h4>
            {storeProfile.tagline && (
              <p className="text-[10px] text-slate-500">{storeProfile.tagline}</p>
            )}
            {storeProfile.address && (
              <p className="text-[11px] text-slate-600">{storeProfile.address}</p>
            )}
            {storeProfile.phone && (
              <p className="text-[11px] text-slate-600">WhatsApp: {storeProfile.phone}</p>
            )}
          </div>

          <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1">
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
            {order.customerPhone && (
              <div className="flex justify-between">
                <span className="text-slate-500">WhatsApp:</span>
                <span>{order.customerPhone}</span>
              </div>
            )}
          </div>

          {/* Service items */}
          <div className="space-y-1.5">
            {order.selectedServices && order.selectedServices.length > 0 ? (
              order.selectedServices.map((svc, idx) => {
                const orderWeight = Number(order.weightKg ?? (order as any).weight_kg ?? 0);
                const isIron = isIronServiceItem(svc);
                const ironWeight = Number(order.ironWeightKg ?? (order as any).iron_weight_kg ?? svc.weightKg ?? 0);
                const svcWeight = isIron && ironWeight > 0 ? ironWeight : orderWeight;

                const displayQty = svc.qtyText || (
                  svc.pricingModel === 'per_kg' || (svc.unit && svc.unit.toLowerCase() === 'kg')
                    ? `${svcWeight > 0 ? svcWeight : (svc.quantity || 1)} kg`
                    : `${svc.quantity || 1}`
                );
                return (
                  <div key={idx} className="pb-1 border-b border-slate-200/60 last:border-0 last:pb-0">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{svc.name}</span>
                      <span className="tabular-nums">
                        {formatRupiah(svc.amount || svc.price * (svc.quantity || 1))}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>
                        {displayQty} &times; {formatRupiah(svc.price)}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : !isPureRetailOrder(order) ? (
              <div className="flex justify-between font-bold text-slate-900">
                <span>{order.serviceName}</span>
                <span className="tabular-nums">
                  {formatRupiah(
                    Math.max(
                      0,
                      order.totalAmount -
                        (order.retailItems?.reduce((acc, item) => acc + (item.totalPrice || (item as any).subtotal || 0), 0) || 0)
                    )
                  )}
                </span>
              </div>
            ) : null}

            {/* Retail items */}
            {(() => {
              const validRetailItems = (order.retailItems || []).map((it: any) => {
                const name = it.name || it.item_name || '';
                const qty = Number(it.quantity ?? it.qty ?? 0);
                const unitPrice = Number(it.unitPrice ?? it.unit_price ?? 0);
                const totalPrice = Number(it.totalPrice ?? it.subtotal ?? (qty * unitPrice));
                return { name, quantity: qty, unitPrice, totalPrice };
              }).filter((it) => it.name.trim() !== '' && it.quantity > 0 && !isNaN(it.totalPrice));

              if (validRetailItems.length === 0) return null;

              return (
                <div className="pt-1 border-t border-slate-200/60 space-y-1">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    Produk Retail / Tambahan:
                  </span>
                  {validRetailItems.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-[11px]">
                      <span className="text-slate-700">
                        {item.quantity}x {item.name}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(item.totalPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* Options summary */}
          {(() => {
            const rawWeight = order.weightKg ?? (order as any).weight_kg;
            const numWeight = Number(rawWeight);
            const hasValidWeight = rawWeight !== undefined && rawWeight !== null && !isNaN(numWeight) && numWeight > 0;
            const displayWeightText = hasValidWeight ? `${numWeight} kg` : '-';

            const rawIronWeight = order.ironWeightKg ?? (order as any).iron_weight_kg;
            const numIronWeight = Number(rawIronWeight);
            const hasIronWeight = rawIronWeight !== undefined && rawIronWeight !== null && !isNaN(numIronWeight) && numIronWeight > 0;
            const hasIronSvc = order.ironOption || (order.selectedServices && order.selectedServices.some(s => isIronServiceItem(s)));

            return (
              <div className="border-t border-dashed border-slate-300 py-1.5 space-y-1 text-[11px] text-slate-600">
                <div className="flex justify-between items-center bg-cyan-50/70 px-2 py-1 rounded border border-cyan-100">
                  <span className="font-semibold text-cyan-950">Berat Timbangan:</span>
                  <span className="font-black text-cyan-800 text-xs tabular-nums">{displayWeightText}</span>
                </div>
                {hasIronSvc && (
                  <div className="flex justify-between items-center bg-amber-50/70 px-2 py-1 rounded border border-amber-200/70 text-amber-950">
                    <span className="font-semibold">Timbangan Gosok:</span>
                    <span className="font-black text-amber-800 text-xs tabular-nums">
                      {hasIronWeight ? `${numIronWeight} kg` : (hasValidWeight ? `${numWeight} kg` : '-')}
                    </span>
                  </div>
                )}
                {order.ironOption && !hasIronWeight && (
                  <div className="flex justify-between">
                    <span>Setrika:</span>
                    <span className="font-medium">Ya (Rapi)</span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Payment summary */}
          <div className="border-t border-dashed border-slate-300 pt-2 pb-1 space-y-1">
            <div className="flex justify-between text-sm font-extrabold text-slate-900">
              <span>Total Tagihan:</span>
              <span className="tabular-nums text-cyan-800">{formatRupiah(order.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-500">Status Pembayaran:</span>
              <span
                className={`font-bold ${
                  order.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {order.paymentStatus === 'paid' ? (
                  <>LUNAS ({getPaymentMethodLabel(order.paymentMethod, 'receipt')})</>
                ) : (
                  <>BELUM LUNAS (BAYAR NANTI)</>
                )}
              </span>
            </div>
            {order.amountPaid && order.amountPaid > 0 ? (
              <>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Dibayar:</span>
                  <span className="tabular-nums">{formatRupiah(order.amountPaid)}</span>
                </div>
                {order.amountPaid < order.totalAmount && (
                  <div className="flex justify-between text-[11px] text-rose-600 font-bold">
                    <span>Sisa Tagihan / Kurang:</span>
                    <span className="tabular-nums">{formatRupiah(order.totalAmount - order.amountPaid)}</span>
                  </div>
                )}
                {order.change && order.change > 0 ? (
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Kembalian:</span>
                    <span className="tabular-nums">{formatRupiah(order.change || 0)}</span>
                  </div>
                ) : null}
              </>
            ) : null}
            {order.notes && (
              <p className="text-[11px] text-slate-600 italic pt-1">
                Catatan: &quot;{order.notes}&quot;
              </p>
            )}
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

          {/* Primary Action: Direct Bluetooth Print to Eppos */}
          <div className="flex flex-col sm:flex-row items-stretch gap-2">
            <button
              type="button"
              onClick={handleBluetoothPrint}
              disabled={isBluetoothPrinting}
              className="flex-1 bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white font-bold py-3 px-4 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isBluetoothPrinting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Mencetak ke Eppos...</span>
                </>
              ) : (
                <>
                  <Bluetooth size={16} />
                  <span>
                    {printerState.connected
                      ? 'Cetak Struk (Eppos Bluetooth)'
                      : 'Sambungkan & Cetak Eppos'}
                  </span>
                </>
              )}
            </button>

            {/* Fallback Action: System Print */}
            <button
              type="button"
              onClick={handleSystemPrint}
              title="Cetak lewat dialog printer bawaan browser"
              className="px-3.5 bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 font-bold py-3 rounded-xl text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Printer size={15} />
              <span className="hidden sm:inline">Cetak Sistem</span>
            </button>

            <button
              type="button"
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
