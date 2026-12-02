// Local-first persistent storage for Washly Laundry

import {
  StoreProfile,
  PricingConfig,
  InventoryItem,
  StockMovement,
  LaundryOrder,
  OrderStatus,
  PaymentStatus,
  PaymentMethod,
  DashboardSummary,
  UserSession,
  LaundryService,
  NotificationTemplate,
  DailyExpense,
  ProductCategoryItem,
  ServiceCategoryItem,
  DropOffWithdrawal,
} from '../types';
import { toLocalDateString, toLocalMonthString } from '../utils/formatters';
import { isSelfScanQrisMethod, isStoreQrisMethod } from '../utils/paymentMethods';
import {
  isDropOffOrder,
  getOrderDropOffRevenue,
  getActiveDropOffOrders,
  getActiveDropOffRevenue,
  getDropOffResetCheckpoint,
  setDropOffResetCheckpoint,
} from '../utils/orderWorkflow';
import {
  calculateRetailMetrics,
  isPureRetailOrder,
  normalizeOrderRetailItems,
} from '../utils/retailMetrics';
import {
  defaultStoreProfile,
  defaultPricingConfig,
  defaultInventory,
  defaultStockMovements,
  defaultOrders,
  defaultServices,
  defaultNotificationTemplates,
  defaultExpenses,
  defaultProductCategories,
  defaultServiceCategories,
} from './sampleData';

const KEYS = {
  STORE_PROFILE: 'washly_store_profile',
  PRICING_CONFIG: 'washly_pricing_config',
  SERVICES: 'washly_services',
  SERVICE_CATEGORIES: 'washly_service_categories',
  PRODUCT_CATEGORIES: 'washly_product_categories',
  INVENTORY: 'washly_inventory',
  STOCK_MOVEMENTS: 'washly_stock_movements',
  ORDERS: 'washly_orders',
  EXPENSES: 'washly_daily_expenses',
  DROPOFF_WITHDRAWALS: 'washly_dropoff_withdrawals',
  DROPOFF_COMMISSION_RATE: 'washly_dropoff_commission_rate',
  DROPOFF_RESET_CHECKPOINT: 'washly_dropoff_reset_checkpoint',
  SESSION: 'washly_user_session',
  USERS: 'washly_users',
  NOTIFICATION_TEMPLATES: 'washly_notification_templates',
};

export interface StoredUser {
  id: string;
  username: string;
  name: string;
  role: 'owner' | 'cashier';
  password: string;
  createdAt: string;
}

export const defaultUsers: StoredUser[] = [
  {
    id: 'user-admin',
    username: 'admin',
    name: 'Admin Owner',
    role: 'owner',
    password: 'washly123',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'user-kasir',
    username: 'kasir',
    name: 'Kasir Outlet',
    role: 'cashier',
    password: 'kasir123',
    createdAt: new Date().toISOString(),
  },
];

class StorageService {
  // STORE PROFILE
  getStoreProfile(): StoreProfile {
    try {
      const data = localStorage.getItem(KEYS.STORE_PROFILE);
      return data ? JSON.parse(data) : defaultStoreProfile;
    } catch {
      return defaultStoreProfile;
    }
  }

  saveStoreProfile(profile: StoreProfile): void {
    localStorage.setItem(KEYS.STORE_PROFILE, JSON.stringify(profile));
  }

  // PRICING CONFIG
  getPricingConfig(): PricingConfig {
    try {
      const data = localStorage.getItem(KEYS.PRICING_CONFIG);
      if (!data) return defaultPricingConfig;
      const parsed = JSON.parse(data);
      return {
        ...defaultPricingConfig,
        ...parsed,
        wash_wet_flat: parsed.wash_wet_flat ?? defaultPricingConfig.wash_wet_flat,
        dry_only_flat: parsed.dry_only_flat ?? defaultPricingConfig.dry_only_flat,
        wash_dry_flat: parsed.wash_dry_flat ?? defaultPricingConfig.wash_dry_flat,
        iron_regular_per_kg: parsed.iron_regular_per_kg ?? defaultPricingConfig.iron_regular_per_kg,
        iron_express_per_kg: parsed.iron_express_per_kg ?? defaultPricingConfig.iron_express_per_kg,
        drop_off_wash_fee: parsed.drop_off_wash_fee ?? defaultPricingConfig.drop_off_wash_fee,
        drop_off_dry_fee: parsed.drop_off_dry_fee ?? defaultPricingConfig.drop_off_dry_fee,
        drop_off_wash_dry_fee: parsed.drop_off_wash_dry_fee ?? defaultPricingConfig.drop_off_wash_dry_fee,
      };
    } catch {
      return defaultPricingConfig;
    }
  }

