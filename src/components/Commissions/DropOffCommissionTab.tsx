import React, { useState, useMemo, useEffect } from 'react';
import {
  Coins,
  Wallet,
  Search,
  CheckCircle2,
  Clock,
  User,
  Trash2,
  X,
  AlertCircle,
  TrendingUp,
  FileText,
  Calendar,
  ArrowDownRight,
  BadgePercent,
  Check,
  Building2,
  Receipt,
  Sparkles,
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
  toLocalDateString,
} from '../../utils/formatters';
import {
  getOrderDropOffRevenue,
  calculatePeriodDropOffCommission,
  isOrderWithdrawn,
  getDropOffResetCheckpoint,
} from '../../utils/orderWorkflow';
import { CurrencyInput } from '../common/CurrencyInput';

interface DropOffCommissionTabProps {
  orders: LaundryOrder[];
  expenses?: DailyExpense[];
  withdrawals: DropOffWithdrawal[];
  storeProfile: StoreProfile;
  currentUser?: UserSession | null;
  commissionRate?: number;
  onUpdateCommissionRate?: (rate: number) => void;
  onWithdrawCommission: (
    amount: number,
    recipientName: string,
    notes?: string,
    extraData?: {
      startDate?: string;
      endDate?: string;
      periodText?: string;
      totalPeriodDropOff?: number;
      orderCount?: number;
      orderIds?: string[];
    }
  ) => Promise<void>;
  onDeleteWithdrawal: (id: string) => Promise<void> | void;
  onSelectOrder?: (order: LaundryOrder) => void;
}

/**
 * Format tanggal lengkap bahasa Indonesia (Tanggal, Bulan lengkap, Tahun)
 * Contoh: "28 November 2026"
 */
