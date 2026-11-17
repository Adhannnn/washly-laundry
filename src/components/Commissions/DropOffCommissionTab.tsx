import React, { useState, useMemo } from 'react';
import {
  Coins,
  Wallet,
  Search,
  ArrowUpRight,
  Receipt,
  CheckCircle2,
  Clock,
  User,
  Trash2,
  X,
  AlertCircle,
  TrendingUp,
  FileText,
} from 'lucide-react';
import {
  LaundryOrder,
  DailyExpense,
  StoreProfile,
  UserSession,
  DropOffWithdrawal,
} from '../../types';
import {
  formatRupiah,
  formatDate,
  formatDateTime,
  toLocalDateString,
  toLocalMonthString,
} from '../../utils/formatters';
import { isDropOffOrder, getOrderDropOffRevenue } from '../../utils/orderWorkflow';
import { CurrencyInput } from '../common/CurrencyInput';

export type PeriodFilter = 'today' | 'yesterday' | 'last7days' | 'thisMonth' | 'all' | 'custom';

interface DropOffCommissionTabProps {
  orders: LaundryOrder[];
  expenses: DailyExpense[];
  withdrawals: DropOffWithdrawal[];
  storeProfile: StoreProfile;
  currentUser?: UserSession | null;
  commissionRate?: number;
  onUpdateCommissionRate?: (rate: number) => void;
  onWithdrawCommission: (amount: number, recipientName: string, notes?: string) => Promise<void>;
  onDeleteWithdrawal: (id: string) => Promise<void> | void;
  onSelectOrder?: (order: LaundryOrder) => void;
}

