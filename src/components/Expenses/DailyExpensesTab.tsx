import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Wallet,
  Plus,
  Calendar,
  Filter,
  Search,
  Edit2,
  Trash2,
  DollarSign,
  TrendingDown,
  Tag,
  AlertCircle,
  Receipt,
  X,
  Clock,
  User,
  CheckCircle2,
  ShoppingBag,
} from 'lucide-react';
import { DailyExpense, ExpenseCategory, StoreProfile, UserSession } from '../../types';
import { formatRupiah, formatDate, formatDateTime, toLocalDateString, toLocalMonthString } from '../../utils/formatters';
import { EXPENSE_CATEGORIES } from './ExpenseModal';
import { PaginationBar } from '../common/PaginationBar';
import { api } from '../../services/api';

interface DailyExpensesTabProps {
  expenses: DailyExpense[];
  storeProfile: StoreProfile;
  currentUser?: UserSession | null;
  onOpenAddModal: () => void;
  onOpenRetailStockExpense?: () => void;
  onOpenEditModal: (expense: DailyExpense) => void;
  onDeleteExpense: (id: string) => Promise<void> | void;
}

type PeriodFilter = 'today' | 'yesterday' | 'thisMonth' | 'all' | 'custom';

export const DailyExpensesTab: React.FC<DailyExpensesTabProps> = ({
  expenses,
  storeProfile,
  currentUser,
  onOpenAddModal,
  onOpenRetailStockExpense,
  onOpenEditModal,
  onDeleteExpense,
}) => {
  // Period filter state
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('today');
  const [customDate, setCustomDate] = useState<string>(() => toLocalDateString());

  // Search filter
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 15;

  useEffect(() => {
    setCurrentPage(1);
  }, [periodFilter, customDate, searchQuery]);

  // Delete confirmation modal state
  const [expenseToDelete, setExpenseToDelete] = useState<DailyExpense | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Compute date bounds based on period
  const todayStr = useMemo(() => toLocalDateString(), []);
  const monthStr = useMemo(() => toLocalMonthString(), []);

  const yesterdayStr = useMemo(() => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return toLocalDateString(y);
  }, []);

  // Helper untuk menampilkan teks jenis pengeluaran (mendukung teks bebas dan legacy enum)
  const getExpenseLabel = (expense: DailyExpense): string => {
    if (expense.categoryName && expense.categoryName.trim()) {
      return expense.categoryName;
    }
    const legacyFound = EXPENSE_CATEGORIES.find((c) => c.id === expense.category);
    if (legacyFound) {
      return legacyFound.name;
    }
    return expense.category || 'Pengeluaran Kas';
  };

  // Filtered expenses list
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const expDate = exp.date || toLocalDateString(exp.createdAt);

      // Period filter
      if (periodFilter === 'today' && expDate !== todayStr) return false;
      if (periodFilter === 'yesterday' && expDate !== yesterdayStr) return false;
      if (periodFilter === 'thisMonth' && !expDate.startsWith(monthStr)) return false;
      if (periodFilter === 'custom' && expDate !== customDate) return false;

      // Search query (pencarian leluasa pada jenis pengeluaran, catatan, dan nama kasir)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCategory = (exp.category || '').toLowerCase().includes(q);
        const matchCategoryName = (exp.categoryName || '').toLowerCase().includes(q);
        const matchNotes = (exp.notes || '').toLowerCase().includes(q);
        const matchUser = (exp.recordedBy || '').toLowerCase().includes(q);
        if (!matchCategory && !matchCategoryName && !matchNotes && !matchUser) return false;
      }

      return true;
    });
  }, [expenses, periodFilter, customDate, todayStr, yesterdayStr, monthStr, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / itemsPerPage));
  const paginatedExpenses = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredExpenses.slice(start, start + itemsPerPage);
  }, [filteredExpenses, currentPage, itemsPerPage]);

  // Real Server-Side DB Pagination with LIMIT & OFFSET
  const [serverExpenses, setServerExpenses] = useState<DailyExpense[]>([]);
  const [totalServerExpenses, setTotalServerExpenses] = useState<number>(expenses.length);
  const [totalServerPages, setTotalServerPages] = useState<number>(1);
  const [isLoadingServer, setIsLoadingServer] = useState<boolean>(false);

  const fallbackExpensesRef = React.useRef({
    items: paginatedExpenses,
    total: filteredExpenses.length,
    pages: totalPages,
  });

  useEffect(() => {
    fallbackExpensesRef.current = {
      items: paginatedExpenses,
      total: filteredExpenses.length,
      pages: totalPages,
    };
  }, [paginatedExpenses, filteredExpenses.length, totalPages]);

  const fetchServerExpenses = useCallback(async (page: number) => {
    setIsLoadingServer(true);
    let startDate = '';
    let endDate = '';
    if (periodFilter === 'today') {
      startDate = todayStr;
      endDate = todayStr;
    } else if (periodFilter === 'yesterday') {
      startDate = yesterdayStr;
      endDate = yesterdayStr;
    } else if (periodFilter === 'thisMonth') {
      startDate = `${monthStr}-01`;
      endDate = `${monthStr}-31`;
    } else if (periodFilter === 'custom') {
      startDate = customDate;
      endDate = customDate;
    }

    try {
      const res = await api.getExpensesPaginated(
        page,
        itemsPerPage,
        undefined,
        startDate || undefined,
        endDate || undefined,
        searchQuery.trim() || undefined
      );
      setServerExpenses(res.expenses);
      setTotalServerExpenses(res.pagination.total_items);
      setTotalServerPages(res.pagination.total_pages);
    } catch {
      setServerExpenses(fallbackExpensesRef.current.items);
      setTotalServerExpenses(fallbackExpensesRef.current.total);
      setTotalServerPages(fallbackExpensesRef.current.pages);
    } finally {
      setIsLoadingServer(false);
    }
  }, [periodFilter, customDate, searchQuery, todayStr, yesterdayStr, monthStr, itemsPerPage]);

  useEffect(() => {
    fetchServerExpenses(currentPage);
  }, [currentPage, fetchServerExpenses]);

  const displayedExpenses = serverExpenses.length > 0 || totalServerExpenses === 0 ? serverExpenses : paginatedExpenses;

  // Overall KPI Metrics for Expenses
  const metrics = useMemo(() => {
    let todayTotal = 0;
    let monthTotal = 0;
    let filteredTotal = 0;

    const categoryMap = new Map<string, number>();

    expenses.forEach((exp) => {
      const expDate = exp.date || exp.createdAt.slice(0, 10);
      if (expDate === todayStr) {
        todayTotal += exp.amount;
      }
      if (expDate.startsWith(monthStr)) {
        monthTotal += exp.amount;
      }
    });

    filteredExpenses.forEach((exp) => {
      filteredTotal += exp.amount;
      const label = getExpenseLabel(exp);
      categoryMap.set(label, (categoryMap.get(label) || 0) + exp.amount);
    });

    let topCategory = '';
    let topCategoryAmount = 0;
    categoryMap.forEach((amt, label) => {
      if (amt > topCategoryAmount) {
        topCategoryAmount = amt;
        topCategory = label;
      }
    });

    return {
      todayTotal,
      monthTotal,
      filteredTotal,
      topCategory: topCategory || 'Belum ada',
      topCategoryAmount,
      count: filteredExpenses.length,
    };
  }, [expenses, filteredExpenses, todayStr, monthStr]);

  const handleDeleteConfirm = async () => {
    if (!expenseToDelete) return;
    if (currentUser && currentUser.role !== 'owner') {
      alert('Hanya Owner yang berhak menghapus catatan pengeluaran.');
      setExpenseToDelete(null);
      return;
    }
    setIsDeleting(true);
    try {
      await onDeleteExpense(expenseToDelete.id);
      setExpenseToDelete(null);
      await fetchServerExpenses(currentPage);
    } catch (err: any) {
      alert('Gagal menghapus pengeluaran: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl border border-rose-100 font-bold">
            <Wallet size={24} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Catat Pengeluaran Kas (Kas Keluar)
            </h1>
            <p className="text-xs text-slate-500">
              Pencatatan biaya deterjen, gas, listrik, air, gaji, dan kebutuhan operasional laundry
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => onOpenRetailStockExpense ? onOpenRetailStockExpense() : onOpenAddModal()}
            className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold h-11 px-4 rounded-xl shadow-md transition-all active:scale-95 text-xs sm:text-sm cursor-pointer"
          >
            <ShoppingBag size={18} />
            <span>Belanja Stok Retail</span>
          </button>

          <button
            onClick={onOpenAddModal}
            className="flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white font-bold h-11 px-5 rounded-xl shadow-md transition-all active:scale-95 text-xs sm:text-sm cursor-pointer"
          >
            <Plus size={18} />
            <span>Catat Pengeluaran Baru</span>
          </button>
        </div>
      </div>

      {/* KPI Cards: Executive Expense Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Pengeluaran Hari Ini */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pengeluaran Hari Ini
            </span>
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
              <TrendingDown size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatRupiah(metrics.todayTotal)}
            </div>
            <p className="text-xs text-slate-400 mt-2 flex items-center gap-1">
              <Clock size={12} />
              <span>Tanggal: {formatDate(new Date())}</span>
            </p>
          </div>
        </div>

        {/* Total Pengeluaran Bulan Ini */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pengeluaran Bulan Ini
            </span>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <Calendar size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatRupiah(metrics.monthTotal)}
            </div>
            <p className="text-xs text-slate-400 mt-2">
              Bulan berjalan ({new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })})
            </p>
          </div>
        </div>

        {/* Total Terfilter */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Sesuai Filter
            </span>
            <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center font-bold">
              <Receipt size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-extrabold text-cyan-800 tabular-nums">
              {formatRupiah(metrics.filteredTotal)}
            </div>
            <p className="text-xs text-slate-400 mt-2">
              Dari <strong>{metrics.count}</strong> catatan pengeluaran
            </p>
          </div>
        </div>

        {/* Kategori / Jenis Pengeluaran Terbesar */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pengeluaran Terbesar
            </span>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Tag size={20} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-lg font-extrabold text-slate-900 truncate" title={metrics.topCategory}>
              {metrics.topCategory}
            </div>
            <p className="text-xs text-purple-700 font-semibold mt-2 tabular-nums">
              {metrics.topCategoryAmount > 0 ? formatRupiah(metrics.topCategoryAmount) : 'Rp 0'}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-cyan-600" />
            <span>Pilih Periode:</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: 'yesterday', label: 'Kemarin' },
              { id: 'thisMonth', label: 'Bulan Ini' },
              { id: 'all', label: 'Semua Periode' },
              { id: 'custom', label: 'Pilih Tanggal' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriodFilter(p.id as PeriodFilter)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  periodFilter === p.id
                    ? 'bg-cyan-600 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/60'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Picker */}
        {periodFilter === 'custom' && (
          <div className="flex items-center gap-3 p-3 bg-cyan-50/50 rounded-xl border border-cyan-100 text-xs">
            <span className="font-semibold text-cyan-900">Pilih Tanggal Tertentu:</span>
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-600"
            />
          </div>
        )}

        {/* Search Filter: Bebas Cari Jenis Pengeluaran / Keterangan / Kasir */}
        <div className="pt-1">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Cari Pengeluaran / Keterangan / Kasir
          </label>
          <div className="relative">
            <input
              type="text"
              placeholder="Cari pengeluaran, catatan, atau nama kasir (misal: kopi sachet, tambal ban, bensin, token listrik)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 pl-10 pr-9 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Note */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <p>
            Ditemukan <strong>{filteredExpenses.length}</strong> catatan pengeluaran.
          </p>
          {(searchQuery || periodFilter !== 'today') && (
            <button
              onClick={() => {
                setPeriodFilter('today');
                setSearchQuery('');
              }}
              className="text-xs text-cyan-700 hover:text-cyan-900 font-semibold underline cursor-pointer"
            >
              Kembalikan ke Hari Ini
            </button>
          )}
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-slate-900">Daftar Riwayat Pengeluaran</h3>
            <p className="text-xs text-slate-500">
              Riwayat kas keluar yang telah dicatat untuk operasional toko
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500">
            Total: <span className="text-rose-700 font-extrabold">{formatRupiah(metrics.filteredTotal)}</span>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Tanggal & Jam</th>
                <th className="py-3.5 px-4">Jenis Pengeluaran</th>
                <th className="py-3.5 px-4">Catatan Tambahan</th>
                <th className="py-3.5 px-4 text-right">Nominal (Rp)</th>
                <th className="py-3.5 px-4">Dicatat Oleh</th>
                <th className="py-3.5 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex items-center justify-center text-slate-400 mb-3">
                      <Wallet size={22} />
                    </div>
                    <p className="font-bold text-slate-700 text-sm">Tidak ada catatan pengeluaran</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                      Belum ada biaya operasional yang dicatat untuk periode ini.
                    </p>
                    <button
                      onClick={onOpenAddModal}
                      className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
                    >
                      <Plus size={15} />
                      <span>Catat Pengeluaran Sekarang</span>
                    </button>
                  </td>
                </tr>
              ) : (
                displayedExpenses.map((expense) => (
                  <tr key={expense.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">
                        {formatDate(expense.date || expense.createdAt)}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {expense.createdAt ? formatDateTime(expense.createdAt).slice(-5) : '-'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 max-w-[220px] break-words">
                      <div className="font-bold text-slate-900 text-xs sm:text-sm break-words whitespace-normal">
                        {getExpenseLabel(expense)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 max-w-md break-words">
                      <div className="font-normal text-slate-600 text-xs break-words whitespace-normal">
                        {expense.notes || <span className="text-slate-300 italic">-</span>}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-extrabold text-rose-600 text-sm tabular-nums">
                        {formatRupiah(expense.amount)}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                        <User size={13} className="text-slate-400" />
                        <span>{expense.recordedBy || 'Kasir'}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => onOpenEditModal(expense)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 transition-colors cursor-pointer"
                          title="Edit Pengeluaran"
                          aria-label="Edit Pengeluaran"
                        >
                          <Edit2 size={15} />
                        </button>
                        {currentUser?.role === 'owner' && (
                          <button
                            onClick={() => setExpenseToDelete(expense)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Hapus Pengeluaran (Khusus Owner)"
                            aria-label="Hapus Pengeluaran"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredExpenses.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50 font-bold border-t-2 border-slate-200 text-slate-800 text-xs">
                  <td colSpan={3} className="py-3 px-4">
                    TOTAL PENGELUARAN ({filteredExpenses.length} Catatan)
                  </td>
                  <td className="py-3 px-4 text-right text-rose-700 text-sm font-black tabular-nums">
                    {formatRupiah(metrics.filteredTotal)}
                  </td>
                  <td colSpan={2} className="py-3 px-4 text-slate-500 text-right">
                    Tercatat di sistem kas
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <PaginationBar
          currentPage={currentPage}
          totalPages={totalServerPages}
          totalItems={totalServerExpenses}
          itemsPerPage={itemsPerPage}
          itemCountOnPage={displayedExpenses.length}
          onPageChange={setCurrentPage}
          isLoading={isLoadingServer}
          entityName="pengeluaran"
        />
      </div>

      {/* Delete Confirmation Modal */}
      {expenseToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-bold text-base text-slate-900">Hapus Catatan Pengeluaran?</h3>
              <p className="text-xs text-slate-500">
                Pengeluaran sebesar <strong>{formatRupiah(expenseToDelete.amount)}</strong> ({getExpenseLabel(expenseToDelete)}) akan dihapus dari pembukuan.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setExpenseToDelete(null)}
                disabled={isDeleting}
                className="flex-1 h-11 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 h-11 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-xs cursor-pointer"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
