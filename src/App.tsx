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
import { SettingsTab } from './components/Settings/SettingsTab';
import { LoginPage } from './components/Auth/LoginPage';

import { storage } from './services/storage';
import { api } from './services/api';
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
} from './types';

export function App() {
  // Authentication & Session
  const [currentUser, setCurrentUser] = useState<UserSession | null>(() => storage.getUserSession());

  // Navigation (Cashiers default to POS, Owners default to Dashboard)
  const [activeTab, setActiveTab] = useState<string>(() => {
    const session = storage.getUserSession();
    return session?.role === 'cashier' ? 'laundry_pos' : 'dashboard';
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // Core App State loaded from Local-First Storage & Backend API
  const [storeProfile, setStoreProfile] = useState<StoreProfile>(storage.getStoreProfile());
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(storage.getPricingConfig());
  const [orders, setOrders] = useState<LaundryOrder[]>(storage.getOrders());
  const [inventory, setInventory] = useState<InventoryItem[]>(storage.getInventory());
  const [movements, setMovements] = useState<StockMovement[]>(storage.getStockMovements());
  const [summary, setSummary] = useState<DashboardSummary>(storage.getDashboardSummary());

  // Receipt Modal State
  const [receiptOrder, setReceiptOrder] = useState<LaundryOrder | null>(null);

  // Sync state whenever underlying data updates
  const refreshAll = async () => {
    try {
      const [p, pr, o, inv, mov, sum] = await Promise.all([
        api.getStoreProfile(),
        api.getPricingConfig(),
        api.getOrders(),
        api.getInventory(),
        api.getStockMovements(),
        api.getDashboardSummary(),
      ]);
      setStoreProfile(p);
      setPricingConfig(pr);
      setOrders(o);
      setInventory(inv);
      setMovements(mov);
      setSummary(sum);
    } catch {
      // Fallback to local
      setStoreProfile(storage.getStoreProfile());
      setPricingConfig(storage.getPricingConfig());
      setOrders(storage.getOrders());
      setInventory(storage.getInventory());
      setMovements(storage.getStockMovements());
      setSummary(storage.getDashboardSummary());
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
    if (currentUser?.role === 'cashier' && ['dashboard', 'settings', 'inventory'].includes(activeTab)) {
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
    a.download = `backup_washly_laundry_${new Date().toISOString().slice(0, 10)}.json`;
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

  if (!currentUser) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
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
        isMobileMenuOpen={isMobileMenuOpen}
        setIsMobileMenuOpen={setIsMobileMenuOpen}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main Layout */}
      <div className="flex-1 flex">
        {/* Left Sidebar */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          summary={summary}
          isMobileMenuOpen={isMobileMenuOpen}
          setIsMobileMenuOpen={setIsMobileMenuOpen}
          isCollapsed={isSidebarCollapsed}
          setIsCollapsed={setIsSidebarCollapsed}
          userRole={currentUser.role}
        />

        {/* Content Area */}
        <main
          className={`flex-1 ${
            isSidebarCollapsed ? 'md:pl-20' : 'md:pl-64'
          } transition-all duration-300 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full`}
        >
          {activeTab === 'dashboard' && currentUser.role !== 'cashier' && (
            <OverviewTab
              summary={summary}
              orders={orders}
              storeProfile={storeProfile}
              onNavigateTab={setActiveTab}
              onUpdateOrderStatus={handleUpdateOrderStatus}
              onSelectOrder={setReceiptOrder}
            />
          )}

          {activeTab === 'laundry_pos' && (
            <LaundryPOSTab
              pricingConfig={pricingConfig}
              storeProfile={storeProfile}
              inventory={inventory}
              recentCustomers={recentCustomers}
              onSubmitOrder={handleCreateLaundryOrder}
            />
          )}

          {activeTab === 'retail_pos' && (
            <RetailPOSTab
              inventory={inventory}
              onCompleteRetailSale={handleCompleteRetailSale}
            />
          )}

          {activeTab === 'orders' && (
            <OrderListTab
              orders={orders}
              storeProfile={storeProfile}
              onUpdateStatus={handleUpdateOrderStatus}
              onUpdatePayment={handleUpdateOrderPayment}
              onDeleteOrder={handleDeleteOrder}
              onSelectOrder={setReceiptOrder}
            />
          )}

          {activeTab === 'customers' && (
            <CustomerListTab
              orders={orders}
              storeProfile={storeProfile}
              onSelectOrder={setReceiptOrder}
            />
          )}

          {activeTab === 'inventory' && currentUser.role !== 'cashier' && (
            <InventoryTab
              inventory={inventory}
              movements={movements}
              onAddItem={handleAddInventoryItem}
              onAdjustStock={handleAdjustStock}
              onDeleteItem={handleDeleteInventoryItem}
            />
          )}

          {activeTab === 'settings' && currentUser.role !== 'cashier' && (
            <SettingsTab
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
        </main>
      </div>

      {/* Receipt / Invoice Modal (Thermal Print & WhatsApp) */}
      <ReceiptModal
        order={receiptOrder}
        storeProfile={storeProfile}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}

export default App;