export const DropOffCommissionTab: React.FC<DropOffCommissionTabProps> = ({
  orders,
  expenses: _expenses,
  withdrawals,
  storeProfile: _storeProfile,
  currentUser,
  commissionRate: _commissionRate,
  onUpdateCommissionRate: _onUpdateCommissionRate,
  onWithdrawCommission,
  onDeleteWithdrawal,
  onSelectOrder,
}) => {
  // Period filter state
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('today');
  const [customDate, setCustomDate] = useState<string>(() => toLocalDateString());

  // Search filter
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSubView, setActiveSubView] = useState<'transactions' | 'withdrawals'>('transactions');

  // Withdrawal Modal State
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState<boolean>(false);
  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);
  const [recipientName, setRecipientName] = useState<string>(() => currentUser?.name || 'Karyawan');
  const [withdrawNotes, setWithdrawNotes] = useState<string>('');
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState<boolean>(false);
  const [withdrawError, setWithdrawError] = useState<string>('');

  // Delete Withdrawal confirmation
  const [withdrawalToDelete, setWithdrawalToDelete] = useState<DropOffWithdrawal | null>(null);
  const [isDeletingWithdrawal, setIsDeletingWithdrawal] = useState<boolean>(false);

  // Dates
  const todayStr = toLocalDateString();
  const monthStr = toLocalMonthString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = toLocalDateString(yesterday);
  const last7Days = new Date();
  last7Days.setDate(last7Days.getDate() - 7);
  const last7DaysStr = toLocalDateString(last7Days);

  // Filter Drop-Off orders in system
  const allDropOffOrders = useMemo(() => {
    return orders.filter((order) => order.status !== 'canceled' && isDropOffOrder(order));
  }, [orders]);

  // Filtered Orders by Selected Period
  const filteredOrders = useMemo(() => {
    return allDropOffOrders.filter((order) => {
      const orderDate = toLocalDateString(order.createdAt);

      if (periodFilter === 'today' && orderDate !== todayStr) return false;
      if (periodFilter === 'yesterday' && orderDate !== yesterdayStr) return false;
      if (periodFilter === 'last7days' && orderDate < last7DaysStr) return false;
      if (periodFilter === 'thisMonth' && !orderDate.startsWith(monthStr)) return false;
      if (periodFilter === 'custom' && orderDate !== customDate) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchInvoice = (order.invoiceNo || '').toLowerCase().includes(q);
        const matchCustomer = (order.customerName || '').toLowerCase().includes(q);
        const matchService = (order.serviceName || '').toLowerCase().includes(q);
        if (!matchInvoice && !matchCustomer && !matchService) return false;
      }

      return true;
    });
  }, [allDropOffOrders, periodFilter, todayStr, yesterdayStr, last7DaysStr, monthStr, customDate, searchQuery]);

  // Period Omset Drop-Off
  const periodDropOffRevenue = useMemo(() => {
    return filteredOrders.reduce((sum, order) => sum + getOrderDropOffRevenue(order), 0);
  }, [filteredOrders]);

  // Filtered Withdrawals by Period
  const filteredWithdrawals = useMemo(() => {
    return withdrawals.filter((w) => {
      const wDate = w.date || toLocalDateString(w.createdAt);

      if (periodFilter === 'today' && wDate !== todayStr) return false;
      if (periodFilter === 'yesterday' && wDate !== yesterdayStr) return false;
      if (periodFilter === 'last7days' && wDate < last7DaysStr) return false;
      if (periodFilter === 'thisMonth' && !wDate.startsWith(monthStr)) return false;
      if (periodFilter === 'custom' && wDate !== customDate) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchRecipient = (w.recipientName || '').toLowerCase().includes(q);
        const matchNotes = (w.notes || '').toLowerCase().includes(q);
        if (!matchRecipient && !matchNotes) return false;
      }

      return true;
    });
  }, [withdrawals, periodFilter, todayStr, yesterdayStr, last7DaysStr, monthStr, customDate, searchQuery]);

  // Total Uang Drop-Off yang Sudah Diambil
  const periodWithdrawalsTotal = useMemo(() => {
    return filteredWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  }, [filteredWithdrawals]);

  // Handle open withdrawal modal
  const handleOpenWithdrawModal = () => {
    setWithdrawAmount(periodDropOffRevenue > 0 ? periodDropOffRevenue : 0);
    setRecipientName(currentUser?.name || 'Karyawan');
    setWithdrawNotes(`Pengambilan uang drop-off (${formatDate(new Date())})`);
    setWithdrawError('');
    setIsWithdrawModalOpen(true);
  };

  // Handle submit withdrawal
  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError('');

    if (withdrawAmount <= 0) {
      setWithdrawError('Nominal pengambilan uang harus lebih dari Rp 0.');
      return;
    }

    if (!recipientName.trim()) {
      setWithdrawError('Nama penerima / karyawan wajib diisi.');
      return;
    }

    try {
      setIsSubmittingWithdraw(true);
      await onWithdrawCommission(
        withdrawAmount,
        recipientName.trim(),
        withdrawNotes.trim() || undefined
      );
      setIsWithdrawModalOpen(false);
      setActiveSubView('withdrawals');
    } catch (err: any) {
      setWithdrawError(err.message || 'Gagal memproses penarikan uang.');
    } finally {
      setIsSubmittingWithdraw(false);
    }
  };

  // Handle delete withdrawal confirmation
  const handleConfirmDeleteWithdrawal = async () => {
    if (!withdrawalToDelete) return;
    try {
      setIsDeletingWithdrawal(true);
      await onDeleteWithdrawal(withdrawalToDelete.id);
      setWithdrawalToDelete(null);
    } catch (err: any) {
      console.error('[Commission] Gagal membatalkan pengambilan uang:', err);
    } finally {
      setIsDeletingWithdrawal(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* 1. Header & Title Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-cyan-50 border border-cyan-100 rounded-2xl text-cyan-700 shrink-0">
            <Coins size={26} className="text-cyan-600" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Drop-Off Karyawan
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Catatan pendapatan uang jasa Drop-Off dan riwayat penarikan kas oleh karyawan.
            </p>
          </div>
        </div>

        {/* Action Button: Ambil Uang Drop-Off */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleOpenWithdrawModal}
            className="h-11 px-5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xs transition-all cursor-pointer bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-600/20 active:scale-[0.98]"
          >
            <Wallet size={18} />
            <span>Ambil Uang Drop-Off</span>
          </button>
        </div>
      </div>

      {/* 2. Highlight Stats Grid (Hanya 2 Card Fokus) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Card 1: Total Omset Drop-Off */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <TrendingUp size={15} className="text-cyan-600" />
                Total Omset Drop-Off
              </span>
              <span className="px-2.5 py-0.5 bg-cyan-50 text-cyan-800 text-xs font-bold rounded-full border border-cyan-200/60">
                {filteredOrders.length} Pesanan
              </span>
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight tabular-nums mt-1">
              {formatRupiah(periodDropOffRevenue)}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
            Total uang jasa drop-off yang terkumpul pada periode terpilih
          </p>
        </div>

        {/* Card 2: Total Uang Drop-Off yang Sudah Diambil */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ArrowUpRight size={15} className="text-rose-600" />
                Total Uang Drop-Off yang Sudah Diambil
              </span>
              <span className="px-2.5 py-0.5 bg-rose-50 text-rose-700 text-xs font-bold rounded-full border border-rose-200">
                {filteredWithdrawals.length}x Penarikan
              </span>
            </div>
            <p className="text-3xl sm:text-4xl font-extrabold text-rose-600 tracking-tight tabular-nums mt-1">
              {formatRupiah(periodWithdrawalsTotal)}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
            Riwayat total kas keluar yang sudah diambil oleh karyawan pada periode ini
          </p>
        </div>
      </div>

      {/* 3. Filter Bar & Sub-Navigation */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        {/* Top row: Period Buttons & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Period selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'today', label: 'Hari Ini' },
                { id: 'yesterday', label: 'Kemarin' },
                { id: 'last7days', label: '7 Hari Terakhir' },
                { id: 'thisMonth', label: 'Bulan Ini' },
                { id: 'all', label: 'Semua Periode' },
                { id: 'custom', label: 'Pilih Tanggal' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriodFilter(p.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  periodFilter === p.id
                    ? 'bg-cyan-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}

            {periodFilter === 'custom' && (
              <div className="flex items-center gap-1.5 ml-1">
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>
            )}
          </div>

          {/* Search box */}
          <div className="relative w-full sm:w-72 shrink-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nota, pelanggan, penerima..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-cyan-500 transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* View Switcher: Transaksi Drop-Off vs Riwayat Pengambilan Uang */}
        <div className="flex items-center border-b border-slate-200 pt-2">
          <button
            onClick={() => setActiveSubView('transactions')}
            className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeSubView === 'transactions'
                ? 'border-cyan-600 text-cyan-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Transaksi Drop-Off</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                activeSubView === 'transactions'
                  ? 'bg-cyan-100 text-cyan-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {filteredOrders.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubView('withdrawals')}
            className={`pb-3 px-4 text-sm font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              activeSubView === 'withdrawals'
                ? 'border-cyan-600 text-cyan-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>Riwayat Pengambilan Uang</span>
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                activeSubView === 'withdrawals'
                  ? 'bg-cyan-100 text-cyan-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {filteredWithdrawals.length}
            </span>
          </button>
        </div>
      </div>

      {/* 4. Content Table Section */}
      {activeSubView === 'transactions' ? (
        /* TAB 1: DAFTAR TRANSAKSI DROP-OFF */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Daftar Transaksi Layanan Drop-Off
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar seluruh transaksi yang menggunakan jasa Drop-Off pada periode terpilih.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Total Omset Drop-Off:</span>
              <p className="text-sm font-bold text-cyan-700 tabular-nums">
                {formatRupiah(periodDropOffRevenue)}
              </p>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400">
                <Coins size={32} />
              </div>
              <h3 className="text-base font-bold text-slate-700">Tidak ada transaksi Drop-Off</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Belum ada transaksi Drop-Off yang tercatat pada periode yang dipilih. Silakan ubah filter periode atau buat pesanan baru di Kasir Laundry.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">No. Nota & Waktu</th>
                    <th className="py-3 px-4">Pelanggan</th>
                    <th className="py-3 px-4">Layanan</th>
                    <th className="py-3 px-4 text-right">Nilai Jasa Drop-Off</th>
                    <th className="py-3 px-4 text-center">Status Bayar</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredOrders.map((order) => {
                    const dropOffRev = getOrderDropOffRevenue(order);

                    return (
                      <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-900 block font-mono text-xs">
                            #{order.invoiceNo}
                          </span>
                          <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Clock size={11} />
                            {formatDateTime(order.createdAt)}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="font-medium text-slate-900 block">
                            {order.customerName}
                          </span>
                          <span className="text-xs text-slate-500">
                            {order.customerPhone || '-'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800 text-xs sm:text-sm">
                            {order.serviceName}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {order.weightKg > 0 ? `${order.weightKg} Kg` : ''}
                            {order.dropOffFee > 0 ? ` • Biaya Drop: ${formatRupiah(order.dropOffFee)}` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right font-bold text-slate-900 tabular-nums">
                          {formatRupiah(dropOffRev)}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              order.paymentStatus === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {order.paymentStatus === 'paid' ? 'Lunas' : 'Belum Lunas'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          {onSelectOrder && (
                            <button
                              onClick={() => onSelectOrder(order)}
                              title="Lihat Struk Pembayaran"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 transition-colors cursor-pointer"
                            >
                              <Receipt size={17} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* TAB 2: RIWAYAT PENGAMBILAN UANG DROP-OFF */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Riwayat Pengambilan Uang Drop-Off
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar transparan nominal uang drop-off yang telah ditarik oleh karyawan dan dicatat di kas toko.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Total Uang Diambil:</span>
              <p className="text-sm font-bold text-rose-600 tabular-nums">
                {formatRupiah(periodWithdrawalsTotal)}
              </p>
            </div>
          </div>

          {filteredWithdrawals.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400">
                <Wallet size={32} />
              </div>
              <h3 className="text-base font-bold text-slate-700">Belum ada pengambilan uang</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Belum ada catatan pengambilan uang pada periode ini. Klik tombol "Ambil Uang Drop-Off" untuk mencatat uang yang diambil.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Tanggal & Waktu Penarikan</th>
                    <th className="py-3 px-4 text-right">Nominal Uang yang Diambil</th>
                    <th className="py-3 px-4">Keterangan</th>
                    <th className="py-3 px-4">Penerima (Karyawan)</th>
                    <th className="py-3 px-4 text-center">Status Pembukuan</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredWithdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Tanggal & Waktu */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">
                          {formatDate(w.date || w.createdAt)}
                        </span>
                        <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Clock size={11} />
                          {formatDateTime(w.createdAt)}
                        </span>
                      </td>

                      {/* Nominal Uang yang Diambil */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-extrabold text-slate-900 text-sm sm:text-base tabular-nums">
                          {formatRupiah(w.amount)}
                        </span>
                      </td>

                      {/* Keterangan */}
                      <td className="py-3.5 px-4 text-xs text-slate-700 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <FileText size={14} className="text-slate-400 shrink-0" />
                          <span className="truncate">{w.notes || 'Pengambilan uang drop-off'}</span>
                        </div>
                      </td>

                      {/* Penerima */}
                      <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <User size={14} className="text-slate-400 shrink-0" />
                          <span>{w.recipientName}</span>
                        </div>
                      </td>

                      {/* Status Pembukuan */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={12} />
                          Kas Keluar (Tercatat)
                        </span>
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <button
                          onClick={() => setWithdrawalToDelete(w)}
                          title="Hapus / Batalkan Catatan Pengambilan"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 5. MODAL: AMBIL UANG DROP-OFF (SEDERHANA TANPA RUMUS PERSENTASE) */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-cyan-600 text-white rounded-xl shadow-xs">
                  <Wallet size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    Ambil Uang Drop-Off
                  </h3>
                  <p className="text-xs text-slate-500">
                    Catat penarikan kas uang drop-off oleh karyawan
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsWithdrawModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmitWithdrawal} className="p-6 space-y-4">
              {withdrawError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{withdrawError}</span>
                </div>
              )}

              {/* Nominal Penarikan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nominal Uang yang Diambil (Rp) *
                </label>
                <div className="relative">
                  <CurrencyInput
                    value={withdrawAmount}
                    onChange={(val) => setWithdrawAmount(val)}
                    placeholder="0"
                    className="w-full px-4 py-2.5 text-base font-bold text-slate-900 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                  />
                </div>

                {/* Quick nominal chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[20000, 50000, 100000, 200000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setWithdrawAmount(amt)}
                      className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-all cursor-pointer ${
                        withdrawAmount === amt
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {formatRupiah(amt)}
                    </button>
                  ))}
                  {periodDropOffRevenue > 0 && (
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(periodDropOffRevenue)}
                      className="px-2.5 py-1 text-xs rounded-lg font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-all cursor-pointer"
                    >
                      Semua Omset ({formatRupiah(periodDropOffRevenue)})
                    </button>
                  )}
                </div>
              </div>

              {/* Nama Penerima / Karyawan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nama Penerima (Karyawan) *
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Misal: Siti / Kasir Outlet"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Catatan / Keterangan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Keterangan / Catatan
                </label>
                <input
                  type="text"
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="Contoh: Pengambilan uang drop-off shift pagi"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Real-time sync notice */}
              <div className="p-3 bg-cyan-50/70 border border-cyan-100 rounded-xl text-xs text-cyan-800 flex items-start gap-2">
                <CheckCircle2 size={16} className="text-cyan-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Sinkronisasi Real-Time:</strong> Penarikan uang ini langsung otomatis tercatat ke <strong>Pengeluaran Kas Toko</strong> (Uang Drop-Off Karyawan).
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingWithdraw || withdrawAmount <= 0}
                  className={`px-5 py-2.5 rounded-xl text-white text-sm font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer ${
                    isSubmittingWithdraw || withdrawAmount <= 0
                      ? 'bg-slate-300 cursor-not-allowed'
                      : 'bg-cyan-600 hover:bg-cyan-700 active:scale-[0.98]'
                  }`}
                >
                  {isSubmittingWithdraw ? (
                    <span>Memproses...</span>
                  ) : (
                    <>
                      <Wallet size={16} />
                      <span>Konfirmasi Ambil Uang</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: KONFIRMASI HAPUS PENCAIRAN */}
      {withdrawalToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-slate-900 text-base">
                Batalkan Pengambilan Uang Ini?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Catatan penarikan sebesar <strong>{formatRupiah(withdrawalToDelete.amount)}</strong> oleh <strong>{withdrawalToDelete.recipientName}</strong> akan dihapus dan pembukuan pengeluaran kas toko terkait akan disesuaikan.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWithdrawalToDelete(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={isDeletingWithdrawal}
                onClick={handleConfirmDeleteWithdrawal}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {isDeletingWithdrawal ? 'Menghapus...' : 'Ya, Batalkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
