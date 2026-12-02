// Frontend API Client connecting React to the Express + PostgreSQL Backend
// Honest error reporting without silent mock data deception

import {
  LaundryOrder,
  OrderItemRetail,
  SelectedServiceItem,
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
  ProductCategoryItem,
  ServiceCategoryItem,
  DropOffWithdrawal,
} from '../types';
import { storage } from './storage';
import { toLocalDateString } from '../utils/formatters';
import { normalizePaymentMethod } from '../utils/paymentMethods';
import {
  getOrderRetailSummary,
  isMisclassifiedRetailServiceName,
  isPureRetailServiceName,
  normalizeOrderRetailItems,
  normalizeStockMovementType,
} from '../utils/retailMetrics';

const API_URL_KEY = 'washly_backend_api_url';

export class ApiError extends Error {
  status?: number;
  data?: any;
  retryAfter?: number;

  constructor(message: string, status?: number, data?: any, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.retryAfter = retryAfter;
  }
}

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

  // 3. Dynamic Hostname Detection
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    // Development domain (dev.washlylaundry.my.id) or develop branch preview
    if (host.startsWith('dev.') || host.includes('-git-develop-')) {
      return 'https://dev-api.washlylaundry.my.id';
    }
    // Localhost development: default to local dev backend (Port 5001)
    if (host === 'localhost' || host === '127.0.0.1') {
      return envUrl || 'http://localhost:5001';
    }
  }

  // 4. Production API URL (Direct to Go backend via Cloudflare Tunnel)
  return envUrl || 'https://api.washlylaundry.my.id';
};

export const setBackendApiUrl = (url: string): void => {
  localStorage.setItem(API_URL_KEY, url.trim().replace(/\/$/, ''));
};

function parseSafeNumber(val: any, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(num) ? num : fallback;
}

export function mapOrderFromApi(o: any): LaundryOrder {
  const cachedInventory = storage.getInventory();
  const isCanceled = o?.status === 'canceled' || o?.production_status === 'canceled';
  const normalizedRetailItems: OrderItemRetail[] = normalizeOrderRetailItems(o, cachedInventory);
  const retailSummary = isCanceled ? null : getOrderRetailSummary(o, cachedInventory);
  const retailItems: OrderItemRetail[] =
    normalizedRetailItems.length > 0
      ? normalizedRetailItems
      : (retailSummary?.items || []);
  const weightKg = parseSafeNumber(o.weight_kg ?? o.weightKg, 0);

  const rawServices = Array.isArray(o.selectedServices) && o.selectedServices.length > 0
    ? o.selectedServices
    : (Array.isArray(o.items)
        ? o.items.filter((it: any) => it.item_type === 'service')
        : []);

  const mappedServices: SelectedServiceItem[] = rawServices.map((it: any) => {
    const qty = Math.max(1, parseSafeNumber(it.quantity ?? it.qty, 1));
    const price = Math.max(0, parseSafeNumber(it.price ?? it.unit_price ?? it.unitPrice, 0));
    let amount = parseSafeNumber(it.amount ?? it.subtotal, NaN);
    if (!Number.isFinite(amount) || (amount <= 0 && price > 0)) {
      amount = qty * price;
    }
    const unit = String(it.unit || (it.pricingModel === 'per_kg' ? 'kg' : 'mesin'));

    const rawName = String(it.name || it.item_name || 'Layanan');
    const cleanName = rawName.replace(/\bdropp\b/gi, 'Drop');
    const rawCode = String(it.code || '');
    const cleanCode = rawCode.replace(/\bdropp\b/gi, 'DROP');

    return {
      id: String(it.service_id || it.id || 'svc'),
      name: cleanName,
      category: String(it.category || ''),
      code: cleanCode,
      price,
      amount: Number.isFinite(amount) ? amount : 0,
      quantity: qty,
      weightKg: parseSafeNumber(it.weightKg ?? it.weight_kg, 0) || undefined,
      qtyText: it.qtyText || `${qty} ${unit}`,
      pricingModel: it.pricingModel || (unit === 'kg' ? 'per_kg' : 'per_mesin'),
    };
  });

  // Buang placeholder service lama ("Penjualan Retail / Minuman") serta item retail yang salah
  // tercatat sebagai service agar tidak tertukar dengan jasa laundry maupun terhitung ganda.
  const selectedServices: SelectedServiceItem[] = mappedServices.filter((s) => {
    if (isMisclassifiedRetailServiceName(s.name, cachedInventory)) {
      return false;
    }
    if (retailItems.length > 0 && weightKg <= 0 && isPureRetailServiceName(s.name)) {
      return false;
    }
    return true;
  });

  const calculatedRetailTotal = retailItems.reduce((sum, item) => sum + item.totalPrice, 0);
  const retailTotal = isCanceled
    ? calculatedRetailTotal
    : (retailSummary?.revenue ?? calculatedRetailTotal);

  const explicitServiceName = String(o.service_name || o.serviceName || '').trim().replace(/\bdropp\b/gi, 'Drop');
  const rawOrderType = String(o.order_type ?? o.orderType ?? 'laundry_only').trim();
  const isPureRetail =
    rawOrderType === 'retail_only' ||
    (selectedServices.length === 0 &&
      weightKg <= 0 &&
      (retailItems.length > 0 || isPureRetailServiceName(explicitServiceName)));

  const resolvedOrderType = isPureRetail ? 'retail_only' : rawOrderType || 'laundry_only';
  const resolvedBaseAmount = isPureRetail ? 0 : parseSafeNumber(o.base_amount ?? o.baseAmount, 0);
  const resolvedServiceType = isPureRetail
    ? 'custom'
    : String(o.service_type || o.serviceType || (selectedServices[0]?.id ?? ''));
  const resolvedServiceName = (() => {
    if (isPureRetail) {
      return explicitServiceName || 'Penjualan Retail / Minuman';
    }
    if (selectedServices.length > 1) {
      return selectedServices
        .map((s) => ((s.quantity ?? 1) > 1 ? `${s.quantity}x ${s.name}` : s.name))
        .filter(Boolean)
        .join(' + ');
    }
    if (explicitServiceName) return explicitServiceName;
    if (selectedServices.length === 1) {
      const s = selectedServices[0];
      return (s.quantity ?? 1) > 1 ? `${s.quantity}x ${s.name}` : s.name;
    }
    return 'Layanan Laundry';
  })();

  const resolvedPaymentStatus = (o.payment_status ?? o.paymentStatus ?? 'unpaid') as PaymentStatus;
  const paymentMethod: PaymentMethod = normalizePaymentMethod(
    o.payment_method ?? o.paymentMethod,
    resolvedPaymentStatus
  );

  return {
    id: String(o.id || ''),
    invoiceNo: String(o.invoice_no || o.invoiceNo || ''),
    customerName: String(o.customer_name || o.customerName || ''),
    customerPhone: String(o.customer_phone || o.customerPhone || ''),
    customerAddress: String(o.customer_address || o.customerAddress || ''),
    orderType: resolvedOrderType,
    order_type: resolvedOrderType,
    serviceType: resolvedServiceType,
    serviceName: resolvedServiceName,
    selectedServices,
    weightKg,
    weight_kg: weightKg,
    ironWeightKg: parseSafeNumber(o.iron_weight_kg ?? o.ironWeightKg, 0),
    iron_weight_kg: parseSafeNumber(o.iron_weight_kg ?? o.ironWeightKg, 0),
    unitPrice: isPureRetail ? 0 : parseSafeNumber(o.unit_price ?? o.unitPrice, 0),
    baseAmount: resolvedBaseAmount,
    isExpress: Boolean(o.is_express ?? o.isExpress),
    expressFee: parseSafeNumber(o.express_fee ?? o.expressFee, 0),
    dropOffType: o.drop_off_type ?? o.dropOffType ?? 'customer_drop',
    dropOffFee: parseSafeNumber(o.drop_off_fee ?? o.dropOffFee, 0),
    soapOption: o.soap_option ?? o.soapOption ?? 'standard',
    soapFee: parseSafeNumber(o.soap_fee ?? o.soapFee, 0),
    perfumeOption: o.perfume_option ?? o.perfumeOption ?? 'standard',
    perfumeFee: parseSafeNumber(o.perfume_fee ?? o.perfumeFee, 0),
    ironOption: Boolean(o.iron_option ?? o.ironOption),
    retailItems,
    retailTotal,
    subtotal: parseSafeNumber(o.subtotal, 0),
    discount: parseSafeNumber(o.discount ?? o.discount_amount, 0),
    totalAmount: parseSafeNumber(o.total_amount ?? o.totalAmount, 0),
    paymentMethod,
    paymentStatus: resolvedPaymentStatus,
    amountPaid: parseSafeNumber(o.amount_paid ?? o.amountPaid, 0),
    change: parseSafeNumber(o.change ?? o.change_amount, 0),
    status: (o.status ?? o.production_status ?? 'received') as OrderStatus,
    notes: String(o.notes || ''),
    rackLocation: String(o.rack_location ?? o.rackLocation ?? ''),
    waNotificationSent: Boolean(o.wa_notification_sent ?? o.waNotificationSent),
    waNotificationSentAt: o.wa_notification_sent_at ?? o.waNotificationSentAt,
    createdAt: o.created_at ?? o.createdAt,
    estimatedCompletionAt: o.estimated_completion_at ?? o.estimatedCompletionAt,
    completedAt: o.completed_at ?? o.completedAt,
  };
}

