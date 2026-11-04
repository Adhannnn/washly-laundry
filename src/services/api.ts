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
  WhatsAppStatus,
  LaundryService,
  NotificationTemplate,
  DailyExpense,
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
  if (import.meta.env.DEV && envUrl) {
    return envUrl.trim().replace(/\/$/, '');
  }
  if (envUrl && !envUrl.includes('washlylaundry.my.id')) {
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
      const backendUrl = getBackendApiUrl();
      // If running locally without an explicit backend URL, fallback to local storage immediately
      if (!backendUrl && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
        return null;
      }

      const url = `${backendUrl}${endpoint}`;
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
        return null;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return null;
      }
      return await res.json();
    } catch {
      // Backend is offline or unreachable - log and return null for fallback
      console.warn(`[Washly API] Backend unreachable at ${endpoint}, falling back to local storage`);
      return null;
    }
  }

  // Health check to see if backend is running
  async checkHealth(): Promise<boolean> {
    const backendUrl = getBackendApiUrl();
    if (!backendUrl && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      return false;
    }
    try {
      const res = await fetch(`${backendUrl}/api/health`, { method: 'GET' });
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
        rackLocation: o.rack_location,
        waNotificationSent: !!o.wa_notification_sent,
        waNotificationSentAt: o.wa_notification_sent_at,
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

  // PUBLIC TRACKING (No login required)
  async trackOrder(invoiceNo: string): Promise<{ order: any; store: any } | null> {
    const cleanInvoice = encodeURIComponent(invoiceNo.trim());
    try {
      const data = await this.request<{ order: any; store: any }>(`/api/track/${cleanInvoice}`);
      if (data && data.order) {
        return data;
      }
    } catch {
      // Fallback to local storage
    }

    // Local fallback for offline/demo:
    const local = storage.getOrders().find(
      (o) => o.invoiceNo.toLowerCase() === invoiceNo.trim().toLowerCase()
    );
    if (local) {
      const store = storage.getStoreProfile();
      return {
        order: {
          id: local.id,
          invoice_no: local.invoiceNo,
          customer_name: local.customerName,
          customer_phone_masked: local.customerPhone
            ? (local.customerPhone.length > 7
                ? local.customerPhone.slice(0, 4) + '****' + local.customerPhone.slice(-4)
                : local.customerPhone)
            : '',
          service_name: local.serviceName,
          weight_kg: local.weightKg,
          production_status: local.status,
          status: local.status,
          payment_status: local.paymentStatus,
          payment_method: local.paymentMethod,
          total_amount: local.totalAmount,
          amount_paid: local.amountPaid,
          notes: local.notes || '',
          rack_location: local.rackLocation || '',
          created_at: local.createdAt,
          estimated_completion_at: local.estimatedCompletionAt,
          items: local.selectedServices?.map((s) => ({
            item_name: s.name,
            qty: s.quantity,
            unit: 'paket',
            price: s.price,
            subtotal: s.amount,
          })) || [],
        },
        store: {
          store_name: store.storeName,
          phone: store.phone,
          address: store.address,
          tagline: store.tagline,
        },
      };
    }

    return null;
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

  async updateInventoryItem(itemId: string, updates: Partial<InventoryItem>): Promise<void> {
    const data = await this.request(`/api/inventory/${itemId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    if (!data) {
      storage.updateInventoryItem(itemId, updates);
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

  // 100% CONFIGURABLE LAUNDRY SERVICES
  async getServices(): Promise<LaundryService[]> {
    const data = await this.request<any[]>('/api/services');
    if (data && Array.isArray(data)) {
      const localServices = storage.getServices();
      const localMap = new Map(localServices.map((s) => [s.id, s]));

      const mapped: LaundryService[] = data.map((s) => {
        const local = localMap.get(s.id);
        const estMin = parseInt(s.est_duration_minutes, 10) || (parseInt(s.est_duration_hours, 10) ? parseInt(s.est_duration_hours, 10) * 60 : 1440);
        const estHr = parseInt(s.est_duration_hours, 10) || Math.round(estMin / 60);
        return {
          id: s.id,
          code: s.code || local?.code || `SRV_${s.id}`,
          name: s.name,
          category: s.category || local?.category || 'kiloan',
          unit: s.unit || local?.unit || 'kg',
          base_price: parseFloat(s.base_price) || 0,
          est_duration_minutes: estMin,
          est_duration_hours: estHr,
          requires_ironing: Boolean(s.requires_ironing ?? local?.requires_ironing),
          pricing_model: s.pricing_model || local?.pricing_model || 'per_unit',
          description: s.description ?? local?.description ?? '',
          is_active: s.is_active !== false,
          sort_order: parseInt(s.sort_order, 10) || local?.sort_order || 0,
          badge: s.badge || local?.badge || undefined,
        };
      });
      // Keep local storage in sync as offline backup
      storage.saveServices(mapped);
      return mapped;
    }
    return storage.getServices();
  }

  async createService(payload: Partial<LaundryService>): Promise<LaundryService> {
    const autoCode =
      payload.code ||
      (payload.name
        ? payload.name
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9\s]/g, '')
            .split(/\s+/)
            .filter(Boolean)
            .join('_')
            .slice(0, 30)
        : `SRV_${Date.now().toString(36).toUpperCase()}`);

    const durationMinutes =
      payload.est_duration_minutes ||
      (payload.est_duration_hours ? payload.est_duration_hours * 60 : 1440);
    const durationHours = Math.round(durationMinutes / 60);

    const data = await this.request<any>('/api/services', {
      method: 'POST',
      body: JSON.stringify({
        code: autoCode,
        name: payload.name,
        category: payload.category || 'kiloan',
        unit: payload.unit || 'kg',
        base_price: payload.base_price || 0,
        est_duration_minutes: durationMinutes,
        est_duration_hours: durationHours,
        requires_ironing: Boolean(payload.requires_ironing),
        pricing_model: payload.pricing_model || 'per_unit',
        description: payload.description || '',
        sort_order: payload.sort_order || 0,
      }),
    });

    const newService: LaundryService = {
      id: data?.id || `srv_${Date.now()}`,
      code: data?.code || autoCode,
      name: payload.name || 'Layanan Baru',
      category: payload.category || 'kiloan',
      unit: payload.unit || 'kg',
      base_price: payload.base_price || 0,
      est_duration_minutes: durationMinutes,
      est_duration_hours: durationHours,
      requires_ironing: Boolean(payload.requires_ironing),
      pricing_model: payload.pricing_model || 'per_unit',
      description: payload.description || '',
      is_active: true,
      sort_order: payload.sort_order || 0,
    };

    storage.saveService(newService);
    return newService;
  }

  async updateService(id: string, payload: Partial<LaundryService>): Promise<void> {
    const updates = { ...payload };
    if (updates.est_duration_minutes && !updates.est_duration_hours) {
      updates.est_duration_hours = Math.round(updates.est_duration_minutes / 60);
    }

    // Update in local cache immediately for offline-first resilience
    const existing = storage.getServices();
    const target = existing.find((s) => s.id === id);
    storage.saveService({ ...(target || {}), ...updates, id } as LaundryService);

    await this.request(`/api/services/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async deleteService(id: string): Promise<void> {
    storage.deleteService(id);
    await this.request(`/api/services/${id}`, {
      method: 'DELETE',
    });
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
        todayExpense: Number(data.todayExpense ?? data.today_expense ?? 0),
        monthExpense: Number(data.monthExpense ?? data.month_expense ?? 0),
        todayNetProfit: Number(data.todayNetProfit ?? data.today_net_profit ?? (Number(data.todayRevenue ?? data.today_revenue ?? 0) - Number(data.todayExpense ?? data.today_expense ?? 0))),
        monthNetProfit: Number(data.monthNetProfit ?? data.month_net_profit ?? (Number(data.monthRevenue ?? data.month_revenue ?? 0) - Number(data.monthExpense ?? data.month_expense ?? 0))),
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

  // EXPENSES (Catat Pengeluaran Harian)
  async getExpenses(): Promise<DailyExpense[]> {
    const data = await this.request<any[]>('/api/expenses');
    if (data && Array.isArray(data)) {
      return data.map((e) => ({
        id: e.id,
        date: e.date || e.created_at?.slice(0, 10),
        category: e.category,
        categoryName: e.category_name,
        amount: parseFloat(e.amount) || 0,
        notes: e.notes || '',
        recordedBy: e.recorded_by || e.cashier_name || '',
        createdAt: e.created_at || new Date().toISOString(),
        updatedAt: e.updated_at,
      }));
    }
    return storage.getExpenses();
  }

  async addExpense(expense: Omit<DailyExpense, 'id' | 'createdAt'>): Promise<DailyExpense> {
    const data = await this.request<any>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(expense),
    });
    if (data) {
      const formatted: DailyExpense = {
        ...expense,
        id: data.id,
        createdAt: data.created_at || new Date().toISOString(),
      };
      storage.addExpense(formatted);
      return formatted;
    }
    return storage.addExpense(expense);
  }

  async updateExpense(id: string, updates: Partial<DailyExpense>): Promise<void> {
    const data = await this.request(`/api/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    if (!data) {
      storage.updateExpense(id, updates);
    }
  }

  async deleteExpense(id: string): Promise<void> {
    const data = await this.request(`/api/expenses/${id}`, {
      method: 'DELETE',
    });
    if (!data) {
      storage.deleteExpense(id);
    }
  }

  // AUTHENTICATION & USERS
  async login(username: string, password: string): Promise<{ token: string; user: UserSession }> {
    const cleanUsername = username.trim().toLowerCase();
    const backendUrl = getBackendApiUrl();
    const isLocalhost = typeof window !== 'undefined' && window.location.hostname === 'localhost';

    // 1. If backend URL is explicitly configured (or remote production environment), attempt backend login
    if (backendUrl || !isLocalhost) {
      try {
        const url = `${backendUrl}/api/auth/login`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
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
      } catch (err: any) {
        // If server explicitly returned validation or invalid credential error, throw it directly
        if (
          err.message &&
          (err.message.includes('password salah') ||
            err.message.includes('Terlalu banyak') ||
            err.message.includes('wajib diisi'))
        ) {
          throw err;
        }
        console.warn(
          '[Washly Auth] Backend authentication unavailable, checking local storage',
          err
        );
      }
    }

    // 2. Local-first offline authentication fallback
    const localUser = storage.validateUser(cleanUsername, password);
    if (localUser) {
      const session: UserSession = {
        id: localUser.id,
        username: localUser.username,
        name: localUser.name,
        role: localUser.role,
        token: `local-token-${Date.now()}`,
      };
      return { token: session.token, user: session };
    }

    throw new Error('Username atau password salah. Periksa kembali data login Anda.');
  }

  async getMe(): Promise<UserSession | null> {
    const data = await this.request<any>('/api/auth/me');
    if (!data) return storage.getUserSession();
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
    const currentSession = storage.getUserSession();
    const data = await this.request<any>('/api/auth/change-password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (data) return;

    if (!currentSession) throw new Error('Sesi login tidak ditemukan.');
    const ok = storage.changeUserPassword(currentSession.id, currentPassword, newPassword);
    if (!ok) {
      throw new Error('Password saat ini salah.');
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
    return storage.getUsers().map((u) => ({
      id: u.id,
      username: u.username,
      name: u.name,
      role: u.role,
      token: '',
    }));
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
    if (data) {
      return {
        id: data.id,
        username: data.username,
        name: data.name,
        role: data.role,
        token: '',
      };
    }
    const newUser = storage.addUser(payload);
    return {
      id: newUser.id,
      username: newUser.username,
      name: newUser.name,
      role: newUser.role,
      token: '',
    };
  }

  async deleteUser(id: string): Promise<void> {
    const data = await this.request<any>(`/api/auth/users/${id}`, {
      method: 'DELETE',
    });
    if (data) return;
    storage.deleteUser(id);
  }

  // ==========================================
  // WHATSAPP AUTOMATION (WAHA - Baileys)
  // ==========================================

  async getWhatsAppStatus(): Promise<WhatsAppStatus> {
    const data = await this.request<WhatsAppStatus>('/api/whatsapp/status');
    if (data) return data;
    return {
      connected: false,
      status: 'OFFLINE',
      error: 'Backend API tidak dapat dihubungi atau WAHA offline',
    };
  }

  async getWhatsAppQR(): Promise<{ qr: string }> {
    const data = await this.request<{ qr: string }>('/api/whatsapp/qr');
    if (data) return data;
    throw new Error('Gagal mengambil QR Code dari WhatsApp Gateway');
  }

  async restartWhatsAppSession(): Promise<{ message: string }> {
    const data = await this.request<{ message: string }>('/api/whatsapp/restart', {
      method: 'POST',
    });
    if (data) return data;
    throw new Error('Gagal me-restart sesi WhatsApp');
  }

  async deleteWhatsAppSession(): Promise<{ message: string }> {
    const data = await this.request<{ message: string }>('/api/whatsapp/session', {
      method: 'DELETE',
    });
    if (data) return data;
    throw new Error('Gagal menghapus sesi WhatsApp');
  }

  async sendTestWhatsApp(phone: string, message?: string): Promise<{ message: string }> {
    const data = await this.request<{ message: string }>('/api/whatsapp/test', {
      method: 'POST',
      body: JSON.stringify({ phone, message }),
    });
    if (data) return data;
    throw new Error('Gagal mengirim pesan uji coba WhatsApp');
  }

  async resendOrderWhatsApp(orderId: string): Promise<{ success: boolean; message: string }> {
    const data = await this.request<{ message: string; order_id: string }>(`/api/orders/${orderId}/resend-wa`, {
      method: 'POST',
    });
    if (data) {
      return { success: true, message: data.message || 'Notifikasi WhatsApp berhasil dikirim ulang' };
    }
    return { success: false, message: 'Gagal mengirim ulang WhatsApp ke backend' };
  }

  async getNotificationTemplates(): Promise<NotificationTemplate[]> {
    const data = await this.request<NotificationTemplate[]>('/api/whatsapp/templates');
    if (data && Array.isArray(data) && data.length > 0) {
      storage.saveNotificationTemplates(data);
      return data;
    }
    return storage.getNotificationTemplates();
  }

  async updateNotificationTemplates(templates: NotificationTemplate[]): Promise<void> {
    storage.saveNotificationTemplates(templates);
    await this.request('/api/whatsapp/templates', {
      method: 'PUT',
      body: JSON.stringify(templates),
    });
  }
}

export const api = new ApiService();