  savePricingConfig(config: PricingConfig): void {
    localStorage.setItem(KEYS.PRICING_CONFIG, JSON.stringify(config));
  }

  // 100% CONFIGURABLE LAUNDRY SERVICES
  getServices(): LaundryService[] {
    try {
      const data = localStorage.getItem(KEYS.SERVICES);
      if (!data) {
        return [];
      }
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((s: LaundryService) => !s.deleted_at)
          .map((s: LaundryService) => ({
            ...s,
            name: s.name ? s.name.replace(/\bdropp\b/gi, 'Drop') : s.name,
            code: s.code ? s.code.replace(/\bdropp\b/gi, 'DROP') : s.code,
            est_duration_minutes:
              s.est_duration_minutes ||
              (s.est_duration_hours ? s.est_duration_hours * 60 : 1440),
            est_duration_hours:
              s.est_duration_hours ||
              Math.round((s.est_duration_minutes || 1440) / 60),
          }));
      }
      return [];
    } catch {
      return [];
    }
  }

  saveServices(services: LaundryService[]): void {
    localStorage.setItem(KEYS.SERVICES, JSON.stringify(services));
  }

  saveService(service: LaundryService): void {
    try {
      const data = localStorage.getItem(KEYS.SERVICES);
      let list: LaundryService[] = [];
      if (data) {
        list = JSON.parse(data);
      }
      if (!Array.isArray(list)) {
        list = [];
      }
      const idx = list.findIndex((s) => s.id === service.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...service };
      } else {
        list.push(service);
      }
      this.saveServices(list);
    } catch {
      const services = this.getServices();
      const idx = services.findIndex((s) => s.id === service.id);
      if (idx >= 0) {
        services[idx] = { ...services[idx], ...service };
      } else {
        services.push(service);
      }
      this.saveServices(services);
    }
  }

  deleteService(id: string): void {
    try {
      const data = localStorage.getItem(KEYS.SERVICES);
      let list: LaundryService[] = [];
      if (data) {
        list = JSON.parse(data);
      }
      if (!Array.isArray(list)) {
        list = [];
      }
      const target = list.find((s) => s.id === id);
      if (target) {
        target.deleted_at = new Date().toISOString();
        target.is_active = false;
      }
      this.saveServices(list);
    } catch {
      const services = this.getServices();
      const target = services.find((s) => s.id === id);
      if (target) {
        target.deleted_at = new Date().toISOString();
        target.is_active = false;
        this.saveServices(services);
      } else {
        this.saveServices(services.filter((s) => s.id !== id));
      }
    }
  }

  // CONFIGURABLE SERVICE CATEGORIES
  getServiceCategories(): ServiceCategoryItem[] {
    try {
      const data = localStorage.getItem(KEYS.SERVICE_CATEGORIES);
      if (!data) {
        return [];
      }
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveServiceCategories(categories: ServiceCategoryItem[]): void {
    localStorage.setItem(KEYS.SERVICE_CATEGORIES, JSON.stringify(categories));
  }

  // CONFIGURABLE PRODUCT CATEGORIES (RETAIL & INVENTORY)
  getProductCategories(): ProductCategoryItem[] {
    try {
      const data = localStorage.getItem(KEYS.PRODUCT_CATEGORIES);
      if (!data) {
        return [];
      }
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveProductCategories(categories: ProductCategoryItem[]): void {
    localStorage.setItem(KEYS.PRODUCT_CATEGORIES, JSON.stringify(categories));
  }

  // 100% CONFIGURABLE WHATSAPP NOTIFICATION TEMPLATES
  getNotificationTemplates(): NotificationTemplate[] {
    try {
      const data = localStorage.getItem(KEYS.NOTIFICATION_TEMPLATES);
      if (!data) {
        this.saveNotificationTemplates(defaultNotificationTemplates);
        return defaultNotificationTemplates;
      }
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
      this.saveNotificationTemplates(defaultNotificationTemplates);
      return defaultNotificationTemplates;
    } catch {
      return defaultNotificationTemplates;
    }
  }

  saveNotificationTemplates(templates: NotificationTemplate[]): void {
    localStorage.setItem(KEYS.NOTIFICATION_TEMPLATES, JSON.stringify(templates));
  }

  // INVENTORY
  getInventory(): InventoryItem[] {
    try {
      const data = localStorage.getItem(KEYS.INVENTORY);
      if (!data) {
        return [];
      }
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveInventory(items: InventoryItem[]): void {
    localStorage.setItem(KEYS.INVENTORY, JSON.stringify(items));
  }

  addInventoryItem(item: Omit<InventoryItem, 'id' | 'updatedAt'>): InventoryItem {
    const items = this.getInventory();
    const newItem: InventoryItem = {
      ...item,
      id: 'inv-' + Date.now(),
      updatedAt: new Date().toISOString(),
    };
    items.unshift(newItem);
    this.saveInventory(items);

    // Record initial movement
    if (newItem.stockQuantity > 0) {
      this.addStockMovement({
        itemId: newItem.id,
        itemName: newItem.name,
        type: 'in',
        quantity: newItem.stockQuantity,
        remainingStock: newItem.stockQuantity,
        costOrPrice: newItem.costPrice,
        notes: 'Stok awal barang',
      });
    }

    return newItem;
  }

  updateInventoryItem(id: string, updates: Partial<InventoryItem>): InventoryItem | null {
    const items = this.getInventory();
    const idx = items.findIndex(i => i.id === id);
    if (idx === -1) return null;

    const current = items[idx];
    const newStock = updates.stockQuantity !== undefined ? Math.max(0, updates.stockQuantity) : current.stockQuantity;
    const delta = newStock - current.stockQuantity;

    const updated = {
      ...current,
      ...updates,
      stockQuantity: newStock,
      updatedAt: new Date().toISOString(),
    };
    items[idx] = updated;
    this.saveInventory(items);

    if (delta !== 0) {
      this.addStockMovement({
        itemId: current.id,
        itemName: updates.name || current.name,
        type: delta > 0 ? 'in' : 'adjustment',
        quantity: Math.abs(delta),
        remainingStock: newStock,
        costOrPrice: delta > 0 ? (updates.costPrice ?? current.costPrice) : (updates.sellingPrice ?? current.sellingPrice),
        notes: delta > 0 ? 'Penambahan stok via edit produk' : 'Pengurangan stok via edit produk',
      });
    }

    return updated;
  }

  adjustStock(
    itemId: string,
    quantityDelta: number,
    type: 'in' | 'out_sale' | 'out_wash' | 'adjustment',
    notes: string,
    orderId?: string
  ): boolean {
    const items = this.getInventory();
    const idx = items.findIndex(i => i.id === itemId);
    if (idx === -1) return false;

    const current = items[idx];
    const newQty = Math.max(0, current.stockQuantity + quantityDelta);
    items[idx] = {
      ...current,
      stockQuantity: newQty,
      updatedAt: new Date().toISOString(),
    };
    this.saveInventory(items);

    this.addStockMovement({
      itemId: current.id,
      itemName: current.name,
      type,
      quantity: Math.abs(quantityDelta),
      remainingStock: newQty,
      costOrPrice: type === 'in' ? current.costPrice : current.sellingPrice,
      notes,
      orderId,
    });

    return true;
  }

  deleteInventoryItem(id: string): boolean {
    const items = this.getInventory();
    const filtered = items.filter(i => i.id !== id);
    if (filtered.length !== items.length) {
      this.saveInventory(filtered);
      return true;
    }
    return false;
  }

  // STOCK MOVEMENTS
  getStockMovements(): StockMovement[] {
    try {
      const data = localStorage.getItem(KEYS.STOCK_MOVEMENTS);
      if (!data) {
        this.saveStockMovements(defaultStockMovements);
        return defaultStockMovements;
      }
      const parsed: StockMovement[] = JSON.parse(data);
      const cleaned = parsed.filter(m => m.id !== 'mov-1' && m.id !== 'mov-2');
      if (cleaned.length !== parsed.length) {
        this.saveStockMovements(cleaned);
      }
      return cleaned;
    } catch {
      return defaultStockMovements;
    }
  }

  saveStockMovements(movements: StockMovement[]): void {
    localStorage.setItem(KEYS.STOCK_MOVEMENTS, JSON.stringify(movements));
  }

  addStockMovement(mov: Omit<StockMovement, 'id' | 'createdAt'>): StockMovement {
    const movements = this.getStockMovements();
    const newMovement: StockMovement = {
      ...mov,
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    movements.unshift(newMovement);
    this.saveStockMovements(movements.slice(0, 300)); // Keep last 300 movements
    return newMovement;
  }

  // ORDERS
  getOrders(): LaundryOrder[] {
    try {
      const data = localStorage.getItem(KEYS.ORDERS);
      if (!data) {
        this.saveOrders(defaultOrders);
        return defaultOrders;
      }
      const parsed: LaundryOrder[] = JSON.parse(data);
      // Automatically purge legacy mock dummy orders (Ahmad Fauzi, Siti Rahmawati, etc.)
      const cleaned = parsed.filter(o => !o.id.startsWith('ord-10'));
      let hasChanges = false;
      const normalized = cleaned.map((o) => {
        let changed = false;
        let sName = o.serviceName;
        if (sName && /\bdropp\b/i.test(sName)) {
          sName = sName.replace(/\bdropp\b/gi, 'Drop');
          changed = true;
        }
        let selServices = o.selectedServices;
        if (Array.isArray(selServices)) {
          selServices = selServices.map((s) => {
            if (s.name && /\bdropp\b/i.test(s.name)) {
              changed = true;
              return { ...s, name: s.name.replace(/\bdropp\b/gi, 'Drop') };
            }
            return s;
          });
        }
        if (changed) {
          hasChanges = true;
          return { ...o, serviceName: sName, selectedServices: selServices };
        }
        return o;
      });
      if (cleaned.length !== parsed.length || hasChanges) {
        this.saveOrders(normalized);
      }
      return normalized;
    } catch {
      return defaultOrders;
    }
  }

  saveOrders(orders: LaundryOrder[]): void {
    localStorage.setItem(KEYS.ORDERS, JSON.stringify(orders));
  }

  saveOrder(order: LaundryOrder): void {
    const orders = this.getOrders();
    const existingIndex = orders.findIndex(o => o.id === order.id);
    if (existingIndex >= 0) {
      orders[existingIndex] = order;
    } else {
      orders.unshift(order);
    }
    this.saveOrders(orders);
  }

  generateInvoiceNumber(): string {
    const date = new Date();
    const y = date.getFullYear().toString().slice(-2);
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const d = date.getDate().toString().padStart(2, '0');
    const random = Math.floor(100 + Math.random() * 900);
    return `WSH-${y}${m}${d}-${random}`;
  }

  createOrder(orderData: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>): LaundryOrder {
    const orders = this.getOrders();
    const newOrder: LaundryOrder = {
      ...orderData,
      id: 'ord-' + Date.now(),
      invoiceNo: this.generateInvoiceNumber(),
      createdAt: new Date().toISOString(),
    };

    orders.unshift(newOrder);
    this.saveOrders(orders);

    // Auto deduct retail items stock if any attached
    if (newOrder.retailItems && newOrder.retailItems.length > 0) {
      newOrder.retailItems.forEach(item => {
        this.adjustStock(
          item.itemId,
          -item.quantity,
          'out_sale',
          `Penjualan kasir pada nota ${newOrder.invoiceNo}`,
          newOrder.id
        );
      });
    }

    return newOrder;
  }

  updateOrderStatus(orderId: string, status: OrderStatus): LaundryOrder | null {
    const orders = this.getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return null;

    const existing = orders[idx];
    const prevStatus = existing.status;

    const updated: LaundryOrder = {
      ...existing,
      status,
      completedAt: status === 'completed' ? new Date().toISOString() : existing.completedAt,
    };

    orders[idx] = updated;
    this.saveOrders(orders);

    const retailItems = normalizeOrderRetailItems(existing);
    if (retailItems.length > 0) {
      if (prevStatus !== 'canceled' && status === 'canceled') {
        retailItems.forEach((item) => {
          if (item.itemId && item.quantity > 0) {
            this.adjustStock(
              item.itemId,
              item.quantity,
              'in',
              `Pengembalian stok (pembatalan nota ${existing.invoiceNo})`,
              existing.id
            );
          }
        });
      } else if (prevStatus === 'canceled' && status !== 'canceled') {
        retailItems.forEach((item) => {
          if (item.itemId && item.quantity > 0) {
            this.adjustStock(
              item.itemId,
              -item.quantity,
              'out_sale',
              `Pengurangan stok (aktivasi ulang nota ${existing.invoiceNo})`,
              existing.id
            );
          }
        });
      }
    }

    return updated;
  }

  updateOrder(orderId: string, updatedData: Partial<LaundryOrder>): LaundryOrder | null {
    const orders = this.getOrders();
    const idx = orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return null;

    const existing = orders[idx];

    // Reconcile local storage inventory stock & movements if retail items changed on active order
    if (updatedData.retailItems && existing.status !== 'canceled') {
      const oldRetail = normalizeOrderRetailItems(existing);
      const newRetail = normalizeOrderRetailItems({ retailItems: updatedData.retailItems });

      const oldMap = new Map<string, number>();
      oldRetail.forEach((r) => oldMap.set(r.itemId, (oldMap.get(r.itemId) || 0) + r.quantity));

      const newMap = new Map<string, number>();
      newRetail.forEach((r) => newMap.set(r.itemId, (newMap.get(r.itemId) || 0) + r.quantity));

      const allIds = new Set([...oldMap.keys(), ...newMap.keys()]);
      allIds.forEach((itemId) => {
        if (!itemId) return;
        const oldQ = oldMap.get(itemId) || 0;
        const newQ = newMap.get(itemId) || 0;
        const diff = newQ - oldQ;
        if (diff > 0) {
          this.adjustStock(
            itemId,
            -diff,
            'out_sale',
            `Penambahan item retail via Edit Nota ${existing.invoiceNo}`,
            existing.id
          );
        } else if (diff < 0) {
          this.adjustStock(
            itemId,
            -diff,
            'in',
            `Pengembalian item retail via Edit Nota ${existing.invoiceNo}`,
            existing.id
          );
        }
      });
    }

    const updated: LaundryOrder = {
      ...existing,
      ...updatedData,
      id: existing.id,
      invoiceNo: existing.invoiceNo,
      createdAt: existing.createdAt,
    };

    orders[idx] = updated;
    this.saveOrders(orders);
    return updated;
  }

  updateOrderPayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    amountPaid: number,
    paymentMethod: PaymentMethod
  ): LaundryOrder | null {
    const orders = this.getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return null;

    const change = Math.max(0, amountPaid - orders[idx].totalAmount);
    const updated: LaundryOrder = {
      ...orders[idx],
      paymentStatus,
      amountPaid,
      change,
      paymentMethod,
    };

    orders[idx] = updated;
    this.saveOrders(orders);
    return updated;
  }

  deleteOrder(orderId: string): boolean {
    const orders = this.getOrders();
    const target = orders.find(o => o.id === orderId);
    const filtered = orders.filter(o => o.id !== orderId);
    if (filtered.length !== orders.length) {
      this.saveOrders(filtered);
      if (target && target.status !== 'canceled') {
        const retailItems = normalizeOrderRetailItems(target);
        retailItems.forEach((item) => {
          if (item.itemId && item.quantity > 0) {
            this.adjustStock(
              item.itemId,
              item.quantity,
              'in',
              `Pengembalian stok (hapus nota ${target.invoiceNo})`,
              target.id
            );
          }
        });
      }
      return true;
    }
    return false;
  }

  // EXPENSES (Pencatatan Pengeluaran Kas Harian)
  getExpenses(): DailyExpense[] {
    try {
      const data = localStorage.getItem(KEYS.EXPENSES);
      if (!data) {
        this.saveExpenses(defaultExpenses);
        return defaultExpenses;
      }
      return JSON.parse(data);
    } catch {
      return defaultExpenses;
    }
  }

  saveExpenses(expenses: DailyExpense[]): void {
    localStorage.setItem(KEYS.EXPENSES, JSON.stringify(expenses));
  }

  addExpense(expense: Omit<DailyExpense, 'id' | 'createdAt'>): DailyExpense {
    const expenses = this.getExpenses();

    const newExpense: DailyExpense = {
      ...expense,
      id: 'exp-' + Date.now(),
      createdAt: new Date().toISOString(),
    };
    expenses.unshift(newExpense);
    this.saveExpenses(expenses);
    return newExpense;
  }

  updateExpense(id: string, updates: Partial<DailyExpense>): DailyExpense | null {
    const expenses = this.getExpenses();

    const idx = expenses.findIndex(e => e.id === id);
    if (idx === -1) return null;

    const updated: DailyExpense = {
      ...expenses[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    expenses[idx] = updated;
    this.saveExpenses(expenses);
    return updated;
  }

  deleteExpense(id: string): boolean {
    const expenses = this.getExpenses();

    const filtered = expenses.filter(e => e.id !== id);
    if (filtered.length !== expenses.length) {
      this.saveExpenses(filtered);
      return true;
    }
    return false;
  }

  // DROP-OFF WITHDRAWALS & COMMISSION (Bagi Hasil Karyawan)
  getDropOffWithdrawals(): DropOffWithdrawal[] {
    try {
      const data = localStorage.getItem(KEYS.DROPOFF_WITHDRAWALS);
      if (!data) return [];
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveDropOffWithdrawals(withdrawals: DropOffWithdrawal[]): void {
    localStorage.setItem(KEYS.DROPOFF_WITHDRAWALS, JSON.stringify(withdrawals));
  }

  addDropOffWithdrawal(withdrawal: Partial<DropOffWithdrawal> & Omit<DropOffWithdrawal, 'id' | 'createdAt'>): DropOffWithdrawal {
    const list = this.getDropOffWithdrawals();
    const newEntry: DropOffWithdrawal = {
      ...withdrawal,
      id: withdrawal.id || ('wdr-' + Date.now()),
      createdAt: withdrawal.createdAt || new Date().toISOString(),
    };
    const existingIdx = list.findIndex(w => w.id === newEntry.id);
    if (existingIdx >= 0) {
      list[existingIdx] = newEntry;
    } else {
      list.unshift(newEntry);
    }
    this.saveDropOffWithdrawals(list);
    return newEntry;
  }

  deleteDropOffWithdrawal(id: string): boolean {
    const list = this.getDropOffWithdrawals();
    const filtered = list.filter(w => w.id !== id);
    if (filtered.length !== list.length) {
      this.saveDropOffWithdrawals(filtered);
      return true;
    }
    return false;
  }

  getDropOffCommissionRate(): number {
    try {
      const data = localStorage.getItem(KEYS.DROPOFF_COMMISSION_RATE);
      if (data !== null) {
        const val = Number(data);
        if (!isNaN(val) && val >= 0 && val <= 100) return val;
      }
      return 50; // Default: porsi bagi hasil karyawan 50%
    } catch {
      return 50;
    }
  }

  saveDropOffCommissionRate(rate: number): void {
    const validRate = Math.min(100, Math.max(0, rate));
    localStorage.setItem(KEYS.DROPOFF_COMMISSION_RATE, JSON.stringify(validRate));
  }

  getDropOffResetCheckpoint(): string {
    return getDropOffResetCheckpoint();
  }

  setDropOffResetCheckpoint(checkpointIso: string): void {
    setDropOffResetCheckpoint(checkpointIso);
  }

  // DASHBOARD SUMMARY
  getDashboardSummary(): DashboardSummary {
    const orders = this.getOrders();
    const inventory = this.getInventory();


    const todayStr = toLocalDateString();
    const monthStr = toLocalMonthString();

    let todayRevenue = 0;
    let monthRevenue = 0;
    let todayKg = 0;
    let monthKg = 0;
    let cashRevenue = 0;
    let qrisRevenue = 0;
    let selfScanQrisRevenue = 0;
    let todayUnpaidRevenue = 0;
    let unpaidOrdersCount = 0;
    let unpaidTotalAmount = 0;
    let readyOrdersCount = 0;
    let activeOrdersCount = 0;
    let todayDropOffOrdersCount = 0;
    let todayDropOffRevenue = 0;
    let monthDropOffOrdersCount = 0;
    let monthDropOffRevenue = 0;

    orders.forEach(order => {
      if (order.status === 'canceled') return;

      const orderDate = toLocalDateString(order.createdAt);
      const orderMonth = toLocalMonthString(order.createdAt);
      const isDropOff = isDropOffOrder(order);

      // Omset (Gross Revenue) & Weight: Count all valid, non-canceled transactions (including Drop-Off)
      const validWeight = (typeof order.weightKg === 'number' && !isNaN(order.weightKg) && order.weightKg > 0) ? order.weightKg : 0;
      if (orderDate === todayStr) {
        todayRevenue += order.totalAmount;
        todayKg += validWeight;
        if (isDropOff) {
          todayDropOffOrdersCount++;
          todayDropOffRevenue += getOrderDropOffRevenue(order);
        }

        // Real collected payment breakdown & unpaid portion for today's orders (1:1 identical to Go backend query)
        const effectivePaid = order.paymentStatus === 'paid' && (!order.amountPaid || order.amountPaid === 0)
          ? order.totalAmount
          : (order.amountPaid || 0);
        const collected = Math.min(order.totalAmount, Math.max(0, effectivePaid));
        const unpaidPart = Math.max(0, order.totalAmount - collected);
        todayUnpaidRevenue += unpaidPart;

        if (collected > 0) {
          if (isSelfScanQrisMethod(order.paymentMethod)) {
            selfScanQrisRevenue += collected;
          } else if (isStoreQrisMethod(order.paymentMethod)) {
            qrisRevenue += collected;
          } else {
            cashRevenue += collected;
          }
        }
      }
      if (orderMonth === monthStr) {
        monthRevenue += order.totalAmount;
        monthKg += validWeight;
        if (isDropOff) {
          monthDropOffOrdersCount++;
          monthDropOffRevenue += getOrderDropOffRevenue(order);
        }
      }

      // Receivables tracking (All active unpaid / partial orders across outlet history)
      if (order.paymentStatus !== 'paid') {
        unpaidOrdersCount++;
        unpaidTotalAmount += Math.max(0, order.totalAmount - (order.amountPaid || 0));
      }

      // Active vs Ready (exclude pure retail orders from active laundry queue)
      if (['received', 'washing', 'drying', 'ironing'].includes(order.status) && !isPureRetailOrder(order, inventory)) {
        activeOrdersCount++;
      } else if (order.status === 'ready') {
        readyOrdersCount++;
      }
    });

    let todayExpense = 0;
    let monthExpense = 0;
    const currentExpenses = this.getExpenses();
    currentExpenses.forEach(exp => {
      const expDate = toLocalDateString(exp.date || exp.createdAt);
      const expMonth = expDate.slice(0, 7);
      if (expDate === todayStr) {
        todayExpense += exp.amount;
      }
      if (expMonth === monthStr) {
        monthExpense += exp.amount;
      }
    });

    const retailMetrics = calculateRetailMetrics(orders, currentExpenses, undefined, inventory);

    const todayNetProfit = todayRevenue - todayExpense;
    const monthNetProfit = monthRevenue - monthExpense;

    const lowStockItemsCount = inventory.filter(
      item => item.stockQuantity <= item.minStockAlert
    ).length;

    const withdrawals = this.getDropOffWithdrawals();
    const checkpoint = this.getDropOffResetCheckpoint();
    const activeDropOffOrdersCount = getActiveDropOffOrders(orders, withdrawals, checkpoint).length;
    const activeDropOffRevenue = getActiveDropOffRevenue(orders, withdrawals, checkpoint);

    return {
      todayRevenue,
      todayExpense,
      monthExpense,
      todayNetProfit,
      monthNetProfit,
      monthRevenue,
      todayKg,
      monthKg,
      activeOrdersCount,
      readyOrdersCount,
      unpaidOrdersCount,
      unpaidTotalAmount,
      lowStockItemsCount,
      cashRevenue,
      qrisRevenue,
      selfScanQrisRevenue,
      todayUnpaidRevenue,
      todayDropOffOrdersCount,
      todayDropOffRevenue,
      monthDropOffOrdersCount,
      monthDropOffRevenue,
      activeDropOffOrdersCount,
      activeDropOffRevenue,
      todayRetailRevenue: retailMetrics.todayRetailRevenue,
      todayRetailQty: retailMetrics.todayRetailItemsCount,
      monthRetailRevenue: retailMetrics.monthRetailRevenue,
      monthRetailQty: retailMetrics.monthRetailItemsCount,
      totalRetailRevenue: retailMetrics.totalRetailRevenue,
      totalRetailQty: retailMetrics.totalRetailItemsCount,
      todayRetailExpense: retailMetrics.todayRetailExpense,
      totalRetailExpense: retailMetrics.totalRetailExpense,
    };
  }

  // BACKUP & RESTORE
  exportAllDataAsJson(): string {
    const backup = {
      exportDate: new Date().toISOString(),
      storeProfile: this.getStoreProfile(),
      pricingConfig: this.getPricingConfig(),
      services: this.getServices(),
      serviceCategories: this.getServiceCategories(),
      productCategories: this.getProductCategories(),
      inventory: this.getInventory(),
      stockMovements: this.getStockMovements(),
      orders: this.getOrders(),
      expenses: this.getExpenses(),
      dropOffWithdrawals: this.getDropOffWithdrawals(),
      dropOffCommissionRate: this.getDropOffCommissionRate(),
      version: '1.2',
    };
    return JSON.stringify(backup, null, 2);
  }

  importDataFromJson(jsonStr: string): boolean {
    try {
      const data = JSON.parse(jsonStr);
      if (data.storeProfile) this.saveStoreProfile(data.storeProfile);
      if (data.pricingConfig) this.savePricingConfig(data.pricingConfig);
      if (data.services) this.saveServices(data.services);
      if (data.serviceCategories) this.saveServiceCategories(data.serviceCategories);
      if (data.productCategories) this.saveProductCategories(data.productCategories);
      if (data.inventory) this.saveInventory(data.inventory);
      if (data.stockMovements) this.saveStockMovements(data.stockMovements);
      if (data.orders) this.saveOrders(data.orders);
      if (data.expenses) this.saveExpenses(data.expenses);
      if (data.dropOffWithdrawals) this.saveDropOffWithdrawals(data.dropOffWithdrawals);
      if (typeof data.dropOffCommissionRate === 'number') this.saveDropOffCommissionRate(data.dropOffCommissionRate);
      return true;
    } catch (e) {
      console.error('Failed to import data', e);
      return false;
    }
  }

  resetToDemoData(): void {
    localStorage.setItem(KEYS.STORE_PROFILE, JSON.stringify(defaultStoreProfile));
    localStorage.setItem(KEYS.PRICING_CONFIG, JSON.stringify(defaultPricingConfig));
    localStorage.setItem(KEYS.SERVICES, JSON.stringify(defaultServices));
    localStorage.setItem(KEYS.SERVICE_CATEGORIES, JSON.stringify(defaultServiceCategories));
    localStorage.setItem(KEYS.PRODUCT_CATEGORIES, JSON.stringify(defaultProductCategories));
    localStorage.setItem(KEYS.INVENTORY, JSON.stringify(defaultInventory));
    localStorage.setItem(KEYS.STOCK_MOVEMENTS, JSON.stringify(defaultStockMovements));
    localStorage.setItem(KEYS.ORDERS, JSON.stringify(defaultOrders));
    localStorage.setItem(KEYS.EXPENSES, JSON.stringify(defaultExpenses));
    localStorage.setItem(KEYS.USERS, JSON.stringify(defaultUsers));
  }

  // USERS (Local-First Offline Support)
  getUsers(): StoredUser[] {
    try {
      const data = localStorage.getItem(KEYS.USERS);
      if (!data) {
        this.saveUsers(defaultUsers);
        return defaultUsers;
      }
      return JSON.parse(data);
    } catch {
      return defaultUsers;
    }
  }

  saveUsers(users: StoredUser[]): void {
    localStorage.setItem(KEYS.USERS, JSON.stringify(users));
  }

  validateUser(username: string, password: string): StoredUser | null {
    const users = this.getUsers();
    const cleanUsername = username.trim().toLowerCase();
    const found = users.find((u) => u.username.toLowerCase() === cleanUsername);
    if (found && found.password === password) {
      return found;
    }
    // Hardcoded fallback for default seeded credentials
    if (cleanUsername === 'admin' && password === 'washly123') {
      return defaultUsers[0];
    }
    if (cleanUsername === 'kasir' && password === 'kasir123') {
      return defaultUsers[1];
    }
    return null;
  }

  addUser(user: {
    username: string;
    name: string;
    password: string;
    role: 'owner' | 'cashier';
  }): StoredUser {
    const users = this.getUsers();
    const cleanUsername = user.username.trim().toLowerCase();
    if (users.some((u) => u.username.toLowerCase() === cleanUsername)) {
      throw new Error(`Username "${user.username}" sudah digunakan.`);
    }
    const newUser: StoredUser = {
      id: 'usr-' + Date.now(),
      username: user.username.trim(),
      name: user.name.trim(),
      password: user.password,
      role: user.role,
      createdAt: new Date().toISOString(),
    };
    users.push(newUser);
    this.saveUsers(users);
    return newUser;
  }

  deleteUser(id: string): boolean {
    const users = this.getUsers();
    const filtered = users.filter((u) => u.id !== id);
    if (filtered.length !== users.length) {
      this.saveUsers(filtered);
      return true;
    }
    return false;
  }

  changeUserPassword(userId: string, currentPass: string, newPass: string): boolean {
    const users = this.getUsers();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx === -1) {
      if (userId === 'user-admin' && currentPass === 'washly123') {
        const adminUser = { ...defaultUsers[0], password: newPass };
        users.push(adminUser);
        this.saveUsers(users);
        return true;
      }
      return false;
    }
    if (users[idx].password !== currentPass) {
      return false;
    }
    users[idx].password = newPass;
    this.saveUsers(users);
    return true;
  }

  // USER SESSION
  getUserSession(): UserSession | null {
    try {
      const data = localStorage.getItem(KEYS.SESSION) || sessionStorage.getItem(KEYS.SESSION);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  saveUserSession(session: UserSession, remember: boolean = true): void {
    const json = JSON.stringify(session);
    if (remember) {
      localStorage.setItem(KEYS.SESSION, json);
    } else {
      sessionStorage.setItem(KEYS.SESSION, json);
    }
  }

  clearUserSession(): void {
    localStorage.removeItem(KEYS.SESSION);
    sessionStorage.removeItem(KEYS.SESSION);
  }
}

export const storage = new StorageService();
