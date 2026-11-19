import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Boxes,
  Plus,
  AlertTriangle,
  Search,
  Package,
  Trash2,
  Edit2,
  History,
  Check,
  X,
  Loader2,
  Tag,
  ShoppingBag,
} from 'lucide-react';
import {
  InventoryItem,
  StockMovement,
  ProductCategory,
  ProductCategoryItem,
  SettingsSubTab,
} from '../../types';
import { formatRupiah, formatDateTime } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
import { PaginationBar } from '../common/PaginationBar';
import { api } from '../../services/api';
import { NON_RETAIL_CATEGORIES } from '../../utils/constants';

interface InventoryTabProps {
  inventory: InventoryItem[];
  productCategories?: ProductCategoryItem[];
  movements: StockMovement[];
  onNavigateToSettings?: (subTab?: SettingsSubTab) => void;
  onAddItem: (item: Omit<InventoryItem, 'id' | 'updatedAt'>) => Promise<void> | void;
  onUpdateItem: (itemId: string, updates: Partial<InventoryItem>) => Promise<void> | void;
  onAdjustStock: (
    itemId: string,
    delta: number,
    type: 'in' | 'out_sale' | 'out_wash' | 'adjustment',
    notes: string
  ) => Promise<void> | void;
  onDeleteItem: (itemId: string) => Promise<void> | void;
  onOpenExpenseModal?: (defaultCategory?: string, defaultNotes?: string, defaultAmount?: number) => void;
  onAddExpense?: (expense: any) => Promise<void> | void;
}

