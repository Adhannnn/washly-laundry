import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Send,
  Printer,
  ArrowRight,
  Trash2,
  Banknote,
  QrCode,
  MessageSquare,
  CheckCircle2,
  Loader2, // UI spinner for server-side pagination & debounce search
  FileSpreadsheet,
  XCircle,
  X,
  Edit3,
} from 'lucide-react';
import { api } from '../../services/api';
import { notify } from '../../services/notification';
import { exportFinancialReportToExcel } from '../../services/excelExportService';
import {
  LaundryOrder,
  OrderStatus,
  PaymentStatus,
  PaymentMethod,
  StoreProfile,
  DailyExpense,
} from '../../types';
import {
  formatRupiah,
  formatDateTime,
  generateWhatsAppReceiptUrl,
  generateReadyWhatsAppUrl,
} from '../../utils/formatters';
import { getNextOrderStatus, needsIroning } from '../../utils/orderWorkflow';
import { getOrderRetailSummary } from '../../utils/retailMetrics';
import {
  SELF_SCAN_QRIS_METHOD,
  checkOrderSelfScanQrisEligibility,
  getPaymentMethodLabel,
  isSelfScanQrisMethod,
  isStoreQrisMethod,
} from '../../utils/paymentMethods';
import { PaginationBar } from '../common/PaginationBar';
import { EditOrderModal } from './EditOrderModal';

interface OrderListTabProps {
  orders: LaundryOrder[];
  services?: any[];
  inventory?: any[];
  storeProfile: StoreProfile;
  onUpdateStatus: (orderId: string, status: OrderStatus) => Promise<void> | void;
  onUpdatePayment: (
    orderId: string,
    status: PaymentStatus,
    amount: number,
    method: PaymentMethod
  ) => Promise<void> | void;
  onUpdateOrder?: (
    orderId: string,
    updatedData: Partial<LaundryOrder>
  ) => Promise<any> | void;
  onDeleteOrder: (orderId: string) => Promise<void> | void;
  onSelectOrder: (order: LaundryOrder, mode?: 'receipt' | 'tag') => void;
  expenses?: DailyExpense[];
}

type OrderListTabMode = 'in_progress' | 'completed';
type PaymentFilterMode = 'all' | 'paid' | 'unpaid';

const IN_PROGRESS_STATUSES: readonly OrderStatus[] = [
  'received',
  'washing',
  'drying',
  'ironing',
  'ready',
];

