// Frontend API Client connecting React to the Express + PostgreSQL Backend
// With seamless fallback to Local-First Storage if backend is unreachable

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
  UserSession,
} from '../types';
import { storage } from './storage';

const API_URL_KEY = 'washly_backend_api_url';

export const getBackendApiUrl = (): string => {
  // 1. Manual user override in Settings takes top priority
  const customUrl = localStorage.getItem(API_URL_KEY);
  if (customUrl) return customUrl;

  // 2. Explicit environment variable
  const envUrl = import.meta.env.VITE_API_URL;
  if (envUrl && envUrl.includes('dev-api')) {
    return envUrl;
  }

  // 3. Dynamic Hostname Detection
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    // Development domain (dev.washlylaundry.my.id) or Vercel develop branch preview
    if (host.startsWith('dev.') || host.includes('-git-develop-')) {
      return 'https://dev-api.washlylaundry.my.id';
    }
    // Localhost development: default to local dev backend (Port 5001)
    if (host === 'localhost' || host === '127.0.0.1') {
      return envUrl || 'http://localhost:5001';
    }
  }

  // 4. Production same-origin relative path: Vercel rewrites proxy /api to https://api.washlylaundry.my.id
  return '';
};

export const setBackendApiUrl = (url: string): void => {
  localStorage.setItem(API_URL_KEY, url.trim().replace(/\/$/, ''));
};

class ApiService {
  private baseUrl = getBackendApiUrl();

  private async request<T>(endpoint: string, options?: RequestInit): Promise<T | null> {
    try {
      const url = `${getBackendApiUrl()}${endpoint}`;
      const session = storage.getUserSession();
      const authHeader: Record<string, string> = session?.token
        ? { Authorization: `Bearer ${session.token}` }
        : {};

      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...authHeader,
          ...(options?.headers || {}),
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      return await res.json();
    } catch (e) {
      // Backend is offline or unreachable - log and return null for fallback
      console.warn(`[Washly API] Backend unreachable at ${endpoint}, falling back to local storage`, e);
      return null;
    }
  }