export const InventoryTab: React.FC<InventoryTabProps> = ({
  inventory,
  productCategories = [],
  movements,
  onNavigateToSettings,
  onAddItem,
  onUpdateItem,
  onAdjustStock,
  onDeleteItem,
  onOpenExpenseModal,
  onAddExpense,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSubTab, setActiveSubTab] = useState<'items' | 'movements'>('items');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 15;
  const [movementsPage, setMovementsPage] = useState<number>(1);
  const movementsPerPage = 15;

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery]);

  // Dynamic Product Categories list (no hardcoded fallbacks)
  const categoriesList = useMemo(() => {
    const list: ProductCategoryItem[] = [];
    const seen = new Set<string>();

    if (productCategories && productCategories.length > 0) {
      for (const cat of productCategories) {
        if (cat.is_active !== false && !seen.has(cat.id.toLowerCase())) {
          seen.add(cat.id.toLowerCase());
          list.push(cat);
        }
      }
    }

    for (const item of inventory) {
      if (item.category && !seen.has(item.category.toLowerCase())) {
        seen.add(item.category.toLowerCase());
        list.push({
          id: item.category,
          name: item.category.charAt(0).toUpperCase() + item.category.slice(1),
          icon: '📦',
        });
      }
    }

    return list;
  }, [productCategories, inventory]);

  // Add Item Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('');
  const [sku, setSku] = useState('');
  const [costPrice, setCostPrice] = useState<number>(0);
  const [sellingPrice, setSellingPrice] = useState<number>(0);
  const [stockQuantity, setStockQuantity] = useState<number>(10);
  const [unit, setUnit] = useState('liter');
  const [minStockAlert, setMinStockAlert] = useState<number>(5);
  const [notes, setNotes] = useState('');

  // Edit Item Modal State
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('');
  const [editSku, setEditSku] = useState('');
  const [editCostPrice, setEditCostPrice] = useState<number>(0);
  const [editSellingPrice, setEditSellingPrice] = useState<number>(0);
  const [editStockQuantity, setEditStockQuantity] = useState<number>(10);
  const [editUnit, setEditUnit] = useState('liter');
  const [editMinStockAlert, setEditMinStockAlert] = useState<number>(5);
  const [editNotes, setEditNotes] = useState('');

  // Restock / Quick Adjust Modal State
  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [adjustQty, setAdjustQty] = useState<number>(10);
  const [adjustType, setAdjustType] = useState<'in' | 'adjustment'>('in');
  const [adjustNotes, setAdjustNotes] = useState('Restock kulakan barang');
  const [recordAsExpense, setRecordAsExpense] = useState<boolean>(true);
  const [restockCost, setRestockCost] = useState<number>(0);

  // Submission & mutation loading states to prevent double submission
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setEditingItem(null);
        setAdjustItem(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredItems = useMemo(() => {
    return inventory.filter((item) => {
      const matchCategory = selectedCategory === 'all' || item.category === selectedCategory;
      const matchSearch =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.sku.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [inventory, selectedCategory, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, currentPage, itemsPerPage]);

  // Real Server-Side DB Pagination with LIMIT & OFFSET
  const [serverItems, setServerItems] = useState<InventoryItem[]>([]);
  const [totalServerItems, setTotalServerItems] = useState<number>(inventory.length);
  const [totalServerPages, setTotalServerPages] = useState<number>(1);
  const [isLoadingServerItems, setIsLoadingServerItems] = useState<boolean>(false);

  const fallbackRef = React.useRef({
    items: paginatedItems,
    total: filteredItems.length,
    pages: totalPages,
  });

  useEffect(() => {
    fallbackRef.current = {
      items: paginatedItems,
      total: filteredItems.length,
      pages: totalPages,
    };
  }, [paginatedItems, filteredItems.length, totalPages]);

  const fetchServerInventory = useCallback(async (page: number) => {
    setIsLoadingServerItems(true);
    try {
      const res = await api.getInventoryPaginated(
        page,
        itemsPerPage,
        selectedCategory !== 'all' ? selectedCategory : undefined,
        searchQuery.trim() || undefined
      );
      setServerItems(res.items);
      setTotalServerItems(res.pagination.total_items);
      setTotalServerPages(res.pagination.total_pages);
    } catch {
      setServerItems(fallbackRef.current.items);
      setTotalServerItems(fallbackRef.current.total);
      setTotalServerPages(fallbackRef.current.pages);
    } finally {
      setIsLoadingServerItems(false);
    }
  }, [selectedCategory, searchQuery, itemsPerPage]);

  useEffect(() => {
    fetchServerInventory(currentPage);
  }, [currentPage, fetchServerInventory]);

  const displayedItems = serverItems.length > 0 || totalServerItems === 0 ? serverItems : paginatedItems;

  const movementsTotalPages = Math.max(1, Math.ceil(movements.length / movementsPerPage));
  const paginatedMovements = useMemo(() => {
    const start = (movementsPage - 1) * movementsPerPage;
    return movements.slice(start, start + movementsPerPage);
  }, [movements, movementsPage, movementsPerPage]);

  const lowStockItems = inventory.filter(i => i.stockQuantity <= i.minStockAlert);
  const totalStockValuation = inventory.reduce(
    (acc, curr) => acc + curr.costPrice * curr.stockQuantity,
    0
  );

  const handleOpenAddItem = () => {
    setName('');
    setCategory((categoriesList[0]?.id || 'umum') as ProductCategory);
    setSku('PRD-' + Math.floor(100 + Math.random() * 900));
    setCostPrice(0);
    setSellingPrice(0);
    setStockQuantity(10);
    setUnit('pcs');
    setMinStockAlert(3);
    setNotes('');
    setIsAddModalOpen(true);
  };

  const handleSaveNewItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !name.trim()) return;

    setIsSubmitting(true);
    try {
      await onAddItem({
        name: name.trim(),
        category,
        sku: sku.trim() || 'SKU-' + Date.now().toString().slice(-4),
        costPrice,
        sellingPrice,
        stockQuantity,
        unit: unit.trim() || 'pcs',
        minStockAlert,
        notes: notes.trim() || undefined,
      });

      setIsAddModalOpen(false);
      await fetchServerInventory(currentPage);
    } catch (err) {
      console.error('[Inventory] Gagal menambahkan barang:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditSku(item.sku);
    setEditCostPrice(item.costPrice);
    setEditSellingPrice(item.sellingPrice);
    setEditStockQuantity(item.stockQuantity);
    setEditUnit(item.unit);
    setEditMinStockAlert(item.minStockAlert);
    setEditNotes(item.notes || '');
  };

  const handleSaveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !editingItem || !editName.trim()) return;

    setIsSubmitting(true);
    try {
      await onUpdateItem(editingItem.id, {
        name: editName.trim(),
        category: editCategory,
        sku: editSku.trim() || editingItem.sku,
        costPrice: editCostPrice,
        sellingPrice: editSellingPrice,
        stockQuantity: editStockQuantity,
        unit: editUnit.trim() || 'pcs',
        minStockAlert: editMinStockAlert,
        notes: editNotes.trim() || undefined,
      });

      setEditingItem(null);
      await fetchServerInventory(currentPage);
    } catch (err) {
      console.error('[Inventory] Gagal memperbarui barang:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmAdjust = async () => {
    if (isSubmitting || !adjustItem || adjustQty <= 0) return;
    const delta = adjustType === 'in' ? adjustQty : -adjustQty;

    setIsSubmitting(true);
    try {
      await onAdjustStock(adjustItem.id, delta, adjustType, adjustNotes);

      // Otomatis catat sebagai pengeluaran kas jika jenis mutasi adalah restock (stok masuk) dan dicentang
      if (adjustType === 'in' && recordAsExpense && restockCost > 0) {
        try {
          if (onAddExpense) {
            await onAddExpense({
              date: new Date().toISOString().slice(0, 10),
              category: 'Belanja / Restock Stok Retail',
              categoryName: 'Belanja / Restock Stok Retail',
              amount: restockCost,
              notes: adjustNotes || `Belanja kulakan stok ${adjustItem.name} (${adjustQty} ${adjustItem.unit})`,
            });
          } else {
            await api.addExpense({
              date: new Date().toISOString().slice(0, 10),
              category: 'Belanja / Restock Stok Retail',
              categoryName: 'Belanja / Restock Stok Retail',
              amount: restockCost,
              notes: adjustNotes || `Belanja kulakan stok ${adjustItem.name} (${adjustQty} ${adjustItem.unit})`,
            });
          }
        } catch (expErr) {
          console.warn('[Inventory] Gagal mencatat pengeluaran restock:', expErr);
        }
      }

      setAdjustItem(null);
      await fetchServerInventory(currentPage);
    } catch (err) {
      console.error('[Inventory] Gagal menyesuaikan stok:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteItemClick = async (item: InventoryItem) => {
    if (deletingItemId) return;
    if (confirm(`Hapus barang ${item.name}?`)) {
      setDeletingItemId(item.id);
      try {
        await onDeleteItem(item.id);
        await fetchServerInventory(currentPage);
      } catch (err) {
        console.error('[Inventory] Gagal menghapus barang:', err);
      } finally {
        setDeletingItemId(null);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Boxes className="text-cyan-600" />
            <span>Manajemen Stok & Inventaris</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pencatatan persediaan sabun cuci, pewangi, minuman dingin, snack, dan plastik packing
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
          {onOpenExpenseModal && (
            <button
              onClick={() => onOpenExpenseModal('Belanja / Restock Stok Retail', 'Belanja kulakan stok retail')}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-2.5 rounded-xl shadow-xs text-xs sm:text-sm active:scale-95 transition-all cursor-pointer"
            >
              <ShoppingBag size={17} />
              <span>Belanja Stok Retail</span>
            </button>
          )}

          <button
            onClick={handleOpenAddItem}
            className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-4 py-2.5 rounded-xl shadow-xs text-xs sm:text-sm active:scale-95 transition-all cursor-pointer"
          >
            <Plus size={18} />
            <span>Tambah Barang Baru</span>
          </button>
        </div>
      </div>

      {/* KPI Cards for Inventory */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Barang */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Total Item Terdaftar</span>
            <Package size={18} className="text-cyan-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {inventory.length} <span className="text-sm font-normal text-slate-500">produk</span>
          </div>
        </div>

        {/* Nilai Aset Stok */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Estimasi Nilai Modal Stok</span>
            <Boxes size={18} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {formatRupiah(totalStockValuation)}
          </div>
        </div>

        {/* Peringatan Stok Menipis */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider">
            <span>Peringatan Stok Menipis</span>
            <AlertTriangle size={18} className="text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            <span className={lowStockItems.length > 0 ? 'text-amber-600' : 'text-slate-900'}>
              {lowStockItems.length}
            </span>{' '}
            <span className="text-sm font-normal text-slate-500">butuh restock</span>
          </div>
        </div>
      </div>

      {/* Tab Switcher: Daftar Stok Barang vs Riwayat Mutasi */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveSubTab('items')}
          className={`pb-3 px-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 ${
            activeSubTab === 'items'
              ? 'border-cyan-600 text-cyan-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Boxes size={16} />
          <span>Daftar Stok Produk ({inventory.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('movements')}
          className={`pb-3 px-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 ${
            activeSubTab === 'movements'
              ? 'border-cyan-600 text-cyan-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History size={16} />
          <span>Riwayat Mutasi Stok Keluar-Masuk</span>
        </button>
      </div>

      {activeSubTab === 'items' && (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {[
                { id: 'all', label: 'Semua Kategori' },
                ...categoriesList.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}` })),
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    selectedCategory === c.id
                      ? 'bg-cyan-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}

              {onNavigateToSettings && (
                <button
                  type="button"
                  onClick={() => onNavigateToSettings('pricing')}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-cyan-700 bg-cyan-50 hover:bg-cyan-100 transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer shrink-0 ml-1"
                  title="Atur Kategori di Pengaturan"
                >
                  <Tag size={13} />
                  <span>Kelola Kategori</span>
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama atau kode barang..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-700">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Nama Produk & SKU</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4">Harga Beli / Modal</th>
                    <th className="py-3 px-4">Harga Jual</th>
                    <th className="py-3 px-4">Sisa Stok</th>
                    <th className="py-3 px-4">Status Stok</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedItems.map((item) => {
                    const isLow = item.stockQuantity <= item.minStockAlert;
                    const catObj = categoriesList.find((c) => c.id.toLowerCase() === item.category.toLowerCase());
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 text-xs sm:text-sm">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            SKU: {item.sku}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 flex items-center gap-1 w-fit">
                            <span>{catObj?.icon || '📦'}</span>
                            <span>{catObj?.name || 'Produk Umum'}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-600">
                          {formatRupiah(item.costPrice)}
                        </td>

                        <td className="py-3.5 px-4 text-xs font-bold text-slate-900 tabular-nums">
                          {formatRupiah(item.sellingPrice || 0)}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="text-sm font-black text-slate-900">
                            {item.stockQuantity}{' '}
                            <span className="text-xs font-medium text-slate-500">
                              {item.unit}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Min alert: {item.minStockAlert} {item.unit}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {isLow ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 flex items-center gap-1 w-fit animate-pulse">
                              <AlertTriangle size={12} />
                              <span>Stok Menipis</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1 w-fit">
                              <Check size={12} />
                              <span>Aman</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Restock Button */}
                            <button
                              onClick={() => {
                                setAdjustItem(item);
                                setAdjustType('in');
                                setAdjustQty(10);
                                setRestockCost((item.costPrice || 0) * 10);
                                setRecordAsExpense(true);
                                setAdjustNotes('Restock kulakan barang');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-xs font-bold transition-colors flex items-center gap-1"
                              title="Restock cepat barang"
                            >
                              <Plus size={13} />
                              <span>Restock</span>
                            </button>

                            {/* Edit Button */}
                            <button
                              onClick={() => handleOpenEditItem(item)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-cyan-50 hover:text-cyan-700 transition-colors"
                              title="Edit barang & stok"
                              aria-label={`Edit ${item.name}`}
                            >
                              <Edit2 size={15} />
                            </button>

                            {/* Delete Button */}
                            <button
                              onClick={() => handleDeleteItemClick(item)}
                              disabled={deletingItemId === item.id}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Hapus barang"
                              aria-label={`Hapus ${item.name}`}
                            >
                              {deletingItemId === item.id ? (
                                <Loader2 size={15} className="animate-spin text-rose-600" />
                              ) : (
                                <Trash2 size={15} />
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

            <PaginationBar
              currentPage={currentPage}
              totalPages={totalServerPages}
              totalItems={totalServerItems}
              itemsPerPage={itemsPerPage}
              itemCountOnPage={displayedItems.length}
              onPageChange={setCurrentPage}
              isLoading={isLoadingServerItems}
              entityName="produk"
            />

            {filteredItems.length === 0 && (
              <div className="text-center py-10 text-slate-400 text-sm">
                Belum ada produk dalam kategori ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: Stock Movements History */}
      {activeSubTab === 'movements' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Riwayat Mutasi Persediaan</h3>
              <p className="text-xs text-slate-500">
                Log audit setiap penambahan stok, pemakaian laundry, dan penjualan retail kasir
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-700">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Barang</th>
                  <th className="py-3 px-4">Tipe Mutasi</th>
                  <th className="py-3 px-4">Jumlah</th>
                  <th className="py-3 px-4">Sisa Stok</th>
                  <th className="py-3 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedMovements.map((mov) => {
                  const isPositive = mov.type === 'in';
                  return (
                    <tr key={mov.id} className="hover:bg-slate-50/70 transition-colors text-xs">
                      <td className="py-3 px-4 text-slate-500">
                        {formatDateTime(mov.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {mov.itemName}
                      </td>
                      <td className="py-3 px-4">
                        {mov.type === 'in' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Stok Masuk (Kulakan)
                          </span>
                        )}
                        {mov.type === 'out_sale' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                            Penjualan Retail Kasir
                          </span>
                        )}
                        {mov.type === 'out_wash' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                            Pemakaian Cuci Laundry
                          </span>
                        )}
                        {mov.type === 'adjustment' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            Koreksi Opname
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold">
                        <span className={isPositive ? 'text-emerald-700' : 'text-slate-800'}>
                          {isPositive ? `+${mov.quantity}` : `-${mov.quantity}`}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {mov.remainingStock}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {mov.notes}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationBar
            currentPage={movementsPage}
            totalPages={movementsTotalPages}
            totalItems={movements.length}
            itemsPerPage={movementsPerPage}
            itemCountOnPage={paginatedMovements.length}
            onPageChange={setMovementsPage}
            entityName="riwayat mutasi"
          />
        </div>
      )}

      {/* MODAL 1: Tambah Barang Baru */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-lg font-bold text-slate-900">
                Tambah Barang / Produk Baru
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveNewItem} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Produk <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Sabun Cair Rinso Matic 1L / Teh Botol"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  >
                    {categoriesList.length === 0 ? (
                      <option value="">(Belum ada kategori)</option>
                    ) : (
                      categoriesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.icon ? `${c.icon} ` : ''}{c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Satuan Unit</label>
                  <input
                    type="text"
                    placeholder="liter / botol / pcs / sachet"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Harga Beli / Modal (Rp)</label>
                  <CurrencyInput
                    placeholder="0"
                    value={costPrice}
                    onChange={(val) => setCostPrice(val)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Harga Jual Pelanggan (Rp)</label>
                  <CurrencyInput
                    placeholder="0"
                    allowZero={true}
                    value={sellingPrice}
                    onChange={(val) => setSellingPrice(val)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-cyan-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Stok Awal</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={stockQuantity === 0 ? '' : stockQuantity}
                    placeholder="0"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setStockQuantity(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Batas Peringatan Stok Tipis</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={minStockAlert === 0 ? '' : minStockAlert}
                    placeholder="0"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setMinStockAlert(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  placeholder="Lokasi simpan di lemari belakang kasir"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                />
              </div>

              <div className="pt-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Barang</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Edit Barang & Sesuaikan Stok */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-item-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingItem(null);
          }}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 id="edit-item-modal-title" className="text-lg font-bold text-slate-900">
                  Edit Data Produk & Stok
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbarui data produk atau tambahkan jumlah stok barang tanpa perlu menghapus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                aria-label="Tutup modal edit"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Produk <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Sabun Cair Rinso Matic 1L / Teh Botol"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  >
                    {categoriesList.length === 0 ? (
                      <option value="">(Belum ada kategori)</option>
                    ) : (
                      categoriesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.icon ? `${c.icon} ` : ''}{c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Satuan Unit</label>
                  <input
                    type="text"
                    placeholder="liter / botol / pcs / sachet"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>
              </div>

              {/* FITUR UTAMA: Penambahan & Pengaturan Jumlah Stok */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-xs">
                    Jumlah Total Stok ({editUnit || 'unit'})
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Stok saat ini: <strong className="text-slate-800">{editingItem.stockQuantity}</strong> {editingItem.unit}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editStockQuantity === 0 ? '' : editStockQuantity}
                    placeholder="0"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setEditStockQuantity(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-base font-black text-slate-900 bg-white focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditStockQuantity((prev) => Math.round((prev + 1) * 100) / 100)}
                      className="px-2.5 py-2 bg-white hover:bg-cyan-50 hover:text-cyan-800 hover:border-cyan-300 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-2xs"
                      title="Tambah 1 ke stok"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditStockQuantity((prev) => Math.round((prev + 5) * 100) / 100)}
                      className="px-2.5 py-2 bg-white hover:bg-cyan-50 hover:text-cyan-800 hover:border-cyan-300 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-2xs"
                      title="Tambah 5 ke stok"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditStockQuantity((prev) => Math.round((prev + 10) * 100) / 100)}
                      className="px-2.5 py-2 bg-white hover:bg-cyan-50 hover:text-cyan-800 hover:border-cyan-300 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors shadow-2xs"
                      title="Tambah 10 ke stok"
                    >
                      +10
                    </button>
                  </div>
                </div>

                {editStockQuantity > editingItem.stockQuantity && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200">
                    <Check size={13} className="shrink-0" />
                    <span>
                      Stok bertambah +{Math.round((editStockQuantity - editingItem.stockQuantity) * 100) / 100} {editUnit || 'unit'} (total baru: {editStockQuantity})
                    </span>
                  </div>
                )}
                {editStockQuantity < editingItem.stockQuantity && (
                  <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200">
                    <AlertTriangle size={13} className="shrink-0" />
                    <span>
                      Stok berkurang {Math.round((editStockQuantity - editingItem.stockQuantity) * 100) / 100} {editUnit || 'unit'} (total baru: {editStockQuantity})
                    </span>
                  </div>
                )}
                {editStockQuantity === editingItem.stockQuantity && (
                  <p className="text-[11px] text-slate-400">
                    Jumlah stok tetap sama (tidak ada perubahan mutasi stok).
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Harga Beli / Modal (Rp)</label>
                  <CurrencyInput
                    placeholder="0"
                    value={editCostPrice}
                    onChange={(val) => setEditCostPrice(val)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Harga Jual Pelanggan (Rp)</label>
                  <CurrencyInput
                    placeholder="0"
                    allowZero={true}
                    value={editSellingPrice}
                    onChange={(val) => setEditSellingPrice(val)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-cyan-800 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Kode SKU</label>
                  <input
                    type="text"
                    value={editSku}
                    onChange={(e) => setEditSku(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-semibold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Batas Peringatan Stok Tipis</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editMinStockAlert === 0 ? '' : editMinStockAlert}
                    placeholder="0"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setEditMinStockAlert(isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Catatan</label>
                <input
                  type="text"
                  placeholder="Lokasi simpan di lemari belakang kasir"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                />
              </div>

              <div className="pt-3 flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setEditingItem(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Perubahan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Quick Restock / Adjust */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              Restock / Penyesuaian Stok
            </h3>
            <p className="text-xs text-slate-500">
              Produk: <strong>{adjustItem.name}</strong> (Sisa saat ini: {adjustItem.stockQuantity} {adjustItem.unit})
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Jenis Mutasi:</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustType('in')}
                    className={`py-2 rounded-xl font-bold border ${
                      adjustType === 'in'
                        ? 'bg-cyan-600 text-white border-cyan-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    + Stok Masuk (Restock)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustType('adjustment')}
                    className={`py-2 rounded-xl font-bold border ${
                      adjustType === 'adjustment'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    - Koreksi / Rusak
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jumlah ({adjustItem.unit}):
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={adjustQty === 0 ? '' : adjustQty}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const safeVal = isNaN(val) ? 0 : Math.max(0, val);
                    setAdjustQty(safeVal);
                    if (adjustItem?.costPrice) {
                      setRestockCost(Math.round(adjustItem.costPrice * safeVal));
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-base font-extrabold text-slate-900"
                />
              </div>

              {adjustType === 'in' && (
                <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={recordAsExpense}
                      onChange={(e) => setRecordAsExpense(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                    />
                    <span className="font-bold text-indigo-950 text-xs">
                      Catat sebagai Pengeluaran Kas Toko
                    </span>
                  </label>

                  {recordAsExpense && (
                    <div>
                      <span className="block text-[11px] font-semibold text-indigo-800 mb-1">
                        Total Biaya Kulakan / Belanja (Rp):
                      </span>
                      <CurrencyInput
                        value={restockCost}
                        onChange={(val) => setRestockCost(val)}
                        placeholder="0"
                        className="w-full px-3 py-1.5 rounded-lg border border-indigo-300 text-xs font-bold text-indigo-950 bg-white"
                      />
                      <span className="text-[10px] text-indigo-700 block mt-1">
                        Est. Modal: {formatRupiah((adjustItem.costPrice || 0) * (adjustQty || 0))} ({formatRupiah(adjustItem.costPrice || 0)} / {adjustItem.unit})
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Keterangan / Alasan:</label>
                <input
                  type="text"
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setAdjustItem(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmAdjust}
                disabled={isSubmitting}
                className="flex-1 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Perubahan</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
