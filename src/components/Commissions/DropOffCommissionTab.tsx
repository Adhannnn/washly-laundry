import React, { useState, useMemo } from 'react';
import {
  Coins,
  Wallet,
  Search,
  ArrowUpRight,
  Receipt,
  Percent,
  CheckCircle2,
  Clock,
  User,
  Trash2,
  X,
  AlertCircle,
  Sparkles,
  SlidersHorizontal,
  TrendingUp,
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
  commissionRate: number;
  onUpdateCommissionRate: (rate: number) => void;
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
  commissionRate,
  onUpdateCommissionRate,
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

  // Commission Rate Modal State
  const [isRateModalOpen, setIsRateModalOpen] = useState<boolean>(false);
  const [tempRate, setTempRate] = useState<number>(commissionRate);

  // Delete Withdrawal confirmation
  const [withdrawalToDelete, setWithdrawalToDelete] = useState<DropOffWithdrawal | null>(null);
  const [isDeletingWithdrawal, setIsDeletingWithdrawal] = useState<boolean>(false);

  // Dates
  const todayStr = useMemo(() => toLocalDateString(), []);
  const monthStr = useMemo(() => toLocalMonthString(), []);
  const yesterdayStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toLocalDateString(d);
  }, []);
  const last7DaysStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return toLocalDateString(d);
  }, []);

  // Filter Drop-Off orders in system
  const allDropOffOrders = useMemo(() => {
    return orders.filter((order) => order.status !== 'canceled' && isDropOffOrder(order));
  }, [orders]);

  // All-time Cumulative Calculations
  const allTimeDropOffRevenue = useMemo(() => {
    return allDropOffOrders.reduce((sum, order) => sum + getOrderDropOffRevenue(order), 0);
  }, [allDropOffOrders]);

  const allTimeCommissionEarned = useMemo(() => {
    return Math.round((allTimeDropOffRevenue * commissionRate) / 100);
  }, [allTimeDropOffRevenue, commissionRate]);

  const allTimeWithdrawalsTotal = useMemo(() => {
    return withdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  }, [withdrawals]);

  // Sisa Saldo Komisi Siap Cair (Wallet Akumulasi Karyawan)
  const availableCommissionBalance = useMemo(() => {
    return Math.max(0, allTimeCommissionEarned - allTimeWithdrawalsTotal);
  }, [allTimeCommissionEarned, allTimeWithdrawalsTotal]);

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

  // Period Stats
  const periodDropOffRevenue = useMemo(() => {
    return filteredOrders.reduce((sum, order) => sum + getOrderDropOffRevenue(order), 0);
  }, [filteredOrders]);

  const periodCommissionEarned = useMemo(() => {
    return Math.round((periodDropOffRevenue * commissionRate) / 100);
  }, [periodDropOffRevenue, commissionRate]);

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

  const periodWithdrawalsTotal = useMemo(() => {
    return filteredWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  }, [filteredWithdrawals]);

  // Handle open withdrawal modal
  const handleOpenWithdrawModal = () => {
    setWithdrawAmount(availableCommissionBalance > 0 ? availableCommissionBalance : 0);
    setRecipientName(currentUser?.name || 'Karyawan');
    setWithdrawNotes(`Pencairan komisi drop-off (${formatDate(new Date())})`);
    setWithdrawError('');
    setIsWithdrawModalOpen(true);
  };

  // Handle submit withdrawal
  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError('');

    if (withdrawAmount <= 0) {
      setWithdrawError('Nominal pencairan harus lebih dari Rp 0.');
      return;
    }

    if (withdrawAmount > availableCommissionBalance) {
      setWithdrawError(
        `Nominal pencairan melebihi sisa saldo komisi tersedia (${formatRupiah(availableCommissionBalance)}).`
      );
      return;
    }

    if (!recipientName.trim()) {
      setWithdrawError('Nama penerima wajib diisi.');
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
      setWithdrawError(err.message || 'Gagal memproses pencairan komisi.');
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
      console.error('[Commission] Gagal membatalkan pencairan:', err);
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
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Komisi Drop-Off Karyawan
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-100/70 text-cyan-800">
                <Percent size={12} />
                Bagi Hasil {commissionRate}%
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              Akumulasi pendapatan jasa Drop-Off, pembagian komisi karyawan, dan pencairan kas secara real-time.
            </p>
          </div>
        </div>

        {/* Action Button: Cairkan Uang Drop-Off */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => {
              setTempRate(commissionRate);
              setIsRateModalOpen(true);
            }}
            className="h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Ubah Persentase Bagi Hasil Karyawan"
          >
            <SlidersHorizontal size={16} className="text-slate-500" />
            <span className="hidden sm:inline">Atur Porsi ({commissionRate}%)</span>
          </button>

          <button
            onClick={handleOpenWithdrawModal}
            disabled={availableCommissionBalance <= 0}
            className={`h-11 px-5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xs transition-all cursor-pointer ${
              availableCommissionBalance > 0
                ? 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-600/20 active:scale-[0.98]'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <Wallet size={18} />
            <span>Ambil / Cairkan Uang</span>
          </button>
        </div>
      </div>

      {/* 2. Highlight Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Sisa Saldo Siap Cair (Wallet Aktif) */}
        <div className="bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent border border-emerald-200/90 rounded-2xl p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <Sparkles size={14} className="text-emerald-600" />
              Saldo Komisi Siap Cair
            </span>
            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded-full">
              Real-time
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-950 tracking-tight tabular-nums">
            {formatRupiah(availableCommissionBalance)}
          </p>
          <div className="mt-2.5 flex items-center justify-between text-xs text-emerald-700/90 font-medium">
            <span>Tersedia untuk ditarik karyawan</span>
            {availableCommissionBalance > 0 && (
              <button
                onClick={handleOpenWithdrawModal}
                className="font-bold underline hover:text-emerald-900 cursor-pointer"
              >
                Cairkan &rarr;
              </button>
            )}
          </div>
        </div>

        {/* Card 2: Total Pendapatan Jasa Drop-Off (Periode Terpilih) */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <TrendingUp size={14} className="text-cyan-600" />
              Omset Jasa Drop-Off
            </span>
            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-[11px] font-semibold rounded-full">
              {filteredOrders.length} Pesanan
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight tabular-nums">
            {formatRupiah(periodDropOffRevenue)}
          </p>
          <p className="text-xs text-slate-500 mt-2.5">
            Pendapatan kotor jasa Drop-Off pada periode terpilih
          </p>
        </div>

        {/* Card 3: Hak Komisi Karyawan (Periode Terpilih) */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Percent size={14} className="text-amber-600" />
              Hak Komisi ({commissionRate}%)
            </span>
            <span className="px-2 py-0.5 bg-amber-50 text-amber-800 text-[11px] font-semibold rounded-full border border-amber-200">
              Porsi {commissionRate}%
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-amber-700 tracking-tight tabular-nums">
            {formatRupiah(periodCommissionEarned)}
          </p>
          <p className="text-xs text-slate-500 mt-2.5">
            Hak bagi hasil karyawan dari omset periode ini
          </p>
        </div>

        {/* Card 4: Total Sudah Dicairkan */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ArrowUpRight size={14} className="text-rose-600" />
              Pencairan Periode Ini
            </span>
            <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[11px] font-semibold rounded-full border border-rose-200">
              {filteredWithdrawals.length}x Tarik
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 tracking-tight tabular-nums">
            {formatRupiah(periodWithdrawalsTotal)}
          </p>
          <p className="text-xs text-slate-500 mt-2.5">
            Total kas keluar yang sudah diambil karyawan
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

        {/* View Switcher: Transaksi Drop-Off vs Riwayat Pencairan */}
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
            <span>Riwayat Pencairan Dana</span>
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
                Setiap transaksi yang masuk otomatis dihitung bagi hasilnya sebesar {commissionRate}% untuk karyawan.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Subtotal Hak Komisi Periode:</span>
              <p className="text-sm font-bold text-cyan-700 tabular-nums">
                {formatRupiah(periodCommissionEarned)}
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
                    <th className="py-3 px-4 text-right">Nilai Drop-Off</th>
                    <th className="py-3 px-4 text-right">Hak Komisi ({commissionRate}%)</th>
                    <th className="py-3 px-4 text-center">Status Bayar</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredOrders.map((order) => {
                    const dropOffRev = getOrderDropOffRevenue(order);
                    const commissionAmount = Math.round((dropOffRev * commissionRate) / 100);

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

                        <td className="py-3.5 px-4 text-right tabular-nums">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold text-xs border border-emerald-200/60">
                            +{formatRupiah(commissionAmount)}
                          </span>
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
        /* TAB 2: RIWAYAT PENCAIRAN DANA KARYAWAN */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Riwayat Pencairan Uang Komisi Drop-Off
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Setiap pencairan uang otomatis memotong saldo komisi dan dicatat ke pengeluaran kas toko.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Total Dicairkan Periode Ini:</span>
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
              <h3 className="text-base font-bold text-slate-700">Belum ada pencairan komisi</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Belum ada penarikan komisi yang dicatat pada periode ini. Klik tombol "Ambil / Cairkan Uang" untuk mencairkan saldo komisi yang tersedia.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Tanggal & Waktu</th>
                    <th className="py-3 px-4">Penerima (Karyawan)</th>
                    <th className="py-3 px-4 text-right">Nominal Pencairan</th>
                    <th className="py-3 px-4">Catatan / Keterangan</th>
                    <th className="py-3 px-4 text-center">Status Pembukuan</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredWithdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-900 block">
                          {formatDate(w.date || w.createdAt)}
                        </span>
                        <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Clock size={11} />
                          {formatDateTime(w.createdAt)}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-slate-800 flex items-center gap-1.5">
                        <User size={15} className="text-slate-400" />
                        <span>{w.recipientName}</span>
                      </td>

                      <td className="py-3.5 px-4 text-right font-extrabold text-rose-600 tabular-nums">
                        -{formatRupiah(w.amount)}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs truncate">
                        {w.notes || 'Pencairan komisi drop-off'}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 size={12} />
                          Kas Keluar (Tercatat)
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => setWithdrawalToDelete(w)}
                          title="Batalkan & Hapus Catatan Pencairan"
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

      {/* 5. MODAL: AMBIL / CAIRKAN UANG DROP-OFF */}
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
                    Cairkan Komisi Drop-Off
                  </h3>
                  <p className="text-xs text-slate-500">
                    Otomatis potong saldo dan catat ke Kas Pengeluaran Toko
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
              {/* Saldo Tersedia Banner */}
              <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-emerald-800 block">
                    Saldo Komisi Tersedia
                  </span>
                  <span className="text-lg font-extrabold text-emerald-950 tabular-nums">
                    {formatRupiah(availableCommissionBalance)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setWithdrawAmount(availableCommissionBalance)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
                >
                  Tarik Semua
                </button>
              </div>

              {withdrawError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{withdrawError}</span>
                </div>
              )}

              {/* Nominal Penarikan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nominal Pencairan (Rp) *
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
                      disabled={amt > availableCommissionBalance}
                      onClick={() => setWithdrawAmount(amt)}
                      className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-all cursor-pointer ${
                        withdrawAmount === amt
                          ? 'bg-cyan-600 text-white'
                          : amt > availableCommissionBalance
                          ? 'bg-slate-100 text-slate-300 cursor-not-allowed'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {formatRupiah(amt)}
                    </button>
                  ))}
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
                  Catatan / Keterangan
                </label>
                <input
                  type="text"
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="Contoh: Pencairan komisi shift pagi"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Real-time sync notice */}
              <div className="p-3 bg-cyan-50/70 border border-cyan-100 rounded-xl text-xs text-cyan-800 flex items-start gap-2">
                <CheckCircle2 size={16} className="text-cyan-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Sinkronisasi Real-Time:</strong> Saat ditekan, uang sejumlah nominal ini akan langsung dipotong dari saldo komisi dan tercatat sebagai <strong>Pengeluaran Kas Toko</strong> (Gaji/Komisi Karyawan).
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
                  disabled={isSubmittingWithdraw || withdrawAmount <= 0 || withdrawAmount > availableCommissionBalance}
                  className={`px-5 py-2.5 rounded-xl text-white text-sm font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer ${
                    isSubmittingWithdraw || withdrawAmount <= 0 || withdrawAmount > availableCommissionBalance
                      ? 'bg-slate-300 cursor-not-allowed'
                      : 'bg-cyan-600 hover:bg-cyan-700 active:scale-[0.98]'
                  }`}
                >
                  {isSubmittingWithdraw ? (
                    <span>Memproses...</span>
                  ) : (
                    <>
                      <Wallet size={16} />
                      <span>Konfirmasi & Cairkan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: UBAH PORSI BAGI HASIL */}
      {isRateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={18} className="text-cyan-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  Atur Persentase Bagi Hasil
                </h3>
              </div>
              <button
                onClick={() => setIsRateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Pilih persentase bagi hasil dari pendapatan jasa Drop-Off yang berhak diterima karyawan:
              </p>

              {/* Quick rate options */}
              <div className="grid grid-cols-4 gap-2">
                {[30, 40, 50, 60, 70, 80, 100].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setTempRate(rate)}
                    className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      tempRate === rate
                        ? 'bg-cyan-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {rate}%
                  </button>
                ))}
              </div>

              {/* Custom input */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Atau Input Manual (1 - 100%):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={tempRate}
                    onChange={(e) => setTempRate(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                  />
                  <span className="text-sm font-bold text-slate-600">%</span>
                </div>
              </div>

              {/* Split Preview */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs text-slate-700 flex justify-between items-center font-medium">
                <span>Karyawan: <strong className="text-cyan-700">{tempRate}%</strong></span>
                <span>Outlet: <strong className="text-slate-900">{Math.max(0, 100 - tempRate)}%</strong></span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const valid = Math.min(100, Math.max(1, tempRate));
                    onUpdateCommissionRate(valid);
                    setIsRateModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold"
                >
                  Simpan Persentase
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. MODAL: KONFIRMASI HAPUS PENCAIRAN */}
      {withdrawalToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 max-w-sm w-full p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-slate-900 text-base">
                Batalkan Pencairan Ini?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Pencairan sebesar <strong>{formatRupiah(withdrawalToDelete.amount)}</strong> untuk <strong>{withdrawalToDelete.recipientName}</strong> akan dihapus. Saldo komisi akan dikembalikan dan pengeluaran kas terkait akan disesuaikan.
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
