import React, { useState, useEffect } from 'react';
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
import { LoginPage } from './components/Auth/LoginPage';
import { OrderTrackingModal } from './components/Tracking/OrderTrackingModal';
import { OrderTrackingPage } from './components/Tracking/OrderTrackingPage';

import { storage } from './services/storage';
import { api } from './services/api';
import { toLocalDateString } from './utils/formatters';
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
} from './types';

export function App() {
  // Authentication & Session
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => storage.getUserSession());

  // Navigation (Cashiers default to POS, Owners default to Dashboard)
  const [activeTab, setActiveTab] = useState<string>(() => {
    const session = storage.getUserSession();
    return session?.role === 'cashier' ? 'laundry_pos' : 'dashboard';
  });
  const [settingsSubTab, setSettingsSubTab] = useState<'pricing' | 'profile' | 'whatsapp' | 'backup' | 'account'>('pricing');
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
  const [expenses, setExpenses] = useState<DailyExpense[]>(() => storage.getExpenses());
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
      return params.get('track') || params.get('nota') || '';
    }
    return '';
  });

  // Customer Order Tracking Modal State (internal quick preview)
  const [isTrackingOpen, setIsTrackingOpen] = useState<boolean>(false);

  // Auto detect tracking URL parameters on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const trackId = params.get('track') || params.get('nota');
      const pathname = window.location.pathname.toLowerCase();
      if (trackId) {
        setTrackingInvoice(trackId);
        setIsTrackingView(true);
      } else if (pathname.startsWith('/track') || pathname.startsWith('/lacak')) {
        setIsTrackingView(true);
      }
    }
  }, []);

  // Sync state whenever underlying data updates
  const refreshAll = async () => {
    try {
      const [p, pr, o, inv, mov, sum, srv, exp] = await Promise.all([
        api.getStoreProfile(),
        api.getPricingConfig(),
        api.getOrders(),
        api.getInventory(),
        api.getStockMovements(),
        api.getDashboardSummary(),
        api.getServices(),
        api.getExpenses(),
      ]);
      setStoreProfile(p);
      setPricingConfig(pr);
      setOrders(o);
      setInventory(inv);
      setMovements(mov);
      setSummary(sum);
      if (srv && srv.length > 0) setServices(srv);
      if (exp) setExpenses(exp);
    } catch {
      // Fallback to local
      setStoreProfile(storage.getStoreProfile());
      setPricingConfig(storage.getPricingConfig());
      setOrders(storage.getOrders());
      setInventory(storage.getInventory());
      setMovements(storage.getStockMovements());
      setSummary(storage.getDashboardSummary());
      setServices(storage.getServices());
      setExpenses(storage.getExpenses());
    }
  };

  useEffect(() => {
    if (currentUser) {
      refreshAll();
    }
  }, [currentUser]);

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

  // Cashier role protection: restrict access to owner-only tabs
  useEffect(() => {
    if (currentUser?.role === 'cashier' && ['dashboard', 'settings', 'inventory', 'reports'].includes(activeTab)) {
      setActiveTab('laundry_pos');
    }
  }, [currentUser, activeTab]);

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
    const created = await api.createOrder(orderData);
    await refreshAll();
    setReceiptOrder(created);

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

    // Create retail order entry
    const order = await api.createOrder({
      customerName: customerName || 'Pelanggan Retail',
      customerPhone: storeProfile.phone,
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

    await refreshAll();
    setReceiptOrder(order);

    try {
      confetti({
        particleCount: 50,
        spread: 50,
        origin: { y: 0.6 },
      });
    } catch {}
  };

  // 3. Update Order Status
  const handleUpdateOrderStatus = async (orderId: string, newStatus: OrderStatus) => {
    await api.updateOrderStatus(orderId, newStatus);
    await refreshAll();
  };

  // 4. Update Payment Settle
  const handleUpdateOrderPayment = async (
    orderId: string,
    status: PaymentStatus,
    amount: number,
    method: PaymentMethod
  ) => {
    await api.updateOrderPayment(orderId, status, amount, method);
    await refreshAll();
  };

  // 5. Delete Order
  const handleDeleteOrder = async (orderId: string) => {
    await api.deleteOrder(orderId);
    await refreshAll();
  };

  // 6. Inventory actions
  const handleAddInventoryItem = async (item: Omit<InventoryItem, 'id' | 'updatedAt'>) => {
    await api.addInventoryItem(item);
    await refreshAll();
  };

  const handleAdjustStock = async (
    itemId: string,
    delta: number,
    type: 'in' | 'out_sale' | 'out_wash' | 'adjustment',
    notes: string
  ) => {
    await api.adjustStock(itemId, delta, type, notes);
    await refreshAll();
  };

  const handleDeleteInventoryItem = async (itemId: string) => {
    await api.deleteInventoryItem(itemId);
    await refreshAll();
  };

  const handleUpdateInventoryItem = async (itemId: string, updates: Partial<InventoryItem>) => {
    await api.updateInventoryItem(itemId, updates);
    await refreshAll();
  };

  // 7. Settings actions
  const handleSavePricing = async (config: PricingConfig) => {
    await api.savePricingConfig(config);
    await refreshAll();
  };

  const handleSaveStoreProfile = async (profile: StoreProfile) => {
    await api.saveStoreProfile(profile);
    await refreshAll();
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
    if (ok) refreshAll();
    return ok;
  };

  const handleResetDemoData = () => {
    storage.resetToDemoData();
    refreshAll();
  };

  // 8. Service catalog actions (Tambah, Edit, Hapus dengan Optimistic Update & Offline Fallback)
  const handleSaveService = async (service: LaundryService) => {
    // 1. Optimistic UI update
    setServices((prev) => {
      const exists = prev.some((s) => s.id === service.id);
      if (exists) {
        return prev.map((s) => (s.id === service.id ? { ...s, ...service } : s));
      }
      return [...prev, service];
    });

    // 2. Local-first storage persistence
    storage.saveService(service);

    // 3. Backend synchronization
    try {
      if (service.id && services.some((s) => s.id === service.id)) {
        await api.updateService(service.id, service);
      } else {
        const created = await api.createService(service);
        if (created && created.id && created.id !== service.id) {
          setServices((prev) => prev.map((s) => (s.id === service.id ? created : s)));
          storage.saveService(created);
        }
      }
    } catch (e) {
      console.warn('[App] Backend sync error for service, offline storage used:', e);
    }
    await refreshAll();
  };

  const handleDeleteService = async (id: string) => {
    setServices((prev) => prev.filter((s) => s.id !== id));
    storage.deleteService(id);
    try {
      await api.deleteService(id);
    } catch (e) {
      console.warn('[App] Backend delete error for service:', e);
    }
    await refreshAll();
  };

  // 9. Daily Expense actions
  const handleSaveExpense = async (
    expenseData: Omit<DailyExpense, 'id' | 'createdAt'>,
    editId?: string
  ) => {
    if (editId) {
      await api.updateExpense(editId, expenseData);
    } else {
      await api.addExpense(expenseData);
    }
    await refreshAll();
  };

  const handleDeleteExpense = async (id: string) => {
    await api.deleteExpense(id);
    await refreshAll();
  };

  const handleOpenAddExpense = () => {
    setEditingExpense(null);
    setIsExpenseModalOpen(true);
  };

  const handleOpenEditExpense = (exp: DailyExpense) => {
    setEditingExpense(exp);
    setIsExpenseModalOpen(true);
  };

  const handleToggleServiceActive = async (id: string, active: boolean) => {
    setServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, is_active: active } : s))
    );
    const existing = storage.getServices().find((s) => s.id === id);
    if (existing) {
      storage.saveService({ ...existing, is_active: active });
    }
    try {
      await api.updateService(id, { is_active: active });
    } catch (e) {
      console.warn('[App] Backend toggle error for service:', e);
    }
    await refreshAll();
  };

  // Dedicated Public Tracking Page View (No login required - strictly public)
  if (isTrackingView) {
    return (
      <OrderTrackingPage
        initialInvoiceNo={trackingInvoice}
      />
    );
  }

  if (!currentUser) {
    return (
      <LoginPage
        onLoginSuccess={handleLoginSuccess}
        onOpenTracking={() => setIsTrackingView(true)}

      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased">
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
                storeProfile={storeProfile}
                onNavigateTab={setActiveTab}
                onUpdateOrderStatus={handleUpdateOrderStatus}

                onOpenExpenseModal={handleOpenAddExpense}
                expenses={expenses}
                onSelectOrder={handleOpenReceipt}


              />
            )}

            {activeTab === 'laundry_pos' && (
              <LaundryPOSTab
                onSwitchTab={setActiveTab}
                services={services}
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

                onCompleteRetailSale={handleCompleteRetailSale}
                onAddItem={handleAddInventoryItem}
              />
            )}

            {activeTab === 'orders' && (
              <OrderListTab
                orders={orders}
                storeProfile={storeProfile}
                onUpdateStatus={handleUpdateOrderStatus}
                onUpdatePayment={handleUpdateOrderPayment}
                onDeleteOrder={handleDeleteOrder}
                onSelectOrder={handleOpenReceipt}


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

                movements={movements}
                onAddItem={handleAddInventoryItem}
                onUpdateItem={handleUpdateInventoryItem}
                onAdjustStock={handleAdjustStock}
                onDeleteItem={handleDeleteInventoryItem}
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

            {activeTab === 'reports' && currentUser.role !== 'cashier' && (
              <FinancialReportsTab
                expenses={expenses}
                orders={orders}
                inventory={inventory}

                storeProfile={storeProfile}
                onSelectOrder={handleOpenReceipt}


              />
            )}

            {activeTab === 'settings' && currentUser.role !== 'cashier' && (
              <SettingsTab
                activeSubTab={settingsSubTab}
                onSubTabChange={setSettingsSubTab}
                services={services}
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
        }}
        onSave={handleSaveExpense}
        initialData={editingExpense}
        currentUser={currentUser}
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
