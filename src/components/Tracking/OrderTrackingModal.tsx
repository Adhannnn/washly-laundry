import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Search,
  PackageCheck,
  Sparkles,
  Droplets,
  Sun,
  Flame,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Shirt,
} from 'lucide-react';
import { LaundryOrder, OrderStatus, StoreProfile } from '../../types';
import { formatRupiah, formatDateTime } from '../../utils/formatters';
import { getOrderWorkflowSteps } from '../../utils/orderWorkflow';

interface OrderTrackingModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: LaundryOrder[];
  storeProfile: StoreProfile;
  initialInvoiceNo?: string;
}

interface StepInfo {
  status: OrderStatus;
  title: string;
  subtitle: string;
  icon: React.ElementType;
}

const STEPS: StepInfo[] = [
  {
    status: 'received',
    title: 'Diterima di Outlet',
    subtitle: 'Pakaian ditimbang & masuk antrean pemilahan',
    icon: Shirt,
  },
  {
    status: 'washing',
    title: 'Sedang Dicuci',
    subtitle: 'Pencucian mesin dengan deterjen higienis',
    icon: Droplets,
  },
  {
    status: 'drying',
    title: 'Pengeringan',
    subtitle: 'Proses pengeringan mesin bebas bau apek',
    icon: Sun,
  },
  {
    status: 'ironing',
    title: 'Setrika & Lipat',
    subtitle: 'Disetrika rapi & semprot parfum segar',
    icon: Flame,
  },
  {
    status: 'ready',
    title: 'Siap Diambil ✨',
    subtitle: 'Packing rapi selesai, siap diambil di outlet',
    icon: CheckCircle2,
  },
  {
    status: 'completed',
    title: 'Selesai / Diambil',
    subtitle: 'Cucian telah diserahkan kepada pelanggan',
    icon: PackageCheck,
  },
];

