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
} from '../types';
import {
  defaultStoreProfile,
  defaultPricingConfig,
  defaultInventory,
  defaultStockMovements,
  defaultOrders,
} from './sampleData';

const KEYS = {
  STORE_PROFILE: 'washly_store_profile',
  PRICING_CONFIG: 'washly_pricing_config',
  INVENTORY: 'washly_inventory',
  STOCK_MOVEMENTS: 'washly_stock_movements',
  ORDERS: 'washly_orders',
  SESSION: 'washly_user_session',
};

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
      return data ? JSON.parse(data) : defaultPricingConfig;
    } catch {
      return defaultPricingConfig;
    }
  }

  savePricingConfig(config: PricingConfig): void {
    localStorage.setItem(KEYS.PRICING_CONFIG, JSON.stringify(config));
  }

  // INVENTORY
  getInventory(): InventoryItem[] {
    try {
      const data = localStorage.getItem(KEYS.INVENTORY);
      if (!data) {
        this.saveInventory(defaultInventory);
        return defaultInventory;
      }
      return JSON.parse(data);
    } catch {
      return defaultInventory;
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

    const updated = {
      ...items[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    items[idx] = updated;
    this.saveInventory(items);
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
      const cleaned = parsed.filter(m => !m.id.startsWith('mov-1') && !m.id.startsWith('mov-2'));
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
      id: 'mov-' + Date.now(),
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
      if (cleaned.length !== parsed.length) {
        this.saveOrders(cleaned);
      }
      return cleaned;
    } catch {
      return defaultOrders;
    }
  }

  saveOrders(orders: LaundryOrder[]): void {
    localStorage.setItem(KEYS.ORDERS, JSON.stringify(orders));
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

    // Auto deduct shop soap if customer used shop soap
    if (newOrder.soapOption === 'shop_soap' && newOrder.weightKg > 0) {
      const inventory = this.getInventory();
      const detergent = inventory.find(
        i => i.category === 'soap' && (i.autoDeductOnWashKg || 0) > 0
      );
      if (detergent && detergent.autoDeductOnWashKg) {
        const amountUsed = parseFloat((newOrder.weightKg * detergent.autoDeductOnWashKg).toFixed(2));
        if (amountUsed > 0) {
          this.adjustStock(
            detergent.id,
            -amountUsed,
            'out_wash',
            `Pemakaian cuci ${newOrder.weightKg} kg (Nota ${newOrder.invoiceNo})`,
            newOrder.id
          );
        }
      }
    }

    return newOrder;
  }

  updateOrderStatus(orderId: string, status: OrderStatus): LaundryOrder | null {
    const orders = this.getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return null;

    const updated: LaundryOrder = {
      ...orders[idx],
      status,
      completedAt: status === 'completed' ? new Date().toISOString() : orders[idx].completedAt,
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
    const filtered = orders.filter(o => o.id !== orderId);
    if (filtered.length !== orders.length) {
      this.saveOrders(filtered);
      return true;
    }
    return false;
  }

  // DASHBOARD SUMMARY
  getDashboardSummary(): DashboardSummary {
    const orders = this.getOrders();
    const inventory = this.getInventory();

    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = new Date().toISOString().slice(0, 7);

    let todayRevenue = 0;
    let monthRevenue = 0;
    let todayKg = 0;
    let monthKg = 0;
    let cashRevenue = 0;
    let qrisRevenue = 0;
    let unpaidOrdersCount = 0;
    let unpaidTotalAmount = 0;
    let readyOrdersCount = 0;
    let activeOrdersCount = 0;

    orders.forEach(order => {
      if (order.status === 'canceled') return;

      const orderDate = order.createdAt.slice(0, 10);
      const orderMonth = order.createdAt.slice(0, 7);

      // Revenue calculation (only if paid)
      if (order.paymentStatus === 'paid') {
        if (orderDate === todayStr) {
          todayRevenue += order.totalAmount;
          todayKg += order.weightKg;
        }
        if (orderMonth === monthStr) {
          monthRevenue += order.totalAmount;
          monthKg += order.weightKg;
        }

        if (order.paymentMethod === 'cash') {
          cashRevenue += order.totalAmount;
        } else if (order.paymentMethod === 'qris') {
          qrisRevenue += order.totalAmount;
        }
      } else {
        unpaidOrdersCount++;
        unpaidTotalAmount += order.totalAmount;
      }

      // Active vs Ready
      if (['received', 'washing', 'drying', 'ironing'].includes(order.status)) {
        activeOrdersCount++;
      } else if (order.status === 'ready') {
        readyOrdersCount++;
      }
    });

    const lowStockItemsCount = inventory.filter(
      item => item.stockQuantity <= item.minStockAlert
    ).length;

    return {
      todayRevenue,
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
    };
  }

  // BACKUP & RESTORE
  exportAllDataAsJson(): string {
    const backup = {
      exportDate: new Date().toISOString(),
      storeProfile: this.getStoreProfile(),
      pricingConfig: this.getPricingConfig(),
      inventory: this.getInventory(),
      stockMovements: this.getStockMovements(),
      orders: this.getOrders(),
      version: '1.0',
    };
    return JSON.stringify(backup, null, 2);
  }

  importDataFromJson(jsonStr: string): boolean {
    try {
      const data = JSON.parse(jsonStr);
      if (data.storeProfile) this.saveStoreProfile(data.storeProfile);
      if (data.pricingConfig) this.savePricingConfig(data.pricingConfig);
      if (data.inventory) this.saveInventory(data.inventory);
      if (data.stockMovements) this.saveStockMovements(data.stockMovements);
      if (data.orders) this.saveOrders(data.orders);
      return true;
    } catch (e) {
      console.error('Failed to import data', e);
      return false;
    }
  }

  resetToDemoData(): void {
    localStorage.setItem(KEYS.STORE_PROFILE, JSON.stringify(defaultStoreProfile));
    localStorage.setItem(KEYS.PRICING_CONFIG, JSON.stringify(defaultPricingConfig));
    localStorage.setItem(KEYS.INVENTORY, JSON.stringify(defaultInventory));
    localStorage.setItem(KEYS.STOCK_MOVEMENTS, JSON.stringify(defaultStockMovements));
    localStorage.setItem(KEYS.ORDERS, JSON.stringify(defaultOrders));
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
