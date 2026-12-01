import React, { useState, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  Navbar,
} from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { OverviewTab } from './components/Dashboard/OverviewTab';
import { LaundryPOSTab } from './components/POS/LaundryPOSTab';
import { RetailPOSTab } from './components/POS/RetailPOSTab';
import { ReceiptModal } from './components/POS/ReceiptModal';
import { OrderListTab } from './components/Orders/OrderListTab';
import { CustomerListTab } from './components/Customers/CustomerListTab';
import { InventoryTab } from './components/Inventory/InventoryTab';
import { FinancialReportsTab } from './components/Reports/FinancialReportsTab';
import { SettingsTab } from './components/Settings/SettingsTab';
import { DailyExpensesTab } from './components/Expenses/DailyExpensesTab';
import { ExpenseModal } from './components/Expenses/ExpenseModal';
import { DropOffCommissionTab } from './components/Commissions/DropOffCommissionTab';
import { LoginPage } from './components/Auth/LoginPage';
import { OrderTrackingModal } from './components/Tracking/OrderTrackingModal';
import { OrderTrackingPage } from './components/Tracking/OrderTrackingPage';
import { NotificationBanner } from './components/common/NotificationBanner';

import { storage } from './services/storage';
import { api } from './services/api';
import { notify } from './services/notification';
import { toLocalDateString, formatRupiah } from './utils/formatters';
import {
  LaundryOrder,
  InventoryItem,
  PricingConfig,
  StoreProfile,
  StockMovement,
  DashboardSummary,
  OrderStatus,
  PaymentStatus,
  PaymentMethod,
  OrderItemRetail,
  UserSession,
  LaundryService,
  DailyExpense,
  SettingsSubTab,
  ProductCategoryItem,
  ServiceCategoryItem,
  DropOffWithdrawal,
} from './types';