export const OrderTrackingModal: React.FC<OrderTrackingModalProps> = ({
  isOpen,
  onClose,
  orders,
  storeProfile,
  initialInvoiceNo = '',
}) => {
  const [searchQuery, setSearchQuery] = useState(initialInvoiceNo);
  const [selectedOrder, setSelectedOrder] = useState<LaundryOrder | null>(null);

  useEffect(() => {
    if (initialInvoiceNo) {
      setSearchQuery(initialInvoiceNo);
      const match = orders.find(
        (o) => o.invoiceNo.toLowerCase() === initialInvoiceNo.trim().toLowerCase()
      );
      if (match) setSelectedOrder(match);
    } else if (orders.length > 0 && !selectedOrder) {
      // Default to most recent order if nothing specified
      setSelectedOrder(orders[0]);
      setSearchQuery(orders[0].invoiceNo);
    }
  }, [initialInvoiceNo, orders]);

  // Search results (matching either invoice or phone)
  const matchedOrders = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.trim().toLowerCase();
    return orders.filter(
      (o) =>
        o.invoiceNo.toLowerCase().includes(q) ||
        o.customerPhone.includes(q) ||
        o.customerName.toLowerCase().includes(q)
    );
  }, [orders, searchQuery]);

  if (!isOpen) return null;

  const activeSteps = useMemo(() => {
    if (!selectedOrder) return STEPS;
    const requiredStatuses = getOrderWorkflowSteps(selectedOrder);
    return STEPS.filter((s) => requiredStatuses.includes(s.status));
  }, [selectedOrder]);

  const currentStepIndex = selectedOrder
    ? activeSteps.findIndex((s) => s.status === selectedOrder.status)
    : -1;

  const handleContactWhatsApp = () => {
    if (!selectedOrder) return;
    const cleanStorePhone = storeProfile.phone.replace(/\D/g, '');
    const targetPhone = cleanStorePhone.startsWith('0')
      ? '62' + cleanStorePhone.slice(1)
      : cleanStorePhone;
    const text = encodeURIComponent(
      `Halo Kak kasir *${storeProfile.storeName}*, saya mau konfirmasi status cucian dengan No. Nota *${selectedOrder.invoiceNo}* atas nama *${selectedOrder.customerName}*. Terima kasih!`
    );
    window.open(`https://wa.me/${targetPhone}?text=${text}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-800 to-slate-900 p-5 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer"
            aria-label="Tutup modal"
          >
            <X size={18} />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-teal-500/20 rounded-xl text-teal-300 border border-teal-400/30">
              <PackageCheck size={22} />
            </div>
            <div>
              <h3 className="text-lg font-bold tracking-tight">Lacak Status Cucian</h3>
              <p className="text-xs text-teal-100/80">
                Pantau progres pengerjaan cucian di {storeProfile.storeName}
              </p>
            </div>
          </div>

          {/* Search Box */}
          <div className="mt-4 relative">
            <input
              type="text"
              placeholder="Masukkan No. Nota (contoh: WSH-...) atau Nomor HP"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-white/10 hover:bg-white/15 focus:bg-white focus:text-slate-900 text-white placeholder:text-white/60 border border-white/20 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-400 transition-all"
            />
            <Search className="w-4 h-4 text-white/60 absolute left-3 top-3 pointer-events-none" />
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 max-h-[70vh] overflow-y-auto space-y-5">
          {/* If there are multiple search matches, let user pick */}
          {matchedOrders.length > 1 && !matchedOrders.some((o) => o.id === selectedOrder?.id) && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                Ditemukan {matchedOrders.length} cucian yang cocok. Pilih salah satu:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                {matchedOrders.map((ord) => (
                  <button
                    key={ord.id}
                    onClick={() => setSelectedOrder(ord)}
                    className="p-2.5 text-left rounded-xl border border-slate-200 hover:border-teal-500 bg-slate-50 hover:bg-teal-50/50 transition-all text-xs cursor-pointer"
                  >
                    <p className="font-mono font-bold text-teal-800">{ord.invoiceNo}</p>
                    <p className="text-slate-700 font-semibold truncate">{ord.customerName}</p>
                    <p className="text-[11px] text-slate-500">{ord.serviceName} • {ord.weightKg} kg</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!selectedOrder ? (
            <div className="text-center py-10 text-slate-400 space-y-2">
              <PackageCheck className="w-12 h-12 mx-auto text-slate-300" />
              <p className="font-medium text-sm text-slate-600">Pesanan Tidak Ditemukan</p>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Periksa kembali nomor nota atau nomor WhatsApp yang Anda masukkan pada kolom di atas.
              </p>
            </div>
          ) : (
            <>
              {/* Order Overview Banner */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                  <div>
                    <span className="font-mono font-bold text-xs bg-teal-100 text-teal-800 px-2 py-0.5 rounded border border-teal-200">
                      {selectedOrder.invoiceNo}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 mt-1">
                      {selectedOrder.customerName}
                    </h4>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        selectedOrder.paymentStatus === 'paid'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {selectedOrder.paymentStatus === 'paid' ? 'LUNAS' : 'BAYAR SAAT AMBIL'}
                    </span>
                    <p className="text-sm font-black text-slate-900 mt-0.5">
                      {formatRupiah(selectedOrder.totalAmount)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs pt-1">
                  <div>
                    <span className="text-slate-400 text-[11px]">Layanan:</span>
                    <p className="font-semibold text-slate-800">{selectedOrder.serviceName}</p>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px]">Berat:</span>
                    <p className="font-semibold text-slate-800">
                      {selectedOrder.weightKg > 0 ? `${selectedOrder.weightKg} kg` : 'Satuan'}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-400 text-[11px]">Estimasi Siap:</span>
                    <p className="font-semibold text-teal-800">
                      {formatDateTime(selectedOrder.estimatedCompletionAt)}
                    </p>
                  </div>
                </div>

                {selectedOrder.isExpress && (
                  <div className="p-1.5 bg-amber-50 rounded-lg border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center gap-1.5">
                    <span>⚡ Layanan Kilat Express (Pengerjaan Prioritas)</span>
                  </div>
                )}
              </div>

              {/* Status Timeline Progress Bar */}
              <div className="space-y-3">
                <h5 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Tahapan Pengerjaan Cucian
                </h5>

                <div className="space-y-4 relative before:absolute before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                  {activeSteps.map((step, idx) => {
                    const isDone = currentStepIndex > idx || selectedOrder.status === 'completed';
                    const isCurrent = currentStepIndex === idx && selectedOrder.status !== 'completed';
                    const IconComponent = step.icon;

                    return (
                      <div key={step.status} className="flex items-start gap-3 relative">
                        {/* Circle Indicator */}
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 font-bold transition-all ${
                            isDone
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : isCurrent
                              ? 'bg-teal-600 text-white ring-4 ring-teal-100 animate-pulse'
                              : 'bg-white border-2 border-slate-300 text-slate-400'
                          }`}
                        >
                          {isDone ? (
                            <CheckCircle2 size={16} />
                          ) : (
                            <IconComponent size={15} />
                          )}
                        </div>

                        {/* Step Details */}
                        <div className="pt-0.5 flex-1">
                          <div className="flex items-center gap-2">
                            <p
                              className={`text-xs font-bold ${
                                isDone
                                  ? 'text-emerald-800'
                                  : isCurrent
                                  ? 'text-teal-900 text-sm'
                                  : 'text-slate-400'
                              }`}
                            >
                              {step.title}
                            </p>
                            {isCurrent && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200 animate-pulse">
                                Sedang Berjalan
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] mt-0.5 ${
                              isCurrent ? 'text-slate-600 font-medium' : 'text-slate-400'
                            }`}
                          >
                            {step.subtitle}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ready Notification Alert */}
              {selectedOrder.status === 'ready' && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-900">
                  <div className="p-2 bg-emerald-200 rounded-xl text-emerald-800">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <p className="font-bold text-xs">Cucian Anda Sudah Siap!</p>
                    <p className="text-[11px] text-emerald-700">
                      Silakan datang ke outlet untuk pengambilan pakaian bersih & wangi Anda.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer: Outlet Info & WhatsApp Contact */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <MapPin size={14} className="text-teal-600 shrink-0" />
            <span className="truncate max-w-xs">{storeProfile.address}</span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {selectedOrder && (
              <button
                onClick={handleContactWhatsApp}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
              >
                <MessageCircle size={15} />
                Hubungi Kasir
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 transition-colors cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
