import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign,
  Scale,
  Clock,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Banknote,
  ArrowRight,
  Plus,
  Send,
  Boxes,
  ChevronRight,
  TrendingUp,
  Loader2,
  Wallet,
  TrendingDown,
  Truck,
  ShoppingBag,
  RotateCw,
  Calendar,
} from 'lucide-react';
import {
  LaundryOrder,
  DashboardSummary,
  StoreProfile,
  OrderStatus,
  DailyExpense,
} from '../../types';
import {
  formatRupiah,
  generateReadyWhatsAppUrl,
  generateWhatsAppReceiptUrl,
  toLocalDateString,
} from '../../utils/formatters';
import { getNextOrderStatus, needsIroning, isDropOffOrder } from '../../utils/orderWorkflow';
import { api } from '../../services/api';
import { PaginationBar } from '../common/PaginationBar';

interface OverviewTabProps {
  summary: DashboardSummary;
  orders: LaundryOrder[];
  storeProfile: StoreProfile;
  onNavigateTab: (tab: string) => void;
  onUpdateOrderStatus: (orderId: string, newStatus: OrderStatus) => Promise<void> | void;
  onSelectOrder: (order: LaundryOrder) => void;
  expenses?: DailyExpense[];
  onOpenExpenseModal?: () => void;
  onRefresh?: () => Promise<void> | void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  summary,
  orders,
  storeProfile,
  onNavigateTab,
  onUpdateOrderStatus,
  onSelectOrder,
  expenses = [],
  onOpenExpenseModal,
  onRefresh,
}) => {
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>(() => {
    const now = new Date();
    return now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
  });

  // Real Server-Side Pagination for Recent Transactions in Overview
  const [recentOrdersPage, setRecentOrdersPage] = useState<number>(1);
  const recentOrdersPerPage = 6;
  const [paginatedOrders, setPaginatedOrders] = useState<LaundryOrder[]>([]);
  const [totalRecentOrders, setTotalRecentOrders] = useState<number>(orders.length);
  const [totalRecentPages, setTotalRecentPages] = useState<number>(1);
  const [isLoadingOrders, setIsLoadingOrders] = useState<boolean>(false);

  const fetchRecentOrders = useCallback(async (page: number) => {
    setIsLoadingOrders(true);
    try {
      const res = await api.getOrdersPaginated(page, recentOrdersPerPage);
      setPaginatedOrders(res.orders);
      setTotalRecentOrders(res.pagination.total_items);
      setTotalRecentPages(res.pagination.total_pages);
    } catch {
      const start = (page - 1) * recentOrdersPerPage;
      setPaginatedOrders(orders.slice(start, start + recentOrdersPerPage));
      setTotalRecentOrders(orders.length);
      setTotalRecentPages(Math.max(1, Math.ceil(orders.length / recentOrdersPerPage)));
    } finally {
      setIsLoadingOrders(false);
    }
  }, [orders, recentOrdersPerPage]);

  useEffect(() => {
    fetchRecentOrders(recentOrdersPage);
  }, [recentOrdersPage, fetchRecentOrders]);

  const handleUpdateStatus = async (orderId: string, newStatus: OrderStatus) => {
    if (updatingStatusId) return;
    setUpdatingStatusId(orderId);
    try {
      await onUpdateOrderStatus(orderId, newStatus);
      await fetchRecentOrders(recentOrdersPage);
    } catch (err: any) {
      alert('Gagal memperbarui status pesanan: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Filter active and ready orders for pipeline
  const activeOrders = orders.filter((o) =>
    ['received', 'washing', 'drying', 'ironing'].includes(o.status)
  );
  const readyOrders = orders.filter((o) => o.status === 'ready');
  const displayedOrders = paginatedOrders.length > 0 ? paginatedOrders : orders.slice(0, recentOrdersPerPage);

  // Filter today's expenses
  const todayDateStr = toLocalDateString();
  const todayExpenses = expenses.filter(
    (e) => (e.date || toLocalDateString(e.createdAt)) === todayDateStr
  );

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'received':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">Antrean</span>;
      case 'washing':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-100 text-cyan-800 border border-cyan-200">Sedang Cuci</span>;
      case 'drying':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">Pengeringan</span>;
      case 'ironing':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">Sedang Disetrika</span>;
      case 'ready':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 animate-pulse">Siap Diambil</span>;
      case 'completed':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">Selesai</span>;
      case 'canceled':
        return <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">Batal</span>;
      default:
        return null;
    }
  };

  const netProfitToday =
    summary?.todayNetProfit ?? ((summary?.todayRevenue || 0) - (summary?.todayExpense || 0));

  // Filter today's & this month's drop-off orders
  const currentMonthStr = todayDateStr.slice(0, 7);
  const todayDropOffOrders = orders.filter(
    (o) =>
      o.status !== 'canceled' &&
      toLocalDateString(o.createdAt) === todayDateStr &&
      isDropOffOrder(o)
  );
  const monthDropOffOrders = orders.filter(
    (o) =>
      o.status !== 'canceled' &&
      toLocalDateString(o.createdAt).slice(0, 7) === currentMonthStr &&
      isDropOffOrder(o)
  );

  const handleManualRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (onRefresh) {
        await onRefresh();
      }
      await fetchRecentOrders(recentOrdersPage);
      const now = new Date();
      setLastRefreshedAt(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB');
    } finally {
      setIsRefreshing(false);
    }
  };

  const formatTodayHeader = () => {
    const d = new Date();
    return d.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const todayDropOffCount =
    summary?.todayDropOffOrdersCount !== undefined
      ? summary.todayDropOffOrdersCount
      : todayDropOffOrders.length;

  const todayDropOffRevenue =
    summary?.todayDropOffRevenue !== undefined
      ? summary.todayDropOffRevenue
      : todayDropOffOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0);

  const monthDropOffCount =
    summary?.monthDropOffOrdersCount !== undefined
      ? summary.monthDropOffOrdersCount
      : monthDropOffOrders.length;

  // Filter today's & this month's retail sales
  const todayOrders = orders.filter(
    (o) => o.status !== 'canceled' && toLocalDateString(o.createdAt) === todayDateStr
  );
  const monthOrders = orders.filter(
    (o) => o.status !== 'canceled' && toLocalDateString(o.createdAt).slice(0, 7) === currentMonthStr
  );

  const todayRetailRevenue =
    summary?.todayRetailRevenue !== undefined
      ? summary.todayRetailRevenue
      : todayOrders.reduce((sum, o) => sum + (o.retailTotal || 0), 0);

  const todayRetailQty =
    summary?.todayRetailQty !== undefined
      ? summary.todayRetailQty
      : todayOrders.reduce((sum, o) => {
          if (!o.retailItems || o.retailItems.length === 0) {
            return sum + ((o.retailTotal || 0) > 0 ? 1 : 0);
          }
          return sum + o.retailItems.reduce((iSum, item) => iSum + (item.quantity || 1), 0);
        }, 0);

  const monthRetailRevenue =
    summary?.monthRetailRevenue !== undefined
      ? summary.monthRetailRevenue
      : monthOrders.reduce((sum, o) => sum + (o.retailTotal || 0), 0);

  return (
    <div className="space-y-6">
      {/* Real-time Status & Sync Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 font-medium">
          <Calendar size={16} className="text-teal-600" />
          <span>Hari Ini: <strong className="text-slate-900">{formatTodayHeader()}</strong></span>
          <span className="text-slate-300">|</span>
          <span className="text-xs text-slate-500">Waktu Lokal Toko (WIB)</span>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-xs text-slate-400">
            Terakhir sinkron: <span className="font-semibold text-slate-600">{lastRefreshedAt}</span>
          </span>
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            title="Klik untuk memperbarui metrik Ringkasan hari ini secara langsung"
          >
            <RotateCw size={13} className={isRefreshing ? 'animate-spin text-teal-600' : 'text-slate-600'} />
            <span>{isRefreshing ? 'Menyinkronkan...' : 'Segarkan Data'}</span>
          </button>
        </div>
      </div>

      {/* Welcome & Quick Action Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-teal-950 rounded-2xl p-6 text-white border border-slate-800/80 shadow-sm relative overflow-hidden">
        <div className="absolute -right-8 -bottom-8 w-60 h-60 bg-teal-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {(storeProfile.storeName || 'Washly Laundry').replace(/DEV PREVIEW/gi, '').trim()}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => onNavigateTab('laundry_pos')}
              className="flex items-center gap-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold px-4 py-2.5 rounded-xl shadow-xs transition-all active:scale-95 text-sm cursor-pointer"
            >
              <Plus size={18} />
              <span>Kasir Laundry Baru</span>
            </button>
            <button
              onClick={() => onNavigateTab('retail_pos')}
              className="flex items-center gap-2 bg-slate-800/90 hover:bg-slate-700 text-white font-medium px-4 py-2.5 rounded-xl border border-slate-700/80 transition-all text-sm cursor-pointer"
            >
              <Boxes size={18} />
              <span>Jual Retail Minuman/Sabun</span>
            </button>
            <button
              onClick={() => {
                if (onOpenExpenseModal) onOpenExpenseModal();
                else onNavigateTab('expenses');
              }}
              className="flex items-center gap-2 bg-slate-800/90 hover:bg-slate-700 text-slate-200 font-medium px-4 py-2.5 rounded-xl border border-slate-700/80 transition-all text-sm cursor-pointer"
            >
              <Wallet size={18} className="text-rose-400" />
              <span>Catat Pengeluaran</span>
            </button>
          </div>
        </div>
      </div>

      {/* 1. Ringkasan Finansial Hari Ini (Omset, Pengeluaran & Pendapatan Bersih) */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Kinerja Finansial Hari Ini
          </h2>
          <button
            onClick={() => onNavigateTab('reports')}
            className="text-xs font-bold text-cyan-700 hover:text-cyan-800 flex items-center gap-1 cursor-pointer"
          >
            Buku Kas Pengeluaran <ChevronRight size={14} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Omset Hari Ini */}
          <div
            onClick={() => onNavigateTab('reports')}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all cursor-pointer group"
            title="Klik untuk membuka menu Laporan Keuangan"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-cyan-700 transition-colors">
                Pemasukan Kotor (Omset)
              </span>
              <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center font-bold group-hover:bg-cyan-100 transition-colors">
                <DollarSign size={20} />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatRupiah(summary?.todayRevenue || 0)}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md font-semibold border border-emerald-200/60" title="Kas tunai yang diterima hari ini">
                  <Banknote size={12} /> Tunai: {formatRupiah(summary?.cashRevenue || 0)}
                </span>
                <span className="inline-flex items-center gap-1 text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded-md font-semibold border border-cyan-200/60" title="Pembayaran QRIS yang diterima hari ini">
                  <CreditCard size={12} /> QRIS: {formatRupiah(summary?.qrisRevenue || 0)}
                </span>
                {(summary?.transferRevenue || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md font-semibold border border-indigo-200/60" title="Transfer bank masuk hari ini">
                    <Wallet size={12} /> Transfer: {formatRupiah(summary?.transferRevenue || 0)}
                  </span>
                )}
                {(summary?.todayUnpaidRevenue || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md font-semibold border border-amber-200/60" title="Tagihan pesanan hari ini yang belum lunas (piutang berjalan)">
                    <Clock size={12} /> Belum Lunas: {formatRupiah(summary?.todayUnpaidRevenue || 0)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Pengeluaran Kas Hari Ini */}
          <div
            onClick={() => onNavigateTab('expenses')}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-rose-200 transition-all cursor-pointer group"
            title="Klik untuk melihat catatan Pengeluaran Kas"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-rose-600 group-hover:text-rose-700 transition-colors">
                Pengeluaran Kas Hari Ini
              </span>
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold group-hover:bg-rose-100 transition-colors">
                <Wallet size={20} />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl font-extrabold text-rose-600 tabular-nums">
                {formatRupiah(summary?.todayExpense || 0)}
              </div>
              <div className="flex items-center justify-end mt-2 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenExpenseModal) onOpenExpenseModal();
                    else onNavigateTab('expenses');
                  }}
                  className="inline-flex items-center gap-1 font-bold text-rose-600 hover:text-rose-700 underline cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Catat</span>
                </button>
              </div>
            </div>
          </div>

          {/* Pendapatan Bersih (Net Profit) */}
          <div
            onClick={() => onNavigateTab('reports')}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-slate-300 transition-all sm:col-span-2 lg:col-span-1 cursor-pointer group"
            title="Klik untuk membuka menu Laporan Keuangan"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-emerald-700 transition-colors">
                Pendapatan Bersih (Net Profit)
              </span>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold transition-colors ${
                  netProfitToday >= 0
                    ? 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100'
                    : 'bg-rose-50 text-rose-600 group-hover:bg-rose-100'
                }`}
              >
                {netProfitToday >= 0 ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
              </div>
            </div>
            <div className="mt-3">
              <div
                className={`text-2xl font-extrabold tabular-nums ${
                  netProfitToday >= 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {formatRupiah(netProfitToday)}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                Omset dikurangi pengeluaran operasional outlet hari ini.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Status Operasional & Pesanan Layanan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {/* Total Kg Dicuci */}
        <div
          onClick={() => onNavigateTab('orders')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-cyan-200 transition-all cursor-pointer group"
          title="Klik untuk melihat Daftar Pesanan Cucian"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-cyan-700 transition-colors">
              Total Cucian Hari Ini
            </span>
            <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center font-bold group-hover:bg-cyan-100 transition-colors">
              <Scale size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {(summary?.todayKg || 0).toFixed(1)} <span className="text-base font-medium text-slate-500">kg</span>
            </div>
            <p className="text-xs text-slate-500 mt-2 flex items-center gap-1">
              <TrendingUp size={13} className="text-cyan-600" />
              <span>Bulan ini: <strong>{(summary?.monthKg || 0).toFixed(1)} kg</strong></span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Berat cucian kiloan masuk hari ini.
            </p>
          </div>
        </div>

        {/* Total Drop Off (Layanan Titip / Antar-Jemput) */}
        <div
          onClick={() => onNavigateTab('drop_off_commission')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-indigo-200 transition-all cursor-pointer group"
          title="Klik untuk membuka menu Drop-Off Karyawan"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-indigo-600 transition-colors">
                PESANAN DROP-OFF
              </span>
              <span className="ml-1.5 inline-block text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100/80">
                Bagian Omset
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold group-hover:bg-indigo-100 transition-colors">
              <Truck size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {todayDropOffCount} <span className="text-base font-medium text-slate-500">pesanan</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100/80">
                Nilai: {formatRupiah(todayDropOffRevenue)}
              </span>
              <span>Bulan ini: <strong>{monthDropOffCount} pesanan</strong></span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Layanan titip/antar-jemput hari ini (termasuk di dalam omset).
            </p>
          </div>
        </div>

        {/* Penjualan Retail & Minuman */}
        <div
          onClick={() => onNavigateTab('retail_pos')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-teal-200 transition-all cursor-pointer group"
          title="Klik untuk membuka Kasir Retail"
        >
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-teal-600 transition-colors">
                PENJUALAN RETAIL
              </span>
              <span className="ml-1.5 inline-block text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-100/80">
                Bagian Omset
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold group-hover:bg-teal-100 transition-colors">
              <ShoppingBag size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatRupiah(todayRetailRevenue)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-2 text-xs text-slate-500">
              <span className="inline-flex items-center font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-100/80">
                {todayRetailQty} barang terjual
              </span>
              <span>Bulan ini: <strong>{formatRupiah(monthRetailRevenue)}</strong></span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Sabun, parfum & minuman hari ini (termasuk di dalam omset).
            </p>
          </div>
        </div>

        {/* Pesanan Aktif / Dalam Proses */}
        <div
          onClick={() => onNavigateTab('orders')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-blue-200 transition-all cursor-pointer group"
          title="Klik untuk melihat Daftar Pesanan (Sedang Dikerjakan)"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-blue-600 transition-colors">
              Sedang Dikerjakan
            </span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold group-hover:bg-blue-100 transition-colors">
              <Clock size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {summary?.activeOrdersCount || 0} <span className="text-base font-medium text-slate-500">pesanan</span>
            </div>
          </div>
        </div>

        {/* Siap Diambil / Selesai */}
        <div
          onClick={() => onNavigateTab('orders')}
          className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-purple-200 transition-all cursor-pointer group"
          title="Klik untuk melihat Daftar Pesanan (Siap Diambil)"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 group-hover:text-purple-600 transition-colors">
              Siap Diambil
            </span>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold group-hover:bg-purple-100 transition-colors">
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {summary?.readyOrdersCount || 0} <span className="text-base font-medium text-slate-500">paket</span>
            </div>
          </div>
        </div>
      </div>

      {/* Attention / Alert Bar if there are unpaid or low stock items */}
      {((summary?.unpaidOrdersCount || 0) > 0 || (summary?.lowStockItemsCount || 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(summary?.unpaidOrdersCount || 0) > 0 && (
            <div className="flex items-center justify-between p-4 bg-amber-50/80 border border-amber-200 rounded-2xl text-amber-900">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-200/80 text-amber-800">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <div className="font-bold text-sm">
                    {summary?.unpaidOrdersCount || 0} Pesanan Belum Lunas
                  </div>
                  <div className="text-xs text-amber-700">
                    Total tagihan tertunda: <strong>{formatRupiah(summary?.unpaidTotalAmount || 0)}</strong>
                  </div>
                </div>
              </div>
              <button
                onClick={() => onNavigateTab('orders')}
                className="px-3 py-1.5 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Lihat Tagihan
              </button>
            </div>
          )}

          {(summary?.lowStockItemsCount || 0) > 0 && (
            <div className="flex items-center justify-between p-4 bg-rose-50/80 border border-rose-200 rounded-2xl text-rose-900">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-rose-200/80 text-rose-800">
                  <Boxes size={20} />
                </div>
                <div>
                  <div className="font-bold text-sm">
                    {summary?.lowStockItemsCount || 0} Barang Stok Menipis
                  </div>
                  <div className="text-xs text-rose-700">
                    Sabun, minuman, atau plastik butuh restock segera
                  </div>
                </div>
              </div>
              <button
                onClick={() => onNavigateTab('inventory')}
                className="px-3 py-1.5 bg-rose-200 hover:bg-rose-300 text-rose-900 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Restock Sekarang
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. Pengeluaran Hari Ini (Ringkasan Kas Keluar) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-rose-50 rounded-xl text-rose-600 border border-rose-100">
              <Wallet size={18} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                Pengeluaran Kas Keluar Hari Ini ({todayExpenses.length})
              </h3>
            </div>
          </div>

          <button
            onClick={() => onNavigateTab('expenses')}
            className="text-xs font-bold text-cyan-700 hover:text-cyan-800 flex items-center gap-1 cursor-pointer"
          >
            Lihat Riwayat <ChevronRight size={14} />
          </button>
        </div>

        {todayExpenses.length === 0 ? (
          <div className="p-5 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 text-center">
            <p className="text-xs font-medium text-slate-500">
              Belum ada catatan pengeluaran kas keluar untuk hari ini.
            </p>
            <button
              onClick={() => {
                if (onOpenExpenseModal) onOpenExpenseModal();
                else onNavigateTab('expenses');
              }}
              className="inline-flex items-center gap-1.5 mt-2 text-xs font-bold text-cyan-700 hover:underline cursor-pointer"
            >
              <Plus size={14} />
              <span>Catat Pengeluaran Pertama Hari Ini</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {todayExpenses.slice(0, 6).map((exp) => (
              <div
                key={exp.id}
                className="p-3.5 bg-slate-50/70 hover:bg-white rounded-xl border border-slate-200 transition-colors flex justify-between items-start"
              >
                <div className="min-w-0 pr-2">
                  <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                    {exp.categoryName || exp.category}
                  </span>
                  <p className="text-xs font-semibold text-slate-800 mt-1 truncate">
                    {exp.notes || 'Pengeluaran operasional'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Dicatat oleh: {exp.recordedBy || 'Kasir'}
                  </p>
                </div>
                <span className="text-xs font-bold text-rose-600 tabular-nums shrink-0">
                  {formatRupiah(exp.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ready Orders: Quick WhatsApp notification dispatch */}
      {readyOrders.length > 0 && (
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-bold">
                <Send size={16} />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  Cucian Siap Diambil ({readyOrders.length})
                </h3>
              </div>
            </div>
            <button
              onClick={() => onNavigateTab('orders')}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
            >
              Lihat Semua <ChevronRight size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {readyOrders.map((order) => {
              const waUrl = generateReadyWhatsAppUrl(order, storeProfile);
              return (
                <div
                  key={order.id}
                  className="bg-white p-4 rounded-xl border border-emerald-200/70 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">
                        {order.customerName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {order.invoiceNo}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      {order.weightKg} kg • {order.serviceName}
                    </div>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                      <span className="font-extrabold text-slate-900">
                        {formatRupiah(order.totalAmount)}
                      </span>
                      <span
                        className={`font-semibold px-2 py-0.5 rounded-md text-[11px] ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {order.paymentStatus === 'paid' ? 'Lunas' : 'Belum Lunas'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 pt-2 flex items-center gap-2">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                    >
                      <Send size={13} />
                      <span>Kirim WA</span>
                    </a>
                    <button
                      type="button"
                      disabled={updatingStatusId !== null}
                      onClick={() => handleUpdateStatus(order.id, 'completed')}
                      className="bg-slate-100 hover:bg-slate-200 disabled:opacity-60 disabled:cursor-not-allowed text-slate-700 text-xs font-semibold py-2 px-3 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      title="Tandai sudah diambil oleh pelanggan"
                    >
                      {updatingStatusId === order.id ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          <span>Menyimpan...</span>
                        </>
                      ) : (
                        <span>Diambil</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Work Pipeline: In Progress Orders */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Antrean Cucian Dalam Proses ({activeOrders.length})
            </h3>
          </div>
          <button
            onClick={() => onNavigateTab('orders')}
            className="text-xs font-bold text-cyan-700 hover:text-cyan-800 flex items-center gap-1 cursor-pointer"
          >
            Buka Tabel Pesanan <ChevronRight size={14} />
          </button>
        </div>

        {activeOrders.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <CheckCircle2 size={36} className="mx-auto text-emerald-500" />
            <h4 className="font-bold text-slate-800 mt-2 text-sm">Semua Cucian Telah Selesai!</h4>
            <p className="text-xs text-slate-500 mt-1">Tidak ada cucian yang sedang diproses saat ini.</p>
            <button
              onClick={() => onNavigateTab('laundry_pos')}
              className="inline-flex items-center gap-1.5 mt-3 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus size={14} />
              <span>Input Cucian Baru</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeOrders.map((order) => {
              const { nextStatus, actionLabel: nextLabel } = getNextOrderStatus(order);
              return (
                <div
                  key={order.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-cyan-300 hover:shadow-sm transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">
                        {order.customerName}
                      </span>
                      {getStatusBadge(order.status)}
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      <span className="font-semibold">{order.weightKg} kg</span> • {order.serviceName}
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {order.isExpress && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                          ⚡ EXPRESS
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                        {needsIroning(order) ? 'Gosok: Ya' : 'Gosok: Tidak'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                        {order.soapOption === 'shop_soap' ? 'Sabun Toko' : 'Sabun Sendiri'}
                      </span>
                    </div>

                    {order.notes && (
                      <p className="text-[11px] text-slate-500 italic mt-2 line-clamp-1">
                        "{order.notes}"
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-slate-400">Total</div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {formatRupiah(order.totalAmount)}
                      </div>
                    </div>

                    {nextStatus && (
                      <button
                        type="button"
                        disabled={updatingStatusId !== null}
                        onClick={() => handleUpdateStatus(order.id, nextStatus)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 disabled:bg-cyan-800/60 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
                      >
                        {updatingStatusId === order.id ? (
                          <>
                            <Loader2 size={13} className="animate-spin" />
                            <span>Memproses...</span>
                          </>
                        ) : (
                          <>
                            <span>{nextLabel}</span>
                            <ArrowRight size={13} />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Orders Overview */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-900 text-base">Riwayat Transaksi Terkini</h3>
          </div>
          <button
            onClick={() => onNavigateTab('orders')}
            className="text-xs font-bold text-cyan-700 hover:text-cyan-800 flex items-center gap-1 cursor-pointer"
          >
            Lihat Semua Transaksi <ChevronRight size={14} />
          </button>
        </div>

        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-left text-sm text-slate-700">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="pb-3">No. Nota</th>
                <th className="pb-3">Pelanggan</th>
                <th className="pb-3">Layanan</th>
                <th className="pb-3">Berat</th>
                <th className="pb-3">Total</th>
                <th className="pb-3">Bayar</th>
                <th className="pb-3">Status</th>
                <th className="pb-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedOrders.map((order) => {
                const waUrl = generateWhatsAppReceiptUrl(order, storeProfile);
                return (
                  <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 font-mono text-xs font-semibold text-slate-900">
                      {order.invoiceNo}
                    </td>
                    <td className="py-3">
                      <div className="font-semibold text-slate-900 text-xs sm:text-sm">
                        {order.customerName}
                      </div>
                      <div className="text-[11px] text-slate-400">{order.customerPhone}</div>
                    </td>
                    <td className="py-3 text-xs">
                      {order.serviceName}
                      {order.retailItems && order.retailItems.length > 0 && (
                        <span className="ml-1 text-[10px] text-cyan-700 bg-cyan-50 px-1.5 py-0.5 rounded font-medium">
                          +{order.retailItems.length} retail
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-xs font-semibold">
                      {order.weightKg} kg
                    </td>
                    <td className="py-3 font-bold text-slate-900 text-xs sm:text-sm">
                      {formatRupiah(order.totalAmount)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {order.paymentStatus === 'paid' ? 'Lunas' : 'Belum Lunas'}
                      </span>
                    </td>
                    <td className="py-3">
                      {getStatusBadge(order.status)}
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
                          title="Kirim Nota via WA"
                        >
                          <Send size={15} />
                        </a>
                        <button
                          onClick={() => onSelectOrder(order)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Lihat Detail Nota"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <PaginationBar
          currentPage={recentOrdersPage}
          totalPages={totalRecentPages}
          totalItems={totalRecentOrders}
          itemsPerPage={recentOrdersPerPage}
          itemCountOnPage={displayedOrders.length}
          onPageChange={setRecentOrdersPage}
          isLoading={isLoadingOrders}
          entityName="transaksi"
        />
      </div>
    </div>
  );
};