export const OrderListTab: React.FC<OrderListTabProps> = ({
  orders,
  services,
  inventory,
  storeProfile,
  onUpdateStatus,
  onUpdatePayment,
  onUpdateOrder,
  onDeleteOrder,
  onSelectOrder,
  expenses = [],
}) => {
  const [editingOrder, setEditingOrder] = useState<LaundryOrder | null>(null);
  const [orderTab, setOrderTab] = useState<OrderListTabMode>('in_progress');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 15;

  const initialTabOrders = orders.filter((o) => IN_PROGRESS_STATUSES.includes(o.status));
  const [serverOrders, setServerOrders] = useState<LaundryOrder[]>(() =>
    initialTabOrders.slice(0, itemsPerPage)
  );
  const [totalItems, setTotalItems] = useState<number>(() => initialTabOrders.length);
  const [totalPages, setTotalPages] = useState<number>(() =>
    Math.max(1, Math.ceil(initialTabOrders.length / itemsPerPage))
  );
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Real Server-Side Pagination & Filtering
  const fetchServerOrders = useCallback(async (
    page: number,
    tab: OrderListTabMode,
    payment: PaymentFilterMode,
    search: string
  ) => {
    setIsLoadingOrders(true);
    try {
      const statusParam = tab === 'completed' ? 'completed' : 'in_progress';
      const res = await api.getOrdersPaginated(page, itemsPerPage, statusParam, search, payment);
      setServerOrders(res.orders);
      setTotalItems(res.pagination.total_items);
      setTotalPages(res.pagination.total_pages);
    } catch (err) {
      console.error('[Fetch Orders Error]:', err);
    } finally {
      setIsLoadingOrders(false);
    }
  }, [itemsPerPage]);

  useEffect(() => {
    fetchServerOrders(currentPage, orderTab, paymentFilter, debouncedSearch);
  }, [currentPage, orderTab, paymentFilter, debouncedSearch, fetchServerOrders]);

  // Payment settle modal state
  const [settleOrder, setSettleOrder] = useState<LaundryOrder | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('cash');
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [isSettling, setIsSettling] = useState<boolean>(false);

  // Close settle modal with Escape key
  useEffect(() => {
    if (!settleOrder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSettling) {
        setSettleOrder(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [settleOrder, isSettling]);

  // Status & action loading states to prevent double requests
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // WhatsApp resend state
  const [resendingId, setResendingId] = useState<string | null>(null);

  const handleUpdateStatus = async (orderId: string, status: OrderStatus) => {
    if (updatingStatusId) return;
    setUpdatingStatusId(orderId);
    try {
      await onUpdateStatus(orderId, status);
      await fetchServerOrders(currentPage, orderTab, paymentFilter, debouncedSearch);
    } catch {
      // Notifications handled centrally
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleResendWA = async (orderId: string) => {
    setResendingId(orderId);
    try {
      const res = await api.resendOrderWhatsApp(orderId);
      if (res.success) {
        notify('success', 'WhatsApp Terkirim', 'Notifikasi WhatsApp berhasil dikirim ulang ke pelanggan.');
      } else {
        notify('error', 'Gagal Mengirim WhatsApp', res.message || 'Server WhatsApp gagal memproses.');
      }
    } catch (err: any) {
      notify('error', 'Gagal Mengirim WhatsApp', err.message || 'Terjadi kesalahan jaringan.');
    } finally {
      setResendingId(null);
    }
  };



  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'received':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
            Antrean
          </span>
        );
      case 'washing':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-cyan-50 text-cyan-800 border border-cyan-200">
            Cuci
          </span>
        );
      case 'drying':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
            Pengering
          </span>
        );
      case 'ironing':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-purple-50 text-purple-800 border border-purple-200">
            Setrika
          </span>
        );
      case 'ready':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300">
            Siap Diambil
          </span>
        );
      case 'completed':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600">
            Selesai
          </span>
        );
      case 'canceled':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700">
            Batal
          </span>
        );
      default:
        return null;
    }
  };



  const handleOpenSettleModal = (order: LaundryOrder) => {
    setSettleOrder(order);
    setSettleAmount(order.totalAmount);
    setSettleMethod('cash');
  };

  const handleConfirmSettle = async () => {
    if (!settleOrder || isSettling) return;
    const settleEligibility = checkOrderSelfScanQrisEligibility(settleOrder);
    if (isSelfScanQrisMethod(settleMethod) && !settleEligibility.eligible) {
      notify(
        'error',
        'Metode Pembayaran Tidak Valid',
        settleEligibility.reason ||
          'Scan Qris Sendiri hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja.'
      );
      setSettleMethod('cash');
      return;
    }
    setIsSettling(true);
    try {
      await onUpdatePayment(settleOrder.id, 'paid', settleAmount, settleMethod);
      setSettleOrder(null);
      await fetchServerOrders(currentPage, orderTab, paymentFilter, debouncedSearch);
    } catch {
      // Notifications handled centrally
    } finally {
      setIsSettling(false);
    }
  };

  const handleCancelOrder = async (order: LaundryOrder) => {
    if (confirm(`Batalkan pesanan ${order.invoiceNo}? Transaksi yang dibatalkan tidak akan dihitung ke omset dan kas.`)) {
      await handleUpdateStatus(order.id, 'canceled');
    }
  };

  const handleDeleteOrder = async (order: LaundryOrder) => {
    if (deletingId) return;
    if (confirm(`Hapus pesanan ${order.invoiceNo}?`)) {
      setDeletingId(order.id);
      try {
        await onDeleteOrder(order.id);
        await fetchServerOrders(currentPage, orderTab, paymentFilter, debouncedSearch);
      } catch {
        // Notifications handled centrally
      } finally {
        setDeletingId(null);
      }
    }
  };

  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);

  const handleExportExcel = async () => {
    const targetOrders = orders.length > 0 ? orders : serverOrders;
    if (targetOrders.length === 0) {
      notify('info', 'Data Kosong', 'Tidak ada data transaksi untuk diekspor ke Excel.');
      return;
    }

    setIsExportingExcel(true);
    try {
      let totalGrossRevenue = 0;
      let totalRealCashIn = 0;
      let totalUnpaidReceivables = 0;
      let totalLaundryKg = 0;
      let totalRetailRevenue = 0;
      let totalLaundryRevenue = 0;
      let paidOrdersCount = 0;
      let unpaidOrdersCount = 0;
      let cashAmount = 0;
      let qrisAmount = 0;
      let selfScanQrisAmount = 0;

      targetOrders.forEach((o) => {
        if (o.status === 'canceled') return;
        totalGrossRevenue += o.totalAmount;
        if (o.paymentStatus === 'paid') {
          paidOrdersCount += 1;
          totalRealCashIn += o.totalAmount;
          if (isSelfScanQrisMethod(o.paymentMethod)) selfScanQrisAmount += o.totalAmount;
          else if (isStoreQrisMethod(o.paymentMethod)) qrisAmount += o.totalAmount;
          else cashAmount += o.totalAmount;
        } else {
          unpaidOrdersCount += 1;
          const received = o.amountPaid || 0;
          totalRealCashIn += received;
          totalUnpaidReceivables += Math.max(0, o.totalAmount - received);
          if (received > 0) {
            if (isSelfScanQrisMethod(o.paymentMethod)) selfScanQrisAmount += received;
            else if (isStoreQrisMethod(o.paymentMethod)) qrisAmount += received;
            else cashAmount += received;
          }
        }
        totalLaundryKg += o.weightKg || 0;
        const retailRev = getOrderRetailSummary(o, inventory).revenue;
        totalRetailRevenue += retailRev;
        totalLaundryRevenue += Math.max(0, o.totalAmount - retailRev);
      });

      const totalPeriodExpenses = (expenses || []).reduce((acc, e) => acc + e.amount, 0);
      const netProfit = totalGrossRevenue - totalPeriodExpenses;
      const netCashIn = totalRealCashIn - totalPeriodExpenses;

      await exportFinancialReportToExcel({
        orders: targetOrders,
        expenses: expenses || [],
        metrics: {
          totalGrossRevenue,
          totalRealCashIn,
          totalUnpaidReceivables,
          totalLaundryKg,
          totalLaundryRevenue,
          totalRetailRevenue,
          totalOrdersCount: targetOrders.length,
          paidOrdersCount,
          unpaidOrdersCount,
          cashAmount,
          qrisAmount,
          selfScanQrisAmount,
          totalPeriodExpenses,
          netProfit,
          netCashIn,
        },
        periodLabel: 'Riwayat Seluruh Pesanan',
        storeProfile,
      });

      notify('success', 'Export Excel Berhasil', 'File rekap transaksi pesanan berhasil diunduh.');
    } catch (err: any) {
      console.error('[Export Orders Excel Error]:', err);
      notify('error', 'Gagal Export Excel', err?.message || 'Terjadi kesalahan saat memproses ekspor Excel.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Daftar Pesanan Cucian
          </h1>
        </div>
        <div>
          <button
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Unduh rekap transaksi & laporan dalam format Excel (.xlsx)"
          >
            {isExportingExcel ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Two Main Tabs (Diproses vs Selesai), Search & Payment Filter */}
      <div className="bg-white p-3.5 sm:p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* 2 Main Tabs: Diproses vs Selesai */}
          <div
            role="tablist"
            aria-label="Status pengerjaan pesanan"
            className="grid grid-cols-2 sm:inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/70 gap-1"
          >
            {[
              { id: 'in_progress' as const, label: 'Diproses' },
              { id: 'completed' as const, label: 'Selesai' },
            ].map((tab) => {
              const isActive = orderTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setOrderTab(tab.id);
                    setCurrentPage(1);
                  }}
                  className={`min-h-[44px] sm:min-h-[40px] px-4 sm:px-5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isActive
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white/70 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Search box */}
          <div className="relative w-full md:w-80">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama, no HP, nota..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Cari pesanan berdasarkan nama, nomor HP, atau nomor nota"
              className="w-full min-h-[44px] sm:min-h-[40px] pl-10 pr-9 py-2 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 transition-colors"
            />
            {isLoadingOrders ? (
              <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-teal-700" />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Bersihkan pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        </div>

        {/* Payment filter pills (Lunas / Belum Lunas) & total count */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700">Filter Pembayaran:</span>
            {[
              { id: 'paid' as const, label: 'Lunas' },
              { id: 'unpaid' as const, label: 'Belum Lunas' },
            ].map((item) => {
              const isSelected = paymentFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setPaymentFilter((prev) => (prev === item.id ? 'all' : item.id));
                    setCurrentPage(1);
                  }}
                  className={`min-h-[44px] sm:min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    isSelected
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200/80'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-600 font-medium tabular-nums ml-auto">
            {totalItems} transaksi
          </span>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs relative">
        {isLoadingOrders && (
          <div className="absolute inset-0 bg-white/50 backdrop-blur-2xs z-10 flex items-center justify-center">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white shadow-md border border-slate-200 text-xs font-semibold text-teal-800 animate-in fade-in">
              <Loader2 size={14} className="animate-spin text-teal-700" />
              <span>Memuat halaman {currentPage}...</span>
            </div>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-2.5 px-3.5 font-medium">Nota & Waktu</th>
                <th className="py-2.5 px-3.5 font-medium">Pelanggan</th>
                <th className="py-2.5 px-3.5 font-medium">Layanan</th>
                <th className="py-2.5 px-3.5 font-medium">Tagihan</th>
                <th className="py-2.5 px-3.5 font-medium">Status Proses</th>
                <th className="py-2.5 px-3.5 text-center font-medium">Aksi Cepat</th>
                <th className="py-2.5 px-3.5 text-right font-medium">Menu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {serverOrders.map((order) => {
                const { nextStatus, actionLabel: nextLabel } = getNextOrderStatus(order);
                const waUrl =
                  order.status === 'ready'
                    ? generateReadyWhatsAppUrl(order, storeProfile)
                    : generateWhatsAppReceiptUrl(order, storeProfile);

                return (
                  <tr key={order.id} className="hover:bg-slate-50 transition-colors">
                    {/* Nota & Date */}
                    <td className="py-3 px-3.5">
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {order.invoiceNo}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {formatDateTime(order.createdAt)}
                      </div>
                    </td>

                    {/* Customer */}
                    <td className="py-3 px-3.5 max-w-[200px] break-words">
                      <div className="font-semibold text-slate-900 break-words whitespace-normal">{order.customerName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {order.customerPhone}
                      </div>
                      {order.customerAddress && (
                        <div className="text-[10px] text-slate-500 break-words whitespace-normal mt-0.5">
                          {order.customerAddress}
                        </div>
                      )}
                    </td>

                    {/* Service Details */}
                    <td className="py-3 px-3.5 max-w-[240px] break-words">
                      <div className="font-medium text-slate-800 break-words whitespace-normal">{order.serviceName}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <strong className="text-slate-700">
                          {order.weightKg && Number(order.weightKg) > 0 ? `${order.weightKg} kg` : '-'}
                        </strong>
                        {Number(order.ironWeightKg ?? (order as any).iron_weight_kg ?? 0) > 0 && (
                          <span className="text-amber-800 font-semibold"> (Gosok: {Number(order.ironWeightKg ?? (order as any).iron_weight_kg)} kg)</span>
                        )}
                        {needsIroning(order) && (
                          <span> &bull; Setrika</span>
                        )}
                        <span> &bull; </span>
                        <span>{order.soapOption === 'shop_soap' ? 'Sabun Toko' : 'Sabun Sendiri'}</span>
                      </div>
                    </td>

                    {/* Amount & Payment */}
                    <td className="py-3 px-3.5">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                        {formatRupiah(order.totalAmount)}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            order.paymentStatus === 'paid'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {order.paymentStatus === 'paid' ? 'Lunas' : 'Belum Lunas'}
                        </span>
                        {order.paymentStatus === 'paid' && order.paymentMethod && (
                          <span
                            className={`text-[10px] font-semibold ${
                              isSelfScanQrisMethod(order.paymentMethod)
                                ? 'text-indigo-700'
                                : 'text-slate-600'
                            }`}
                          >
                            ({getPaymentMethodLabel(order.paymentMethod)})
                          </span>
                        )}
                        {order.paymentStatus === 'unpaid' && (
                          <span className="text-[10px] text-slate-400 italic">
                            (Belum Ditentukan)
                          </span>
                        )}
                      </div>
                      {order.paymentStatus === 'unpaid' && (
                        <button
                          onClick={() => handleOpenSettleModal(order)}
                          className="mt-1 text-[11px] font-semibold text-teal-700 hover:underline block"
                        >
                          Lunasi Sekarang
                        </button>
                      )}
                    </td>

                    {/* Status badge */}
                    <td className="py-3 px-3.5">
                      {getStatusBadge(order.status)}
                      {order.status === 'ready' && (
                        <div className="mt-1">
                          {order.waNotificationSent ? (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium border border-emerald-200" title={`WA terkirim otomatis pada ${order.waNotificationSentAt || ''}`}>
                              <CheckCircle2 size={10} />
                              <span>WA Terkirim</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResendWA(order.id)}
                              disabled={resendingId === order.id}
                              className="inline-flex items-center gap-1 text-[10px] text-amber-800 bg-amber-50 hover:bg-amber-100 px-1.5 py-0.5 rounded font-medium border border-amber-200 transition-colors cursor-pointer"
                              title="Kirim notifikasi WhatsApp ke pelanggan"
                            >
                              {resendingId === order.id ? (
                                <Loader2 size={10} className="animate-spin" />
                              ) : (
                                <MessageSquare size={10} />
                              )}
                              <span>Kirim Notif WA</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Quick Step Button */}
                    <td className="py-3 px-3.5 text-center">
                      {nextStatus ? (
                        <button
                          type="button"
                          disabled={updatingStatusId !== null}
                          onClick={() => handleUpdateStatus(order.id, nextStatus)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors shadow-2xs"
                        >
                          {updatingStatusId === order.id ? (
                            <>
                              <Loader2 size={12} className="animate-spin" />
                              <span>Memproses...</span>
                            </>
                          ) : (
                            <>
                              <span>{nextLabel}</span>
                              <ArrowRight size={12} />
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Selesai</span>
                      )}
                    </td>

                    {/* Action buttons */}
                    <td className="py-3 px-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* WhatsApp Button */}
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`p-1.5 rounded text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                            order.status === 'ready'
                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                              : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                          title="Kirim pesan WhatsApp"
                        >
                          <Send size={13} />
                          <span className="hidden sm:inline">
                            {order.status === 'ready' ? 'Siap' : 'Nota'}
                          </span>
                        </a>

                        {/* Print Struk */}
                        <button
                          onClick={() => onSelectOrder(order, 'receipt')}
                          className="p-1.5 rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                          title="Cetak Struk Nota"
                        >
                          <Printer size={14} />
                        </button>

                        {/* Edit Nota (Tetap 1 Nota) */}
                        <button
                          onClick={() => setEditingOrder(order)}
                          className="p-1.5 rounded text-slate-600 hover:bg-cyan-50 hover:text-cyan-800 transition-colors"
                          title="Edit Nota (Ubah layanan, berat, data pelanggan, atau pembayaran)"
                        >
                          <Edit3 size={14} />
                        </button>


                        {/* Cancel order button if not already canceled/completed */}
                        {order.status !== 'canceled' && order.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order)}
                            className="p-1.5 rounded text-amber-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                            title="Batalkan transaksi ini (keluarkan dari omset)"
                          >
                            <XCircle size={14} />
                          </button>
                        )}

                        {/* Delete button */}
                        <button
                          type="button"
                          disabled={deletingId === order.id}
                          onClick={() => handleDeleteOrder(order)}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                          title="Hapus pesanan"
                        >
                          {deletingId === order.id ? (
                            <Loader2 size={14} className="animate-spin text-rose-600" />
                          ) : (
                            <Trash2 size={14} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <PaginationBar
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          itemCountOnPage={serverOrders.length}
          onPageChange={setCurrentPage}
          entityName="pesanan"
          isLoading={isLoadingOrders}
        />

        {!isLoadingOrders && serverOrders.length === 0 && (
          <div className="text-center py-10 px-4 text-slate-600 text-xs space-y-2">
            <p className="font-semibold text-slate-700">
              {paymentFilter !== 'all' || debouncedSearch
                ? 'Tidak ada transaksi yang cocok dengan filter atau pencarian.'
                : orderTab === 'in_progress'
                ? 'Tidak ada pesanan cucian yang sedang diproses.'
                : 'Belum ada pesanan cucian yang berstatus selesai.'}
            </p>
            {(paymentFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setPaymentFilter('all');
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                Reset Filter &amp; Pencarian
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modal Pelunasan Pembayaran */}
      {settleOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-lg space-y-3.5">
            <h2 className="text-base font-bold text-slate-900">Pelunasan Pembayaran</h2>
            <p className="text-xs text-slate-500">
              Nota <strong>{settleOrder.invoiceNo}</strong> ({settleOrder.customerName})
            </p>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs flex justify-between items-center">
              <span className="text-slate-600">Total Tagihan:</span>
              <span className="font-bold text-sm text-slate-900 tabular-nums">
                {formatRupiah(settleOrder.totalAmount)}
              </span>
            </div>

            {(() => {
              const settleEligibility = checkOrderSelfScanQrisEligibility(settleOrder);
              return (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Metode Bayar:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSettleMethod('cash')}
                      className={`py-2 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[40px] ${
                        settleMethod === 'cash'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Banknote size={14} />
                      <span>Tunai (Cash)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettleMethod('qris')}
                      className={`py-2 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer min-h-[40px] ${
                        settleMethod === 'qris'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <QrCode size={14} />
                      <span>Scan QRIS</span>
                    </button>
                    <button
                      type="button"
                      disabled={!settleEligibility.eligible}
                      onClick={() => {
                        if (settleEligibility.eligible) {
                          setSettleMethod(SELF_SCAN_QRIS_METHOD);
                        }
                      }}
                      title={settleEligibility.reason}
                      className={`col-span-2 py-2 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors min-h-[40px] ${
                        settleMethod === SELF_SCAN_QRIS_METHOD
                          ? 'bg-indigo-700 text-white border-indigo-700 cursor-pointer'
                          : settleEligibility.eligible
                          ? 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-50 cursor-pointer'
                          : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <QrCode size={14} />
                      <span>Scan Qris Sendiri</span>
                    </button>
                  </div>
                  {!settleEligibility.eligible && (
                    <p className="text-[11px] text-slate-600">{settleEligibility.reason}</p>
                  )}
                </div>
              );
            })()}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={isSettling}
                onClick={() => setSettleOrder(null)}
                className="flex-1 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSettling}
                onClick={handleConfirmSettle}
                className="flex-1 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-1.5"
              >
                {isSettling ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Tandai Lunas</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Nota (Tetap 1 Nota) */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          services={services}
          inventory={inventory}
          isOpen={Boolean(editingOrder)}
          onClose={() => setEditingOrder(null)}
          onSave={async (id, data) => {
            if (onUpdateOrder) {
              await onUpdateOrder(id, data);
            } else {
              await api.updateOrder(id, data);
            }
            await fetchServerOrders(currentPage, orderTab, paymentFilter, debouncedSearch);
          }}
        />
      )}
    </div>
  );
};