function formatFullDateIndo(dateStr?: string | null): string {
  if (!dateStr) return '-';
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [year, month, day] = dateStr.trim().split('-').map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Format waktu penarikan (Jam:Menit WIB)
 * Contoh: "14:20 WIB"
 */
function formatTimeIndo(dateStr?: string | null): string {
  if (!dateStr) return '';
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return '';
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return (
    d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  );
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
  onSelectOrder: _onSelectOrder,
}) => {
  // 1. Inisialisasi Tanggal Lokal WIB
  const todayStr = useMemo(() => toLocalDateString(), []);
  const initialStartStr = useMemo(() => {
    const checkpoint = getDropOffResetCheckpoint();
    const d = new Date(checkpoint);
    if (!isNaN(d.getTime())) {
      return toLocalDateString(d);
    }
    return '2026-11-28';
  }, []);

  // State Rentang Tanggal Filter
  const [startDate, setStartDate] = useState<string>(initialStartStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [activePreset, setActivePreset] = useState<string>('active_unwithdrawn');

  // Search filter untuk riwayat pengambilan uang
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Toggle tampilan tabel rincian pesanan drop-off
  const [showOrdersList, setShowOrdersList] = useState<boolean>(true);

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

  // Close modals with Escape key for keyboard accessibility
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (withdrawalToDelete && !isDeletingWithdrawal) {
          setWithdrawalToDelete(null);
        } else if (isWithdrawModalOpen && !isSubmittingWithdraw) {
          setIsWithdrawModalOpen(false);
        }
      }
    };
    if (isWithdrawModalOpen || withdrawalToDelete) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isWithdrawModalOpen, withdrawalToDelete, isSubmittingWithdraw, isDeletingWithdrawal]);

  // Handler Preset Cepat
  const handleApplyPreset = (preset: 'active_unwithdrawn' | 'today' | 'yesterday' | 'last_7_days' | 'this_month') => {
    setActivePreset(preset);
    if (preset === 'active_unwithdrawn') {
      setStartDate(initialStartStr);
      setEndDate(todayStr);
    } else if (preset === 'today') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'yesterday') {
      const y = new Date();
      y.setDate(y.getDate() - 1);
      const yStr = toLocalDateString(y);
      setStartDate(yStr);
      setEndDate(yStr);
    } else if (preset === 'last_7_days') {
      const d7 = new Date();
      d7.setDate(d7.getDate() - 6);
      setStartDate(toLocalDateString(d7));
      setEndDate(todayStr);
    } else if (preset === 'this_month') {
      const m = new Date();
      m.setDate(1);
      setStartDate(toLocalDateString(m));
      setEndDate(todayStr);
    }
  };

  // Handler Perubahan Tanggal Manual
  const handleCustomStartDateChange = (val: string) => {
    setStartDate(val);
    setActivePreset('custom');
  };

  const handleCustomEndDateChange = (val: string) => {
    setEndDate(val);
    setActivePreset('custom');
  };

  // 2. Kalkulasi Detail Komisi Drop-Off (Rentang Tanggal & Otomatis Bagi 2)
  const commissionResult = useMemo(() => {
    return calculatePeriodDropOffCommission(orders, withdrawals, startDate, endDate);
  }, [orders, withdrawals, startDate, endDate]);

  // Total uang yang sudah ditarik secara keseluruhan (akumulasi seluruh riwayat penarikan)
  const totalLifetimeWithdrawn = useMemo(() => {
    return withdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  }, [withdrawals]);

  // Filtered Withdrawals by Search Query
  const filteredWithdrawals = useMemo(() => {
    if (!searchQuery.trim()) return withdrawals;
    const q = searchQuery.toLowerCase();
    return withdrawals.filter((w) => {
      const matchRecipient = (w.recipientName || '').toLowerCase().includes(q);
      const matchNotes = (w.notes || '').toLowerCase().includes(q);
      const matchDate = (w.date || '').toLowerCase().includes(q);
      const matchPeriod = (w.periodText || '').toLowerCase().includes(q);
      return matchRecipient || matchNotes || matchDate || matchPeriod;
    });
  }, [withdrawals, searchQuery]);

  // Handle open withdrawal modal (otomatis mengisi nominal hasil bagi 2 dari hak yang belum diambil)
  const handleOpenWithdrawModal = () => {
    const recommendedAmount = commissionResult.remainingEmployeeShare > 0
      ? commissionResult.remainingEmployeeShare
      : commissionResult.employeeShare;

    setWithdrawAmount(recommendedAmount);
    setRecipientName(currentUser?.name || 'Karyawan');
    setWithdrawNotes(`Pencairan komisi drop-off 50% periode ${commissionResult.periodText}`);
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

      // Kumpulkan ID nota yang belum dicairkan pada periode ini
      const coveredOrderIds = commissionResult.unwithdrawnOrders.length > 0
        ? commissionResult.unwithdrawnOrders.map((o) => o.id)
        : commissionResult.orders.map((o) => o.id);

      await onWithdrawCommission(
        withdrawAmount,
        recipientName.trim(),
        withdrawNotes.trim() || undefined,
        {
          startDate: commissionResult.startDateStr,
          endDate: commissionResult.endDateStr,
          periodText: commissionResult.periodText,
          totalPeriodDropOff: commissionResult.totalPeriodDropOff,
          orderCount: coveredOrderIds.length,
          orderIds: coveredOrderIds,
        }
      );
      setIsWithdrawModalOpen(false);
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
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Drop-Off Karyawan
              </h1>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-50 text-cyan-800 text-xs font-bold border border-cyan-200">
                <Calendar size={13} className="text-cyan-600 shrink-0" />
                <span>Periode: {commissionResult.periodText}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Perhitungan presisi jasa titip drop-off dengan sistem bagi hasil 50% untuk karyawan dan 50% untuk kas operasional toko.
            </p>
          </div>
        </div>

        {/* Action Button: Ambil Uang Drop-Off (Hasil Bagi 2) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={handleOpenWithdrawModal}
            disabled={commissionResult.orderCount === 0 || commissionResult.isFullyWithdrawn}
            className={`h-11 px-5 rounded-xl font-bold text-sm flex items-center gap-2 shadow-xs transition-all cursor-pointer ${
              commissionResult.orderCount === 0 || commissionResult.isFullyWithdrawn
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                : 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-600/20 active:scale-[0.98]'
            }`}
            title={
              commissionResult.isFullyWithdrawn
                ? 'Seluruh hak komisi drop-off pada periode ini sudah dicairkan.'
                : commissionResult.orderCount === 0
                ? 'Tidak ada pesanan drop-off pada periode tanggal yang dipilih.'
                : 'Klik untuk mencairkan hak komisi karyawan hasil bagi 2'
            }
          >
            <Wallet size={18} />
            <span>
              {commissionResult.isFullyWithdrawn
                ? 'Sudah Dicairkan Penuh'
                : `Ambil Uang Drop-Off (${formatRupiah(commissionResult.remainingEmployeeShare)})`}
            </span>
          </button>
        </div>
      </div>

      {/* 2. FILTER RENTANG TANGGAL (DARI TANGGAL s.d. TANGGAL) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-600 mr-1 flex items-center gap-1">
              <Calendar size={14} className="text-cyan-600" />
              <span>Rentang Waktu:</span>
            </span>
            <button
              type="button"
              onClick={() => handleApplyPreset('active_unwithdrawn')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activePreset === 'active_unwithdrawn'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Periode Aktif
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('today')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activePreset === 'today'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('yesterday')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activePreset === 'yesterday'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Kemarin
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('last_7_days')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activePreset === 'last_7_days'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              7 Hari Terakhir
            </button>
            <button
              type="button"
              onClick={() => handleApplyPreset('this_month')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activePreset === 'this_month'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Bulan Ini
            </button>
          </div>

          {/* Date Range Inputs: Dari Tanggal s.d. Tanggal */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <label htmlFor="startDateInput" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Dari:
              </label>
              <input
                id="startDateInput"
                type="date"
                value={startDate}
                onChange={(e) => handleCustomStartDateChange(e.target.value)}
                className="bg-transparent text-xs sm:text-sm font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
              />
            </div>

            <span className="text-xs font-bold text-slate-400">s.d.</span>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <label htmlFor="endDateInput" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Sampai:
              </label>
              <input
                id="endDateInput"
                type="date"
                value={endDate}
                onChange={(e) => handleCustomEndDateChange(e.target.value)}
                className="bg-transparent text-xs sm:text-sm font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Info Banner Periode Aktif */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0" />
            <span>
              Menghitung transaksi dari <strong>{commissionResult.startDateStr} (00:00:00 WIB)</strong> s.d.{' '}
              <strong>{commissionResult.endDateStr} (23:59:59 WIB)</strong>.
            </span>
          </div>
          <span className="font-semibold text-slate-700">
            Ditemukan: <strong className="text-cyan-700">{commissionResult.orderCount} pesanan drop-off</strong>
          </span>
        </div>
      </div>

      {/* 3. RINGKASAN FINANSIAL & OTOMATIS DIBAGI 2 (4 KARTU METRIK) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Omset Drop-Off Periode (100%) */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <TrendingUp size={15} className="text-cyan-600" />
                Total Omset Drop-Off
              </span>
              <span className="px-2 py-0.5 bg-cyan-50 text-cyan-800 text-[11px] font-bold rounded-full border border-cyan-200/60">
                100%
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight tabular-nums">
              {formatRupiah(commissionResult.totalPeriodDropOff)}
            </p>
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-3 flex items-center gap-1">
            <Receipt size={12} className="text-cyan-600 shrink-0" />
            <span>Murni dari {commissionResult.orderCount} nota drop-off</span>
          </p>
        </div>

        {/* Card 2: Hak Karyawan (Hasil Bagi 2 / 50%) - HIGHLIGHT UTAMA */}
        <div className="bg-gradient-to-br from-cyan-500/10 via-white to-white border-2 border-cyan-500/40 rounded-2xl p-5 shadow-xs flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-900 flex items-center gap-1.5">
                <Sparkles size={15} className="text-cyan-600" />
                Hak Karyawan (Bagi 2)
              </span>
              <span className="px-2 py-0.5 bg-cyan-600 text-white text-[11px] font-extrabold rounded-full shadow-2xs">
                50%
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-cyan-700 tracking-tight tabular-nums">
              {formatRupiah(commissionResult.employeeShare)}
            </p>
          </div>
          <p className="text-[11px] text-slate-600 font-medium mt-3 flex items-center gap-1">
            <BadgePercent size={12} className="text-cyan-600 shrink-0" />
            <span>Hasil bagi 2 dari total omset periode</span>
          </p>
        </div>

        {/* Card 3: Bagian Toko / Outlet (50%) */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Building2 size={15} className="text-indigo-600" />
                Bagian Toko (50%)
              </span>
              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[11px] font-bold rounded-full border border-indigo-200/60">
                Kas Toko
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight tabular-nums">
              {formatRupiah(commissionResult.outletShare)}
            </p>
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-3 flex items-center gap-1">
            <Coins size={12} className="text-indigo-600 shrink-0" />
            <span>Kas operasional outlet laundry</span>
          </p>
        </div>

        {/* Card 4: Sisa Saldo Siap Diambil */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <BadgePercent size={15} className="text-emerald-600" />
                Sisa Siap Diambil
              </span>
              <span
                className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${
                  commissionResult.isFullyWithdrawn
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : commissionResult.remainingEmployeeShare > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}
              >
                {commissionResult.isFullyWithdrawn
                  ? 'Sudah Diambil Penuh'
                  : commissionResult.remainingEmployeeShare > 0
                  ? 'Siap Dicairkan'
                  : 'Tidak Ada Saldo'}
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tracking-tight tabular-nums">
              {formatRupiah(commissionResult.remainingEmployeeShare)}
            </p>
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-3 flex items-center gap-1">
            <Clock size={12} className="text-emerald-600 shrink-0" />
            <span>
              {commissionResult.alreadyWithdrawnAmount > 0
                ? `Sudah ditarik: ${formatRupiah(commissionResult.alreadyWithdrawnAmount)}`
                : 'Belum ada pencairan pada periode ini'}
            </span>
          </p>
        </div>
      </div>

      {/* 4. RINCIAN PESANAN DROP-OFF DALAM RENTANG TANGGAL */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Rincian Pesanan Drop-Off Pada Rentang Tanggal
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 text-xs font-bold border border-cyan-200">
              {commissionResult.orderCount} Nota
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-500 font-medium ml-2">
              <Calendar size={13} className="text-cyan-600" />
              <span>{commissionResult.periodText}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowOrdersList((prev) => !prev)}
            className="text-xs font-semibold text-cyan-700 hover:text-cyan-800 cursor-pointer px-3 py-1.5 rounded-lg hover:bg-cyan-50 transition-colors"
          >
            {showOrdersList ? 'Sembunyikan Rincian' : 'Tampilkan Rincian'}
          </button>
        </div>

        {showOrdersList && (
          commissionResult.orders.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              Tidak ada pesanan drop-off pada rentang tanggal <strong>{commissionResult.periodText}</strong>.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">No. Nota & Pelanggan</th>
                    <th className="py-3 px-4">Waktu Transaksi</th>
                    <th className="py-3 px-4">Layanan Drop-Off Valid</th>
                    <th className="py-3 px-4 text-right">Total Tagihan Nota</th>
                    <th className="py-3 px-4 text-right">Jasa Drop-Off (100%)</th>
                    <th className="py-3 px-4 text-right text-cyan-700">Hak Karyawan (50%)</th>
                    <th className="py-3 px-4 text-center">Status Pencairan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commissionResult.orders.map((ord) => {
                    const dropRevenue = getOrderDropOffRevenue(ord);
                    const employeeHalf = Math.round(dropRevenue / 2);
                    const withdrawn = isOrderWithdrawn(ord, withdrawals);

                    return (
                      <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 block">{ord.invoiceNo}</span>
                          <span className="text-slate-600">{ord.customerName}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {formatFullDateIndo(ord.createdAt)} {formatTimeIndo(ord.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {ord.serviceName}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-slate-500 tabular-nums whitespace-nowrap">
                          {formatRupiah(ord.totalAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRupiah(dropRevenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-cyan-700 tabular-nums whitespace-nowrap bg-cyan-50/30">
                          {formatRupiah(employeeHalf)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {withdrawn ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              <Check size={11} className="text-emerald-600" />
                              Sudah Dicairkan
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Belum Diambil
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/90 font-bold border-t-2 border-slate-200 text-slate-900">
                    <td colSpan={3} className="py-3 px-4">
                      Total {commissionResult.orderCount} Nota Drop-Off Pada Periode {commissionResult.periodText}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                      {formatRupiah(commissionResult.orders.reduce((sum, o) => sum + (o.totalAmount || 0), 0))}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-900 font-extrabold">
                      {formatRupiah(commissionResult.totalPeriodDropOff)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-cyan-700 font-extrabold bg-cyan-50/50">
                      {formatRupiah(commissionResult.employeeShare)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        )}
      </div>

      {/* 5. RIWAYAT PENGAMBILAN UANG DROP-OFF (DENGAN INFORMASI PERIODE & HASIL BAGI 2) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Table Header & Search */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Pengambilan Uang Drop-Off
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Total seluruh penarikan tercatat: <strong>{formatRupiah(totalLifetimeWithdrawn)}</strong> ({withdrawals.length} kali penarikan)
            </p>
          </div>

          {/* Search box */}
          <div className="relative w-full sm:w-72 shrink-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari penerima, catatan, atau periode..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-cyan-500 transition-colors"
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

        {/* Table Data */}
        {filteredWithdrawals.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400">
              <Wallet size={32} />
            </div>
            <h3 className="text-base font-bold text-slate-700">Belum ada pengambilan uang</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Belum ada catatan pengambilan uang drop-off. Klik tombol &quot;Ambil Uang Drop-Off&quot; di atas untuk mencatat pencairan kas karyawan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Waktu Pengambilan</th>
                  <th className="py-3 px-4">Periode Drop-Off yang Dicakup</th>
                  <th className="py-3 px-4 text-right">Total Drop-Off (100%)</th>
                  <th className="py-3 px-4 text-right text-cyan-800">Nominal Diambil (50%)</th>
                  <th className="py-3 px-4">Penerima (Karyawan)</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 text-center">Status Kas</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredWithdrawals.map((w) => {
                  const rawDate = w.createdAt || w.date;
                  const fullDate = formatFullDateIndo(rawDate);
                  const timeText = formatTimeIndo(rawDate);
                  const periodText = w.periodText || (w.startDate && w.endDate ? `${formatFullDateIndo(w.startDate)} s.d. ${formatFullDateIndo(w.endDate)}` : fullDate);
                  const totalDropOff = w.totalPeriodDropOff && w.totalPeriodDropOff > 0 ? w.totalPeriodDropOff : w.amount * 2;

                  return (
                    <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Tanggal & Waktu Pengambilan */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 bg-slate-100 text-cyan-700 rounded-xl shrink-0">
                            <Clock size={15} />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block text-xs sm:text-sm">
                              {fullDate}
                            </span>
                            {timeText && (
                              <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                {timeText}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Periode yang Dicakup */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-50 text-cyan-800 border border-cyan-200">
                          <Calendar size={12} className="text-cyan-600 shrink-0" />
                          <span>{periodText}</span>
                        </span>
                        {w.orderCount !== undefined && w.orderCount > 0 && (
                          <span className="block text-[11px] text-slate-400 mt-0.5">
                            {w.orderCount} nota tercakup
                          </span>
                        )}
                      </td>

                      {/* Total Drop-Off Periode (100%) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap text-slate-600 font-medium tabular-nums text-xs sm:text-sm">
                        {formatRupiah(totalDropOff)}
                      </td>

                      {/* Nominal yang Diambil (50% / Hasil Bagi 2) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-extrabold text-cyan-700 text-sm sm:text-base tabular-nums">
                          {formatRupiah(w.amount)}
                        </span>
                      </td>

                      {/* Penerima */}
                      <td className="py-3.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <User size={14} className="text-slate-400 shrink-0" />
                          <span>{w.recipientName}</span>
                        </div>
                      </td>

                      {/* Keterangan */}
                      <td className="py-3.5 px-4 text-xs text-slate-700 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <FileText size={14} className="text-slate-400 shrink-0" />
                          <span className="truncate">{w.notes || 'Pengambilan uang drop-off'}</span>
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. MODAL: AMBIL UANG DROP-OFF (DENGAN INFORMASI DETAIL HASIL BAGI 2) */}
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
                    Pencairan Uang Drop-Off Karyawan
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Bagi hasil 50% untuk periode {commissionResult.periodText}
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

              {/* Rincian Ringkas Bagi Hasil */}
              <div className="p-3.5 bg-cyan-50/60 border border-cyan-100 rounded-2xl space-y-1.5 text-xs text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">Periode Terpilih:</span>
                  <span className="font-bold text-slate-800">{commissionResult.periodText}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Omset Drop-Off (100%):</span>
                  <span className="font-bold text-slate-900">{formatRupiah(commissionResult.totalPeriodDropOff)}</span>
                </div>
                <div className="flex justify-between text-cyan-800 font-bold pt-1 border-t border-cyan-200/50">
                  <span>Hak Karyawan (Hasil Bagi 2 / 50%):</span>
                  <span className="text-sm font-extrabold">{formatRupiah(commissionResult.employeeShare)}</span>
                </div>
                {commissionResult.alreadyWithdrawnAmount > 0 && (
                  <div className="flex justify-between text-slate-500 text-[11px] pt-1">
                    <span>Sudah Pernah Diambil:</span>
                    <span>{formatRupiah(commissionResult.alreadyWithdrawnAmount)}</span>
                  </div>
                )}
              </div>

              {/* Input Nominal Penarikan */}
              <div>
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                  Nominal yang Diambil Karyawan (Rp) *
                </label>
                <CurrencyInput
                  value={withdrawAmount}
                  onChange={(val) => setWithdrawAmount(val)}
                  placeholder="0"
                  className="w-full px-4 py-2.5 text-base font-bold text-slate-900 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Direkomendasikan nominal hasil bagi 2: <strong>{formatRupiah(commissionResult.remainingEmployeeShare)}</strong>
                </p>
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
                  placeholder="Contoh: Pencairan uang drop-off shift pagi"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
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

      {/* 7. MODAL: KONFIRMASI HAPUS PENCAIRAN */}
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
