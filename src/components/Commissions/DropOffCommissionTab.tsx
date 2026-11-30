import React, { useState, useMemo, useEffect } from 'react';
import {
  Wallet,
  Calendar,
  Clock,
  User,
  Trash2,
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Receipt,
  Search,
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
 * Format tanggal Indonesia ringkas
 * Contoh: "28 Nov 2026"
 */
function formatDateIndo(dateStr?: string | null): string {
  if (!dateStr) return '-';
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [year, month, day] = dateStr.trim().split('-').map(Number);
    const d = new Date(year, month - 1, day);
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Format jam dan menit Indonesia (WIB)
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
  // Tanggal default: Hari ini
  const todayStr = useMemo(() => toLocalDateString(), []);
  const defaultStartStr = useMemo(() => {
    const cp = getDropOffResetCheckpoint();
    const d = new Date(cp);
    return !isNaN(d.getTime()) ? toLocalDateString(d) : '2026-11-28';
  }, []);

  // State Tanggal
  const [startDate, setStartDate] = useState<string>(defaultStartStr);
  const [endDate, setEndDate] = useState<string>(todayStr);

  // Toggle Rincian Nota (Default ringkas/tertutup agar tidak bertele-tele)
  const [showOrderDetails, setShowOrderDetails] = useState<boolean>(false);

  // Search filter riwayat
  const [searchHistory, setSearchHistory] = useState<string>('');

  // Modal Ambil Uang
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState<boolean>(false);
  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);
  const [recipientName, setRecipientName] = useState<string>(() => currentUser?.name || 'Karyawan');
  const [withdrawNotes, setWithdrawNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Modal Konfirmasi Hapus Penarikan
  const [withdrawalToDelete, setWithdrawalToDelete] = useState<DropOffWithdrawal | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Keyboard escape untuk menutup modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (withdrawalToDelete && !isDeleting) {
          setWithdrawalToDelete(null);
        } else if (isWithdrawModalOpen && !isSubmitting) {
          setIsWithdrawModalOpen(false);
        }
      }
    };
    if (isWithdrawModalOpen || withdrawalToDelete) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isWithdrawModalOpen, withdrawalToDelete, isSubmitting, isDeleting]);

  // Kalkulasi Otomatis Berdasarkan Tanggal yang Dipilih
  const commission = useMemo(() => {
    return calculatePeriodDropOffCommission(orders, withdrawals, startDate, endDate);
  }, [orders, withdrawals, startDate, endDate]);

  // Riwayat Pengambilan Terfilter
  const filteredWithdrawals = useMemo(() => {
    if (!searchHistory.trim()) return withdrawals;
    const q = searchHistory.toLowerCase();
    return withdrawals.filter((w) => {
      const matchName = (w.recipientName || '').toLowerCase().includes(q);
      const matchNotes = (w.notes || '').toLowerCase().includes(q);
      const matchPeriod = (w.periodText || '').toLowerCase().includes(q);
      return matchName || matchNotes || matchPeriod;
    });
  }, [withdrawals, searchHistory]);

  // Buka Modal Ambil Uang
  const handleOpenWithdrawModal = () => {
    const nominalBagi2 = commission.remainingEmployeeShare > 0
      ? commission.remainingEmployeeShare
      : commission.employeeShare;

    setWithdrawAmount(nominalBagi2);
    setRecipientName(currentUser?.name || 'Karyawan');
    setWithdrawNotes(`Pengambilan uang drop-off periode ${commission.periodText}`);
    setErrorMessage('');
    setIsWithdrawModalOpen(true);
  };

  // Simpan Pengambilan Uang
  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (withdrawAmount <= 0) {
      setErrorMessage('Nominal yang diambil harus lebih dari Rp 0.');
      return;
    }

    if (!recipientName.trim()) {
      setErrorMessage('Nama penerima / karyawan wajib diisi.');
      return;
    }

    try {
      setIsSubmitting(true);
      const unwithdrawnIds = commission.unwithdrawnOrders.length > 0
        ? commission.unwithdrawnOrders.map((o) => o.id)
        : commission.orders.map((o) => o.id);

      await onWithdrawCommission(
        withdrawAmount,
        recipientName.trim(),
        withdrawNotes.trim() || undefined,
        {
          startDate: commission.startDateStr,
          endDate: commission.endDateStr,
          periodText: commission.periodText,
          totalPeriodDropOff: commission.totalPeriodDropOff,
          orderCount: unwithdrawnIds.length,
          orderIds: unwithdrawnIds,
        }
      );
      setIsWithdrawModalOpen(false);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyimpan pengambilan uang.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Konfirmasi Batalkan Penarikan
  const handleConfirmDelete = async () => {
    if (!withdrawalToDelete) return;
    try {
      setIsDeleting(true);
      await onDeleteWithdrawal(withdrawalToDelete.id);
      setWithdrawalToDelete(null);
    } catch (err: any) {
      console.error('[DropOff] Gagal membatalkan pengambilan:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* 1. BAGIAN ATAS: PEMILIH TANGGAL KALENDER YANG SIMPEL */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Drop-Off Karyawan
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih tanggal untuk melihat total drop-off dan hasil bagi 2.
          </p>
        </div>

        {/* Input Tanggal Kalender Langsung */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-cyan-500 focus-within:bg-white transition-all">
            <Calendar size={15} className="text-cyan-600 shrink-0" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-hidden cursor-pointer"
              title="Pilih Tanggal Mulai"
            />
          </div>

          <span className="text-xs font-bold text-slate-400">s.d.</span>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-cyan-500 focus-within:bg-white transition-all">
            <Calendar size={15} className="text-cyan-600 shrink-0" />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-xs sm:text-sm font-semibold text-slate-900 focus:outline-hidden cursor-pointer"
              title="Pilih Tanggal Akhir"
            />
          </div>

          {/* Tombol Pintas Ringkas */}
          <button
            type="button"
            onClick={() => {
              setStartDate(todayStr);
              setEndDate(todayStr);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => {
              setStartDate(defaultStartStr);
              setEndDate(todayStr);
            }}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-50 hover:bg-cyan-100 text-cyan-800 transition-colors cursor-pointer"
          >
            Semua Aktif
          </button>
        </div>
      </div>

      {/* 2. LANGSUNG MUNCUL NOMINAL SALDO & HASIL BAGI 2 (2 FOKUS UTAMA) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* KARTU 1: TOTAL DROP-OFF (100%) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">
              Total Drop-Off ({commission.periodText})
            </span>
            <div className="text-3xl font-extrabold text-slate-900 tracking-tight tabular-nums">
              {formatRupiah(commission.totalPeriodDropOff)}
            </div>
          </div>
          <div className="mt-3 text-xs text-slate-500">
            Dihitung murni dari <strong>{commission.orderCount} pesanan</strong> drop-off.
          </div>
        </div>

        {/* KARTU 2: HASIL BAGI 2 (UANG YANG DIAMBIL) & TOMBOL AMBIL UANG */}
        <div className="bg-cyan-50/60 border-2 border-cyan-500/40 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-900 block mb-1">
                Hasil Bagi 2 (Hak Karyawan)
              </span>
              <div className="text-3xl font-extrabold text-cyan-700 tracking-tight tabular-nums">
                {formatRupiah(commission.remainingEmployeeShare)}
              </div>
              <p className="text-xs text-cyan-800/80 mt-1">
                {commission.alreadyWithdrawnAmount > 0
                  ? `Sudah diambil: ${formatRupiah(commission.alreadyWithdrawnAmount)} | Sisa: ${formatRupiah(commission.remainingEmployeeShare)}`
                  : 'Siap diambil / dibagikan'}
              </p>
            </div>

            {/* Tombol Ambil Uang Langsung */}
            <button
              type="button"
              onClick={handleOpenWithdrawModal}
              disabled={commission.orderCount === 0 || commission.isFullyWithdrawn}
              className={`px-5 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer shrink-0 ${
                commission.orderCount === 0 || commission.isFullyWithdrawn
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                  : 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-600/20 active:scale-[0.98]'
              }`}
            >
              <Wallet size={18} />
              <span>
                {commission.isFullyWithdrawn
                  ? 'Sudah Diambil'
                  : 'Ambil Uang Drop-Off'}
              </span>
            </button>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            * 50% untuk karyawan ({formatRupiah(commission.employeeShare)}) dan 50% untuk kas operasional toko.
          </div>
        </div>
      </div>

      {/* 3. RINCIAN NOTA DROP-OFF (RINGKAS & BISA DIBUKA JIKA PERLU) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowOrderDetails((prev) => !prev)}
          className="w-full p-4 flex items-center justify-between hover:bg-slate-50/70 transition-colors text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Receipt size={17} className="text-cyan-600" />
            <span className="font-bold text-sm text-slate-900">
              Rincian Nota Drop-Off ({commission.orderCount} pesanan)
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-cyan-700 font-semibold">
            <span>{showOrderDetails ? 'Tutup Rincian' : 'Lihat Rincian'}</span>
            {showOrderDetails ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>
        </button>

        {showOrderDetails && (
          commission.orders.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border-t border-slate-100">
              Tidak ada pesanan drop-off pada tanggal {commission.periodText}.
            </div>
          ) : (
            <div className="border-t border-slate-100 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <th className="py-2.5 px-4">Nota & Pelanggan</th>
                    <th className="py-2.5 px-4">Waktu</th>
                    <th className="py-2.5 px-4">Layanan</th>
                    <th className="py-2.5 px-4 text-right">Drop-Off</th>
                    <th className="py-2.5 px-4 text-right text-cyan-700">Hasil Bagi 2</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commission.orders.map((ord) => {
                    const dropRevenue = getOrderDropOffRevenue(ord);
                    const half = Math.round(dropRevenue / 2);
                    const withdrawn = isOrderWithdrawn(ord, withdrawals);

                    return (
                      <tr key={ord.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <span className="font-bold text-slate-900">{ord.invoiceNo}</span>
                          <span className="text-slate-500 block">{ord.customerName}</span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                          {formatDateIndo(ord.createdAt)} {formatTimeIndo(ord.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {ord.serviceName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRupiah(dropRevenue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-extrabold text-cyan-700 tabular-nums whitespace-nowrap">
                          {formatRupiah(half)}
                        </td>
                        <td className="py-2.5 px-4 text-center whitespace-nowrap">
                          {withdrawn ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                              Sudah Diambil
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                              Belum Diambil
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* 4. RIWAYAT PENGAMBILAN UANG DROP-OFF (RINGKAS & JELAS) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Pengambilan Uang Drop-Off
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Daftar seluruh uang drop-off yang sudah pernah diambil.
            </p>
          </div>

          {/* Pencarian Ringkas */}
          <div className="relative w-full sm:w-64">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchHistory}
              onChange={(e) => setSearchHistory(e.target.value)}
              placeholder="Cari penerima / catatan..."
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-cyan-500 transition-colors"
            />
            {searchHistory && (
              <button
                onClick={() => setSearchHistory('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {filteredWithdrawals.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Belum ada riwayat pengambilan uang drop-off.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <th className="py-2.5 px-4">Waktu Ambil</th>
                  <th className="py-2.5 px-4">Periode Drop-Off</th>
                  <th className="py-2.5 px-4 text-right">Nominal yang Diambil</th>
                  <th className="py-2.5 px-4">Penerima</th>
                  <th className="py-2.5 px-4">Catatan</th>
                  <th className="py-2.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWithdrawals.map((w) => {
                  const rawDate = w.createdAt || w.date;
                  const dateStr = formatDateIndo(rawDate);
                  const timeStr = formatTimeIndo(rawDate);
                  const periodText = w.periodText || (w.startDate && w.endDate ? `${formatDateIndo(w.startDate)} s.d. ${formatDateIndo(w.endDate)}` : dateStr);

                  return (
                    <tr key={w.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-bold text-slate-900 block">{dateStr}</span>
                        {timeStr && <span className="text-[11px] text-slate-400">{timeStr}</span>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                          {periodText}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-extrabold text-cyan-700 tabular-nums text-sm">
                        {formatRupiah(w.amount)}
                      </td>
                      <td className="py-3 px-4 text-slate-800 font-medium whitespace-nowrap">
                        {w.recipientName}
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                        {w.notes || '-'}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setWithdrawalToDelete(w)}
                          title="Hapus Catatan Pengambilan"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 size={15} />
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

      {/* 5. MODAL AMBIL UANG DROP-OFF (RINGKAS & SIMPEL) */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-100">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Wallet size={16} className="text-cyan-600" />
                <span>Ambil Uang Drop-Off</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdrawal} className="p-5 space-y-3.5">
              {errorMessage && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-1.5">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Info Ringkas */}
              <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Periode:</span>
                  <span className="font-semibold text-slate-800">{commission.periodText}</span>
                </div>
                <div className="flex justify-between">
                  <span>Total Drop-Off:</span>
                  <span className="font-semibold text-slate-800">{formatRupiah(commission.totalPeriodDropOff)}</span>
                </div>
                <div className="flex justify-between text-cyan-800 font-bold pt-1 border-t border-slate-200">
                  <span>Hasil Bagi 2 (50%):</span>
                  <span>{formatRupiah(commission.remainingEmployeeShare)}</span>
                </div>
              </div>

              {/* Input Nominal */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nominal yang Diambil (Rp) *
                </label>
                <CurrencyInput
                  value={withdrawAmount}
                  onChange={(val) => setWithdrawAmount(val)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-base font-bold text-slate-900 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Input Nama Penerima */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Nama Penerima (Karyawan) *
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Nama karyawan"
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Catatan */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="Catatan penarikan"
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
              </div>

              {/* Tombol Aksi */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || withdrawAmount <= 0}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Pengambilan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL KONFIRMASI HAPUS PENARIKAN */}
      {withdrawalToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-sm w-full p-5 space-y-3.5">
            <h3 className="font-bold text-slate-900 text-sm">
              Batalkan Pengambilan Uang Ini?
            </h3>
            <p className="text-xs text-slate-500">
              Pengambilan sebesar <strong>{formatRupiah(withdrawalToDelete.amount)}</strong> oleh <strong>{withdrawalToDelete.recipientName}</strong> akan dihapus dan pembukuan kas akan disesuaikan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWithdrawalToDelete(null)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Batalkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
