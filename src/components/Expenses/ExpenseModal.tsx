import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Wallet,
  Calendar,
  Tag,
  DollarSign,
  FileText,
  AlertCircle,
  Save,
} from 'lucide-react';
import { DailyExpense, ExpenseCategory, UserSession } from '../../types';
import { CurrencyInput } from '../common/CurrencyInput';
import { toLocalDateString } from '../../utils/formatters';

export interface ExpenseCategoryOption {
  id: ExpenseCategory;
  name: string;
  badgeClass: string;
}

export const EXPENSE_CATEGORIES: ExpenseCategoryOption[] = [
  {
    id: 'retail_stock',
    name: 'Belanja / Restock Stok Retail',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  {
    id: 'detergent_chemical',
    name: 'Beli Deterjen / Sabun',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  {
    id: 'gas',
    name: 'Beli Gas (LPG)',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    id: 'electricity',
    name: 'Token Listrik',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'water',
    name: 'Air PDAM / Galon',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  {
    id: 'salary',
    name: 'Gaji Karyawan / Makan',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  {
    id: 'maintenance',
    name: 'Servis Mesin / Perawatan',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  {
    id: 'packaging',
    name: 'Plastik & Kresek',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
  {
    id: 'other',
    name: 'Lain-lain',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
];

const QUICK_AMOUNTS = [20000, 50000, 100000, 200000, 500000];

interface ExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    expense: Omit<DailyExpense, 'id' | 'createdAt'>,
    editId?: string
  ) => Promise<void> | void;
  initialData?: DailyExpense | null;
  currentUser?: UserSession | null;
  defaultCategory?: string;
  defaultNotes?: string;
  defaultAmount?: number;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  currentUser,
  defaultCategory,
  defaultNotes,
  defaultAmount,
}) => {
  const [date, setDate] = useState<string>(() => toLocalDateString());
  const [category, setCategory] = useState<string>('');
  const [amount, setAmount] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const modalRef = useRef<HTMLDivElement>(null);

  // Sync state when opening or when initialData changes
  useEffect(() => {
    if (initialData) {
      setDate(initialData.date || toLocalDateString(initialData.createdAt));
      const legacyCategory = EXPENSE_CATEGORIES.find((c) => c.id === initialData.category);
      setCategory(initialData.categoryName || legacyCategory?.name || initialData.category || '');
      setAmount(initialData.amount || 0);
      setNotes(initialData.notes || '');
    } else {
      setDate(toLocalDateString());
      setCategory(defaultCategory || '');
      setAmount(defaultAmount || 0);
      setNotes(defaultNotes || '');
    }
    setError(null);
    setIsSubmitting(false);
  }, [initialData, isOpen, defaultCategory, defaultNotes, defaultAmount]);

  // Handle Escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCategory = category.trim();
    if (!cleanCategory) {
      setError('Jenis / keterangan pengeluaran wajib diisi.');
      return;
    }
    if (!amount || amount <= 0) {
      setError('Nominal pengeluaran harus lebih besar dari Rp 0.');
      return;
    }
    if (!date) {
      setError('Tanggal pengeluaran wajib diisi.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSave(
        {
          date,
          category: cleanCategory,
          categoryName: cleanCategory,
          amount,
          notes: notes.trim(),
          recordedBy: currentUser?.name || 'Kasir Outlet',
        },
        initialData?.id
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan pengeluaran.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAdd = (nominal: number) => {
    setAmount(nominal);
    if (error) setError(null);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-100 transition-all duration-200"
      >
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-500/20 rounded-2xl text-rose-400 border border-rose-500/30">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 id="expense-modal-title" className="font-bold text-base tracking-tight">
                {initialData ? 'Ubah Data Pengeluaran' : 'Catat Pengeluaran Kas (Kas Keluar)'}
              </h3>
              <p className="text-xs text-slate-300">
                Catat pengeluaran operasional laundry harian secara rapi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-cyan-500 cursor-pointer"
            aria-label="Tutup form"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Tanggal Pengeluaran */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-cyan-600" />
              <span>Tanggal Pengeluaran</span>
              <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-3.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Secara default terisi tanggal hari ini, bisa disesuaikan jika mencatat nota susulan.
            </p>
          </div>

          {/* 2. Jenis / Keterangan Pengeluaran (Teks Bebas) */}
          <div>
            <label
              htmlFor="expense-category-input"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
            >
              <Tag className="w-3.5 h-3.5 text-cyan-600" />
              <span>Jenis / Keterangan Pengeluaran</span>
              <span className="text-rose-500">*</span>
            </label>
            <input
              id="expense-category-input"
              type="text"
              required
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Misal: Beli kopi sachet, Tambal ban motor kurir, Token listrik..."
              className="w-full h-11 px-3.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Ketik bebas jenis atau keperluan pengeluaran kas tanpa batasan kategori kaku.
            </p>

            {/* Quick Category Chips */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Pilihan Cepat:</span>
              {[
                'Belanja / Restock Stok Retail',
                'Beli Deterjen / Sabun',
                'Beli Gas (LPG)',
                'Token Listrik',
                'Plastik & Kresek',
              ].map((cName) => (
                <button
                  key={cName}
                  type="button"
                  onClick={() => {
                    setCategory(cName);
                    if (error) setError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors border cursor-pointer ${
                    category === cName
                      ? 'bg-indigo-100 text-indigo-800 border-indigo-300 font-bold'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200/80'
                  }`}
                >
                  {cName}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Nominal Pengeluaran (dengan CurrencyInput auto dot-formatting) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-cyan-600" />
              <span>Nominal Pengeluaran (Rp)</span>
              <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute left-3.5 top-0 bottom-0 flex items-center pointer-events-none text-slate-400 font-bold text-sm">
                Rp
              </div>
              <CurrencyInput
                value={amount}
                onChange={(val) => {
                  setAmount(val);
                  if (error) setError(null);
                }}
                placeholder="50.000"
                className="w-full h-12 pl-11 pr-4 bg-slate-50 border border-slate-300 rounded-xl text-lg font-black text-slate-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
                autoFocus
              />
            </div>

            {/* Quick Cash Nominal Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Cepat:</span>
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors border border-slate-200/80 cursor-pointer"
                >
                  {val >= 1000 ? `${val / 1000}rb` : val}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Catatan Tambahan (Opsional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-cyan-600" />
              <span>Catatan Tambahan (Opsional)</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Beli di warung sebelah, nota nomor 123, dll."
              className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
            />
          </div>

          {/* Form Actions */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-11 px-5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-300 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 px-6 rounded-xl text-xs font-bold bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white shadow-md flex items-center gap-2 transition-all active:scale-95 focus:outline-none focus:ring-2 focus:ring-cyan-600 cursor-pointer"
            >
              <Save size={15} />
              <span>{isSubmitting ? 'Menyimpan...' : initialData ? 'Perbarui Pengeluaran' : 'Simpan Pengeluaran'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
