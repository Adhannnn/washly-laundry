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
} from '../../utils/formatters';
import {
  getActiveDropOffOrders,
  getActiveDropOffRevenue,
  getActiveDropOffPeriod,
  getOrderDropOffRevenue,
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
  onWithdrawCommission: (amount: number, recipientName: string, notes?: string) => Promise<void>;
  onDeleteWithdrawal: (id: string) => Promise<void> | void;
  onSelectOrder?: (order: LaundryOrder) => void;
}

/**
 * Format tanggal lengkap bahasa Indonesia (Tanggal, Bulan lengkap, Tahun)
 * Contoh: "18 November 2026"
 */
function formatFullDateIndo(dateStr?: string | null): string {
  if (!dateStr) return '-';
  // Jika format YYYY-MM-DD murni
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
  // Search filter untuk riwayat pengambilan uang
  const [searchQuery, setSearchQuery] = useState<string>('');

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

  // Akumulasi Drop-Off aktif (lintas hari, tidak reset tiap hari; hanya reset ke Rp 0 saat uang diambil)
  const activeDropOffOrders = useMemo(() => {
    return getActiveDropOffOrders(orders, withdrawals);
  }, [orders, withdrawals]);

  // Total Omset Drop-Off aktif yang belum diambil oleh karyawan
  const totalDropOffRevenue = useMemo(() => {
    return getActiveDropOffRevenue(orders, withdrawals);
  }, [orders, withdrawals]);

  // Rentang periode aktif perhitungan Drop-Off (dari checkpoint/penarikan terakhir s.d. saat ini)
  const activePeriod = useMemo(() => {
    return getActiveDropOffPeriod(withdrawals);
  }, [withdrawals]);

  // Toggle tampilan tabel rincian pesanan drop-off aktif
  const [showActiveOrdersList, setShowActiveOrdersList] = useState<boolean>(true);

  // Total uang yang sudah ditarik oleh karyawan (riwayat seluruh penarikan)
  const totalWithdrawnAmount = useMemo(() => {
    return withdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  }, [withdrawals]);

  // Sisa saldo aktif drop-off (kembali ke Rp 0 setelah penarikan, lalu terakumulasi lagi dari pesanan baru)
  const remainingDropOffBalance = totalDropOffRevenue;

  // Filtered Withdrawals by Search Query
  const filteredWithdrawals = useMemo(() => {
    if (!searchQuery.trim()) return withdrawals;
    const q = searchQuery.toLowerCase();
    return withdrawals.filter((w) => {
      const matchRecipient = (w.recipientName || '').toLowerCase().includes(q);
      const matchNotes = (w.notes || '').toLowerCase().includes(q);
      const matchDate = (w.date || '').toLowerCase().includes(q);
      return matchRecipient || matchNotes || matchDate;
    });
  }, [withdrawals, searchQuery]);

  // Handle open withdrawal modal
  const handleOpenWithdrawModal = () => {
    // Default otomatis: omset drop-off aktif dibagi 2 (menjadi Rp 0 setelah penarikan)
    const defaultHalfRevenue = Math.round(totalDropOffRevenue / 2);
    setWithdrawAmount(defaultHalfRevenue);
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
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 text-xs font-bold border border-cyan-200">
                <Calendar size={13} className="text-cyan-600" />
                <span>Periode: {activePeriod.periodText}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Akumulasi jasa drop-off aktif untuk rentang waktu {activePeriod.periodText} (reset saat pengambilan uang)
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

      {/* 2. Ringkasan Finansial Drop-Off (Akumulatif Lintas Hari, Reset Saat Penarikan) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Omset Drop-Off Aktif */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <TrendingUp size={15} className="text-cyan-600" />
              Omset Drop-Off Aktif
            </span>
            <span className="px-2 py-0.5 bg-cyan-50 text-cyan-800 text-[11px] font-bold rounded-full border border-cyan-200/60">
              {activeDropOffOrders.length} Pesanan
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight tabular-nums">
            {formatRupiah(totalDropOffRevenue)}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-1.5 flex items-center gap-1">
            <Calendar size={12} className="text-cyan-600 shrink-0" />
            <span>{activePeriod.periodText}</span>
          </p>
        </div>

        {/* Card 2: Total Uang Diambil */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <ArrowDownRight size={15} className="text-rose-600" />
              Total Uang Diambil
            </span>
            <span className="px-2 py-0.5 bg-rose-50 text-rose-700 text-[11px] font-bold rounded-full border border-rose-200/60">
              {withdrawals.length} Penarikan
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-600 tracking-tight tabular-nums">
            {formatRupiah(totalWithdrawnAmount)}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-1.5">
            Total seluruh penarikan tercatat
          </p>
        </div>

        {/* Card 3: Saldo Drop-Off Aktif */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <BadgePercent size={15} className="text-emerald-600" />
              Saldo Drop-Off Aktif
            </span>
            <span
              className={`px-2 py-0.5 text-[11px] font-bold rounded-full border ${
                remainingDropOffBalance > 0
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
              }`}
            >
              {remainingDropOffBalance > 0 ? 'Belum Diambil' : 'Sudah Diambil'}
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 tracking-tight tabular-nums">
            {formatRupiah(remainingDropOffBalance)}
          </p>
          <p className="text-[11px] text-slate-500 font-medium mt-1.5 flex items-center gap-1">
            <Calendar size={12} className="text-emerald-600 shrink-0" />
            <span>{activePeriod.periodText}</span>
          </p>
        </div>
      </div>

      {/* 2.5. Rincian Pesanan Drop-Off Aktif Dalam Periode */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Rincian Pesanan Drop-Off Aktif
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 text-xs font-bold border border-cyan-200">
              {activeDropOffOrders.length} Pesanan
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-500 font-medium ml-2">
              <Calendar size={13} className="text-cyan-600" />
              <span>{activePeriod.periodText}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowActiveOrdersList((prev) => !prev)}
            className="text-xs font-semibold text-cyan-700 hover:text-cyan-800 cursor-pointer px-3 py-1.5 rounded-lg hover:bg-cyan-50 transition-colors"
          >
            {showActiveOrdersList ? 'Sembunyikan Rincian' : 'Tampilkan Rincian'}
          </button>
        </div>

        {showActiveOrdersList && (
          activeDropOffOrders.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              Tidak ada pesanan drop-off baru yang belum diambil pada periode <strong>{activePeriod.periodText}</strong>.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-4">No. Nota & Pelanggan</th>
                    <th className="py-2.5 px-4">Waktu Transaksi</th>
                    <th className="py-2.5 px-4">Layanan Drop-Off Valid</th>
                    <th className="py-2.5 px-4 text-right">Nominal Drop-Off</th>
                    <th className="py-2.5 px-4 text-right">Total Tagihan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeDropOffOrders.map((ord) => {
                    const dropRevenue = getOrderDropOffRevenue(ord);
                    return (
                      <tr key={ord.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-4">
                          <span className="font-bold text-slate-900 block">{ord.invoiceNo}</span>
                          <span className="text-slate-600">{ord.customerName}</span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                          {formatFullDateIndo(ord.createdAt)} {formatTimeIndo(ord.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {ord.serviceName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-extrabold text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatRupiah(dropRevenue)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-medium text-slate-500 tabular-nums whitespace-nowrap">
                          {formatRupiah(ord.totalAmount)}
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

      {/* 3. Riwayat Pengambilan Uang Drop-Off (Fokus Utama Halaman) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Table Header & Search */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Riwayat Pengambilan Uang Drop-Off
            </h2>
          </div>

          {/* Search box */}
          <div className="relative w-full sm:w-72 shrink-0">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari penerima atau keterangan..."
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
              Belum ada catatan pengambilan uang drop-off. Klik tombol &quot;Ambil Uang Drop-Off&quot; di atas untuk mencatat penarikan kas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Tanggal, Bulan, Tahun & Waktu</th>
                  <th className="py-3 px-4 text-right">Nominal Uang yang Diambil</th>
                  <th className="py-3 px-4">Penerima (Karyawan)</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 text-center">Status Pembukuan</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredWithdrawals.map((w) => {
                  const rawDate = w.createdAt || w.date;
                  const fullDate = formatFullDateIndo(rawDate);
                  const timeText = formatTimeIndo(rawDate);

                  return (
                    <tr key={w.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Tanggal, Bulan, Tahun & Waktu Lengkap */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 bg-slate-100 text-cyan-700 rounded-xl shrink-0">
                            <Calendar size={15} />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block text-xs sm:text-sm">
                              {fullDate}
                            </span>
                            {timeText && (
                              <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                <Clock size={11} className="text-slate-400" />
                                {timeText}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Nominal Uang yang Diambil */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-extrabold text-slate-900 text-sm sm:text-base tabular-nums">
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

      {/* 4. MODAL: AMBIL UANG DROP-OFF (BERSIH & MINIMALIS) */}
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
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                  Nominal Uang yang Diambil (Rp) *
                </label>
                <CurrencyInput
                  value={withdrawAmount}
                  onChange={(val) => setWithdrawAmount(val)}
                  placeholder="0"
                  className="w-full px-4 py-2.5 text-base font-bold text-slate-900 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500 bg-white"
                />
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

      {/* 5. MODAL: KONFIRMASI HAPUS PENCAIRAN */}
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