  // Health check to see if backend is running
  async checkHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${getBackendApiUrl()}/api/health`, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  }

  // ORDERS
  async getOrders(): Promise<LaundryOrder[]> {
    const data = await this.request<any[]>('/api/orders');
    if (data) {
      // Map PostgreSQL snake_case to frontend camelCase
      return data.map((o) => ({
        id: o.id,
        invoiceNo: o.invoice_no,
        customerName: o.customer_name,
        customerPhone: o.customer_phone,
        customerAddress: o.customer_address,
        serviceType: o.service_type,
        serviceName: o.service_name,
        weightKg: parseFloat(o.weight_kg),
        unitPrice: parseFloat(o.unit_price),
        baseAmount: parseFloat(o.base_amount),
        isExpress: o.is_express,
        expressFee: parseFloat(o.express_fee),
        dropOffType: o.drop_off_type,
        dropOffFee: parseFloat(o.drop_off_fee),
        soapOption: o.soap_option,
        soapFee: parseFloat(o.soap_fee),
        perfumeOption: o.perfume_option,
        perfumeFee: parseFloat(o.perfume_fee),
        ironOption: o.iron_option,
        retailItems: o.retail_items || [],
        retailTotal: parseFloat(o.retail_total),
        subtotal: parseFloat(o.subtotal),
        discount: parseFloat(o.discount),
        totalAmount: parseFloat(o.total_amount),
        paymentMethod: o.payment_method,
        paymentStatus: o.payment_status,
        amountPaid: parseFloat(o.amount_paid),
        change: parseFloat(o.change),
        status: o.status,
        notes: o.notes,
        createdAt: o.created_at,
        estimatedCompletionAt: o.estimated_completion_at,
        completedAt: o.completed_at,
      }));
    }
    return storage.getOrders();
  }

  async createOrder(order: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>): Promise<LaundryOrder> {
    const data = await this.request<any>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(order),
    });
    if (data) {
      // Sync local storage as backup cache
      const formatted: LaundryOrder = {
        ...order,
        id: data.id,
        invoiceNo: data.invoice_no,
        createdAt: data.created_at,
      };
      return formatted;
    }
    return storage.createOrder(order);
  }

  async updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    const data = await this.request(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!data) {
      storage.updateOrderStatus(orderId, status);
    }
  }

  async updateOrderPayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    amountPaid: number,
    paymentMethod: PaymentMethod
  ): Promise<void> {
    const data = await this.request(`/api/orders/${orderId}/payment`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus, amountPaid, paymentMethod }),
    });
    if (!data) {
      storage.updateOrderPayment(orderId, paymentStatus, amountPaid, paymentMethod);
    }
  }

  async deleteOrder(orderId: string): Promise<void> {
    const data = await this.request(`/api/orders/${orderId}`, {
      method: 'DELETE',
    });
    if (!data) {
      storage.deleteOrder(orderId);
    }
  }

  // INVENTORY
  async getInventory(): Promise<InventoryItem[]> {
    const data = await this.request<any[]>('/api/inventory');
    if (data) {
      return data.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        sku: i.sku,
        costPrice: parseFloat(i.cost_price),
        sellingPrice: parseFloat(i.selling_price),
        stockQuantity: parseFloat(i.stock_quantity),
        unit: i.unit,
        minStockAlert: parseFloat(i.min_stock_alert),
        autoDeductOnWashKg: parseFloat(i.auto_deduct_on_wash_kg) || 0,
        notes: i.notes,
        updatedAt: i.updated_at,
      }));
    }
    return storage.getInventory();
  }

  async addInventoryItem(item: Omit<InventoryItem, 'id' | 'updatedAt'>): Promise<void> {
    const data = await this.request('/api/inventory', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    if (!data) {
      storage.addInventoryItem(item);
    }
  }

  async adjustStock(
    itemId: string,
    delta: number,
    type: 'in' | 'out_sale' | 'out_wash' | 'adjustment',
    notes: string
  ): Promise<void> {
    const data = await this.request(`/api/inventory/${itemId}/adjust`, {
      method: 'POST',
      body: JSON.stringify({ delta, type, notes }),
    });
    if (!data) {
      storage.adjustStock(itemId, delta, type, notes);
    }
  }

  async deleteInventoryItem(itemId: string): Promise<void> {
    const data = await this.request(`/api/inventory/${itemId}`, {
      method: 'DELETE',
    });
    if (!data) {
      storage.deleteInventoryItem(itemId);
    }
  }

  async getStockMovements(): Promise<StockMovement[]> {
    const data = await this.request<any[]>('/api/inventory/movements');
    if (data) {
      return data.map((m) => ({
        id: m.id,
        itemId: m.item_id,
        itemName: m.item_name,
        type: m.type,
        quantity: parseFloat(m.quantity),
        remainingStock: parseFloat(m.remaining_stock),
        costOrPrice: parseFloat(m.cost_or_price),
        notes: m.notes,
        createdAt: m.created_at,
        orderId: m.order_id,
      }));
    }
    return storage.getStockMovements();
  }

  // PRICING CONFIG
  async getPricingConfig(): Promise<PricingConfig> {
    const data = await this.request<any>('/api/pricing');
    if (data) {
      return {
        wash_iron_per_kg: parseFloat(data.wash_iron_per_kg),
        wash_dry_per_kg: parseFloat(data.wash_dry_per_kg),
        wash_wet_per_kg: parseFloat(data.wash_wet_per_kg),
        iron_only_per_kg: parseFloat(data.iron_only_per_kg),
        bedcover_small: parseFloat(data.bedcover_small),
        bedcover_large: parseFloat(data.bedcover_large),
        blanket: parseFloat(data.blanket),
        express_surcharge_per_kg: parseFloat(data.express_surcharge_per_kg),
        shop_soap_fee_per_kg: parseFloat(data.shop_soap_fee_per_kg),
        perfume_extra_fee_per_kg: parseFloat(data.perfume_extra_fee_per_kg),
        pickup_delivery_fee: parseFloat(data.pickup_delivery_fee),
        min_weight_kg: parseFloat(data.min_weight_kg),
      };
    }
    return storage.getPricingConfig();
  }

  async savePricingConfig(config: PricingConfig): Promise<void> {
    const data = await this.request('/api/pricing', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
    if (!data) {
      storage.savePricingConfig(config);
    }
  }

  // STORE PROFILE
  async getStoreProfile(): Promise<StoreProfile> {
    const data = await this.request<any>('/api/store');
    if (data) {
      return {
        storeName: data.store_name,
        tagline: data.tagline,
        address: data.address,
        phone: data.phone,
        ownerName: data.owner_name,
        qrisImageUrl: data.qris_image_url,
        bankAccountInfo: data.bank_account_info,
        receiptFooterMessage: data.receipt_footer_message,
      };
    }
    return storage.getStoreProfile();
  }

  async saveStoreProfile(profile: StoreProfile): Promise<void> {
    const data = await this.request('/api/store', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
    if (!data) {
      storage.saveStoreProfile(profile);
    }
  }

  // DASHBOARD SUMMARY
  async getDashboardSummary(): Promise<DashboardSummary> {
    const data = await this.request<any>('/api/store/summary');
    if (data) {
      return {
        todayRevenue: Number(data.todayRevenue ?? data.today_revenue ?? 0),
        monthRevenue: Number(data.monthRevenue ?? data.monthly_revenue ?? data.month_revenue ?? 0),
        todayKg: Number(data.todayKg ?? data.today_kg ?? 0),
        monthKg: Number(data.monthKg ?? data.month_kg ?? data.total_kg_washed ?? 0),
        activeOrdersCount: Number(data.activeOrdersCount ?? data.active_orders_count ?? 0),
        readyOrdersCount: Number(data.readyOrdersCount ?? data.ready_orders_count ?? 0),
        unpaidOrdersCount: Number(data.unpaidOrdersCount ?? data.unpaid_orders_count ?? 0),
        unpaidTotalAmount: Number(data.unpaidTotalAmount ?? data.unpaid_total_amount ?? 0),
        lowStockItemsCount: Number(data.lowStockItemsCount ?? data.low_stock_items_count ?? 0),
        cashRevenue: Number(data.cashRevenue ?? data.cash_revenue ?? 0),
        qrisRevenue: Number(data.qrisRevenue ?? data.qris_revenue ?? 0),
      };
    }
    return storage.getDashboardSummary();
  }

  // AUTHENTICATION & USERS
  async login(username: string, password: string): Promise<{ token: string; user: UserSession }> {
    const url = `${getBackendApiUrl()}/api/auth/login`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Login gagal, periksa username dan password.');
    }

    const session: UserSession = {
      ...data.user,
      token: data.token,
    };
    return { token: data.token, user: session };
  }

  async getMe(): Promise<UserSession | null> {
    const data = await this.request<any>('/api/auth/me');
    if (!data) return null;
    const session = storage.getUserSession();
    return {
      id: data.id,
      username: data.username,
      name: data.name,
      role: data.role,
      token: session?.token || '',
    };
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const data = await this.request<any>('/api/auth/change-password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!data) {
      throw new Error('Gagal mengganti password atau server backend tidak terjangkau.');
    }
  }

  async getUsers(): Promise<UserSession[]> {
    const data = await this.request<any[]>('/api/auth/users');
    if (data) {
      return data.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        role: u.role,
        token: '',
      }));
    }
    return [];
  }

  async createUser(payload: {
    username: string;
    name: string;
    password: string;
    role: 'owner' | 'cashier';
  }): Promise<UserSession> {
    const data = await this.request<any>('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!data) {
      throw new Error('Gagal membuat user baru atau username sudah ada.');
    }
    return {
      id: data.id,
      username: data.username,
      name: data.name,
      role: data.role,
      token: '',
    };
  }

  async deleteUser(id: string): Promise<void> {
    const data = await this.request<any>(`/api/auth/users/${id}`, {
      method: 'DELETE',
    });
    if (!data) {
      throw new Error('Gagal menghapus akun pengguna.');
    }
  }
}

export const api = new ApiService();
