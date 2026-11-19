import React, { useState, useEffect, useId, useMemo } from 'react';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Check,
  Search,
  Package,
  Shirt,
  Banknote,
  QrCode,
  X,
  ArrowRight,
  User,
  Loader2,
  Tag,
  Edit2,
  TrendingUp,
  Wallet,
  DollarSign,
  Receipt,
  FileText,
} from 'lucide-react';
import {
  InventoryItem,
  OrderItemRetail,
  PaymentMethod,
  ProductCategory,
  ProductCategoryItem,
  SettingsSubTab,
  LaundryOrder,
  DailyExpense,
} from '../../types';
import { formatRupiah, formatNumber, formatDateTime, toLocalDateString } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
import { NON_RETAIL_CATEGORIES } from '../../utils/constants';

interface RetailPOSTabProps {
  inventory: InventoryItem[];
  productCategories?: ProductCategoryItem[];
  orders?: LaundryOrder[];
  expenses?: DailyExpense[];
  onOpenExpenseModal?: (category?: string, notes?: string, amount?: number) => void;
  onNavigateToSettings?: (subTab?: SettingsSubTab) => void;
  onSwitchTab?: (tab: 'laundry_pos' | 'retail_pos') => void;
  onCompleteRetailSale: (
    items: OrderItemRetail[],
    totalAmount: number,
    paymentMethod: PaymentMethod,
    amountPaid: number,
    customerName?: string
  ) => Promise<void> | void;
  onAddItem?: (item: Omit<InventoryItem, 'id' | 'updatedAt'>) => void;
  onUpdateItem?: (itemId: string, updates: Partial<InventoryItem>) => Promise<void> | void;
  onSelectOrder?: (order: LaundryOrder) => void;
}

// Helper to identify special items (Soap, Perfume, Beverage) for purchase history
const getSpecialCategory = (
  name: string,
  category?: string
): { type: 'soap' | 'perfume' | 'beverage'; label: string; icon: string } | null => {
  const n = (name || '').toLowerCase();
  const c = (category || '').toLowerCase();

  // 1. Minuman
  if (
    c === 'beverage' || c === 'minuman' || c === 'drink' ||
    n.includes('aqua') || n.includes('le minerale') || n.includes('minerale') ||
    n.includes('teh') || n.includes('kopi') || n.includes('larutan') ||
    n.includes('pocari') || n.includes('cola') || n.includes('fanta') ||
    n.includes('sprite') || n.includes('air mineral') || n.includes('jus') ||
    n.includes('nutrisari') || n.includes('nescafe') || n.includes('susu') ||
    n.includes('frestea') || n.includes('pucuk') || n.includes('cleo') ||
    n.includes('oasis') || n.includes('ades') || n.includes('minuman') || n.includes('drink')
  ) {
    return { type: 'beverage', label: 'Minuman', icon: '🥤' };
  }

  // 2. Pewangi & Parfum
  if (
    c === 'perfume' || c === 'parfum' || c === 'pewangi' ||
    n.includes('parfum') || n.includes('pewangi') || n.includes('pelicin') ||
    n.includes('downy') || n.includes('molto') || n.includes('kispray') ||
    n.includes('softener') || n.includes('trika')
  ) {
    return { type: 'perfume', label: 'Pewangi & Parfum', icon: '🌸' };
  }

  // 3. Sabun & Deterjen
  if (
    c === 'soap' || c === 'sabun' || c === 'detergent' ||
    n.includes('sabun') || n.includes('deterjen') || n.includes('detergent') ||
    n.includes('rinso') || n.includes('daia') || n.includes('boom') ||
    n.includes('attack') || n.includes('softergent') || n.includes('vanish') ||
    n.includes('soklin')
  ) {
    return { type: 'soap', label: 'Sabun & Deterjen', icon: '🧼' };
  }

  return null;
};