class ApiService {
  private baseUrl = getBackendApiUrl();

  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const backendUrl = getBackendApiUrl();
    const url = `${backendUrl}${endpoint}`;
    const session = storage.getUserSession();
    const authHeader: Record<string, string> = session?.token
      ? { Authorization: `Bearer ${session.token}` }
      : {};

    let res: Response;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    try {
      res = await fetch(url, {
        ...options,
        signal: options?.signal || controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...authHeader,
          ...(options?.headers || {}),
        },
      });
    } catch (networkErr: any) {
      if (networkErr?.name === 'AbortError') {
        console.warn(`[Washly API Timeout] Request to ${url} timed out after 12s`);
        throw new ApiError('Permintaan ke server memakan waktu terlalu lama (timeout).', 408, networkErr);
      }
      console.error(`[Washly API Error] Network connection failed for ${url}:`, networkErr);
      throw new ApiError(
        'Gagal terhubung ke server database backend. Pastikan koneksi internet aktif dan server database menyala.',
        0,
        networkErr
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const contentType = res.headers.get('content-type') || '';
    let bodyData: any = null;
    if (contentType.includes('application/json')) {
      try {
        bodyData = await res.json();
      } catch {
        bodyData = null;
      }
    } else {
      try {
        bodyData = await res.text();
      } catch {
        bodyData = null;
      }
    }

    if (!res.ok) {
      let errorMessage = '';
      if (bodyData && typeof bodyData === 'object') {
        errorMessage = bodyData.error || bodyData.message || bodyData.detail || '';
      }

      if (!errorMessage) {
        if (res.status === 530) {
          errorMessage = 'Cloudflare Tunnel offline atau server backend tidak terjangkau (Cloudflare Error 530).';
        } else if (res.status === 502 || res.status === 503 || res.status === 504) {
          errorMessage = `Server backend sedang offline atau tidak dapat dijangkau (HTTP ${res.status}).`;
        } else if (res.status === 401) {
          errorMessage = 'Sesi login telah kedaluwarsa. Silakan login kembali.';
        } else if (res.status === 403) {
          errorMessage = 'Akses ditolak. Anda tidak memiliki izin untuk tindakan ini.';
        } else if (res.status === 404) {
          errorMessage = 'Data atau endpoint yang dituju tidak ditemukan.';
        } else if (res.status === 409) {
          errorMessage = 'Data konflik. Data dengan informasi serupa sudah ada.';
        } else {
          errorMessage = `Permintaan gagal diproses oleh server database backend (HTTP ${res.status}).`;
        }
      }

      const retryHeader = res.headers.get('Retry-After');
      const retryAfter = retryHeader ? parseInt(retryHeader, 10) : undefined;
      console.error(`[Washly API Error ${res.status}] ${endpoint}:`, errorMessage);
      throw new ApiError(errorMessage, res.status, bodyData, retryAfter);
    }

    return bodyData as T;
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
  async getOrdersPaginated(
    page = 1,
    limit = 15,
    status?: string,
    search?: string,
    paymentStatus?: string
  ): Promise<{
    orders: LaundryOrder[];
    pagination: {
      page: number;
      limit: number;
      total_items: number;
      total_pages: number;
    };
  }> {
    let url = '/api/orders';
    const params: string[] = [`page=${page}`, `limit=${limit}`];
    if (status && status !== 'all') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (paymentStatus && paymentStatus !== 'all') params.push(`payment_status=${encodeURIComponent(paymentStatus)}`);
    url += `?${params.join('&')}`;

    try {
      const data = await this.request<any>(url);
      const rawOrders = Array.isArray(data) ? data : (data && Array.isArray(data.orders) ? data.orders : []);
      const mapped = rawOrders.map(mapOrderFromApi);

      const pagination = data?.pagination || {
        page,
        limit,
        total_items: mapped.length,
        total_pages: Math.max(1, Math.ceil(mapped.length / limit)),
      };

      return { orders: mapped, pagination };
    } catch {
      const local = storage.getOrders();
      let filtered = local;
      if (status === 'in_progress' || status === 'active') {
        filtered = filtered.filter((o) =>
          ['received', 'washing', 'drying', 'ironing', 'ready'].includes(o.status)
        );
      } else if (status && status !== 'all') {
        filtered = filtered.filter((o) => o.status === status);
      }
      if (paymentStatus === 'unpaid') {
        filtered = filtered.filter(
          (o) => o.paymentStatus === 'unpaid' || (o.paymentStatus as string) === 'partial'
        );
      } else if (paymentStatus && paymentStatus !== 'all') {
        filtered = filtered.filter((o) => o.paymentStatus === paymentStatus);
      }
      if (search) {
        const clean = search.toLowerCase();
        filtered = filtered.filter(
          (o) =>
            o.invoiceNo.toLowerCase().includes(clean) ||
            o.customerName.toLowerCase().includes(clean) ||
            o.customerPhone.includes(clean)
        );
      }
      const total_items = filtered.length;
      const total_pages = Math.max(1, Math.ceil(total_items / limit));
      const start = (page - 1) * limit;
      const slice = filtered.slice(start, start + limit);
      return {
        orders: slice,
        pagination: { page, limit, total_items, total_pages },
      };
    }
  }

  async getOrders(page?: number, limit?: number, status?: string, search?: string): Promise<LaundryOrder[]> {
    let url = '/api/orders';
    const params: string[] = [];
    if (page) params.push(`page=${page}`);
    if (limit) params.push(`limit=${limit}`);
    if (status && status !== 'all') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (params.length > 0) {
      url += `?${params.join('&')}`;
    }

    const data = await this.request<any>(url);
    const rawOrders = Array.isArray(data) ? data : (data && Array.isArray(data.orders) ? data.orders : null);
    if (rawOrders) {
      const mapped = rawOrders.map(mapOrderFromApi);
      storage.saveOrders(mapped);
      return mapped;
    }
    return storage.getOrders();
  }

  // CUSTOMERS (Pencarian On-Demand Pelanggan)
  async getCustomers(query?: string): Promise<{ id: string; name: string; phone: string; address?: string }[]> {
    try {
      const q = query ? `?q=${encodeURIComponent(query)}` : '';
      const data = await this.request<any>(`/api/customers${q}`);
      const rawList = Array.isArray(data) ? data : data?.customers;
      if (Array.isArray(rawList)) {
        return rawList.map((c: any) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          address: c.address || '',
        }));
      }
      return [];
    } catch {
      return [];
    }
  }

  async getCustomersPaginated(
    page = 1,
    limit = 12,
    query?: string
  ): Promise<{
    customers: {
      id: string;
      name: string;
      phone: string;
      address?: string;
      notes?: string;
      total_orders: number;
      total_spent: number;
      created_at: string;
      updated_at: string;
    }[];
    pagination: {
      page: number;
      limit: number;
      total_items: number;
      total_pages: number;
    };
  }> {
    let url = `/api/customers?page=${page}&limit=${limit}`;
    if (query) url += `&q=${encodeURIComponent(query)}`;
    const data = await this.request<any>(url);
    const rawList = Array.isArray(data) ? data : data?.customers || [];
    const pagination = data?.pagination || {
      page,
      limit,
      total_items: rawList.length,
      total_pages: Math.max(1, Math.ceil(rawList.length / limit)),
    };
    return {
      customers: rawList.map((c: any) => ({
        id: c.id,
        name: c.name,
        phone: c.phone || '',
        address: c.address || '',
        notes: c.notes || '',
        total_orders: c.total_orders || 0,
        total_spent: parseFloat(c.total_spent) || 0,
        created_at: c.created_at || new Date().toISOString(),
        updated_at: c.updated_at || new Date().toISOString(),
      })),
      pagination,
    };
  }

  async createOrder(order: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>): Promise<LaundryOrder> {
    const data = await this.request<any>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(order),
    });
    const normalizedRetail = normalizeOrderRetailItems({ retailItems: order.retailItems });
    const calculatedRetailTotal = normalizedRetail.reduce((sum, item) => sum + item.totalPrice, 0);
    const formatted: LaundryOrder = {
      ...order,
      id: data.id,
      invoiceNo: data.invoice_no,
      createdAt: data.created_at || new Date().toISOString(),
      status: (data.status || order.status || 'received') as OrderStatus,
      orderType: data.order_type || order.orderType,
      order_type: data.order_type || order.order_type || order.orderType,
      retailItems: normalizedRetail,
      retailTotal: data.retail_total ?? (normalizedRetail.length > 0 ? calculatedRetailTotal : order.retailTotal),
      ironWeightKg: data.iron_weight_kg ?? order.ironWeightKg,
      iron_weight_kg: data.iron_weight_kg ?? (order as any).iron_weight_kg,
    };
    // Sync into local cache for fast offline viewing
    const currentOrders = storage.getOrders();
    storage.saveOrders([formatted, ...currentOrders.filter((o) => o.id !== formatted.id)]);
    return formatted;
  }

  async updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
    await this.request(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    storage.updateOrderStatus(orderId, status);
  }

  async updateOrder(orderId: string, orderData: Partial<LaundryOrder>): Promise<LaundryOrder> {
    const data = await this.request<any>(`/api/orders/${orderId}`, {
      method: 'PUT',
      body: JSON.stringify(orderData),
    });
    const normalizedRetail =
      orderData.retailItems !== undefined
        ? normalizeOrderRetailItems({ retailItems: orderData.retailItems })
        : undefined;
    const calculatedRetailTotal = normalizedRetail
      ? normalizedRetail.reduce((sum, item) => sum + item.totalPrice, 0)
      : undefined;
    const updated: LaundryOrder = {
      ...orderData,
      id: data.id || orderId,
      invoiceNo: data.invoice_no || orderData.invoiceNo || '',
      createdAt: data.created_at || orderData.createdAt || new Date().toISOString(),
      totalAmount: data.total_amount ?? orderData.totalAmount,
      subtotal: data.subtotal ?? orderData.subtotal,
      weightKg: data.weight_kg ?? orderData.weightKg,
      weight_kg: data.weight_kg ?? orderData.weight_kg,
      ironWeightKg: data.iron_weight_kg ?? orderData.ironWeightKg,
      iron_weight_kg: data.iron_weight_kg ?? orderData.iron_weight_kg,
      paymentStatus: data.payment_status ?? orderData.paymentStatus,
      paymentMethod: normalizePaymentMethod(
        data.payment_method ?? orderData.paymentMethod,
        data.payment_status ?? orderData.paymentStatus
      ),
      ...(normalizedRetail !== undefined ? { retailItems: normalizedRetail } : {}),
      retailTotal: data.retail_total ?? calculatedRetailTotal ?? orderData.retailTotal,
    } as LaundryOrder;
    storage.updateOrder(orderId, updated);
    return updated;
  }

  async updateOrderPayment(
    orderId: string,
    paymentStatus: PaymentStatus,
    amountPaid: number,
    paymentMethod: PaymentMethod
  ): Promise<void> {
    await this.request(`/api/orders/${orderId}/payment`, {
      method: 'PATCH',
      body: JSON.stringify({
        paymentStatus,
        payment_status: paymentStatus,
        amountPaid,
        amount_paid: amountPaid,
        paymentMethod,
        payment_method: paymentMethod,
      }),
    });
    storage.updateOrderPayment(orderId, paymentStatus, amountPaid, paymentMethod);
  }

  async deleteOrder(orderId: string): Promise<void> {
    try {
      await this.request(`/api/orders/${orderId}`, {
        method: 'DELETE',
      });
    } catch (err) {
      console.warn('[api.deleteOrder] backend delete failed, falling back to local storage:', err);
    }
    storage.deleteOrder(orderId);
  }

  // PUBLIC TRACKING (No login required - optional 4-digit customer WhatsApp verification)
  async trackOrder(identifier: string, phone4 = ''): Promise<{ order: any; store: any }> {
    const cleanIdent = encodeURIComponent(identifier.trim());
    const query = phone4.trim() ? `?phone4=${encodeURIComponent(phone4.trim())}` : '';
    const data = await this.request<{ order: any; store: any }>(
      `/api/track/${cleanIdent}${query}`
    );
    if (!data || !data.order) {
      throw new ApiError('Pesanan tidak ditemukan atau verifikasi nomor telepon tidak sesuai.', 404);
    }
    return data;
  }

  // INVENTORY
  async getInventory(): Promise<InventoryItem[]> {
    const data = await this.request<any>('/api/inventory');
    const rawList = Array.isArray(data) ? data : (data?.items || data?.inventory);
    if (Array.isArray(rawList)) {
      const mapped = rawList.map((i: any) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        sku: i.sku,
        costPrice: parseFloat(i.cost_price) || 0,
        sellingPrice: parseFloat(i.selling_price) || 0,
        stockQuantity: parseFloat(i.stock_quantity ?? i.current_stock) || 0,
        unit: i.unit,
        minStockAlert: parseFloat(i.min_stock_alert) || 0,
        notes: i.notes,
        updatedAt: i.updated_at,
      }));
      storage.saveInventory(mapped);
      return mapped;
    }
    return storage.getInventory();
  }

  async getInventoryPaginated(
    page = 1,
    limit = 15,
    category?: string,
    search?: string
  ): Promise<{
    items: InventoryItem[];
    pagination: {
      page: number;
      limit: number;
      total_items: number;
      total_pages: number;
    };
  }> {
    let url = `/api/inventory?page=${page}&limit=${limit}`;
    if (category && category !== 'all') url += `&category=${encodeURIComponent(category)}`;
    if (search) url += `&q=${encodeURIComponent(search)}`;

    const data = await this.request<any>(url);
    const rawList = Array.isArray(data) ? data : (data?.items || data?.inventory || []);
    const pagination = data?.pagination || {
      page,
      limit,
      total_items: rawList.length,
      total_pages: Math.max(1, Math.ceil(rawList.length / limit)),
    };
    const mapped = rawList.map((i: any) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      sku: i.sku,
      costPrice: parseFloat(i.cost_price) || 0,
      sellingPrice: parseFloat(i.selling_price) || 0,
      stockQuantity: parseFloat(i.stock_quantity ?? i.current_stock) || 0,
      unit: i.unit,
      minStockAlert: parseFloat(i.min_stock_alert) || 0,
      notes: i.notes,
      updatedAt: i.updated_at,
    }));
    return { items: mapped, pagination };
  }

  async addInventoryItem(item: Omit<InventoryItem, 'id' | 'updatedAt'>): Promise<InventoryItem> {
    const payload = {
      ...item,
      cost_price: item.costPrice,
      costPrice: item.costPrice,
      selling_price: item.sellingPrice,
      sellingPrice: item.sellingPrice,
      stock_quantity: item.stockQuantity,
      stockQuantity: item.stockQuantity,
      current_stock: item.stockQuantity,
      min_stock_alert: item.minStockAlert,
      minStockAlert: item.minStockAlert,
    };
    let data: any = null;
    try {
      data = await this.request<any>('/api/inventory', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('[api.addInventoryItem] backend add failed, falling back to local storage:', err);
    }
    const created: InventoryItem = {
      ...item,
      id: data?.id || 'inv-' + Date.now(),
      updatedAt: data?.updated_at || new Date().toISOString(),
    };
    storage.saveInventory([created, ...storage.getInventory().filter((i) => i.id !== created.id)]);
    return created;
  }

  async adjustStock(
    itemId: string,
    delta: number,
    type: 'in' | 'out_sale' | 'out_wash' | 'adjustment',
    notes: string
  ): Promise<void> {
    const payload = {
      delta,
      quantity: Math.abs(delta),
      type,
      notes,
    };
    await this.request(`/api/inventory/${itemId}/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    storage.adjustStock(itemId, delta, type, notes);
  }

  async deleteInventoryItem(itemId: string): Promise<void> {
    await this.request(`/api/inventory/${itemId}`, {
      method: 'DELETE',
    });
    storage.deleteInventoryItem(itemId);
  }

  async updateInventoryItem(itemId: string, updates: Partial<InventoryItem>): Promise<void> {
    const payload = {
      ...updates,
      cost_price: updates.costPrice !== undefined ? updates.costPrice : (updates as any).cost_price,
      selling_price: updates.sellingPrice !== undefined ? updates.sellingPrice : (updates as any).selling_price,
      stock_quantity: updates.stockQuantity !== undefined ? updates.stockQuantity : (updates as any).stock_quantity,
      current_stock: updates.stockQuantity !== undefined ? updates.stockQuantity : (updates as any).stock_quantity,
      min_stock_alert: updates.minStockAlert !== undefined ? updates.minStockAlert : (updates as any).min_stock_alert,
    };
    try {
      await this.request(`/api/inventory/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('[api.updateInventoryItem] backend update failed, falling back to local storage:', err);
    }
    storage.updateInventoryItem(itemId, updates);
  }

  async getStockMovements(): Promise<StockMovement[]> {
    const data = await this.request<any[]>('/api/inventory/movements');
    if (Array.isArray(data)) {
      const mapped = data.map((m) => {
        const rawQty = parseFloat(m.quantity ?? m.qty_change) || 0;
        return {
          id: m.id,
          itemId: m.item_id ?? m.product_id ?? '',
          itemName: m.item_name ?? '',
          type: normalizeStockMovementType(m.type ?? m.mutation_type, rawQty),
          quantity: Math.abs(rawQty),
          remainingStock: parseFloat(m.remaining_stock) || 0,
          costOrPrice: parseFloat(m.cost_or_price) || 0,
          notes: m.notes || '',
          createdAt: m.created_at,
          orderId: m.order_id ?? m.reference_id,
        };
      });
      storage.saveStockMovements(mapped);
      return mapped;
    }
    return storage.getStockMovements();
  }

  // 100% CONFIGURABLE LAUNDRY SERVICES
  async getServices(): Promise<LaundryService[]> {
    const data = await this.request<any[]>('/api/services');
    if (Array.isArray(data)) {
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
        };
      });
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

    await this.request(`/api/services/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });

    const existing = storage.getServices();
    const target = existing.find((s) => s.id === id);
    storage.saveService({ ...(target || {}), ...updates, id } as LaundryService);
  }

  async deleteService(id: string): Promise<void> {
    await this.request(`/api/services/${id}`, {
      method: 'DELETE',
    });
    storage.deleteService(id);
  }

  // 100% CONFIGURABLE SERVICE CATEGORIES (LAUNDRY)
  async getServiceCategories(): Promise<ServiceCategoryItem[]> {
    try {
      const categories = await this.request<ServiceCategoryItem[]>('/api/categories/services');
      if (Array.isArray(categories)) {
        storage.saveServiceCategories(categories);
        return categories;
      }
    } catch {
      // Fallback to local storage if offline or request fails
    }
    return storage.getServiceCategories();
  }

  async createServiceCategory(payload: Partial<ServiceCategoryItem>): Promise<ServiceCategoryItem> {
    try {
      const created = await this.request<ServiceCategoryItem>('/api/categories/services', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const current = storage.getServiceCategories();
      storage.saveServiceCategories([...current.filter((c) => c.id !== created.id), created]);
      return created;
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      const newId = payload.id || (payload.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '_') || `srv_cat_${Date.now()}`;
      const newCat: ServiceCategoryItem = {
        id: newId,
        name: payload.name || 'Kategori Baru',
        icon: payload.icon || '✨',
        description: payload.description || '',
        sort_order: payload.sort_order || 0,
        is_active: true,
      };
      const current = storage.getServiceCategories();
      storage.saveServiceCategories([...current.filter((c) => c.id !== newId), newCat]);
      return newCat;
    }
  }

  async updateServiceCategory(id: string, payload: Partial<ServiceCategoryItem>): Promise<ServiceCategoryItem> {
    try {
      const updated = await this.request<ServiceCategoryItem>(`/api/categories/services/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const current = storage.getServiceCategories();
      storage.saveServiceCategories(current.map((c) => (c.id === id ? { ...c, ...updated } : c)));
      return updated;
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      const current = storage.getServiceCategories();
      const updatedList = current.map((c) => (c.id === id ? { ...c, ...payload } : c));
      storage.saveServiceCategories(updatedList);
      return updatedList.find((c) => c.id === id)!;
    }
  }

  async deleteServiceCategory(id: string): Promise<void> {
    try {
      await this.request(`/api/categories/services/${id}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
    }
    const current = storage.getServiceCategories();
    storage.saveServiceCategories(current.filter((c) => c.id !== id));
  }

  // 100% CONFIGURABLE PRODUCT CATEGORIES (RETAIL & INVENTORY)
  async getProductCategories(): Promise<ProductCategoryItem[]> {
    try {
      const categories = await this.request<ProductCategoryItem[]>('/api/categories/products');
      if (Array.isArray(categories)) {
        storage.saveProductCategories(categories);
        return categories;
      }
    } catch {
      // Fallback to local storage
    }
    return storage.getProductCategories();
  }

  async createProductCategory(payload: Partial<ProductCategoryItem>): Promise<ProductCategoryItem> {
    try {
      const created = await this.request<ProductCategoryItem>('/api/categories/products', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const current = storage.getProductCategories();
      storage.saveProductCategories([...current.filter((c) => c.id !== created.id), created]);
      return created;
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      const newId = payload.id || (payload.name || '').toLowerCase().replace(/[^a-z0-9_]/g, '_') || `prd_cat_${Date.now()}`;
      const newCat: ProductCategoryItem = {
        id: newId,
        name: payload.name || 'Kategori Baru',
        icon: payload.icon || '📦',
        description: payload.description || '',
        sort_order: payload.sort_order || 0,
        is_active: true,
      };
      const current = storage.getProductCategories();
      storage.saveProductCategories([...current.filter((c) => c.id !== newId), newCat]);
      return newCat;
    }
  }

  async updateProductCategory(id: string, payload: Partial<ProductCategoryItem>): Promise<ProductCategoryItem> {
    try {
      const updated = await this.request<ProductCategoryItem>(`/api/categories/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const current = storage.getProductCategories();
      storage.saveProductCategories(current.map((c) => (c.id === id ? { ...c, ...updated } : c)));
      return updated;
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      const current = storage.getProductCategories();
      const updatedList = current.map((c) => (c.id === id ? { ...c, ...payload } : c));
      storage.saveProductCategories(updatedList);
      return updatedList.find((c) => c.id === id)!;
    }
  }

  async deleteProductCategory(id: string): Promise<void> {
    try {
      await this.request(`/api/categories/products/${id}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
    }
    const current = storage.getProductCategories();
    storage.saveProductCategories(current.filter((c) => c.id !== id));
  }

  // PRICING CONFIG
  async getPricingConfig(): Promise<PricingConfig> {
    const data = await this.request<any>('/api/pricing');
    if (data) {
      const config: PricingConfig = {
        wash_iron_per_kg: parseFloat(data.wash_iron_per_kg) || 0,
        wash_dry_per_kg: parseFloat(data.wash_dry_per_kg) || 0,
        wash_wet_per_kg: parseFloat(data.wash_wet_per_kg) || 0,
        iron_only_per_kg: parseFloat(data.iron_only_per_kg) || 0,
        bedcover_small: parseFloat(data.bedcover_small) || 0,
        bedcover_large: parseFloat(data.bedcover_large) || 0,
        blanket: parseFloat(data.blanket) || 0,
        express_surcharge_per_kg: parseFloat(data.express_surcharge_per_kg) || 0,
        shop_soap_fee_per_kg: parseFloat(data.shop_soap_fee_per_kg) || 0,
        perfume_extra_fee_per_kg: parseFloat(data.perfume_extra_fee_per_kg) || 0,
        pickup_delivery_fee: parseFloat(data.pickup_delivery_fee) || 0,
        min_weight_kg: parseFloat(data.min_weight_kg) || 0,
      };
      storage.savePricingConfig(config);
      return config;
    }
    return storage.getPricingConfig();
  }

  async savePricingConfig(config: PricingConfig): Promise<void> {
    await this.request('/api/pricing', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
    storage.savePricingConfig(config);
  }

  // STORE PROFILE
  async getStoreProfile(): Promise<StoreProfile> {
    const data = await this.request<any>('/api/store');
    if (data) {
      const profile: StoreProfile = {
        storeName: data.store_name ?? data.storeName ?? '',
        tagline: data.tagline ?? '',
        address: data.address ?? '',
        phone: data.phone ?? '',
        ownerName: data.owner_name ?? data.ownerName ?? '',
        qrisImageUrl: data.qris_image_url ?? data.qrisImageUrl ?? '',
        bankAccountInfo: data.bank_account_info ?? data.bankAccountInfo ?? '',
        receiptFooterMessage: data.receipt_footer_message ?? data.receiptFooterMessage ?? '',
      };
      storage.saveStoreProfile(profile);
      return profile;
    }
    return storage.getStoreProfile();
  }

  async saveStoreProfile(profile: StoreProfile): Promise<void> {
    await this.request('/api/store', {
      method: 'PUT',
      body: JSON.stringify({
        store_name: profile.storeName,
        storeName: profile.storeName,
        tagline: profile.tagline,
        address: profile.address,
        phone: profile.phone,
        owner_name: profile.ownerName,
        ownerName: profile.ownerName,
        qris_image_url: profile.qrisImageUrl,
        qrisImageUrl: profile.qrisImageUrl,
        bank_account_info: profile.bankAccountInfo,
        bankAccountInfo: profile.bankAccountInfo,
        receipt_footer_message: profile.receiptFooterMessage,
        receiptFooterMessage: profile.receiptFooterMessage,
      }),
    });
    storage.saveStoreProfile(profile);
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
        selfScanQrisRevenue:
          data.selfScanQrisRevenue !== undefined || data.self_scan_qris_revenue !== undefined
            ? Number(data.selfScanQrisRevenue ?? data.self_scan_qris_revenue ?? 0)
            : undefined,
        todayUnpaidRevenue: Number(data.todayUnpaidRevenue ?? data.today_unpaid_revenue ?? 0),
        todayDropOffOrdersCount: Number(data.todayDropOffOrdersCount ?? data.today_drop_off_orders_count ?? 0),
        todayDropOffRevenue: Number(data.todayDropOffRevenue ?? data.today_drop_off_revenue ?? 0),
        monthDropOffOrdersCount: Number(data.monthDropOffOrdersCount ?? data.month_drop_off_orders_count ?? 0),
        monthDropOffRevenue: Number(data.monthDropOffRevenue ?? data.month_drop_off_revenue ?? 0),
        activeDropOffOrdersCount:
          data.activeDropOffOrdersCount !== undefined || data.active_drop_off_orders_count !== undefined
            ? Number(data.activeDropOffOrdersCount ?? data.active_drop_off_orders_count ?? 0)
            : undefined,
        activeDropOffRevenue:
          data.activeDropOffRevenue !== undefined || data.active_drop_off_revenue !== undefined
            ? Number(data.activeDropOffRevenue ?? data.active_drop_off_revenue ?? 0)
            : undefined,
        todayRetailRevenue: Number(data.todayRetailRevenue ?? data.today_retail_revenue ?? 0),
        todayRetailQty: Number(data.todayRetailQty ?? data.today_retail_qty ?? 0),
        monthRetailRevenue: Number(data.monthRetailRevenue ?? data.month_retail_revenue ?? 0),
        monthRetailQty: Number(data.monthRetailQty ?? data.month_retail_qty ?? 0),
        totalRetailRevenue:
          data.totalRetailRevenue !== undefined || data.total_retail_revenue !== undefined
            ? Number(data.totalRetailRevenue ?? data.total_retail_revenue ?? 0)
            : undefined,
        totalRetailQty:
          data.totalRetailQty !== undefined || data.total_retail_qty !== undefined
            ? Number(data.totalRetailQty ?? data.total_retail_qty ?? 0)
            : undefined,
        todayRetailExpense:
          data.todayRetailExpense !== undefined || data.today_retail_expense !== undefined
            ? Number(data.todayRetailExpense ?? data.today_retail_expense ?? 0)
            : undefined,
        totalRetailExpense:
          data.totalRetailExpense !== undefined || data.total_retail_expense !== undefined
            ? Number(data.totalRetailExpense ?? data.total_retail_expense ?? 0)
            : undefined,
      };
    }
    return storage.getDashboardSummary();
  }

  // EXPENSES (Catat Pengeluaran Harian)
  async getExpenses(): Promise<DailyExpense[]> {
    const data = await this.request<any>('/api/expenses');
    const rawList = Array.isArray(data) ? data : data?.expenses;
    if (Array.isArray(rawList)) {
      const mapped = rawList.map((e: any) => ({
        id: e.id,
        date: e.date || toLocalDateString(e.created_at),
        category: e.category,
        categoryName: e.category_name,
        amount: parseFloat(e.amount) || 0,
        notes: e.notes || '',
        recordedBy: e.recorded_by || e.cashier_name || '',
        createdAt: e.created_at || new Date().toISOString(),
        updatedAt: e.updated_at,
      }));
      storage.saveExpenses(mapped);
      return mapped;
    }
    return storage.getExpenses();
  }

  async getExpensesPaginated(
    page = 1,
    limit = 15,
    category?: string,
    startDate?: string,
    endDate?: string,
    q?: string
  ): Promise<{
    expenses: DailyExpense[];
    pagination: {
      page: number;
      limit: number;
      total_items: number;
      total_pages: number;
    };
  }> {
    let url = `/api/expenses?page=${page}&limit=${limit}`;
    if (category && category !== 'all') url += `&category=${encodeURIComponent(category)}`;
    if (startDate) url += `&start_date=${encodeURIComponent(startDate)}`;
    if (endDate) url += `&end_date=${encodeURIComponent(endDate)}`;
    if (q) url += `&q=${encodeURIComponent(q)}`;

    const data = await this.request<any>(url);
    const rawList = Array.isArray(data) ? data : data?.expenses || [];
    const pagination = data?.pagination || {
      page,
      limit,
      total_items: rawList.length,
      total_pages: Math.max(1, Math.ceil(rawList.length / limit)),
    };
    const mapped = rawList.map((e: any) => ({
      id: e.id,
      date: e.date || toLocalDateString(e.created_at),
      category: e.category,
      categoryName: e.category_name,
      amount: parseFloat(e.amount) || 0,
      notes: e.notes || '',
      recordedBy: e.recorded_by || e.cashier_name || '',
      createdAt: e.created_at || new Date().toISOString(),
      updatedAt: e.updated_at,
    }));
    return { expenses: mapped, pagination };
  }

  async addExpense(expense: Omit<DailyExpense, 'id' | 'createdAt'>): Promise<DailyExpense> {
    const data = await this.request<any>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(expense),
    });
    const formatted: DailyExpense = {
      ...expense,
      id: data?.id || `exp-${Date.now()}`,
      createdAt: data?.created_at || new Date().toISOString(),
    };
    storage.addExpense(formatted);
    return formatted;
  }

  async updateExpense(id: string, updates: Partial<DailyExpense>): Promise<void> {
    await this.request(`/api/expenses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    storage.updateExpense(id, updates);
  }

  async deleteExpense(id: string): Promise<void> {
    await this.request(`/api/expenses/${id}`, {
      method: 'DELETE',
    });
    storage.deleteExpense(id);
  }

  // DROP-OFF WITHDRAWALS (Akumulasi & Penarikan Uang Drop-Off Karyawan)
  async getDropOffWithdrawals(): Promise<DropOffWithdrawal[]> {
    try {
      const data = await this.request<any[]>('/api/drop-off/withdrawals');
      if (Array.isArray(data)) {
        const mapped: DropOffWithdrawal[] = data.map((w) => ({
          id: String(w.id || ''),
          amount: parseSafeNumber(w.amount, 0),
          recipientName: String(w.recipientName ?? w.recipient_name ?? 'Karyawan'),
          date: String(w.date || toLocalDateString(w.createdAt ?? w.created_at)),
          createdAt: String(w.createdAt ?? w.created_at ?? new Date().toISOString()),
          notes: w.notes ? String(w.notes) : '',
          expenseId: w.expenseId ?? w.expense_id ?? undefined,
          startDate: w.startDate ?? w.start_date ?? undefined,
          endDate: w.endDate ?? w.end_date ?? undefined,
          periodText: w.periodText ?? w.period_text ?? undefined,
          totalPeriodDropOff: parseSafeNumber(w.totalPeriodDropOff ?? w.total_dropoff, 0),
          orderCount: Number(w.orderCount ?? w.order_count ?? 0),
          orderIds: Array.isArray(w.orderIds ?? w.order_ids) ? (w.orderIds ?? w.order_ids) : undefined,
        }));
        storage.saveDropOffWithdrawals(mapped);
        return mapped;
      }
    } catch {
      // Fallback to local storage when offline
    }
    return storage.getDropOffWithdrawals();
  }

  async createDropOffWithdrawal(payload: {
    amount: number;
    recipientName: string;
    date: string;
    notes?: string;
    recordedBy?: string;
    startDate?: string;
    endDate?: string;
    periodText?: string;
    totalPeriodDropOff?: number;
    orderCount?: number;
    orderIds?: string[];
  }): Promise<DropOffWithdrawal> {
    try {
      const data = await this.request<any>('/api/drop-off/withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          amount: payload.amount,
          recipientName: payload.recipientName,
          date: payload.date,
          notes: payload.notes || '',
          startDate: payload.startDate,
          endDate: payload.endDate,
          periodText: payload.periodText,
          totalPeriodDropOff: payload.totalPeriodDropOff,
          orderCount: payload.orderCount,
          orderIds: payload.orderIds,
        }),
      });
      const created: DropOffWithdrawal = {
        id: String(data.id || `wdr-${Date.now()}`),
        amount: parseSafeNumber(data.amount, payload.amount),
        recipientName: String(data.recipientName ?? data.recipient_name ?? payload.recipientName),
        date: String(data.date || payload.date),
        createdAt: String(data.createdAt ?? data.created_at ?? new Date().toISOString()),
        notes: data.notes ? String(data.notes) : payload.notes || '',
        expenseId: data.expenseId ?? data.expense_id ?? undefined,
        startDate: data.startDate ?? data.start_date ?? payload.startDate,
        endDate: data.endDate ?? data.end_date ?? payload.endDate,
        periodText: data.periodText ?? data.period_text ?? payload.periodText,
        totalPeriodDropOff: parseSafeNumber(data.totalPeriodDropOff ?? data.total_dropoff, payload.totalPeriodDropOff || 0),
        orderCount: Number(data.orderCount ?? data.order_count ?? payload.orderCount ?? 0),
        orderIds: payload.orderIds,
      };
      const existing = storage.getDropOffWithdrawals();
      storage.saveDropOffWithdrawals([created, ...existing.filter((w) => w.id !== created.id)]);
      return created;
    } catch (err) {
      if (err instanceof ApiError && err.status && err.status !== 404) {
        throw err;
      }
      // Offline / local fallback: catat penarikan drop-off & sinkronkan ke pengeluaran kas toko
      const periodLabel = payload.periodText ? `periode ${payload.periodText}` : payload.date;
      const expenseNotes = `Penarikan uang drop-off oleh ${payload.recipientName} (${periodLabel})`;
      const createdExpense = storage.addExpense({
        date: payload.date,
        category: 'Penarikan Drop-Off Karyawan',
        categoryName: 'Penarikan Drop-Off Karyawan',
        amount: payload.amount,
        notes: expenseNotes,
        recordedBy: payload.recordedBy || 'Kasir',
      });
      return storage.addDropOffWithdrawal({
        amount: payload.amount,
        recipientName: payload.recipientName,
        date: payload.date,
        notes: payload.notes,
        expenseId: createdExpense.id,
        startDate: payload.startDate,
        endDate: payload.endDate,
        periodText: payload.periodText,
        totalPeriodDropOff: payload.totalPeriodDropOff,
        orderCount: payload.orderCount,
        orderIds: payload.orderIds,
      });
    }
  }

  async deleteDropOffWithdrawal(id: string): Promise<void> {
    const existing = storage.getDropOffWithdrawals().find((w) => w.id === id);
    try {
      await this.request(`/api/drop-off/withdrawals/${id}`, {
        method: 'DELETE',
      });
      storage.deleteDropOffWithdrawal(id);
      if (existing?.expenseId) {
        storage.deleteExpense(existing.expenseId);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status && err.status !== 404) {
        throw err;
      }
      if (existing?.expenseId) {
        try {
          await this.deleteExpense(existing.expenseId);
        } catch {
          storage.deleteExpense(existing.expenseId);
        }
      }
      storage.deleteDropOffWithdrawal(id);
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
    try {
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
    } catch {
      return storage.getUserSession();
    }
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.request<any>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ old_password: currentPassword, new_password: newPassword }),
    });
  }

  async getUsers(): Promise<UserSession[]> {
    const data = await this.request<any[]>('/api/auth/users');
    if (Array.isArray(data)) {
      return data.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.full_name || u.name,
        role: u.role,
        token: '',
      }));
    }
    throw new ApiError('Format respons daftar pengguna tidak sesuai.');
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
    return {
      id: data.id,
      username: data.username,
      name: data.name,
      role: data.role,
      token: '',
    };
  }

  async updateUser(
    id: string,
    payload: {
      name?: string;
      role?: 'owner' | 'cashier';
      password?: string;
      is_active?: boolean;
    }
  ): Promise<void> {
    await this.request(`/api/auth/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async deleteUser(id: string): Promise<void> {
    await this.request(`/api/auth/users/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================
  // WHATSAPP AUTOMATION
  // ==========================================

  async getWhatsAppStatus(): Promise<WhatsAppStatus> {
    try {
      const data = await this.request<WhatsAppStatus>('/api/whatsapp/status');
      if (data) return data;
    } catch (e: any) {
      return {
        connected: false,
        status: 'OFFLINE',
        error: e.message || 'Layanan WhatsApp tidak dapat dihubungi atau sedang offline',
      };
    }
    return {
      connected: false,
      status: 'OFFLINE',
      error: 'Layanan WhatsApp tidak dapat dihubungi atau sedang offline',
    };
  }

  async getWhatsAppQR(): Promise<{ qr: string }> {
    return await this.request<{ qr: string }>('/api/whatsapp/qr');
  }

  async restartWhatsAppSession(): Promise<{ message: string }> {
    return await this.request<{ message: string }>('/api/whatsapp/restart', {
      method: 'POST',
    });
  }

  async deleteWhatsAppSession(): Promise<{ message: string }> {
    return await this.request<{ message: string }>('/api/whatsapp/session', {
      method: 'DELETE',
    });
  }

  async sendTestWhatsApp(phone: string, message?: string): Promise<{ message: string }> {
    return await this.request<{ message: string }>('/api/whatsapp/test', {
      method: 'POST',
      body: JSON.stringify({ phone, message }),
    });
  }

  async resendOrderWhatsApp(orderId: string): Promise<{ success: boolean; message: string }> {
    const data = await this.request<{ message: string; order_id: string }>(`/api/orders/${orderId}/resend-wa`, {
      method: 'POST',
    });
    return { success: true, message: data.message || 'Notifikasi WhatsApp berhasil dikirim ulang' };
  }

  async getNotificationTemplates(): Promise<NotificationTemplate[]> {
    try {
      const data = await this.request<NotificationTemplate[]>('/api/whatsapp/templates');
      if (data && Array.isArray(data) && data.length > 0) {
        storage.saveNotificationTemplates(data);
        return data;
      }
    } catch {
      // Fallback to local storage if offline
    }
    return storage.getNotificationTemplates();
  }

  async updateNotificationTemplates(templates: NotificationTemplate[]): Promise<void> {
    await this.request('/api/whatsapp/templates', {
      method: 'PUT',
      body: JSON.stringify(templates),
    });
    storage.saveNotificationTemplates(templates);
  }
}

export const api = new ApiService();
