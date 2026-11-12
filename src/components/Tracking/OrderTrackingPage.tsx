import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Shirt,
  Droplets,
  Sun,
  Flame,
  PackageCheck,
  AlertCircle,
  Loader2,
  RefreshCw,
  ChevronRight,
  ShieldCheck,
  Calendar,
  Lock,
  Clock,
} from 'lucide-react';
import { OrderStatus } from '../../types';
import { api } from '../../services/api';
import { formatRupiah, formatDateTime, normalizeWhatsApp } from '../../utils/formatters';
import { getOrderWorkflowSteps } from '../../utils/orderWorkflow';

interface OrderTrackingPageProps {
  initialInvoiceNo?: string;
}

interface StepConfig {
  status: OrderStatus;
  title: string;
  desc: string;
  icon: React.ElementType;
}

const ALL_STEPS: StepConfig[] = [
  {
    status: 'received',
    title: 'Diterima di Outlet',
    desc: 'Pakaian ditimbang dan masuk antrean proses',
    icon: Shirt,
  },
  {
    status: 'washing',
    title: 'Sedang Dicuci',
    desc: 'Pencucian mesin dengan deterjen higienis',
    icon: Droplets,
  },
  {
    status: 'drying',
    title: 'Pengeringan',
    desc: 'Proses pengeringan mesin bebas bau apek',
    icon: Sun,
  },
  {
    status: 'ironing',
    title: 'Setrika & Lipat',
    desc: 'Disetrika rapi dan disemprot parfum segar',
    icon: Flame,
  },
  {
    status: 'ready',
    title: 'Siap Diambil ✨',
    desc: 'Cucian selesai dikemas, siap diambil di outlet',
    icon: CheckCircle2,
  },
  {
    status: 'completed',
    title: 'Selesai / Diambil',
    desc: 'Cucian telah diserahkan kepada pelanggan',
    icon: PackageCheck,
  },
];

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  initialInvoiceNo = '',
}) => {
  const [searchQuery, setSearchQuery] = useState(initialInvoiceNo);
  const [phone4, setPhone4] = useState('');
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<any | null>(null);
  const [store, setStore] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState<number | null>(null);

  // Active countdown timer for HTTP 429 rate limit
  useEffect(() => {
    if (retryCountdown === null || retryCountdown <= 0) return;
    const timer = setInterval(() => {
      setRetryCountdown((prev) => {
        if (prev === null || prev <= 1) return null;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCountdown]);

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const fetchTracking = useCallback(async (invNo: string, p4 = '') => {
    const trimmed = invNo.trim();
    const cleanP4 = p4 ? p4.replace(/\D/g, '').slice(0, 4) : '';

    if (!trimmed) {
      setErrorMsg('Silakan masukkan nomor nota atau token tracking cucian Anda.');
      return;
    }
    if (cleanP4.length > 0 && cleanP4.length !== 4) {
      setErrorMsg('Jika diisi, verifikasi nomor WhatsApp harus berupa 4 digit terakhir.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setHasSearched(true);

    try {
      const data = await api.trackOrder(trimmed, cleanP4);
      if (data && data.order) {
        setOrder(data.order);
        setStore(data.store);
        setRetryCountdown(null);

        // Sync URL query without full page reload
        if (typeof window !== 'undefined' && window.history?.replaceState) {
          const url = new URL(window.location.href);
          const trackToken = data.order.tracking_token || data.order.invoice_no;
          url.searchParams.set('token', trackToken);
          window.history.replaceState({}, '', url.toString());
        }
      } else {
        setOrder(null);
        setErrorMsg('Pesanan tidak ditemukan atau verifikasi nomor telepon tidak sesuai.');
      }
    } catch (err: any) {
      setOrder(null);
      if (err?.status === 429 && err?.retryAfter) {
        setRetryCountdown(err.retryAfter);
        setErrorMsg(err.message || `Terlalu banyak percobaan. Akses diblokir sementara selama ${Math.ceil(err.retryAfter / 60)} menit.`);
      } else {
        setErrorMsg(err?.message || 'Pesanan tidak ditemukan atau verifikasi nomor telepon tidak sesuai.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialInvoiceNo) {
      setSearchQuery(initialInvoiceNo);
      fetchTracking(initialInvoiceNo, '');
    }
  }, [initialInvoiceNo, fetchTracking]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTracking(searchQuery, phone4);
  };

  // Filter steps dynamically based on the specific laundry order workflow
  const activeSteps = useMemo(() => {
    if (!order) return ALL_STEPS;
    const normalizedOrder = {
      ...order,
      serviceType: order.service_type || order.service_name,
      serviceName: order.service_name,
      ironOption: order.iron_option ?? false,
      items: order.items || [],
    };
    const workflowStatusList = getOrderWorkflowSteps(normalizedOrder as any);
    // Ensure current order status is represented if it is an in-progress step
    if (
      order.status &&
      !workflowStatusList.includes(order.status) &&
      ['washing', 'drying', 'ironing'].includes(order.status)
    ) {
      workflowStatusList.splice(workflowStatusList.length - 2, 0, order.status);
    }
    return ALL_STEPS.filter((s) => workflowStatusList.includes(s.status));
  }, [order]);

  const currentStepIdx = useMemo(() => {
    if (!order) return -1;
    return activeSteps.findIndex((s) => s.status === order.status);
  }, [order, activeSteps]);

  // Contact WhatsApp Toko link
  const storePhone = store?.phone || '081298765432';
  const cleanStorePhone = normalizeWhatsApp(storePhone);
  const waHelpUrl = order
    ? `https://wa.me/${cleanStorePhone}?text=${encodeURIComponent(
        `Halo ${store?.store_name || 'Washly Laundry'}, saya ingin bertanya mengenai pesanan cucian saya dengan No. Nota #${order.invoice_no}.`
      )}`
    : `https://wa.me/${cleanStorePhone}?text=${encodeURIComponent(
        `Halo ${store?.store_name || 'Washly Laundry'}, saya ingin bertanya mengenai status cucian saya.`
      )}`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased flex flex-col">
      {/* Top Customer Header (Purely Public - No Admin/Login links) */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/logo/logowashly.jpg"
              alt="Washly Laundry"
              className="h-10 w-auto rounded-lg border border-slate-200 object-contain"
            />
            <div>
              <span className="font-extrabold text-slate-900 text-sm tracking-tight block">
                {store?.store_name || 'Washly Laundry'}
              </span>
              <span className="text-[11px] text-teal-700 font-semibold flex items-center gap-1">
                <ShieldCheck size={12} />
                Portal Lacak Pesanan Pelanggan
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 sm:py-8 space-y-6">
        {/* Search Card */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-xs">
          <div className="max-w-xl mx-auto text-center space-y-2 mb-6">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Lacak Status Cucian Real-Time
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Pantau progres cucian Anda dengan memasukkan nomor nota/token dan 4 digit terakhir nomor WhatsApp terdaftar.
            </p>
          </div>

          <form onSubmit={handleSearchSubmit} className="max-w-xl mx-auto space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor Nota / Token Tracking
                </label>
                <div className="relative">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="WSH-XXXX atau Token"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 font-mono tracking-wide placeholder:font-sans"
                    disabled={loading || (retryCountdown !== null && retryCountdown > 0)}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    4 Digit Terakhir No. WhatsApp
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">Opsional</span>
                </div>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="Contoh: 1234 (Boleh kosong)"
                    value={phone4}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setPhone4(val);
                    }}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 font-mono tracking-widest placeholder:font-sans placeholder:tracking-normal"
                    disabled={loading || (retryCountdown !== null && retryCountdown > 0)}
                  />
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-teal-600 shrink-0" />
              <span>Bisa dikosongkan jika saat memesan pelanggan tidak memiliki nomor WhatsApp.</span>
            </p>

            <button
              type="submit"
              disabled={loading || !searchQuery.trim() || (phone4.length > 0 && phone4.length !== 4) || (retryCountdown !== null && retryCountdown > 0)}
              className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Memeriksa Status...</span>
                </>
              ) : retryCountdown !== null && retryCountdown > 0 ? (
                <>
                  <Clock size={16} />
                  <span>Tunggu {formatSeconds(retryCountdown)}</span>
                </>
              ) : (
                <>
                  <span>Cek Status Cucian</span>
                  <ChevronRight size={16} />
                </>
              )}
            </button>
          </form>

          {/* Error / Rate Limit notification */}
          {errorMsg && (
            <div
              className={`max-w-xl mx-auto mt-4 p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                retryCountdown !== null && retryCountdown > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {retryCountdown !== null && retryCountdown > 0 ? (
                <Clock size={16} className="text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p className="font-semibold">{errorMsg}</p>
                {retryCountdown !== null && retryCountdown > 0 && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Sistem keamanan mendeteksi percobaan berulang tidak valid. Silakan coba kembali setelah hitung mundur selesai (<span className="font-mono font-bold text-amber-900">{formatSeconds(retryCountdown)}</span>).
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Order Details & Timeline Section */}
        {order && (
          <section className="space-y-6 animate-in fade-in duration-200">
            {/* Ready for Pickup Hero Banner if Ready */}
            {order.status === 'ready' && (
              <div className="bg-gradient-to-r from-emerald-600 to-teal-700 rounded-2xl p-5 sm:p-6 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-xs font-bold uppercase tracking-wider backdrop-blur-xs">
                    <CheckCircle2 size={13} />
                    Siap Diambil
                  </div>
                  <h2 className="text-lg sm:text-xl font-black tracking-tight">
                    Cucian Anda Sudah Selesai & Rapi! 🎉
                  </h2>
                  <p className="text-xs text-emerald-100">
                    Silakan datang ke outlet untuk pengambilan dengan menunjukkan nomor nota Anda.
                  </p>
                  {order.rack_location && (
                    <div className="mt-2 inline-block bg-white text-slate-900 px-3 py-1 rounded-lg text-xs font-bold border border-emerald-200 shadow-2xs">
                      📍 Lokasi Penyimpanan: {order.rack_location}
                    </div>
                  )}
                </div>

                <a
                  href={waHelpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
                >
                  <MessageCircle size={15} />
                  <span>Hubungi Toko</span>
                </a>
              </div>
            )}

            {/* Progress Timeline Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                    Nomor Nota
                  </span>
                  <div className="text-lg font-black text-slate-900 font-mono">
                    #{order.invoice_no}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchTracking(order.tracking_token || order.invoice_no, phone4)}
                    disabled={loading}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                    <span>Perbarui Status</span>
                  </button>
                </div>
              </div>

              {/* Steps Visual Tracker */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Tahapan Pengerjaan ({currentStepIdx >= 0 ? currentStepIdx + 1 : 0}/{activeSteps.length})
                  </h3>
                  {currentStepIdx >= 0 && (
                    <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                      {Math.round(((currentStepIdx + 1) / activeSteps.length) * 100)}% Selesai
                    </span>
                  )}
                </div>

                {/* Progress Bar Indicator */}
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-teal-600 h-2 rounded-full transition-all duration-500 ease-out"
                    style={{
                      width: `${
                        currentStepIdx >= 0
                          ? Math.round(((currentStepIdx + 1) / activeSteps.length) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>

                <div
                  className={`grid grid-cols-1 gap-3 ${
                    activeSteps.length === 3
                      ? 'md:grid-cols-3'
                      : activeSteps.length === 4
                      ? 'md:grid-cols-4'
                      : activeSteps.length === 5
                      ? 'md:grid-cols-5'
                      : 'md:grid-cols-6'
                  }`}
                >
                  {activeSteps.map((step, idx) => {
                    const StepIcon = step.icon;
                    const isDone = currentStepIdx > idx;
                    const isCurrent = currentStepIdx === idx;

                    return (
                      <div
                        key={step.status}
                        className={`p-3.5 rounded-xl border flex md:flex-col items-center md:items-start gap-3 transition-all ${
                          isCurrent
                            ? 'bg-teal-50/80 border-teal-300 ring-2 ring-teal-600/20'
                            : isDone
                            ? 'bg-slate-50 border-slate-200 text-slate-700'
                            : 'bg-white border-slate-100 opacity-50 text-slate-400'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isCurrent
                              ? 'bg-teal-700 text-white shadow-xs'
                              : isDone
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-400'
                          }`}
                        >
                          <StepIcon size={18} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span
                              className={`text-xs font-bold leading-tight ${
                                isCurrent
                                  ? 'text-teal-950 font-black'
                                  : isDone
                                  ? 'text-slate-800'
                                  : 'text-slate-400'
                              }`}
                            >
                              {step.title}
                            </span>
                            {isDone && (
                              <CheckCircle2 size={12} className="text-emerald-600 shrink-0 inline" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug line-clamp-2">
                            {step.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Key Order Specs Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[11px] text-slate-400 block font-medium">Pelanggan</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 block truncate">
                    {order.customer_name}
                  </span>
                  {order.customer_phone_masked && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      {order.customer_phone_masked}
                    </span>
                  )}
                </div>

                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[11px] text-slate-400 block font-medium">Layanan</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 block truncate">
                    {order.service_name || 'Layanan Laundry'}
                  </span>
                  {order.weight_kg > 0 && (
                    <span className="text-[10px] text-slate-500 font-semibold">
                      {order.weight_kg} kg
                    </span>
                  )}
                </div>

                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[11px] text-slate-400 block font-medium">Pembayaran</span>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        order.payment_status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {order.payment_status === 'paid' ? 'LUNAS' : 'BELUM LUNAS'}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-900 block mt-0.5 tabular-nums">
                    {formatRupiah(order.total_amount)}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl">
                  <span className="text-[11px] text-slate-400 block font-medium flex items-center gap-1">
                    <Calendar size={11} />
                    Estimasi Selesai
                  </span>
                  <span className="text-xs font-bold text-slate-900 block mt-0.5">
                    {order.estimated_completion_at
                      ? formatDateTime(order.estimated_completion_at)
                      : 'Dalam proses'}
                  </span>
                </div>
              </div>

              {/* Items Breakdown if available */}
              {order.items && order.items.length > 0 && (
                <div className="pt-2">
                  <span className="text-xs font-bold text-slate-700 block mb-2">
                    Rincian Item Cucian:
                  </span>
                  <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden bg-slate-50/50">
                    {order.items.map((it: any, i: number) => {
                      const displaySubtotal =
                        order.total_amount > 0 && it.subtotal > order.total_amount && (!order.items || order.items.length === 1)
                          ? order.total_amount
                          : it.subtotal || it.price * it.qty || 0;

                      return (
                        <div key={i} className="py-2.5 px-3.5 flex justify-between items-center text-xs hover:bg-slate-50 transition-colors">
                          <span className="font-medium text-slate-800">
                            {it.item_name} <span className="text-slate-400 font-mono text-[11px]">({it.qty} {it.unit || 'x'})</span>
                          </span>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatRupiah(displaySubtotal)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Store Location & Assistance Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <MapPin size={20} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {store?.store_name || 'Washly Laundry & Care'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {store?.address || 'Jl. Melati Raya No. 18, Jakarta Selatan'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    WhatsApp: {storePhone}
                  </p>
                </div>
              </div>

              <a
                href={waHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <MessageCircle size={15} />
                <span>Chat WhatsApp Toko</span>
              </a>
            </div>
          </section>
        )}

        {/* Empty Search Suggestion */}
        {!order && hasSearched && !loading && !errorMsg && (
          <div className="text-center py-12 text-slate-400 text-xs">
            Masukkan nomor nota cucian Anda di kolom pencarian di atas.
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="py-6 border-t border-slate-200 bg-white text-center text-xs text-slate-400">
        <p>
          &copy; {new Date().getFullYear()} {store?.store_name || 'Washly Laundry'} &bull; Sistem Pelacakan Mandiri Pelanggan
        </p>
      </footer>
    </div>
  );
};