export function App() {
  // Authentication & Session
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => storage.getUserSession());

  // Navigation (Cashiers default to POS, Owners default to Dashboard)
  const [activeTab, setActiveTab] = useState<string>(() => {
    const session = storage.getUserSession();
    return session?.role === 'cashier' ? 'laundry_pos' : 'dashboard';
  });
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('pricing');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('washly_sidebar_collapsed');
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('washly_sidebar_collapsed', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Core App State loaded from Local-First Storage & Backend API
  const [storeProfile, setStoreProfile] = useState<StoreProfile>(storage.getStoreProfile());
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(storage.getPricingConfig());
  const [orders, setOrders] = useState<LaundryOrder[]>(storage.getOrders());
  const [inventory, setInventory] = useState<InventoryItem[]>(storage.getInventory());
  const [movements, setMovements] = useState<StockMovement[]>(storage.getStockMovements());
  const [summary, setSummary] = useState<DashboardSummary>(storage.getDashboardSummary());
  const [services, setServices] = useState<LaundryService[]>(() => storage.getServices());
  const [serviceCategories, setServiceCategories] = useState<ServiceCategoryItem[]>(() => storage.getServiceCategories());
  const [productCategories, setProductCategories] = useState<ProductCategoryItem[]>(() => storage.getProductCategories());
  const [expenses, setExpenses] = useState<DailyExpense[]>(() => storage.getExpenses());
  const [dropOffWithdrawals, setDropOffWithdrawals] = useState<DropOffWithdrawal[]>(() =>
    storage.getDropOffWithdrawals()
  );
  const [dropOffCommissionRate, setDropOffCommissionRate] = useState<number>(() =>
    storage.getDropOffCommissionRate()
  );
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<DailyExpense | null>(null);

  // Receipt / Laundry Tag Modal State
  const [receiptOrder, setReceiptOrder] = useState<LaundryOrder | null>(null);
  const [receiptMode, setReceiptMode] = useState<'receipt' | 'tag'>('receipt');

  const handleOpenReceipt = (order: LaundryOrder, mode: 'receipt' | 'tag' = 'receipt') => {
    setReceiptMode(mode);
    setReceiptOrder(order);
  };

  // Prefilled customer for new order from Customer Profile
  const [prefilledCustomer, setPrefilledCustomer] = useState<{
    name: string;
    phone: string;
    address?: string;
  } | null>(null);

  // Dedicated Customer Order Tracking Page State (purely public, no login required)
  const [isTrackingView, setIsTrackingView] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      return (
        pathname.startsWith('/track') ||
        pathname.startsWith('/lacak') ||
        params.has('track') ||
        params.get('page') === 'track' ||
        params.get('page') === 'lacak'
      );
    }
    return false;
  });

  const [trackingInvoice, setTrackingInvoice] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('token') || params.get('track') || params.get('nota') || '';
    }
    return '';
  });

  // Customer Order Tracking Modal State (internal quick preview)
  const [isTrackingOpen, setIsTrackingOpen] = useState<boolean>(false);

  // Auto detect tracking URL parameters on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const trackId = params.get('token') || params.get('track') || params.get('nota');
      const pathname = window.location.pathname.toLowerCase();
      if (trackId) {
        setTrackingInvoice(trackId);
        setIsTrackingView(true);
      } else if (pathname.startsWith('/track') || pathname.startsWith('/lacak')) {
        setIsTrackingView(true);
      }
    }
  }, []);

  // On-demand caching tracker (TTL: 60 seconds)
  const CACHE_TTL_MS = 60 * 1000;
  const lastFetchedRef = useRef<Record<string, number>>({});
  const isFetchingRef = useRef<Record<string, boolean>>({});

  const refreshStoreProfile = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['storeProfile'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['storeProfile']) return;
    isFetchingRef.current['storeProfile'] = true;
    try {
      const p = await api.getStoreProfile();
      setStoreProfile(p);
      lastFetchedRef.current['storeProfile'] = Date.now();
    } catch {
      setStoreProfile(storage.getStoreProfile());
    } finally {
      isFetchingRef.current['storeProfile'] = false;
    }
  }, []);

  const refreshPricingAndServices = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['pricingAndServices'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['pricingAndServices']) return;
    isFetchingRef.current['pricingAndServices'] = true;
    try {
      const [pr, srv, srvCats, prodCats] = await Promise.all([
        api.getPricingConfig(),
        api.getServices(),
        api.getServiceCategories(),
        api.getProductCategories(),
      ]);
      setPricingConfig(pr);
      if (Array.isArray(srv)) setServices(srv);
      if (Array.isArray(srvCats)) setServiceCategories(srvCats);
      if (Array.isArray(prodCats)) setProductCategories(prodCats);
      lastFetchedRef.current['pricingAndServices'] = Date.now();
    } catch {
      setPricingConfig(storage.getPricingConfig());
      setServices(storage.getServices());
      setServiceCategories(storage.getServiceCategories());
      setProductCategories(storage.getProductCategories());
    } finally {
      isFetchingRef.current['pricingAndServices'] = false;
    }
  }, []);

  const refreshOrders = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['orders'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['orders']) return;
    isFetchingRef.current['orders'] = true;
    try {
      const o = await api.getOrders();
      setOrders(o);
      lastFetchedRef.current['orders'] = Date.now();
    } catch {
      setOrders(storage.getOrders());
    } finally {
      isFetchingRef.current['orders'] = false;
    }
  }, []);

  const refreshInventory = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['inventory'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['inventory']) return;
    isFetchingRef.current['inventory'] = true;
    try {
      const [inv, cats] = await Promise.all([
        api.getInventory(),
        api.getProductCategories(),
      ]);
      setInventory(inv);
      if (Array.isArray(cats)) setProductCategories(cats);
      lastFetchedRef.current['inventory'] = Date.now();
    } catch {
      setInventory(storage.getInventory());
      setProductCategories(storage.getProductCategories());
    } finally {
      isFetchingRef.current['inventory'] = false;
    }
  }, []);

  const refreshMovements = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['movements'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['movements']) return;
    isFetchingRef.current['movements'] = true;
    try {
      const mov = await api.getStockMovements();
      setMovements(mov);
      lastFetchedRef.current['movements'] = Date.now();
    } catch {
      setMovements(storage.getStockMovements());
    } finally {
      isFetchingRef.current['movements'] = false;
    }
  }, []);

  const refreshSummary = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['summary'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['summary']) return;
    isFetchingRef.current['summary'] = true;
    try {
      const sum = await api.getDashboardSummary();
      setSummary(sum);
      lastFetchedRef.current['summary'] = Date.now();
    } catch {
      setSummary(storage.getDashboardSummary());
    } finally {
      isFetchingRef.current['summary'] = false;
    }
  }, []);

  const refreshExpenses = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['expenses'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['expenses']) return;
    isFetchingRef.current['expenses'] = true;
    try {
      const exp = await api.getExpenses();
      if (exp) setExpenses(exp);
      lastFetchedRef.current['expenses'] = Date.now();
    } catch {
      setExpenses(storage.getExpenses());
    } finally {
      isFetchingRef.current['expenses'] = false;
    }
  }, []);

  const refreshDropOffWithdrawals = useCallback(async (force = false) => {
    if (!force && Date.now() - (lastFetchedRef.current['dropOffWithdrawals'] || 0) < CACHE_TTL_MS) {
      return;
    }
    if (isFetchingRef.current['dropOffWithdrawals']) return;
    isFetchingRef.current['dropOffWithdrawals'] = true;
    try {
      const list = await api.getDropOffWithdrawals();
      setDropOffWithdrawals(list);
      lastFetchedRef.current['dropOffWithdrawals'] = Date.now();
    } catch {
      setDropOffWithdrawals(storage.getDropOffWithdrawals());
    } finally {
      isFetchingRef.current['dropOffWithdrawals'] = false;
    }
  }, []);

  // Full refresh helper (used for demo reset / full backup import)
  const refreshAll = useCallback(async (force = true) => {
    await Promise.all([
      refreshStoreProfile(force),
      refreshPricingAndServices(force),
      refreshOrders(force),
      refreshInventory(force),
      refreshMovements(force),
      refreshSummary(force),
      refreshExpenses(force),
      refreshDropOffWithdrawals(force),
    ]);
  }, [
    refreshStoreProfile,
    refreshPricingAndServices,
    refreshOrders,
    refreshInventory,
    refreshMovements,
    refreshSummary,
    refreshExpenses,
    refreshDropOffWithdrawals,
  ]);

  // Lazy fetch on-demand based on active tab and user role
  useEffect(() => {
    if (!currentUser) return;

    // 1. Always ensure storeProfile is up-to-date
    refreshStoreProfile();

    // 2. Fetch specific tab dependencies on-demand
    switch (activeTab) {
      case 'dashboard':
        refreshSummary(true);
        refreshOrders(true);
        refreshExpenses(true);
        refreshInventory(true);
        refreshDropOffWithdrawals(true);
        break;

      case 'laundry_pos':
        refreshPricingAndServices();
        refreshInventory(true);
        break;

      case 'retail_pos':
        refreshInventory(true);
        refreshOrders(true);
        refreshExpenses(true);
        break;

      case 'orders':
      case 'customers':
        refreshOrders();
        break;

      case 'inventory':
        refreshInventory(true);
        refreshMovements(true);
        break;

      case 'expenses':
        refreshExpenses();
        break;

      case 'drop_off_commission':
        refreshOrders(true);
        refreshExpenses(true);
        refreshDropOffWithdrawals(true);
        break;

      case 'reports':
        refreshExpenses(true);
        refreshOrders(true);
        refreshInventory(true);
        break;

      case 'settings':
        refreshPricingAndServices();
        break;

      default:
        break;
    }
  }, [
    currentUser,
    activeTab,
    refreshStoreProfile,
    refreshSummary,
    refreshOrders,
    refreshExpenses,
    refreshDropOffWithdrawals,
    refreshPricingAndServices,
    refreshInventory,
    refreshMovements,
  ]);

  // Handle successful login
  const handleLoginSuccess = (session: UserSession) => {
    setCurrentUser(session);
    if (session.role === 'cashier') {
      setActiveTab('laundry_pos');
    } else {
      setActiveTab('dashboard');
    }
  };

  // Handle logout
  const handleLogout = () => {
    storage.clearUserSession();
    setCurrentUser(null);
    setActiveTab('dashboard');
  };

  // Cashier role protection: restrict access to owner-only tabs (dashboard, settings, inventory)
  useEffect(() => {
    if (currentUser?.role === 'cashier' && ['dashboard', 'settings', 'inventory'].includes(activeTab)) {
      setActiveTab('laundry_pos');
    }
  }, [currentUser, activeTab]);

  // Auto-refresh interval and midnight turnover detector for Dashboard
  useEffect(() => {
    let lastDateStr = toLocalDateString();

    const intervalId = setInterval(() => {
      const currentDateStr = toLocalDateString();
      const isDayTurnover = currentDateStr !== lastDateStr;

      if (isDayTurnover) {
        lastDateStr = currentDateStr;
        // Day turnover at midnight (24h reset): force fresh data across all tabs
        refreshAll(true);
      } else if (activeTab === 'dashboard' && typeof document !== 'undefined' && !document.hidden) {
        // Silently keep Dashboard up-to-date every 30s when active
        refreshSummary(true);
        refreshOrders(true);
        refreshExpenses(true);
      }
    }, 30000);

    return () => clearInterval(intervalId);
  }, [activeTab, refreshAll, refreshSummary, refreshOrders, refreshExpenses]);

  const handleRefreshDashboard = useCallback(async () => {
    await Promise.all([
      refreshSummary(true),
      refreshOrders(true),
      refreshExpenses(true),
      refreshDropOffWithdrawals(true),
    ]);
  }, [refreshSummary, refreshOrders, refreshExpenses, refreshDropOffWithdrawals]);

  // Quick past customers for autocomplete in POS
  const recentCustomers = Array.from(
    new Map(
      orders.map((o) => [
        o.customerPhone,
        { name: o.customerName, phone: o.customerPhone, address: o.customerAddress },
      ])
    ).values()
  );

  // 1. Create Laundry Order
  const handleCreateLaundryOrder = async (
    orderData: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>
  ) => {
    try {
      const created = await api.createOrder(orderData);
      storage.saveOrder(created);
      await Promise.all([
        refreshOrders(true),
        refreshSummary(true),
        ...(orderData.retailItems && orderData.retailItems.length > 0
          ? [refreshInventory(true), refreshMovements(true)]
          : []),
      ]);
      setReceiptOrder(created);
      notify(
        'success',
        'Pesanan Laundry Berhasil Dibuat',
        `Nota #${created.invoiceNo} tersimpan ke database.`
      );

      // Festive confetti animation for successful order
      try {
        confetti({
          particleCount: 70,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#06b6d4', '#3b82f6', '#10b981', '#f59e0b'],
        });
      } catch (e) {
        // Ignore if canvas is unavailable
      }
    } catch (err: any) {
      console.error('[Create Order Error]:', err);
      notify(
        'error',
        'Gagal Membuat Pesanan Laundry',
        err.message || 'Terjadi kesalahan saat menyimpan pesanan ke server database.'
      );
      throw err;
    }
  };

  // 2. Complete Retail Sale (Instant Beverage / Soap / Snack purchase)
  const handleCompleteRetailSale = async (
    items: OrderItemRetail[],
    totalAmount: number,
    paymentMethod: PaymentMethod,
    amountPaid: number,
    customerName?: string
  ) => {
    const change = Math.max(0, amountPaid - totalAmount);

    try {
      // Create retail order entry
      const order = await api.createOrder({
        customerName: customerName || 'Pelanggan Retail',
        customerPhone: storeProfile.phone,
        orderType: 'retail_only',
        order_type: 'retail_only',
        serviceType: 'custom',
        serviceName: 'Penjualan Retail / Minuman',
        weightKg: 0,
        unitPrice: 0,
        baseAmount: 0,
        isExpress: false,
        expressFee: 0,
        dropOffType: 'customer_drop',
        dropOffFee: 0,
        soapOption: 'bring_own',
        soapFee: 0,
        perfumeOption: 'none',
        perfumeFee: 0,
        ironOption: false,
        retailItems: items,
        retailTotal: totalAmount,
        subtotal: totalAmount,
        discount: 0,
        totalAmount,
        paymentMethod,
        paymentStatus: 'paid',
        amountPaid,
        change,
        status: 'completed',
        estimatedCompletionAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      });
      storage.saveOrder(order);

      await Promise.all([
        refreshOrders(true),
        refreshInventory(true),
        refreshSummary(true),
        refreshMovements(true),
      ]);
      setReceiptOrder(order);
      notify(
        'success',
        'Transaksi Retail Berhasil',
        `Nota #${order.invoiceNo} berhasil tersimpan ke database.`
      );

      try {
        confetti({
          particleCount: 50,
          spread: 50,
          origin: { y: 0.6 },
        });
      } catch {}
    } catch (err: any) {
      console.error('[Retail Sale Error]:', err);
      notify(
        'error',
        'Gagal Menyimpan Transaksi Retail',
        err.message || 'Terjadi kesalahan saat menyimpan transaksi retail.'
      );
      throw err;
    }
  };

  // 3. Update Order Status
  const handleUpdateOrderStatus = async (orderId: string, newStatus: OrderStatus) => {
    try {
      const targetOrder = orders.find((o) => o.id === orderId);
      const affectsStock = newStatus === 'canceled' || targetOrder?.status === 'canceled';
      await api.updateOrderStatus(orderId, newStatus);
      storage.updateOrderStatus(orderId, newStatus);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
      );
      if (affectsStock) {
        setInventory(storage.getInventory());
      }
      setSummary(storage.getDashboardSummary());
      await Promise.all([
        refreshOrders(true),
        refreshSummary(true),
        ...(affectsStock ? [refreshInventory(true), refreshMovements(true)] : []),
      ]);
      const statusLabels: Record<OrderStatus, string> = {
        received: 'Antrean Masuk',
        washing: 'Sedang Dicuci',
        drying: 'Sedang Dikeringkan',
        ironing: 'Sedang Disetrika',
        ready: 'Siap Diambil',
        completed: 'Selesai',
        canceled: 'Dibatalkan',
      };
      notify(
        'success',
        'Status Pesanan Diperbarui',
        `Status cucian kini: ${statusLabels[newStatus] || newStatus}.`
      );
    } catch (err: any) {
      console.error('[Update Order Status Error]:', err);
      notify(
        'error',
        'Gagal Memperbarui Status Pesanan',
        err.message || 'Gagal menyimpan perubahan status ke database.'
      );
      throw err;
    }
  };

  // 4. Update Payment Settle
  const handleUpdateOrderPayment = async (
    orderId: string,
    status: PaymentStatus,
    amount: number,
    method: PaymentMethod
  ) => {
    try {
      await api.updateOrderPayment(orderId, status, amount, method);
      storage.updateOrderPayment(orderId, status, amount, method);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus: status,
                amountPaid: status === 'paid' ? o.totalAmount : amount,
                paymentMethod: method,
              }
            : o
        )
      );
      setSummary(storage.getDashboardSummary());
      await Promise.all([
        refreshOrders(true),
        refreshSummary(true),
      ]);
      notify('success', 'Pelunasan Pembayaran Berhasil', 'Data pembayaran nota berhasil diperbarui.');
    } catch (err: any) {
      console.error('[Update Order Payment Error]:', err);
      notify(
        'error',
        'Gagal Memperbarui Pembayaran',
        err.message || 'Gagal menyimpan pembayaran ke database.'
      );
      throw err;
    }
  };

  // 4b. Update Order Details (Edit Nota - Tetap 1 Nota)
  const handleUpdateOrder = async (orderId: string, updatedOrderData: Partial<LaundryOrder>) => {
    try {
      const updated = await api.updateOrder(orderId, updatedOrderData);
      storage.updateOrder(orderId, updated);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
      setInventory(storage.getInventory());
      setSummary(storage.getDashboardSummary());
      await Promise.all([
        refreshOrders(true),
        refreshInventory(true),
        refreshMovements(true),
        refreshSummary(true),
      ]);
      notify('success', 'Nota Berhasil Diperbarui', `Perubahan pada nota ${updated.invoiceNo || ''} telah disimpan.`);
      return updated;
    } catch (err: any) {
      console.error('[Update Order Error]:', err);
      notify('error', 'Gagal Memperbarui Nota', err.message || 'Gagal menyimpan perubahan nota.');
      throw err;
    }
  };

  // 5. Delete Order
  const handleDeleteOrder = async (orderId: string) => {
    try {
      await api.deleteOrder(orderId);
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      storage.deleteOrder(orderId);
      setInventory(storage.getInventory());
      setSummary(storage.getDashboardSummary());
      await Promise.all([
        refreshOrders(true),
        refreshSummary(true),
        refreshInventory(true),
        refreshMovements(true),
      ]);
      notify('success', 'Pesanan Dihapus', 'Data pesanan telah dihapus dari database.');
    } catch (err: any) {
      console.error('[Delete Order Error]:', err);
      storage.deleteOrder(orderId);
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      setSummary(storage.getDashboardSummary());
      notify(
        'error',
        'Gagal Menghapus Pesanan',
        err.message || 'Gagal menghapus pesanan dari database server.'
      );
      throw err;
    }
  };

  // 6. Inventory actions
  const handleAddInventoryItem = async (item: Omit<InventoryItem, 'id' | 'updatedAt'>) => {
    try {
      await api.addInventoryItem(item);
      await Promise.all([
        refreshInventory(true),
        refreshMovements(true),
      ]);
      notify('success', 'Barang Baru Ditambahkan', `${item.name} berhasil tersimpan ke inventaris.`);
    } catch (err: any) {
      console.error('[Add Inventory Item Error]:', err);
      notify(
        'error',
        'Gagal Menambahkan Barang',
        err.message || 'Gagal menyimpan barang ke database.'
      );
      throw err;
    }
  };

  const handleAdjustStock = async (
    itemId: string,
    delta: number,
    type: 'in' | 'out_sale' | 'out_wash' | 'adjustment',
    notes: string
  ) => {
    try {
      await api.adjustStock(itemId, delta, type, notes);
      await Promise.all([
        refreshInventory(true),
        refreshMovements(true),
      ]);
      notify('success', 'Stok Disesuaikan', 'Perubahan kuantitas stok telah dicatat.');
    } catch (err: any) {
      console.error('[Adjust Stock Error]:', err);
      notify(
        'error',
        'Gagal Menyesuaikan Stok',
        err.message || 'Gagal memperbarui stok di database.'
      );
      throw err;
    }
  };

  const handleDeleteInventoryItem = async (itemId: string) => {
    try {
      await api.deleteInventoryItem(itemId);
      await Promise.all([
        refreshInventory(true),
        refreshMovements(true),
      ]);
      notify('success', 'Barang Dihapus', 'Item produk telah dihapus dari database.');
    } catch (err: any) {
      console.error('[Delete Inventory Item Error]:', err);
      notify(
        'error',
        'Gagal Menghapus Barang',
        err.message || 'Gagal menghapus item dari database.'
      );
      throw err;
    }
  };

  const handleUpdateInventoryItem = async (itemId: string, updates: Partial<InventoryItem>) => {
    try {
      await api.updateInventoryItem(itemId, updates);
      setInventory((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, ...updates } : i))
      );
      await refreshInventory(true);
      notify('success', 'Data Barang Diperbarui', 'Perubahan produk berhasil disimpan.');
    } catch (err: any) {
      console.error('[Update Inventory Item Error]:', err);
      storage.updateInventoryItem(itemId, updates);
      setInventory((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, ...updates } : i))
      );
      notify(
        'error',
        'Gagal Memperbarui Barang',
        err.message || 'Gagal menyimpan perubahan ke database.'
      );
      throw err;
    }
  };

  // 7. Settings actions
  const handleSavePricing = async (config: PricingConfig) => {
    try {
      await api.savePricingConfig(config);
      await refreshPricingAndServices(true);
      notify('success', 'Tarif Layanan Disimpan', 'Konfigurasi harga laundry berhasil diperbarui.');
    } catch (err: any) {
      console.error('[Save Pricing Error]:', err);
      notify(
        'error',
        'Gagal Menyimpan Tarif',
        err.message || 'Gagal menyimpan harga ke database.'
      );
      throw err;
    }
  };

  const handleSaveStoreProfile = async (profile: StoreProfile) => {
    try {
      await api.saveStoreProfile(profile);
      setStoreProfile(profile);
      await refreshStoreProfile(true);
      notify('success', 'Profil Outlet Disimpan', 'Informasi outlet laundry berhasil diperbarui.');
    } catch (err: any) {
      console.error('[Save Store Profile Error]:', err);
      notify(
        'error',
        'Gagal Menyimpan Profil',
        err.message || 'Gagal menyimpan profil ke database.'
      );
      throw err;
    }
  };

  const handleExportBackup = () => {
    const jsonStr = storage.exportAllDataAsJson();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_washly_laundry_${toLocalDateString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (jsonString: string): boolean => {
    const ok = storage.importDataFromJson(jsonString);
    if (ok) refreshAll(true);
    return ok;
  };

  const handleResetDemoData = () => {
    storage.resetToDemoData();
    refreshAll(true);
  };

  // 8. Service catalog actions
  const handleSaveService = async (service: LaundryService) => {
    try {
      if (service.id && services.some((s) => s.id === service.id)) {
        await api.updateService(service.id, service);
        notify('success', 'Layanan Diperbarui', `${service.name} berhasil diperbarui.`);
      } else {
        const created = await api.createService(service);
        notify('success', 'Layanan Baru Dibuat', `${created.name} berhasil ditambahkan.`);
      }
      await refreshPricingAndServices(true);
    } catch (err: any) {
      console.error('[Save Service Error]:', err);
      notify(
        'error',
        'Gagal Menyimpan Layanan',
        err.message || 'Gagal menyimpan layanan ke server database.'
      );
      throw err;
    }
  };

  const handleDeleteService = async (id: string) => {
    try {
      await api.deleteService(id);
      await refreshPricingAndServices(true);
      notify('success', 'Layanan Dihapus', 'Layanan laundry telah dihapus dari database.');
    } catch (err: any) {
      console.error('[Delete Service Error]:', err);
      notify(
        'error',
        'Gagal Menghapus Layanan',
        err.message || 'Gagal menghapus layanan dari database.'
      );
      throw err;
    }
  };

  // Service Category Actions (Configurable)
  const handleSaveServiceCategory = async (category: ServiceCategoryItem) => {
    try {
      if (category.id && serviceCategories.some((c) => c.id === category.id)) {
        await api.updateServiceCategory(category.id, category);
        notify('success', 'Kategori Layanan Diperbarui', `Kategori ${category.name} berhasil diperbarui.`);
      } else {
        const created = await api.createServiceCategory(category);
        notify('success', 'Kategori Layanan Dibuat', `Kategori ${created.name} berhasil ditambahkan.`);
      }
      await refreshPricingAndServices(true);
    } catch (err: any) {
      console.error('[Save Service Category Error]:', err);
      notify('error', 'Gagal Menyimpan Kategori', err.message || 'Gagal menyimpan kategori layanan.');
      throw err;
    }
  };

  const handleDeleteServiceCategory = async (id: string) => {
    try {
      await api.deleteServiceCategory(id);
      notify('success', 'Kategori Layanan Dihapus', 'Kategori layanan telah berhasil dihapus.');
      await refreshPricingAndServices(true);
    } catch (err: any) {
      console.error('[Delete Service Category Error]:', err);
      notify('error', 'Gagal Menghapus Kategori', err.message || 'Gagal menghapus kategori layanan.');
      throw err;
    }
  };

  // Product Category Actions (Configurable Retail & Inventory)
  const handleSaveProductCategory = async (category: ProductCategoryItem) => {
    try {
      if (category.id && productCategories.some((c) => c.id === category.id)) {
        await api.updateProductCategory(category.id, category);
        notify('success', 'Kategori Produk Diperbarui', `Kategori ${category.name} berhasil diperbarui.`);
      } else {
        const created = await api.createProductCategory(category);
        notify('success', 'Kategori Produk Dibuat', `Kategori ${created.name} berhasil ditambahkan.`);
      }
      await Promise.all([
        refreshInventory(true),
        refreshPricingAndServices(true),
      ]);
    } catch (err: any) {
      console.error('[Save Product Category Error]:', err);
      notify('error', 'Gagal Menyimpan Kategori Produk', err.message || 'Gagal menyimpan kategori produk.');
      throw err;
    }
  };

  const handleDeleteProductCategory = async (id: string) => {
    try {
      await api.deleteProductCategory(id);
      notify('success', 'Kategori Produk Dihapus', 'Kategori produk telah berhasil dihapus.');
      await Promise.all([
        refreshInventory(true),
        refreshPricingAndServices(true),
      ]);
    } catch (err: any) {
      console.error('[Delete Product Category Error]:', err);
      notify('error', 'Gagal Menghapus Kategori Produk', err.message || 'Gagal menghapus kategori produk.');
      throw err;
    }
  };

  // 9. Daily Expense actions
  const handleSaveExpense = async (
    expenseData: Omit<DailyExpense, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    try {
      if (editId) {
        await api.updateExpense(editId, expenseData);
        notify('success', 'Pengeluaran Diperbarui', 'Data pengeluaran operasional berhasil diperbarui.');
      } else {
        await api.addExpense(expenseData);
        notify('success', 'Pengeluaran Dicatat', 'Pengeluaran operasional baru berhasil disimpan ke database.');
      }
      await Promise.all([
        refreshExpenses(true),
        refreshSummary(true),
      ]);
      setIsExpenseModalOpen(false);
      setEditingExpense(null);
    } catch (err: any) {
      console.error('[Save Expense Error]:', err);
      notify(
        'error',
        'Gagal Menyimpan Pengeluaran',
        err.message || 'Gagal menyimpan pengeluaran ke database.'
      );
      throw err;
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await api.deleteExpense(id);
      await Promise.all([
        refreshExpenses(true),
        refreshSummary(true),
      ]);
      notify('success', 'Pengeluaran Dihapus', 'Catatan pengeluaran berhasil dihapus dari database.');
    } catch (err: any) {
      console.error('[Delete Expense Error]:', err);
      notify(
        'error',
        'Gagal Menghapus Pengeluaran',
        err.message || 'Gagal menghapus catatan pengeluaran dari database.'
      );
      throw err;
    }
  };

  const [expenseDefaultCategory, setExpenseDefaultCategory] = useState<string>('');
  const [expenseDefaultNotes, setExpenseDefaultNotes] = useState<string>('');
  const [expenseDefaultAmount, setExpenseDefaultAmount] = useState<number>(0);

  const handleOpenAddExpense = (
    defaultCat?: string | React.MouseEvent | any,
    defaultNotes?: string,
    defaultAmt?: number
  ) => {
    setEditingExpense(null);
    const resolvedCat = typeof defaultCat === 'string' && defaultCat !== '[object Object]' ? defaultCat : '';
    const resolvedNotes = typeof defaultNotes === 'string' && defaultNotes !== '[object Object]' ? defaultNotes : '';
    const resolvedAmt = typeof defaultAmt === 'number' ? defaultAmt : 0;
    setExpenseDefaultCategory(resolvedCat);
    setExpenseDefaultNotes(resolvedNotes);
    setExpenseDefaultAmount(resolvedAmt);
    setIsExpenseModalOpen(true);
  };

  const handleOpenRetailStockExpense = () => {
    handleOpenAddExpense('Belanja / Restock Stok Retail', 'Belanja kulakan stok retail');
  };

  const handleOpenEditExpense = (exp: DailyExpense) => {
    setEditingExpense(exp);
    setIsExpenseModalOpen(true);
  };

  // 10. Drop-Off Commission Actions (Bagi Hasil Karyawan & Pencairan Kas Real-time)
  const handleWithdrawCommission = async (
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
  ) => {
    try {
      // Catat penarikan uang drop-off karyawan (otomatis masuk ke pengeluaran kas toko dengan sinkronisasi penuh)
      await api.createDropOffWithdrawal({
        amount,
        recipientName,
        date: toLocalDateString(),
        notes,
        recordedBy: currentUser?.name || 'Kasir',
        startDate: extraData?.startDate,
        endDate: extraData?.endDate,
        periodText: extraData?.periodText,
        totalPeriodDropOff: extraData?.totalPeriodDropOff,
        orderCount: extraData?.orderCount,
        orderIds: extraData?.orderIds,
      });

      setDropOffWithdrawals(storage.getDropOffWithdrawals());
      setExpenses(storage.getExpenses());

      // Refresh riwayat penarikan, pengeluaran kas toko, ringkasan, dan pesanan secara real-time
      await Promise.all([
        refreshDropOffWithdrawals(true),
        refreshExpenses(true),
        refreshSummary(true),
        refreshOrders(true),
      ]);

      // Perayaan animasi confetti
      try {
        confetti({
          particleCount: 60,
          spread: 60,
          origin: { y: 0.7 },
        });
      } catch {}

      notify(
        'success',
        'Pengambilan Berhasil',
        `Uang Drop-Off sebesar ${formatRupiah(amount)} berhasil dicatat ke pengeluaran kas toko.`
      );
    } catch (err: any) {
      console.error('[Withdraw Drop-Off Error]:', err);
      notify(
        'error',
        'Gagal Mencatat Pengambilan',
        err.message || 'Terjadi kesalahan saat memproses penarikan uang drop-off.'
      );
      throw err;
    }
  };

  const handleDeleteWithdrawal = async (id: string) => {
    try {
      await api.deleteDropOffWithdrawal(id);
      setDropOffWithdrawals(storage.getDropOffWithdrawals());
      setExpenses(storage.getExpenses());

      await Promise.all([
        refreshDropOffWithdrawals(true),
        refreshExpenses(true),
        refreshSummary(true),
        refreshOrders(true),
      ]);

      notify(
        'info',
        'Pencairan Dibatalkan',
        'Catatan pencairan komisi telah dihapus dan saldo telah dikembalikan.'
      );
    } catch (err: any) {
      console.error('[Delete Withdrawal Error]:', err);
      notify(
        'error',
        'Gagal Menghapus Pencairan',
        err.message || 'Gagal menghapus data pencairan.'
      );
    }
  };

  const handleUpdateCommissionRate = (rate: number) => {
    storage.saveDropOffCommissionRate(rate);
    setDropOffCommissionRate(rate);
    notify(
      'success',
      'Persentase Disimpan',
      `Porsi bagi hasil komisi Drop-Off berhasil diatur ke ${rate}%.`
    );
  };

  const handleToggleServiceActive = async (id: string, active: boolean) => {
    try {
      await api.updateService(id, { is_active: active });
      await refreshPricingAndServices(true);
      notify(
        'success',
        'Status Layanan Diubah',
        `Layanan laundry kini ${active ? 'aktif' : 'dinonaktifkan'}.`
      );
    } catch (err: any) {
      console.error('[Toggle Service Error]:', err);
      notify(
        'error',
        'Gagal Mengubah Status Layanan',
        err.message || 'Gagal memperbarui status ke database.'
      );
      throw err;
    }
  };

  // Dedicated Public Tracking Page View (No login required - strictly public)
  if (isTrackingView) {
    return (
      <>
        <NotificationBanner />
        <OrderTrackingPage initialInvoiceNo={trackingInvoice} />
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        <NotificationBanner />
        <LoginPage
          onLoginSuccess={handleLoginSuccess}
          onOpenTracking={() => setIsTrackingView(true)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased">
      <NotificationBanner />
      {/* Top Navbar */}
      <Navbar
        storeProfile={storeProfile}
        summary={summary}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenQuickPOS={() => setActiveTab('laundry_pos')}
        onOpenExpenseModal={handleOpenAddExpense}
        onOpenTracking={() => setIsTrackingView(true)}

        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main Layout (Push Content Responsive Architecture) */}
      <div className="flex-1 flex w-full min-h-[calc(100vh-4rem)] relative">
        {/* Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          settingsSubTab={settingsSubTab}
          setSettingsSubTab={setSettingsSubTab}
          summary={summary}
          isMobileMenuOpen={isMobileMenuOpen}
          setIsMobileMenuOpen={setIsMobileMenuOpen}
          isCollapsed={isSidebarCollapsed}
          setIsCollapsed={(val) => {
            if (typeof val === 'function') {
              setIsSidebarCollapsed((prev) => {
                const next = val(prev);
                try {
                  localStorage.setItem('washly_sidebar_collapsed', JSON.stringify(next));
                } catch {}
                return next;
              });
            } else {
              setIsSidebarCollapsed(val);
              try {
                localStorage.setItem('washly_sidebar_collapsed', JSON.stringify(val));
              } catch {}
            }
          }}
          userRole={currentUser.role}
        />

        {/* Content Area */}
        <main className="flex-1 min-w-0 transition-all duration-300 ease-in-out p-4 sm:p-5 lg:p-6 w-full">
          <div className="max-w-7xl mx-auto w-full">
            {activeTab === 'dashboard' && currentUser.role !== 'cashier' && (
              <OverviewTab
                summary={summary}
                orders={orders}
                inventory={inventory}
                storeProfile={storeProfile}
                onNavigateTab={setActiveTab}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onOpenExpenseModal={handleOpenAddExpense}
                expenses={expenses}
                withdrawals={dropOffWithdrawals}
                onSelectOrder={handleOpenReceipt}
                onRefresh={handleRefreshDashboard}
              />
            )}

            {activeTab === 'laundry_pos' && (
              <LaundryPOSTab
                onSwitchTab={setActiveTab}
                services={services}
                serviceCategories={serviceCategories}
                productCategories={productCategories}
                pricingConfig={pricingConfig}
                storeProfile={storeProfile}
                inventory={inventory}

                recentCustomers={recentCustomers}
                initialCustomer={prefilledCustomer}
                onSubmitOrder={async (order) => {
                  setPrefilledCustomer(null);
                  await handleCreateLaundryOrder(order);
                }}
              />
            )}

            {activeTab === 'retail_pos' && (
              <RetailPOSTab
                onSwitchTab={setActiveTab}
                inventory={inventory}
                productCategories={productCategories}
                orders={orders}
                expenses={expenses}
                onOpenExpenseModal={(category, notes, amount) => {
                  handleOpenAddExpense(
                    category || 'Belanja / Restock Stok Retail',
                    notes || 'Belanja stok barang retail',
                    amount || 0
                  );
                }}
                onNavigateToSettings={(subTab) => {
                  setActiveTab('settings');
                  setSettingsSubTab(subTab || 'pricing');
                }}
                onCompleteRetailSale={handleCompleteRetailSale}
                onAddItem={handleAddInventoryItem}
                onUpdateItem={handleUpdateInventoryItem}
                onSelectOrder={handleOpenReceipt}
              />
            )}

            {activeTab === 'orders' && (
              <OrderListTab
                orders={orders}
                services={services}
                inventory={inventory}
                storeProfile={storeProfile}
                onUpdateStatus={handleUpdateOrderStatus}
                onUpdatePayment={handleUpdateOrderPayment}
                onUpdateOrder={handleUpdateOrder}
                onDeleteOrder={handleDeleteOrder}
                onSelectOrder={handleOpenReceipt}
                expenses={expenses}
              />
            )}

            {activeTab === 'customers' && (
              <CustomerListTab
                orders={orders}
                storeProfile={storeProfile}
                onSelectOrder={handleOpenReceipt}


                onNewOrderForCustomer={(cust) => {
                  setPrefilledCustomer(cust);
                  setActiveTab('laundry_pos');
                }}
              />
            )}

            {activeTab === 'inventory' && currentUser.role !== 'cashier' && (
              <InventoryTab
                inventory={inventory}
                productCategories={productCategories}
                onNavigateToSettings={(subTab) => {
                  setActiveTab('settings');
                  setSettingsSubTab(subTab || 'pricing');
                }}
                movements={movements}
                onAddItem={handleAddInventoryItem}
                onUpdateItem={handleUpdateInventoryItem}
                onAdjustStock={handleAdjustStock}
                onDeleteItem={handleDeleteInventoryItem}
                onOpenExpenseModal={handleOpenAddExpense}
                onAddExpense={handleSaveExpense}
              />
            )}

            {/* Catat Pengeluaran Harian (Expense Tracking) - Kasir & Owner */}
            {activeTab === 'expenses' && (
              <DailyExpensesTab
                expenses={expenses}
                storeProfile={storeProfile}
                currentUser={currentUser}
                onOpenAddModal={handleOpenAddExpense}
                onOpenEditModal={handleOpenEditExpense}
                onDeleteExpense={handleDeleteExpense}
              />
            )}

            {/* Komisi Drop-Off Karyawan - Akses Kasir & Owner */}
            {activeTab === 'drop_off_commission' && (
              <DropOffCommissionTab
                orders={orders}
                expenses={expenses}
                withdrawals={dropOffWithdrawals}
                storeProfile={storeProfile}
                currentUser={currentUser}
                commissionRate={dropOffCommissionRate}
                onUpdateCommissionRate={handleUpdateCommissionRate}
                onWithdrawCommission={handleWithdrawCommission}
                onDeleteWithdrawal={handleDeleteWithdrawal}
                onSelectOrder={handleOpenReceipt}
              />
            )}

            {/* Halaman Laporan / Riwayat Keuangan - Akses Kasir & Owner */}
            {activeTab === 'reports' && (
              <FinancialReportsTab
                expenses={expenses}
                orders={orders}
                inventory={inventory}
                productCategories={productCategories}
                storeProfile={storeProfile}
                onSelectOrder={handleOpenReceipt}
              />
            )}

            {activeTab === 'settings' && currentUser.role !== 'cashier' && (
              <SettingsTab
                activeSubTab={settingsSubTab}
                onSubTabChange={setSettingsSubTab}
                services={services}
                serviceCategories={serviceCategories}
                onSaveServiceCategory={handleSaveServiceCategory}
                onDeleteServiceCategory={handleDeleteServiceCategory}
                productCategories={productCategories}
                onSaveProductCategory={handleSaveProductCategory}
                onDeleteProductCategory={handleDeleteProductCategory}
                onSaveService={handleSaveService}
                onDeleteService={handleDeleteService}
                onToggleServiceActive={handleToggleServiceActive}
                pricingConfig={pricingConfig}
                storeProfile={storeProfile}
                onSavePricing={handleSavePricing}
                onSaveStoreProfile={handleSaveStoreProfile}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onResetDemoData={handleResetDemoData}
                currentUser={currentUser}
              />
            )}
          </div>
        </main>
      </div>

      {/* Receipt / Invoice Modal (Thermal Print, Laundry Tag & WhatsApp) */}
      <ReceiptModal
        key={receiptOrder ? `${receiptOrder.id}-${receiptMode}` : 'no-order'}
        order={receiptOrder}
        storeProfile={storeProfile}
        initialMode={receiptMode}
        onClose={() => setReceiptOrder(null)}
      />

      {/* Daily Expense Modal (Catat & Edit Pengeluaran Kas) */}
      <ExpenseModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingExpense(null);
          setExpenseDefaultCategory('');
          setExpenseDefaultNotes('');
          setExpenseDefaultAmount(0);
        }}
        onSave={handleSaveExpense}
        initialData={editingExpense}
        currentUser={currentUser}
        defaultCategory={expenseDefaultCategory}
        defaultNotes={expenseDefaultNotes}
        defaultAmount={expenseDefaultAmount}
      />

      {/* Customer Order Tracking Modal (Real-time timeline progress) */}
      <OrderTrackingModal
        isOpen={isTrackingOpen}
        onClose={() => setIsTrackingOpen(false)}
        orders={orders}
        storeProfile={storeProfile}
        initialInvoiceNo={trackingInvoice}
      />
    </div>
  );
}

export default App;