export const RetailPOSTab: React.FC<RetailPOSTabProps> = ({
  inventory,
  productCategories = [],
  orders = [],
  expenses = [],
  onOpenExpenseModal,
  onNavigateToSettings,
  onSwitchTab,
  onCompleteRetailSale,
  onAddItem,
  onUpdateItem,
  onSelectOrder,
}) => {
  const customerNameId = useId();
  const cashAmountId = useId();
  const searchInputId = useId();

  // Sub-view switcher: 'catalog' (POS & Katalog) vs 'history' (Riwayat Sabun, Pewangi, & Minuman)
  const [activeSubView, setActiveSubView] = useState<'catalog' | 'history'>('catalog');

  // History sub-filters & pagination
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<'all' | 'soap' | 'perfume' | 'beverage'>('all');
  const [historySearchQuery, setHistorySearchQuery] = useState<string>('');
  const [historyPage, setHistoryPage] = useState<number>(1);
  const historyPerPage = 10;

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<OrderItemRetail[]>([]);
  const [customerName, setCustomerName] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Modal State Tambah Barang Baru
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemCategory, setNewItemCategory] = useState<string>('');
  const [newItemSellingPrice, setNewItemSellingPrice] = useState<number>(5000);
  const [newItemCostPrice, setNewItemCostPrice] = useState<number>(0);
  const [newItemStock, setNewItemStock] = useState<number>(10);
  const [newItemUnit, setNewItemUnit] = useState<string>('pcs');
  const [newItemMinStock, setNewItemMinStock] = useState<number>(5);
  const [newItemSku, setNewItemSku] = useState<string>('');

  // Modal State Edit Barang
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('snack');
  const [editSellingPrice, setEditSellingPrice] = useState<number>(0);
  const [editCostPrice, setEditCostPrice] = useState<number>(0);
  const [editStock, setEditStock] = useState<number>(0);
  const [editUnit, setEditUnit] = useState<string>('pcs');
  const [editMinStock, setEditMinStock] = useState<number>(5);
  const [editSku, setEditSku] = useState<string>('');

  const handleOpenEditModal = (item: InventoryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingItem(item);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditSellingPrice(item.sellingPrice);
    setEditCostPrice(item.costPrice);
    setEditStock(item.stockQuantity);
    setEditUnit(item.unit);
    setEditMinStock(item.minStockAlert);
    setEditSku(item.sku);
  };

  const handleSaveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editName.trim()) return;
    if (onUpdateItem) {
      await onUpdateItem(editingItem.id, {
        name: editName.trim(),
        category: editCategory,
        sellingPrice: editSellingPrice,
        costPrice: editCostPrice,
        stockQuantity: editStock,
        unit: editUnit.trim() || 'pcs',
        minStockAlert: editMinStock,
        sku: editSku.trim() || editingItem.sku,
      });
    }
    setEditingItem(null);
  };

  const generateSku = (cat?: string) => {
    const prefix = cat ? cat.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() : 'RTL';
    const rand = Math.floor(100 + Math.random() * 900);
    return `${prefix || 'RTL'}-${rand}`;
  };

  const handleOpenAddModal = (defaultCat?: string) => {
    const initialCat =
      defaultCat && defaultCat !== 'all'
        ? defaultCat
        : categoriesList[0]?.id || 'umum';
    setNewItemCategory(initialCat);
    setNewItemName('');
    setNewItemSellingPrice(5000);
    setNewItemCostPrice(0);
    setNewItemStock(10);
    setNewItemUnit('pcs');
    setNewItemMinStock(5);
    setNewItemSku(generateSku(initialCat));
    setIsAddModalOpen(true);
  };

  const handleCategoryChange = (cat: string) => {
    setNewItemCategory(cat);
    setNewItemSku(generateSku(cat));
  };

  const handleSaveNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) {
      alert('Nama barang wajib diisi!');
      return;
    }
    if (newItemSellingPrice < 0) {
      alert('Harga jual tidak boleh kurang dari 0!');
      return;
    }

    if (onAddItem) {
      onAddItem({
        name: newItemName.trim(),
        category: (newItemCategory || categoriesList[0]?.id || 'umum') as ProductCategory,
        sku: newItemSku.trim() || generateSku(newItemCategory),
        costPrice: newItemCostPrice || 0,
        sellingPrice: newItemSellingPrice,
        stockQuantity: newItemStock || 0,
        unit: newItemUnit.trim() || 'pcs',
        minStockAlert: newItemMinStock || 3,
      });
    }

    setIsAddModalOpen(false);
    setSelectedCategory(newItemCategory || 'all');
  };

  // Filter sellable items: products with sellingPrice > 0, or retail products where price is not yet configured
  const sellableItems = inventory.filter(
    (item) => item.sellingPrice > 0 || !NON_RETAIL_CATEGORIES.includes((item.category || '').toLowerCase())
  );

  const filteredItems = sellableItems.filter((item) => {
    const matchCategory =
      selectedCategory === 'all' ||
      (item.category || '').toLowerCase() === selectedCategory.toLowerCase();
    const matchSearch =
      (item.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.sku || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  const cartTotal = cart.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const cartItemCount = cart.reduce((acc, curr) => acc + curr.quantity, 0);
  const finalAmountPaid = paymentMethod === 'cash' ? amountPaid || cartTotal : cartTotal;
  const change = Math.max(0, finalAmountPaid - cartTotal);

  const handleAddToCart = (item: InventoryItem) => {
    if (item.sellingPrice <= 0) {
      alert(`Harga jual produk "${item.name}" belum diatur (Rp 0). Silakan atur harga jual di menu Stok & Inventaris terlebih dahulu.`);
      return;
    }

    if (item.stockQuantity <= 0) {
      alert(`Stok produk ${item.name} saat ini habis.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.itemId === item.id);
      if (existing) {
        if (existing.quantity >= item.stockQuantity) {
          alert(`Stok ${item.name} hanya tersisa ${item.stockQuantity} ${item.unit}.`);
          return prev;
        }
        return prev.map((i) =>
          i.itemId === item.id
            ? { ...i, quantity: i.quantity + 1, totalPrice: (i.quantity + 1) * i.unitPrice }
            : i
        );
      } else {
        return [
          ...prev,
          {
            itemId: item.id,
            name: item.name,
            quantity: 1,
            unitPrice: item.sellingPrice,
            totalPrice: item.sellingPrice,
          },
        ];
      }
    });
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    const inventoryItem = inventory.find((i) => i.id === itemId);
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.itemId === itemId) {
            const nextQty = i.quantity + delta;
            if (inventoryItem && nextQty > inventoryItem.stockQuantity) {
              alert(`Stok tidak mencukupi. Sisa stok: ${inventoryItem.stockQuantity}`);
              return i;
            }
            return {
              ...i,
              quantity: nextQty,
              totalPrice: nextQty * i.unitPrice,
            };
          }
          return i;
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const handleSetCartQty = (itemId: string, qty: number) => {
    const inventoryItem = inventory.find((i) => i.id === itemId);
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.itemId !== itemId));
      return;
    }
    const maxStock = inventoryItem ? inventoryItem.stockQuantity : qty;
    const finalQty = Math.min(qty, maxStock);
    if (qty > maxStock) {
      alert(`Stok tidak mencukupi. Sisa stok: ${maxStock}`);
    }
    setCart((prev) =>
      prev.map((i) => {
        if (i.itemId === itemId) {
          return {
            ...i,
            quantity: finalQty,
            totalPrice: finalQty * i.unitPrice,
          };
        }
        return i;
      })
    );
  };

  const handleClearCart = () => {
    if (cart.length > 0) {
      if (window.confirm('Kosongkan semua barang di keranjang?')) {
        setCart([]);
        setAmountPaid(0);
      }
    }
  };

  const handleCheckout = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;
    if (cart.length === 0) {
      alert('Keranjang belanja masih kosong! Pilih produk terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCompleteRetailSale(
        cart,
        cartTotal,
        paymentMethod,
        finalAmountPaid,
        customerName.trim() || undefined
      );

      setCart([]);
      setCustomerName('');
      setAmountPaid(0);
      setIsMobileDrawerOpen(false);
    } catch (err: any) {
      console.error('[Retail POS] Checkout failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const categoriesList = React.useMemo(() => {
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

  const todayStr = toLocalDateString();

  // Financial calculations for Retail POS
  const retailFinancials = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'canceled');

    let totalRetailRevenue = 0;
    let todayRetailRevenue = 0;
    let totalRetailItemsCount = 0;
    let todayRetailItemsCount = 0;

    validOrders.forEach((order) => {
      const orderDateStr = toLocalDateString(order.createdAt);
      const isToday = orderDateStr === todayStr;
      const isPureRetail = (order.serviceName || '').toLowerCase().includes('retail');

      const retailRev = order.retailTotal || (isPureRetail ? order.totalAmount : 0) || 0;

      if (retailRev > 0) {
        totalRetailRevenue += retailRev;
        if (isToday) todayRetailRevenue += retailRev;

        const count = order.retailItems && order.retailItems.length > 0
          ? order.retailItems.reduce((acc, i) => acc + (i.quantity || 1), 0)
          : 1;

        totalRetailItemsCount += count;
        if (isToday) todayRetailItemsCount += count;
      }
    });

    const retailExpensesList = expenses.filter((e) => {
      const cat = (e.category || '').toLowerCase();
      const notes = (e.notes || '').toLowerCase();
      const catName = (e.categoryName || '').toLowerCase();
      return cat === 'retail_stock' || notes.includes('retail') || catName.includes('retail');
    });

    let totalRetailExpense = 0;
    let todayRetailExpense = 0;

    retailExpensesList.forEach((e) => {
      const expDate = e.date || toLocalDateString(e.createdAt);
      const isToday = expDate === todayStr;

      totalRetailExpense += e.amount;
      if (isToday) todayRetailExpense += e.amount;
    });

    const todayRetailNetProfit = todayRetailRevenue - todayRetailExpense;
    const totalRetailNetProfit = totalRetailRevenue - totalRetailExpense;

    return {
      totalRetailRevenue,
      todayRetailRevenue,
      totalRetailItemsCount,
      todayRetailItemsCount,
      totalRetailExpense,
      todayRetailExpense,
      todayRetailNetProfit,
      totalRetailNetProfit,
      retailExpensesCount: retailExpensesList.length,
    };
  }, [orders, expenses, todayStr]);

  // Special Purchase History for Soap, Perfume, & Beverages
  const specialPurchaseHistory = useMemo(() => {
    const list: Array<{
      id: string;
      orderId: string;
      invoiceNo: string;
      customerName: string;
      itemName: string;
      categoryType: 'soap' | 'perfume' | 'beverage';
      categoryLabel: string;
      categoryIcon: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      createdAt: string;
      paymentMethod: PaymentMethod;
      rawOrder?: LaundryOrder;
    }> = [];

    const invMap = new Map<string, InventoryItem>();
    inventory.forEach((i) => invMap.set(i.id, i));

    orders.forEach((order) => {
      if (order.status === 'canceled') return;

      // Check retail items
      if (order.retailItems && order.retailItems.length > 0) {
        order.retailItems.forEach((ritem, idx) => {
          const inv = invMap.get(ritem.itemId);
          const cat = getSpecialCategory(ritem.name, inv?.category);
          if (cat) {
            list.push({
              id: `${order.id}-ritem-${idx}-${ritem.itemId}`,
              orderId: order.id,
              invoiceNo: order.invoiceNo,
              customerName: order.customerName,
              itemName: ritem.name,
              categoryType: cat.type,
              categoryLabel: cat.label,
              categoryIcon: cat.icon,
              quantity: ritem.quantity || 1,
              unitPrice: ritem.unitPrice || 0,
              totalPrice: ritem.totalPrice || ((ritem.quantity || 1) * (ritem.unitPrice || 0)),
              createdAt: order.createdAt,
              paymentMethod: order.paymentMethod,
              rawOrder: order,
            });
          }
        });
      }

      // Check soapFee in order
      if ((order.soapFee || 0) > 0) {
        list.push({
          id: `${order.id}-soap-fee`,
          orderId: order.id,
          invoiceNo: order.invoiceNo,
          customerName: order.customerName,
          itemName: 'Sabun Toko (Tambahan Cuci)',
          categoryType: 'soap',
          categoryLabel: 'Sabun & Deterjen',
          categoryIcon: '🧼',
          quantity: 1,
          unitPrice: order.soapFee || 0,
          totalPrice: order.soapFee || 0,
          createdAt: order.createdAt,
          paymentMethod: order.paymentMethod,
          rawOrder: order,
        });
      }

      // Check perfumeFee in order
      if ((order.perfumeFee || 0) > 0) {
        list.push({
          id: `${order.id}-perfume-fee`,
          orderId: order.id,
          invoiceNo: order.invoiceNo,
          customerName: order.customerName,
          itemName: 'Parfum Ekstra Premium',
          categoryType: 'perfume',
          categoryLabel: 'Pewangi & Parfum',
          categoryIcon: '🌸',
          quantity: 1,
          unitPrice: order.perfumeFee || 0,
          totalPrice: order.perfumeFee || 0,
          createdAt: order.createdAt,
          paymentMethod: order.paymentMethod,
          rawOrder: order,
        });
      }
    });

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, inventory]);

  const soapCount = useMemo(() => specialPurchaseHistory.filter((i) => i.categoryType === 'soap').length, [specialPurchaseHistory]);
  const perfumeCount = useMemo(() => specialPurchaseHistory.filter((i) => i.categoryType === 'perfume').length, [specialPurchaseHistory]);
  const beverageCount = useMemo(() => specialPurchaseHistory.filter((i) => i.categoryType === 'beverage').length, [specialPurchaseHistory]);

  const filteredHistory = useMemo(() => {
    return specialPurchaseHistory.filter((item) => {
      const matchCategory = historyCategoryFilter === 'all' || item.categoryType === historyCategoryFilter;
      const q = historySearchQuery.toLowerCase();
      const matchSearch =
        !q ||
        item.itemName.toLowerCase().includes(q) ||
        item.invoiceNo.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q);
      return matchCategory && matchSearch;
    });
  }, [specialPurchaseHistory, historyCategoryFilter, historySearchQuery]);

  const totalHistoryNominal = useMemo(() => {
    return filteredHistory.reduce((sum, i) => sum + i.totalPrice, 0);
  }, [filteredHistory]);

  const totalHistoryPages = Math.max(1, Math.ceil(filteredHistory.length / historyPerPage));
  const paginatedHistory = useMemo(() => {
    const start = (historyPage - 1) * historyPerPage;
    return filteredHistory.slice(start, start + historyPerPage);
  }, [filteredHistory, historyPage, historyPerPage]);

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* 1. Header Kasir & Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Kasir Retail Toko
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Penjualan langsung produk retail, minuman dingin, sabun laundry, dan kebutuhan harian.
            </p>
          </div>

          {/* Quick POS Navigation & Sub-View Switcher */}
          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            {/* View Mode Switcher: Katalog vs Riwayat Khusus */}
            <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveSubView('catalog')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeSubView === 'catalog'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShoppingBag size={14} className={activeSubView === 'catalog' ? 'text-cyan-700' : 'text-slate-500'} />
                <span>Katalog Kasir</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubView('history')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  activeSubView === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt size={14} className={activeSubView === 'history' ? 'text-cyan-700' : 'text-slate-500'} />
                <span>Riwayat Sabun, Pewangi & Minuman</span>
                {specialPurchaseHistory.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-cyan-100 text-cyan-800 font-extrabold">
                    {specialPurchaseHistory.length}
                  </span>
                )}
              </button>
            </div>

            {/* Laundry POS switch button */}
            {onSwitchTab && (
              <button
                type="button"
                onClick={() => onSwitchTab('laundry_pos')}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/70 border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Shirt size={14} />
                <span>Kasir Laundry</span>
              </button>
            )}

            {cart.length > 0 && activeSubView === 'catalog' && (
              <button
                type="button"
                onClick={handleClearCart}
                className="p-2 sm:px-3 sm:py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer hover:bg-rose-100"
              >
                <Trash2 size={14} />
                <span className="hidden sm:inline">Kosongkan</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Ringkasan Finansial Kasir Retail (Pendapatan, Pengeluaran & Laba) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Card 1: Pendapatan Retail */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pendapatan Retail
            </span>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 text-cyan-600 flex items-center justify-center font-bold">
              <TrendingUp size={18} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatRupiah(retailFinancials.todayRetailRevenue)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-1 text-[11px] text-slate-500">
              <span>Hari ini • <strong>{retailFinancials.todayRetailItemsCount} item terjual</strong></span>
            </div>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Total Akumulasi:</span>
              <span className="font-bold text-slate-800">{formatRupiah(retailFinancials.totalRetailRevenue)}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Pengeluaran Belanja Retail */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
              Belanja Stok Retail
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center font-bold">
              <Wallet size={18} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-xl sm:text-2xl font-extrabold text-rose-600 tabular-nums">
              {formatRupiah(retailFinancials.todayRetailExpense)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-1 text-[11px] text-slate-500">
              <span>Pengeluaran kas stok hari ini</span>
              <span className="font-semibold text-slate-700">Total: {formatRupiah(retailFinancials.totalRetailExpense)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenExpenseModal) {
                  onOpenExpenseModal('retail_stock', 'Belanja stok barang retail');
                }
              }}
              className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200 transition-colors cursor-pointer shadow-2xs"
            >
              <Plus size={14} />
              <span>+ Catat Belanja Retail</span>
            </button>
          </div>
        </div>

        {/* Card 3: Laba Bersih Retail */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Laba Bersih Retail
            </span>
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
              retailFinancials.todayRetailNetProfit >= 0
                ? 'bg-emerald-50 border border-emerald-100 text-emerald-600'
                : 'bg-rose-50 border border-rose-100 text-rose-600'
            }`}>
              <DollarSign size={18} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className={`text-xl sm:text-2xl font-extrabold tabular-nums ${
              retailFinancials.todayRetailNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}>
              {formatRupiah(retailFinancials.todayRetailNetProfit)}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Pendapatan retail dikurangi belanja stok hari ini
            </p>
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Total Laba Akumulasi:</span>
              <span className={`font-bold ${retailFinancials.totalRetailNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                {formatRupiah(retailFinancials.totalRetailNetProfit)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* VIEW 1: KATALOG & KERANJANG BELANJA KASIR */}
      {activeSubView === 'catalog' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Product Catalog & Search (7 cols on desktop) */}
          <div className="lg:col-span-7 xl:col-span-7 space-y-4 min-w-0">
            {/* Search & Tambahkan Barang (Clean without category chips) */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Search Input */}
                <div className="relative flex-1">
                  <Search size={18} className="absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                  <input
                    id={searchInputId}
                    type="text"
                    placeholder="Cari nama barang atau kode SKU retail..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 transition-all bg-slate-50/40 focus:bg-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Hapus pencarian"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Button Tambahkan Barang */}
                <button
                  type="button"
                  onClick={() => handleOpenAddModal()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white font-bold text-sm shadow-xs transition-all cursor-pointer shrink-0"
                >
                  <Plus size={18} strokeWidth={2.5} />
                  <span>Tambahkan Barang</span>
                </button>
              </div>
            </div>

          {/* Product Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-3 gap-3">
            {filteredItems.map((item) => {
              const cartItem = cart.find((i) => i.itemId === item.id);
              const hasPrice = item.sellingPrice > 0;
              const inStock = item.stockQuantity > 0;
              const isLowStock = inStock && item.stockQuantity <= item.minStockAlert;

              return (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!hasPrice) {
                      alert(`Harga jual produk "${item.name}" belum diatur (Rp 0). Silakan atur harga jual di menu Stok & Inventaris terlebih dahulu.`);
                      return;
                    }
                    if (!inStock) return;
                    handleAddToCart(item);
                  }}
                  className={`p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between select-none relative group ${
                    !hasPrice
                      ? 'border-amber-200 bg-amber-50/20 hover:border-amber-300 cursor-pointer active:scale-98'
                      : !inStock
                      ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                      : cartItem
                      ? 'border-cyan-600 bg-cyan-50/40 shadow-xs cursor-pointer active:scale-98'
                      : 'border-slate-200 hover:border-slate-300 bg-white hover:shadow-xs cursor-pointer active:scale-98'
                  }`}
                >
                  {/* Cart Quantity Badge if already added */}
                  {cartItem && (
                    <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-cyan-700 text-white font-black text-xs flex items-center justify-center shadow-xs">
                      {cartItem.quantity}
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                        {(() => {
                          const catObj = categoriesList.find((c) => c.id.toLowerCase() === item.category?.toLowerCase());
                          return (
                            <span className="flex items-center gap-1 font-semibold text-slate-500">
                              <span>{catObj?.icon || '📦'}</span>
                              <span>{catObj?.name || 'Retail'}</span>
                            </span>
                          );
                        })()}
                      </div>
                      {onUpdateItem && (
                        <button
                          type="button"
                          onClick={(e) => handleOpenEditModal(item, e)}
                          className="p-1 rounded-md text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 transition-colors z-10"
                          title="Edit barang & stok"
                          aria-label={`Edit ${item.name}`}
                        >
                          <Edit2 size={13} />
                        </button>
                      )}
                    </div>

                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug line-clamp-2">
                      {item.name}
                    </h3>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                    <div>
                      {hasPrice ? (
                        <div className="text-xs sm:text-sm font-black text-cyan-800 tabular-nums">
                          {formatRupiah(item.sellingPrice)}
                        </div>
                      ) : (
                        <div className="text-[11px] font-bold text-amber-800">
                          Rp 0 (Belum diatur)
                        </div>
                      )}
                      <div className="text-[10px] font-semibold text-slate-500">
                        {inStock ? (
                          isLowStock ? (
                            <span className="text-amber-800 font-bold">Sisa {item.stockQuantity} (Tipis)</span>
                          ) : (
                            <span>Sisa {item.stockQuantity} {item.unit}</span>
                          )
                        ) : (
                          <span className="text-rose-700 font-bold">Stok Habis</span>
                        )}
                      </div>
                    </div>

                    {!hasPrice ? (
                      <span className="px-2 py-1 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-bold">
                        Atur Harga
                      </span>
                    ) : (
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm transition-colors ${
                          !inStock
                            ? 'bg-slate-200 text-slate-400'
                            : cartItem
                            ? 'bg-cyan-700 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 group-hover:bg-cyan-600 group-hover:text-white'
                        }`}
                      >
                        <Plus size={16} strokeWidth={2.5} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {filteredItems.length === 0 && (
            <div className="p-10 text-center bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
              <Package size={36} className="mx-auto text-slate-400" />
              <h4 className="font-bold text-slate-700 text-sm">Tidak ada barang yang cocok</h4>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Coba sesuaikan kata kunci pencarian atau ganti kategori di atas.
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Cart & Checkout Panel (Desktop/Tablet) */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-5 min-w-0">
          <div className="sticky top-20 bg-white rounded-2xl border-2 border-slate-200 shadow-sm p-5 space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShoppingBag size={18} className="text-cyan-700" />
                <span className="font-black text-sm text-slate-900 uppercase tracking-wider">
                  Keranjang Kasir
                </span>
              </div>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800">
                {cartItemCount} Barang
              </span>
            </div>

            {/* Cart Items List */}
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1 no-scrollbar">
              {cart.length === 0 ? (
                <div className="py-8 text-center text-slate-400 space-y-1">
                  <ShoppingBag size={28} className="mx-auto text-slate-300" />
                  <p className="text-xs font-medium">Keranjang masih kosong</p>
                  <p className="text-[11px] text-slate-400">Klik produk di sebelah kiri untuk menambah</p>
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.itemId}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-900 truncate">{item.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {formatRupiah(item.unitPrice)} / unit
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.itemId, -1)}
                          className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-800 font-black flex items-center justify-center cursor-pointer"
                        >
                          <Minus size={13} strokeWidth={2.5} />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={inventory.find((i) => i.id === item.itemId)?.stockQuantity || 999}
                          value={item.quantity}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            handleSetCartQty(item.itemId, isNaN(val) ? 1 : val);
                          }}
                          className="w-10 text-center font-bold text-slate-900 bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500 rounded tabular-nums"
                          title="Ketik jumlah item manual"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateCartQty(item.itemId, 1)}
                          className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-800 font-black flex items-center justify-center cursor-pointer"
                        >
                          <Plus size={13} strokeWidth={2.5} />
                        </button>
                      </div>

                      <span className="font-black text-slate-900 w-16 text-right tabular-nums">
                        {formatRupiah(item.totalPrice)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Total Grand */}
            <div className="pt-3 border-t-2 border-dashed border-slate-200 flex justify-between items-baseline">
              <span className="text-xs font-bold text-slate-600">TOTAL BELANJA:</span>
              <span className="text-3xl font-black text-slate-900 tabular-nums tracking-tight">
                {formatRupiah(cartTotal)}
              </span>
            </div>

            {/* Optional Customer Name */}
            <div>
              <label htmlFor={customerNameId} className="block text-xs font-bold text-slate-700 mb-1">
                Nama Pembeli (Opsional)
              </label>
              <div className="relative">
                <User size={15} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  id={customerNameId}
                  type="text"
                  placeholder="Pelanggan umum / walk-in"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-bold text-slate-700">Metode Pembayaran:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    paymentMethod === 'cash'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Banknote size={14} />
                  <span>Tunai</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('qris')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    paymentMethod === 'qris'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <QrCode size={14} />
                  <span>QRIS</span>
                </button>
              </div>
            </div>

            {/* Cash Quick Presets & Change */}
            {paymentMethod === 'cash' && cartTotal > 0 && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <label htmlFor={cashAmountId} className="block text-xs font-bold text-slate-800">
                  Uang Diterima:
                </label>

                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                  <CurrencyInput
                    id={cashAmountId}
                    placeholder={formatNumber(cartTotal)}
                    value={amountPaid}
                    onChange={(val) => setAmountPaid(val)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-black text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAmountPaid(cartTotal)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                  >
                    Uang Pas
                  </button>
                  {[10000, 20000, 50000, 100000].map((amt) => {
                    if (amt < cartTotal) return null;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountPaid(amt)}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                      >
                        {formatRupiah(amt)}
                      </button>
                    );
                  })}
                </div>

                {amountPaid > cartTotal && (
                  <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 flex items-center justify-between mt-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider">Kembalian:</span>
                    <span className="text-lg font-black font-mono tabular-nums">
                      {formatRupiah(change)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Checkout Action Button */}
            <button
              type="button"
              onClick={() => handleCheckout()}
              disabled={cart.length === 0 || isSubmitting}
              className={`w-full py-4 px-4 rounded-xl font-black text-sm tracking-wide shadow-md transition-all flex items-center justify-center gap-2 ${
                cart.length > 0 && !isSubmitting
                  ? 'bg-cyan-700 hover:bg-cyan-800 active:scale-[0.99] text-white cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-75'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>MEMPROSES...</span>
                </>
              ) : (
                <>
                  <Check size={18} strokeWidth={3} />
                  <span>SELESAIKAN PENJUALAN RETAIL</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE STICKY FLOATING CART BAR (< 1024px) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 sm:p-4 shadow-lg">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-slate-500">
              Keranjang ({cartItemCount} item)
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
              {formatRupiah(cartTotal)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            disabled={cart.length === 0}
            className={`flex-1 max-w-[200px] py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all ${
              cart.length > 0
                ? 'bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <ShoppingBag size={16} />
            <span>Lihat Keranjang</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* MOBILE BOTTOM SHEET CART DRAWER */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col justify-end">
          <div
            className="fixed inset-0"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          <div className="relative bg-white rounded-t-3xl border-t border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            {/* Sheet Handle */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShoppingBag size={18} className="text-cyan-700" />
                <span className="font-black text-base text-slate-900">
                  Keranjang ({cartItemCount} item)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer"
                aria-label="Tutup keranjang"
              >
                <X size={18} />
              </button>
            </div>

            {/* Cart Items List */}
            <div className="space-y-2 py-1 max-h-56 overflow-y-auto">
              {cart.map((item) => (
                <div
                  key={item.itemId}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs"
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="font-bold text-slate-900 truncate">{item.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatRupiah(item.unitPrice)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQty(item.itemId, -1)}
                        className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-800 font-black flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min="1"
                        max={inventory.find((i) => i.id === item.itemId)?.stockQuantity || 999}
                        value={item.quantity}
                        onChange={(e) => {
                          const val = parseInt(e.target.value, 10);
                          handleSetCartQty(item.itemId, isNaN(val) ? 1 : val);
                        }}
                        className="w-10 text-center font-bold text-slate-900 bg-transparent text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500 rounded tabular-nums"
                        title="Ketik jumlah item manual"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateCartQty(item.itemId, 1)}
                        className="w-6 h-6 rounded-md hover:bg-slate-100 text-slate-800 font-black flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <span className="font-black text-slate-900 w-16 text-right tabular-nums">
                      {formatRupiah(item.totalPrice)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Total Grand */}
            <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
              <span className="text-xs font-bold text-slate-600">TOTAL BELANJA:</span>
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {formatRupiah(cartTotal)}
              </span>
            </div>

            {/* Payment Method */}
            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-bold text-slate-700">Metode Bayar:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    paymentMethod === 'cash'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <Banknote size={14} />
                  <span>Tunai</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('qris')}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    paymentMethod === 'qris'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <QrCode size={14} />
                  <span>QRIS</span>
                </button>
              </div>
            </div>

            {/* Cash Calculator */}
            {paymentMethod === 'cash' && cartTotal > 0 && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <label className="block text-xs font-bold text-slate-700">Uang Diterima:</label>
                <CurrencyInput
                  placeholder={formatNumber(cartTotal)}
                  value={amountPaid}
                  onChange={(val) => setAmountPaid(val)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 text-base tabular-nums bg-white"
                />

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAmountPaid(cartTotal)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700"
                  >
                    Uang Pas
                  </button>
                  {[10000, 20000, 50000, 100000].map((amt) => {
                    if (amt < cartTotal) return null;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountPaid(amt)}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700"
                      >
                        {formatRupiah(amt)}
                      </button>
                    );
                  })}
                </div>

                {amountPaid > cartTotal && (
                  <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase">Kembalian:</span>
                    <span className="text-base font-black font-mono">
                      {formatRupiah(change)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Confirm Submit */}
            <button
              type="button"
              disabled={cart.length === 0 || isSubmitting}
              onClick={() => handleCheckout()}
              className={`w-full py-4 px-4 rounded-xl text-white font-black text-sm tracking-wide shadow-md transition-all flex items-center justify-center gap-2 ${
                cart.length > 0 && !isSubmitting
                  ? 'bg-cyan-700 active:bg-cyan-800 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-75'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>MEMPROSES...</span>
                </>
              ) : (
                <>
                  <Check size={18} strokeWidth={3} />
                  <span>SELESAIKAN PEMBAYARAN</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
        </>
      )}

      {/* VIEW 2: RIWAYAT PEMBELIAN KHUSUS (SABUN, PEWANGI, & MINUMAN) */}
      {activeSubView === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          {/* Header & Filter Bar */}
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-gradient-to-r from-slate-50/70 via-white to-slate-50/40">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-cyan-50 border border-cyan-200/70 text-cyan-700">
                  <Receipt size={18} />
                </span>
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Riwayat Pembelian Sabun, Pewangi, & Minuman
                  </h3>
                  <p className="text-xs text-slate-500">
                    Daftar transaksi penjualan sabun laundry, parfum/pewangi pakaian, dan minuman segar
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Stats Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold px-3 py-1 bg-cyan-50 text-cyan-800 rounded-full border border-cyan-200">
                Total: {filteredHistory.length} transaksi
              </span>
              <span className="text-xs font-bold px-3 py-1 bg-emerald-50 text-emerald-800 rounded-full border border-emerald-200">
                Nominal: {formatRupiah(totalHistoryNominal)}
              </span>
            </div>
          </div>

          {/* Sub-Filters: Category Chips & Search */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Category Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  setHistoryCategoryFilter('all');
                  setHistoryPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  historyCategoryFilter === 'all'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span>Semua Item ({specialPurchaseHistory.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHistoryCategoryFilter('soap');
                  setHistoryPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  historyCategoryFilter === 'soap'
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span>🧼 Sabun & Deterjen ({soapCount})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHistoryCategoryFilter('perfume');
                  setHistoryPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  historyCategoryFilter === 'perfume'
                    ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span>🌸 Pewangi & Parfum ({perfumeCount})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHistoryCategoryFilter('beverage');
                  setHistoryPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  historyCategoryFilter === 'beverage'
                    ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span>🥤 Minuman ({beverageCount})</span>
              </button>
            </div>

            {/* History Search Input */}
            <div className="relative min-w-[220px]">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari item, nota, atau pelanggan..."
                value={historySearchQuery}
                onChange={(e) => {
                  setHistorySearchQuery(e.target.value);
                  setHistoryPage(1);
                }}
                className="w-full pl-9 pr-8 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 bg-white"
              />
              {historySearchQuery && (
                <button
                  type="button"
                  onClick={() => setHistorySearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* History Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Nota & Waktu</th>
                  <th className="py-3 px-4">Nama Item & Kategori</th>
                  <th className="py-3 px-4">Pelanggan</th>
                  <th className="py-3 px-4 text-center">Jumlah</th>
                  <th className="py-3 px-4 text-right">Total Nominal</th>
                  <th className="py-3 px-4 text-center">Metode</th>
                  {onSelectOrder && <th className="py-3 px-4 text-center">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={onSelectOrder ? 7 : 6} className="py-12 text-center text-slate-400">
                      <Receipt className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                      <p className="font-semibold text-slate-600">Tidak ada riwayat pembelian yang cocok</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Transaksi penjualan sabun, pewangi, atau minuman dari kasir akan otomatis muncul di sini.
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          {item.invoiceNo}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {formatDateTime(item.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{item.categoryIcon}</span>
                          <div>
                            <p className="font-bold text-slate-900">{item.itemName}</p>
                            <span
                              className={`inline-block text-[10px] font-semibold px-1.5 py-0.2 rounded border mt-0.5 ${
                                item.categoryType === 'soap'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : item.categoryType === 'perfume'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                                  : 'bg-cyan-50 text-cyan-800 border-cyan-200'
                              }`}
                            >
                              {item.categoryLabel}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-800">{item.customerName || 'Pelanggan Umum'}</p>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-bold text-slate-800 bg-slate-100 px-2.5 py-0.5 rounded-full text-xs">
                          {item.quantity} pcs
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="font-extrabold text-slate-900 tabular-nums">
                          {formatRupiah(item.totalPrice)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          {item.paymentMethod}
                        </span>
                      </td>
                      {onSelectOrder && (
                        <td className="py-3 px-4 text-center">
                          {item.rawOrder ? (
                            <button
                              type="button"
                              onClick={() => onSelectOrder(item.rawOrder!)}
                              className="px-2.5 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-xs font-semibold border border-cyan-200 transition-colors cursor-pointer"
                            >
                              Lihat Nota
                            </button>
                          ) : (
                            <span className="text-slate-400 text-xs">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalHistoryPages > 1 && (
            <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Halaman {historyPage} dari {totalHistoryPages}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={historyPage >= totalHistoryPages}
                  onClick={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Tambahkan Barang Retail */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold">
                  <Package size={20} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Tambahkan Barang Retail</h2>
                  <p className="text-xs text-slate-500">Pilih kategori makanan, minuman, atau sabun</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Tutup modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveNewItem} className="p-5 space-y-4 overflow-y-auto">
              {/* Category Selection Cards */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Kategori Barang *
                </label>
                {categoriesList.length === 0 ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 flex items-center justify-between">
                    <span>Belum ada kategori produk.</span>
                    {onNavigateToSettings && (
                      <button
                        type="button"
                        onClick={() => onNavigateToSettings('pricing')}
                        className="text-cyan-700 font-bold hover:underline cursor-pointer"
                      >
                        Atur di Pengaturan &rarr;
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {categoriesList.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleCategoryChange(cat.id)}
                        className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between ${
                          newItemCategory === cat.id
                            ? 'border-cyan-600 bg-cyan-50/60 shadow-xs ring-1 ring-cyan-600'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <span className="text-2xl mb-1">{cat.icon || '📦'}</span>
                        <div>
                          <span className="text-xs font-bold text-slate-900 block">{cat.name}</span>
                          {cat.description && (
                            <span className="text-[10px] text-slate-500 line-clamp-1">{cat.description}</span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Nama Barang */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Barang *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Air Mineral 600ml / Deterjen Sachet"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600"
                />
              </div>

              {/* Harga Jual & Harga Modal */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Harga Jual (Rp) *
                  </label>
                  <CurrencyInput
                    required
                    placeholder="0"
                    value={newItemSellingPrice}
                    onChange={(val) => setNewItemSellingPrice(val)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-cyan-800 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 tabular-nums"
                  />
                  <span className="text-[11px] font-semibold text-slate-500 mt-1 block">
                    {formatRupiah(newItemSellingPrice)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Harga Modal / Beli (Rp)
                  </label>
                  <CurrencyInput
                    placeholder="0"
                    value={newItemCostPrice}
                    onChange={(val) => setNewItemCostPrice(val)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 tabular-nums"
                  />
                  <span className="text-[11px] font-medium text-slate-400 mt-1 block">
                    {newItemCostPrice > 0 ? formatRupiah(newItemCostPrice) : 'Opsional'}
                  </span>
                </div>
              </div>

              {/* Stok Awal & Satuan */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Stok Awal
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newItemStock}
                    onChange={(e) => setNewItemStock(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    value={newItemUnit}
                    onChange={(e) => setNewItemUnit(e.target.value)}
                    placeholder="pcs / botol / sachet"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600"
                  />
                </div>
              </div>

              {/* Quick unit pill choices */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-slate-400 font-semibold mr-1">Pilihan Cepat Satuan:</span>
                {['pcs', 'botol', 'sachet', 'bungkus', 'kaleng', 'pack', 'cup'].map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setNewItemUnit(u)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                      newItemUnit === u
                        ? 'bg-cyan-100 text-cyan-800 border-cyan-300'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>

              {/* Kode SKU & Batas Minimum Stok */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Kode SKU
                  </label>
                  <input
                    type="text"
                    value={newItemSku}
                    onChange={(e) => setNewItemSku(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Peringatan Stok Tipis
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newItemMinStock}
                    onChange={(e) => setNewItemMinStock(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                  />
                </div>
              </div>

              {/* Modal Footer Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Plus size={16} strokeWidth={2.5} />
                  <span>Simpan ke Etalase</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Produk Retail */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold">
                  <Edit2 size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Edit Produk Retail & Stok</h3>
                  <p className="text-[11px] text-slate-500">Perbarui harga jual, modal, dan jumlah stok</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="p-4 sm:p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nama Produk / Barang</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Harga Jual (Rp)</label>
                  <CurrencyInput
                    required
                    placeholder="0"
                    allowZero={true}
                    value={editSellingPrice}
                    onChange={(val) => setEditSellingPrice(val)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-cyan-800 focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Harga Modal (Rp)</label>
                  <CurrencyInput
                    placeholder="0"
                    allowZero={true}
                    value={editCostPrice}
                    onChange={(val) => setEditCostPrice(val)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Jumlah Stok Saat Ini</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editStock}
                    onChange={(e) => setEditStock(Math.max(0, parseFloat(e.target.value) || 0))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Satuan Unit</label>
                  <input
                    type="text"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Kode SKU</label>
                  <input
                    type="text"
                    value={editSku}
                    onChange={(e) => setEditSku(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Min. Alert Stok</label>
                  <input
                    type="number"
                    min="1"
                    value={editMinStock}
                    onChange={(e) => setEditMinStock(Math.max(1, parseInt(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Check size={16} strokeWidth={2.5} />
                  <span>Simpan Perubahan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
