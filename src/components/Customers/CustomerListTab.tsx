import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  MessageCircle,
  History,
  Calendar,
  Sparkles,
  Phone,
  MapPin,
  TrendingUp,
  Package,
  X,
  Receipt,
  Plus,
} from 'lucide-react';
import { LaundryOrder, CustomerSummary, StoreProfile } from '../../types';
import { normalizeWhatsApp } from '../../utils/formatters';
import { api } from '../../services/api';
import { PaginationBar } from '../common/PaginationBar';

interface CustomerListTabProps {
  orders: LaundryOrder[];
  storeProfile: StoreProfile;
  onSelectOrder: (order: LaundryOrder) => void;
  onNewOrderForCustomer?: (customer: { name: string; phone: string; address?: string }) => void;
}

export const CustomerListTab: React.FC<CustomerListTabProps> = ({
  orders,
  storeProfile,
  onSelectOrder,
  onNewOrderForCustomer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'active'>('all');
  const [sortBy, setSortBy] = useState<'orders' | 'spent' | 'recent' | 'name'>('orders');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  const [dbCustomers, setDbCustomers] = useState<{ id: string; name: string; phone: string; address?: string }[]>([]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 12;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterType, sortBy]);

  useEffect(() => {
    let isMounted = true;
    api
      .getCustomers()
      .then((res) => {
        if (isMounted && Array.isArray(res)) {
          setDbCustomers(res);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Derive unique customers and metrics from database + past orders
  const customerList: CustomerSummary[] = useMemo(() => {
    const map = new Map<string, CustomerSummary>();

    // 1. Inisialisasi dari daftar pelanggan terdaftar di database
    dbCustomers.forEach((cust) => {
      const cleanPhone = cust.phone?.replace(/\D/g, '') || '';
      const key = cleanPhone || cust.name.trim().toLowerCase();
      if (!key) return;

      map.set(key, {
        name: cust.name,
        phone: cust.phone || '-',
        address: cust.address || '',
        orderCount: 0,
        totalKg: 0,
        totalSpent: 0,
        lastOrderDate: '',
        hasActiveOrder: false,
        orders: [],
      });
    });

    // 2. Gabungkan transaksi dan riwayat pesanan
    orders.forEach((order) => {
      const cleanPhone = order.customerPhone?.replace(/\D/g, '') || '';
      const key = cleanPhone || order.customerName?.trim().toLowerCase();
      if (!key) return;

      const existing = map.get(key);
      const isOrderActive = !['completed', 'canceled'].includes(order.status);

      if (existing) {
        existing.orderCount += 1;
        existing.totalKg += order.weightKg || 0;
        existing.totalSpent += order.totalAmount || 0;
        if (isOrderActive) existing.hasActiveOrder = true;
        if (!existing.lastOrderDate || new Date(order.createdAt) > new Date(existing.lastOrderDate)) {
          existing.lastOrderDate = order.createdAt;
          if (order.customerAddress) existing.address = order.customerAddress;
        }
        existing.orders.push(order);
      } else {
        map.set(key, {
          name: order.customerName || 'Tanpa Nama',
          phone: order.customerPhone || '-',
          address: order.customerAddress || '',
          orderCount: 1,
          totalKg: order.weightKg || 0,
          totalSpent: order.totalAmount || 0,
          lastOrderDate: order.createdAt,
          hasActiveOrder: isOrderActive,
          orders: [order],
        });
      }
    });

    // Sort past orders within each customer newest first
    for (const customer of map.values()) {
      customer.orders.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }

    return Array.from(map.values());
  }, [dbCustomers, orders]);

  // Filter and Sort Customers
  const filteredCustomers = useMemo(() => {
    return customerList
      .filter((cust) => {
        // Search matching
        const matchSearch =
          cust.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          cust.phone.includes(searchQuery) ||
          (cust.address && cust.address.toLowerCase().includes(searchQuery.toLowerCase()));

        if (!matchSearch) return false;

        // Filter type
        if (filterType === 'active') return cust.hasActiveOrder;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'orders') return b.orderCount - a.orderCount;
        if (sortBy === 'spent') return b.totalSpent - a.totalSpent;
        if (sortBy === 'recent') {
          return new Date(b.lastOrderDate).getTime() - new Date(a.lastOrderDate).getTime();
        }
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return 0;
      });
  }, [customerList, searchQuery, filterType, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / itemsPerPage));
  const paginatedCustomers = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredCustomers.slice(start, start + itemsPerPage);
  }, [filteredCustomers, currentPage, itemsPerPage]);

  // Real Server-Side DB Pagination with LIMIT & OFFSET
  const [serverCustomers, setServerCustomers] = useState<CustomerSummary[]>([]);
  const [totalServerCustomers, setTotalServerCustomers] = useState<number>(0);
  const [totalServerPages, setTotalServerPages] = useState<number>(1);
  const [isLoadingServerCustomers, setIsLoadingServerCustomers] = useState<boolean>(false);

  const fallbackCustomersRef = React.useRef({
    items: paginatedCustomers,
    total: filteredCustomers.length,
    pages: totalPages,
  });

  useEffect(() => {
    fallbackCustomersRef.current = {
      items: paginatedCustomers,
      total: filteredCustomers.length,
      pages: totalPages,
    };
  }, [paginatedCustomers, filteredCustomers.length, totalPages]);

  const fetchServerCustomers = useCallback(async (page: number) => {
    setIsLoadingServerCustomers(true);
    try {
      const res = await api.getCustomersPaginated(
        page,
        itemsPerPage,
        searchQuery.trim() || undefined
      );
      const mapped: CustomerSummary[] = res.customers.map((c) => {
        const cleanPhone = c.phone?.replace(/\D/g, '') || '';
        const matchingOrders = orders.filter((o) => {
          const oPhone = o.customerPhone?.replace(/\D/g, '') || '';
          return (cleanPhone && oPhone === cleanPhone) || o.customerName?.toLowerCase() === c.name.toLowerCase();
        });
        const hasActiveOrder = matchingOrders.some((o) => !['completed', 'canceled'].includes(o.status));
        return {
          name: c.name,
          phone: c.phone || '-',
          address: c.address || '',
          orderCount: c.total_orders || matchingOrders.length,
          totalKg: matchingOrders.reduce((sum, o) => sum + (o.weightKg || 0), 0),
          totalSpent: c.total_spent || matchingOrders.reduce((sum, o) => sum + (o.totalAmount || 0), 0),
          lastOrderDate: matchingOrders[0]?.createdAt || c.created_at,
          hasActiveOrder,
          orders: matchingOrders,
        };
      });
      setServerCustomers(mapped);
      setTotalServerCustomers(res.pagination.total_items);
      setTotalServerPages(res.pagination.total_pages);
    } catch {
      setServerCustomers(fallbackCustomersRef.current.items);
      setTotalServerCustomers(fallbackCustomersRef.current.total);
      setTotalServerPages(fallbackCustomersRef.current.pages);
    } finally {
      setIsLoadingServerCustomers(false);
    }
  }, [itemsPerPage, searchQuery, orders]);

  useEffect(() => {
    fetchServerCustomers(currentPage);
  }, [currentPage, fetchServerCustomers]);

  const displayedCustomers = serverCustomers.length > 0 || totalServerCustomers === 0 ? serverCustomers : paginatedCustomers;

  // Overall statistics
  const stats = useMemo(() => {
    const totalCustomers = customerList.length;
    const totalRevenue = customerList.reduce((acc, c) => acc + c.totalSpent, 0);
    const totalKg = customerList.reduce((acc, c) => acc + c.totalKg, 0);

    return { totalCustomers, totalRevenue, totalKg };
  }, [customerList]);

  // Helpers
  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
    }).format(num);
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const getCustomerInitials = (name: string) => {
    if (!name) return 'PL';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'PL';
    return (
      parts
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'PL'
    );
  };

  const handleOpenWhatsApp = (cust: CustomerSummary) => {
    const clean = normalizeWhatsApp(cust.phone);
    if (!clean || clean.length < 9) {
      alert('Nomor telepon tidak valid untuk WhatsApp.');
      return;
    }
    const msg = encodeURIComponent(
      `Halo Kak *${cust.name}*, terima kasih telah mempercayakan pakaian Anda di *${storeProfile.storeName || 'Washly Laundry'}*! 🙏🧺\n\nAda yang bisa kami bantu hari ini? Kami siap melayani cucian Anda kembali dengan bersih, wangi, dan rapi.`
    );
    window.open(`https://wa.me/${clean}?text=${msg}`, '_blank');
  };

  const getStatusBadge = (status: LaundryOrder['status']) => {
    switch (status) {
      case 'received':
        return <span className="px-2 py-0.5 text-xs rounded bg-slate-100 text-slate-700">Antrean</span>;
      case 'washing':
        return <span className="px-2 py-0.5 text-xs rounded bg-blue-100 text-blue-800">Dicuci</span>;
      case 'drying':
        return <span className="px-2 py-0.5 text-xs rounded bg-amber-100 text-amber-800">Dikeringkan</span>;
      case 'ironing':
        return <span className="px-2 py-0.5 text-xs rounded bg-purple-100 text-purple-800">Disetrika</span>;
      case 'ready':
        return <span className="px-2 py-0.5 text-xs rounded bg-emerald-100 text-emerald-800 font-semibold">Siap Ambil</span>;
      case 'completed':
        return <span className="px-2 py-0.5 text-xs rounded bg-green-100 text-green-700">Selesai</span>;
      case 'canceled':
        return <span className="px-2 py-0.5 text-xs rounded bg-red-100 text-red-700">Batal</span>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-teal-700" />
            Data Pelanggan
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Daftar seluruh kontak pelanggan toko dan riwayat transaksi cucian
          </p>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-3.5 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-teal-50 flex items-center justify-center text-teal-700 shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Total Pelanggan</p>
            <p className="text-lg font-bold text-slate-900">{stats.totalCustomers} orang</p>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Total Cucian</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{stats.totalKg.toFixed(1)} kg</p>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-lg border border-slate-200 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-700 shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-500">Akumulasi Belanja</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{formatRupiah(stats.totalRevenue)}</p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama pelanggan, nomor WhatsApp, atau alamat..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:bg-white"
            />
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-slate-500">Urutkan:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            >
              <option value="orders">Paling Sering Cuci (Kunjungan)</option>
              <option value="spent">Total Belanja Tertinggi</option>
              <option value="recent">Terakhir Berkunjung</option>
              <option value="name">Nama (A - Z)</option>
            </select>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterType === 'all'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Semua Pelanggan ({customerList.length})
          </button>
          <button
            onClick={() => setFilterType('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
              filterType === 'active'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Sedang Ada Cucian ({customerList.filter((c) => c.hasActiveOrder).length})
          </button>
        </div>
      </div>

      {/* Customer List / Table */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-700">Tidak ada pelanggan ditemukan</h3>
          <p className="text-xs text-slate-500 mt-1">
            Coba ganti kata kunci pencarian atau filter yang dipilih.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedCustomers.map((cust) => {
              const initials = getCustomerInitials(cust.name);
              const stableKey = cust.phone && cust.phone !== '-' ? cust.phone : cust.name;

              return (
                <div
                  key={stableKey}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-cyan-300 transition-all p-5 flex flex-col justify-between"
                >
                  <div>
                    {/* Top: Avatar, Name & Loyalty Badge */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-cyan-600 to-blue-500 text-white font-bold flex items-center justify-center text-sm shadow-sm shrink-0">
                          {initials || 'PL'}
                        </div>
                        <div>
                          <h3 className="font-semibold text-slate-800 text-base leading-snug">
                            {cust.name}
                          </h3>
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {cust.phone}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Active Status Badge if currently washing */}
                    {cust.hasActiveOrder && (
                      <div className="mb-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Sparkles className="w-3 h-3" />
                          Sedang Ada Cucian
                        </span>
                      </div>
                    )}

                    {/* Stats Grid */}
                    <div className="bg-slate-50 rounded-lg p-3 grid grid-cols-3 gap-2 text-center mb-4 border border-slate-100">
                      <div>
                        <p className="text-[10px] text-slate-400 font-medium">FREKUENSI</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">
                          {cust.orderCount}x
                        </p>
                        <p className="text-[10px] text-slate-500">cuci</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-medium">TOTAL BERAT</p>
                        <p className="text-sm font-bold text-slate-800 mt-0.5">
                          {cust.totalKg.toFixed(1)}
                        </p>
                        <p className="text-[10px] text-slate-500">kg</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 font-medium">TOTAL BELANJA</p>
                        <p className="text-xs font-bold text-emerald-600 mt-1 truncate">
                          {formatRupiah(cust.totalSpent)}
                        </p>
                      </div>
                    </div>

                    {/* Address & Last Visit */}
                    <div className="space-y-1 text-xs text-slate-500 mb-4">
                      {cust.address && (
                        <p className="flex items-start gap-1.5 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="truncate">{cust.address}</span>
                        </p>
                      )}
                      <p className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        {cust.lastOrderDate ? `Terakhir cuci: ${formatDate(cust.lastOrderDate)}` : 'Belum ada transaksi'}
                      </p>
                    </div>
                  </div>

                  {/* Bottom Actions */}
                  <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                    <button
                      onClick={() => handleOpenWhatsApp(cust)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Chat WhatsApp
                    </button>

                    {cust.orders.length > 0 && (
                      <button
                        onClick={() => setSelectedCustomer(cust)}
                        className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg text-xs font-medium bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border border-cyan-200 transition-colors"
                      >
                        <History className="w-3.5 h-3.5" />
                        Riwayat ({cust.orders.length})
                      </button>
                    )}

                    {onNewOrderForCustomer && (
                      <button
                        onClick={() => onNewOrderForCustomer({ name: cust.name, phone: cust.phone, address: cust.address })}
                        className="inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
                        title="Buat Order Baru"
                      >
                        <Plus className="w-3.5 h-3.5 text-slate-600" />
                        Order
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
            <PaginationBar
              currentPage={currentPage}
              totalPages={totalServerPages}
              totalItems={totalServerCustomers}
              itemsPerPage={itemsPerPage}
              itemCountOnPage={displayedCustomers.length}
              onPageChange={setCurrentPage}
              isLoading={isLoadingServerCustomers}
              entityName="pelanggan"
            />
          </div>
        </div>
      )}

      {/* Customer Order History Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-cyan-600 text-white font-bold flex items-center justify-center text-sm shadow-sm">
                  {getCustomerInitials(selectedCustomer.name)}
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">
                    {selectedCustomer.name}
                  </h3>
                  <p className="text-xs text-slate-500 flex items-center gap-2">
                    <span>{selectedCustomer.phone}</span>
                    <span>•</span>
                    <span>Total {selectedCustomer.orderCount} transaksi ({formatRupiah(selectedCustomer.totalSpent)})</span>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedCustomer(null)}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Order List */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Daftar Riwayat Order Pelanggan
              </h4>

              {selectedCustomer.orders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 rounded-xl border border-slate-200 hover:border-cyan-400 transition-all bg-white hover:bg-cyan-50/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">
                        {ord.invoiceNo}
                      </span>
                      {getStatusBadge(ord.status)}
                      <span
                        className={`text-xs px-2 py-0.5 rounded font-medium ${
                          ord.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ord.paymentStatus === 'paid' ? 'Lunas' : 'Belum Lunas'}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-800">
                      {ord.serviceName}
                    </p>

                    <p className="text-xs text-slate-500 flex items-center gap-3">
                      <span>Berat: <strong>{ord.weightKg} kg</strong></span>
                      <span>•</span>
                      <span>Tgl: {formatDate(ord.createdAt)}</span>
                      {ord.isExpress && (
                        <>
                          <span>•</span>
                          <span className="text-amber-600 font-medium">⚡ Kilat Express</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                    <p className="text-base font-bold text-emerald-600">
                      {formatRupiah(ord.totalAmount)}
                    </p>

                    <button
                      onClick={() => {
                        setSelectedCustomer(null);
                        onSelectOrder(ord);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 hover:text-cyan-800 bg-cyan-50 hover:bg-cyan-100 px-2.5 py-1.5 rounded-lg transition-colors"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Lihat Nota
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleOpenWhatsApp(selectedCustomer)}
                  className="inline-flex items-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Chat WhatsApp
                </button>

                {onNewOrderForCustomer && (
                  <button
                    onClick={() => {
                      const cust = {
                        name: selectedCustomer.name,
                        phone: selectedCustomer.phone,
                        address: selectedCustomer.address,
                      };
                      setSelectedCustomer(null);
                      onNewOrderForCustomer(cust);
                    }}
                    className="inline-flex items-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors shadow-xs cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Buat Order Cucian
                  </button>
                )}
              </div>

              <button
                onClick={() => setSelectedCustomer(null)}
                className="py-2 px-4 rounded-lg text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
