import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  DollarSign,
  Download,
  Printer,
  Calendar,
  Filter,
  CreditCard,
  Banknote,
  Scale,
  Receipt,
  FileSpreadsheet,
  CheckCircle2,
  Clock,
  AlertCircle,
  Package,
  Layers,
  ShoppingBag,
  ArrowUpRight,
  ChevronDown,
  Sparkles,
  Search,
  X,
  Building,
  Wallet,
  TrendingDown,
  Loader2,
  Bluetooth,
} from 'lucide-react';
import { exportFinancialReportToExcel } from '../../services/excelExportService';
import { printerService, PrinterState } from '../../services/printerService';
import { notify } from '../../services/notification';
import { PaginationBar } from '../common/PaginationBar';
import {
  LaundryOrder,
  InventoryItem,
  StoreProfile,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  DailyExpense,
} from '../../types';
import {
  formatRupiah,
  formatDate,
  formatDateTime,
  toLocalDateString,
} from '../../utils/formatters';

interface FinancialReportsTabProps {
  orders: LaundryOrder[];
  inventory: InventoryItem[];
  storeProfile: StoreProfile;
  onSelectOrder: (order: LaundryOrder) => void;
  expenses?: DailyExpense[];
}

type PeriodPreset = 'today' | 'yesterday' | 'last7days' | 'thisMonth' | 'lastMonth' | 'custom';

// Helper to categorize retail items into standard retail groups (Beverage, Soap, Snack, Others)
const classifyRetailCategory = (category?: string, name?: string): { key: 'beverage' | 'soap' | 'snack' | 'other'; label: string; icon: string } => {
  const c = (category || '').toLowerCase();
  const n = (name || '').toLowerCase();

  // 1. Minuman & Minuman Dingin
  if (
    c === 'beverage' || c === 'minuman' || c === 'drink' ||
    n.includes('aqua') || n.includes('le minerale') || n.includes('minerale') ||
    n.includes('teh') || n.includes('kopi') || n.includes('larutan') ||
    n.includes('pocari') || n.includes('cola') || n.includes('fanta') ||
    n.includes('sprite') || n.includes('air mineral') || n.includes('jus') ||
    n.includes('nutrisari') || n.includes('nescafe') || n.includes('susu') ||
    n.includes('frestea') || n.includes('pucuk') || n.includes('cleo') ||
    n.includes('oasis') || n.includes('ades') || n.includes('minuman')
  ) {
    return { key: 'beverage', label: 'Minuman & Minuman Dingin', icon: '🥤' };
  }

  // 2. Sabun & Deterjen Retail
  if (
    c === 'soap' || c === 'sabun' || c === 'detergent' || c === 'parfum' ||
    n.includes('sabun') || n.includes('deterjen') || n.includes('detergent') ||
    n.includes('parfum') || n.includes('pewangi') || n.includes('pelicin') ||
    n.includes('downy') || n.includes('molto') || n.includes('rinso') ||
    n.includes('daia') || n.includes('boom') || n.includes('attack') ||
    n.includes('softergent') || n.includes('vanish') || n.includes('soklin') ||
    n.includes('kispray')
  ) {
    return { key: 'soap', label: 'Sabun & Deterjen Retail', icon: '🧼' };
  }

  // 3. Makanan & Snack
  if (
    c === 'snack' || c === 'food' || c === 'makanan' ||
    n.includes('snack') || n.includes('makanan') || n.includes('chiki') ||
    n.includes('oreo') || n.includes('mie') || n.includes('indomie') ||
    n.includes('pop mie') || n.includes('biskuit') || n.includes('roti') ||
    n.includes('wafer') || n.includes('keripik') || n.includes('taro')
  ) {
    return { key: 'snack', label: 'Makanan & Snack', icon: '🍿' };
  }

  // 4. Barang Retail Lainnya
  return { key: 'other', label: 'Barang Retail Lainnya', icon: '📦' };
};

export const FinancialReportsTab: React.FC<FinancialReportsTabProps> = ({
  orders,
  inventory,
  storeProfile,
  onSelectOrder,
  expenses = [],
}) => {
  // Period filter states
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('thisMonth');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return toLocalDateString(firstDay);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    return toLocalDateString();
  });

  // Additional filter states
  const [filterPaymentStatus, setFilterPaymentStatus] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [filterPaymentMethod, setFilterPaymentMethod] = useState<'all' | PaymentMethod>('all');
  const [filterServiceType, setFilterServiceType] = useState<'all' | 'laundry' | 'retail'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 15;

  useEffect(() => {
    setCurrentPage(1);
  }, [
    periodPreset,
    customStartDate,
    customEndDate,
    filterPaymentStatus,
    filterPaymentMethod,
    filterServiceType,
    searchQuery,
  ]);

  // Shift Closing Slip Modal state & Bluetooth state
  const [showClosingSlip, setShowClosingSlip] = useState<boolean>(false);
  const [closingScope, setClosingScope] = useState<'today' | 'period'>('today');
  const [printerState, setPrinterState] = useState<PrinterState>(() => printerService.getState());
  const [isBluetoothPrinting, setIsBluetoothPrinting] = useState<boolean>(false);

  React.useEffect(() => {
    const unsub = printerService.subscribe((state) => {
      setPrinterState(state);
    });
    return unsub;
  }, []);

  // Calculate Date Bounds
  const { dateStart, dateEnd, periodLabel } = useMemo(() => {
    const now = new Date();
    let start: Date;
    let end: Date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    let label = '';

    switch (periodPreset) {
      case 'today': {
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
        label = `Hari Ini (${formatDate(start)})`;
        break;
      }
      case 'yesterday': {
        const y = new Date(now);
        y.setDate(y.getDate() - 1);
        start = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 0, 0, 0, 0);
        end = new Date(y.getFullYear(), y.getMonth(), y.getDate(), 23, 59, 59, 999);
        label = `Kemarin (${formatDate(start)})`;
        break;
      }
      case 'last7days': {
        start = new Date(now);
        start.setDate(start.getDate() - 6);
        start.setHours(0, 0, 0, 0);
        label = `7 Hari Terakhir (${formatDate(start)} - ${formatDate(end)})`;
        break;
      }
      case 'thisMonth': {
        start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        label = `Bulan Ini (${start.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })})`;
        break;
      }
      case 'lastMonth': {
        start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
        end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
        label = `Bulan Lalu (${start.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })})`;
        break;
      }
      case 'custom': {
        const [sy, sm, sd] = (customStartDate || '2026-01-01').split('-').map(Number);
        const [ey, em, ed] = (customEndDate || '2026-12-31').split('-').map(Number);
        start = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
        end = new Date(ey, em - 1, ed, 23, 59, 59, 999);
        label = `${formatDate(start)} s/d ${formatDate(end)}`;
        break;
      }
      default: {
        start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
        label = 'Periode Terpilih';
      }
    }

    return { dateStart: start, dateEnd: end, periodLabel: label };
  }, [periodPreset, customStartDate, customEndDate]);

  // Orders strictly within the selected date bounds (unaffected by table search/filter)
  const periodOrders = useMemo(() => {
    return orders.filter((order) => {
      const orderDate = new Date(order.createdAt);
      if (orderDate < dateStart || orderDate > dateEnd) return false;
      if (order.status === 'canceled') return false;
      return true;
    });
  }, [orders, dateStart, dateEnd]);

  // Filter Orders for Table View based on payment, service type, and search query
  const filteredOrders = useMemo(() => {
    return periodOrders.filter((order) => {
      // Filter Payment Status
      if (filterPaymentStatus !== 'all' && order.paymentStatus !== filterPaymentStatus) {
        return false;
      }

      // Filter Payment Method
      if (filterPaymentMethod !== 'all' && order.paymentMethod !== filterPaymentMethod) {
        return false;
      }

      // Filter Service Type (laundry vs pure retail)
      const isRetailPure = order.serviceType === 'custom' && (!order.weightKg || order.weightKg === 0);
      if (filterServiceType === 'laundry' && isRetailPure) return false;
      if (filterServiceType === 'retail' && !isRetailPure) return false;

      // Filter Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchInvoice = order.invoiceNo.toLowerCase().includes(q);
        const matchCustomer = order.customerName.toLowerCase().includes(q);
        const matchPhone = (order.customerPhone || '').includes(q);
        const matchService = (order.serviceName || '').toLowerCase().includes(q);
        if (!matchInvoice && !matchCustomer && !matchPhone && !matchService) return false;
      }

      return true;
    });
  }, [
    periodOrders,
    filterPaymentStatus,
    filterPaymentMethod,
    filterServiceType,
    searchQuery,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / itemsPerPage));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(start, start + itemsPerPage);
  }, [filteredOrders, currentPage, itemsPerPage]);

  // Filter Expenses in Period
  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const expDate = new Date(exp.date ? `${exp.date}T00:00:00` : exp.createdAt);
      return expDate >= dateStart && expDate <= dateEnd;
    });
  }, [expenses, dateStart, dateEnd]);

  // Calculate High-level Financial Metrics (based on periodOrders for accurate store reporting)
  const metrics = useMemo(() => {
    let totalGrossRevenue = 0;      // Total nilai tagihan
    let totalRealCashIn = 0;         // Uang masuk fisik/real
    let totalUnpaidReceivables = 0;  // Piutang (belum lunas)
    let totalLaundryKg = 0;          // Total berat cucian
    let totalLaundryRevenue = 0;     // Omset laundry
    let totalRetailRevenue = 0;      // Omset retail barang
    let totalOrdersCount = periodOrders.length;
    let paidOrdersCount = 0;
    let unpaidOrdersCount = 0;

    let cashAmount = 0;
    let qrisAmount = 0;
    let transferAmount = 0;

    // Service Breakdown
    const serviceBreakdownMap = new Map<string, { count: number; kg: number; revenue: number }>();

    // Granular Retail Categories & Products Breakdown
    const retailCategoryMap = new Map<string, {
      key: 'beverage' | 'soap' | 'snack' | 'other';
      label: string;
      icon: string;
      totalQty: number;
      totalRevenue: number;
      totalCost: number;
    }>([
      ['beverage', { key: 'beverage', label: 'Minuman & Minuman Dingin', icon: '🥤', totalQty: 0, totalRevenue: 0, totalCost: 0 }],
      ['soap', { key: 'soap', label: 'Sabun & Deterjen Retail', icon: '🧼', totalQty: 0, totalRevenue: 0, totalCost: 0 }],
      ['snack', { key: 'snack', label: 'Makanan & Snack', icon: '🍿', totalQty: 0, totalRevenue: 0, totalCost: 0 }],
      ['other', { key: 'other', label: 'Barang Retail Lainnya', icon: '📦', totalQty: 0, totalRevenue: 0, totalCost: 0 }],
    ]);

    const retailProductMap = new Map<string, {
      itemId: string;
      name: string;
      categoryLabel: string;
      quantity: number;
      revenue: number;
      cost: number;
    }>();

    let totalRetailItemsCount = 0;
    let totalRetailCost = 0;

    // Estimate COGS (HPP) for retail items & soap
    let estimatedHppTotal = 0;
    const inventoryMap = new Map<string, InventoryItem>();
    inventory.forEach((i) => inventoryMap.set(i.id, i));

    periodOrders.forEach((order) => {
      totalGrossRevenue += order.totalAmount;

      if (order.paymentStatus === 'paid') {
        paidOrdersCount += 1;
        totalRealCashIn += order.totalAmount;

        // Breakdown payment method for actual collected money
        if (order.paymentMethod === 'cash') cashAmount += order.totalAmount;
        else if (order.paymentMethod === 'qris') qrisAmount += order.totalAmount;
        else if (order.paymentMethod === 'transfer') transferAmount += order.totalAmount;
      } else {
        unpaidOrdersCount += 1;
        // If unpaid, amountPaid might be partial DP or 0
        const received = order.amountPaid || 0;
        const remaining = Math.max(0, order.totalAmount - received);
        totalRealCashIn += received;
        totalUnpaidReceivables += remaining;

        if (received > 0) {
          if (order.paymentMethod === 'cash') cashAmount += received;
          else if (order.paymentMethod === 'qris') qrisAmount += received;
          else if (order.paymentMethod === 'transfer') transferAmount += received;
        }
      }

      // Weight & Laundry vs Retail
      totalLaundryKg += order.weightKg || 0;
      totalRetailRevenue += order.retailTotal || 0;
      totalLaundryRevenue += (order.totalAmount - (order.retailTotal || 0));

      // Service breakdown aggregation
      const svcName = order.serviceName || 'Layanan Umum';
      const curSvc = serviceBreakdownMap.get(svcName) || { count: 0, kg: 0, revenue: 0 };
      curSvc.count += 1;
      curSvc.kg += order.weightKg || 0;
      curSvc.revenue += order.baseAmount + (order.soapFee || 0) + (order.expressFee || 0) + (order.dropOffFee || 0);
      serviceBreakdownMap.set(svcName, curSvc);

      // Estimate HPP and track detailed retail breakdown
      if (order.retailItems && order.retailItems.length > 0) {
        order.retailItems.forEach((ritem) => {
          const invItem = inventoryMap.get(ritem.itemId);
          const catInfo = classifyRetailCategory(invItem?.category, ritem.name);
          const itemQty = ritem.quantity || 1;
          const itemRev = ritem.totalPrice || (ritem.unitPrice * itemQty) || 0;
          const unitCost = invItem?.costPrice || 0;
          const itemHpp = unitCost * itemQty;

          estimatedHppTotal += itemHpp;
          totalRetailItemsCount += itemQty;
          totalRetailCost += itemHpp;

          const catObj = retailCategoryMap.get(catInfo.key);
          if (catObj) {
            catObj.totalQty += itemQty;
            catObj.totalRevenue += itemRev;
            catObj.totalCost += itemHpp;
          }

          const prodKey = ritem.itemId || ritem.name;
          const curProd = retailProductMap.get(prodKey) || {
            itemId: ritem.itemId,
            name: ritem.name,
            categoryLabel: catInfo.label,
            quantity: 0,
            revenue: 0,
            cost: 0,
          };
          curProd.quantity += itemQty;
          curProd.revenue += itemRev;
          curProd.cost += itemHpp;
          retailProductMap.set(prodKey, curProd);
        });
      } else if ((order.retailTotal || 0) > 0) {
        totalRetailItemsCount += 1;
        const otherCat = retailCategoryMap.get('other');
        if (otherCat) {
          otherCat.totalQty += 1;
          otherCat.totalRevenue += order.retailTotal || 0;
        }
      }
    });

    let totalPeriodExpenses = 0;
    filteredExpenses.forEach((e) => {
      totalPeriodExpenses += e.amount;
    });

    const netProfit = totalGrossRevenue - totalPeriodExpenses;
    const netCashIn = totalRealCashIn - totalPeriodExpenses;

    // Estimate Gross Profit
    const estimatedGrossProfit = Math.max(0, totalGrossRevenue - estimatedHppTotal);

    const serviceBreakdown = Array.from(serviceBreakdownMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.revenue - a.revenue);

    const retailCategoryBreakdown = Array.from(retailCategoryMap.values()).map((cat) => ({
      ...cat,
      profit: Math.max(0, cat.totalRevenue - cat.totalCost),
      percentage: totalRetailRevenue > 0 ? (cat.totalRevenue / totalRetailRevenue) * 100 : 0,
    }));

    const topRetailProducts = Array.from(retailProductMap.values())
      .map((p) => ({
        ...p,
        profit: Math.max(0, p.revenue - p.cost),
        marginPercent: p.revenue > 0 ? ((p.revenue - p.cost) / p.revenue) * 100 : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const totalRetailProfit = Math.max(0, totalRetailRevenue - totalRetailCost);
    const retailMarginPercent = totalRetailRevenue > 0 ? (totalRetailProfit / totalRetailRevenue) * 100 : 0;

    return {
      totalGrossRevenue,
      totalRealCashIn,
      totalUnpaidReceivables,
      totalLaundryKg,
      totalLaundryRevenue,
      totalRetailRevenue,
      totalRetailItemsCount,
      totalRetailCost,
      totalRetailProfit,
      retailMarginPercent,
      retailCategoryBreakdown,
      topRetailProducts,
      totalOrdersCount,
      paidOrdersCount,
      unpaidOrdersCount,
      cashAmount,
      qrisAmount,
      transferAmount,
      estimatedHppTotal,
      estimatedGrossProfit,
      serviceBreakdown,
      totalPeriodExpenses,
      netProfit,
      netCashIn,
    };
  }, [periodOrders, inventory, filteredExpenses]);

  // Today's shift data for cashier closing (independent of page period filter)
  const todayShiftData = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    const todayOrders = orders.filter((o) => {
      if (o.status === 'canceled') return false;
      const d = new Date(o.createdAt);
      return d >= startOfToday && d <= endOfToday;
    });

    const todayExpenses = expenses.filter((e) => {
      const d = new Date(e.date ? `${e.date}T00:00:00` : e.createdAt);
      return d >= startOfToday && d <= endOfToday;
    });

    let totalGrossRevenue = 0;
    let totalRealCashIn = 0;
    let totalUnpaidReceivables = 0;
    let totalLaundryKg = 0;
    let cashAmount = 0;
    let qrisAmount = 0;
    let transferAmount = 0;

    todayOrders.forEach((order) => {
      totalGrossRevenue += order.totalAmount;
      if (order.paymentStatus === 'paid') {
        totalRealCashIn += order.totalAmount;
        if (order.paymentMethod === 'cash') cashAmount += order.totalAmount;
        else if (order.paymentMethod === 'qris') qrisAmount += order.totalAmount;
        else if (order.paymentMethod === 'transfer') transferAmount += order.totalAmount;
      } else {
        const received = order.amountPaid || 0;
        totalRealCashIn += received;
        totalUnpaidReceivables += Math.max(0, order.totalAmount - received);
        if (received > 0) {
          if (order.paymentMethod === 'cash') cashAmount += received;
          else if (order.paymentMethod === 'qris') qrisAmount += received;
          else if (order.paymentMethod === 'transfer') transferAmount += received;
        }
      }
      totalLaundryKg += order.weightKg || 0;
    });

    const totalPeriodExpenses = todayExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netProfit = totalGrossRevenue - totalPeriodExpenses;
    const netCashIn = totalRealCashIn - totalPeriodExpenses;
    const cashBalanceInDrawer = cashAmount - totalPeriodExpenses;

    return {
      periodLabel: `Hari Ini (${formatDate(startOfToday)})`,
      totalOrdersCount: todayOrders.length,
      totalLaundryKg,
      totalGrossRevenue,
      totalRealCashIn,
      totalPeriodExpenses,
      netProfit,
      netCashIn,
      totalUnpaidReceivables,
      cashAmount,
      qrisAmount,
      transferAmount,
      cashBalanceInDrawer,
    };
  }, [orders, expenses]);

  const periodClosingData = useMemo(() => {
    const cashBalanceInDrawer = metrics.cashAmount - metrics.totalPeriodExpenses;
    return {
      periodLabel,
      totalOrdersCount: metrics.totalOrdersCount,
      totalLaundryKg: metrics.totalLaundryKg,
      totalGrossRevenue: metrics.totalGrossRevenue,
      totalRealCashIn: metrics.totalRealCashIn,
      totalPeriodExpenses: metrics.totalPeriodExpenses,
      netProfit: metrics.netProfit,
      netCashIn: metrics.netCashIn,
      totalUnpaidReceivables: metrics.totalUnpaidReceivables,
      cashAmount: metrics.cashAmount,
      qrisAmount: metrics.qrisAmount,
      transferAmount: metrics.transferAmount,
      cashBalanceInDrawer,
    };
  }, [periodLabel, metrics]);

  const activeClosingData = closingScope === 'today' ? todayShiftData : periodClosingData;

  // Excel (.xlsx) Multi-Sheet Export State & Handler
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);

  const handleExportExcel = async () => {
    if (filteredOrders.length === 0 && filteredExpenses.length === 0) {
      notify('info', 'Data Tidak Ditemukan', 'Tidak ada data transaksi atau pengeluaran pada periode ini untuk diexport.');
      return;
    }

    setIsExportingExcel(true);
    try {
      await exportFinancialReportToExcel({
        orders: filteredOrders,
        expenses: filteredExpenses,
        metrics,
        periodLabel,
        storeProfile,
      });
      notify(
        'success',
        'Export Excel Berhasil',
        `File rekap multi-sheet periode ${periodLabel} berhasil diunduh.`
      );
    } catch (err: any) {
      console.error('[Export Excel Error]:', err);
      notify(
        'error',
        'Gagal Export Excel',
        err?.message || 'Terjadi kesalahan saat memproses file Excel.'
      );
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Export to Excel / CSV with UTF-8 BOM
  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      alert('Tidak ada transaksi pada filter periode ini untuk diexport.');
      return;
    }

    const headers = [
      'No. Nota',
      'Tanggal Transaksi',
      'Nama Pelanggan',
      'No. Telepon',
      'Alamat',
      'Jenis Layanan',
      'Berat (Kg)',
      'Tarif Dasar (Rp)',
      'Biaya Sabun (Rp)',
      'Biaya Antar/Jemput (Rp)',
      'Biaya Kilat Express (Rp)',
      'Item Retail / Minuman',
      'Total Retail (Rp)',
      'Diskon (Rp)',
      'Total Biaya (Rp)',
      'Metode Pembayaran',
      'Status Pembayaran',
      'Jumlah Diterima (Rp)',
      'Sisa Piutang (Rp)',
      'Status Pengerjaan',
      'Catatan',
    ];

    const escapeCsv = (str: string | number | undefined | null) => {
      if (str === undefined || str === null) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = filteredOrders.map((ord) => {
      const retailDetails = (ord.retailItems || [])
        .map((it) => `${it.name} (${it.quantity}x)`)
        .join('; ');

      const sisaPiutang = ord.paymentStatus === 'paid' ? 0 : Math.max(0, ord.totalAmount - (ord.amountPaid || 0));

      return [
        escapeCsv(ord.invoiceNo),
        escapeCsv(formatDateTime(ord.createdAt)),
        escapeCsv(ord.customerName),
        escapeCsv(ord.customerPhone),
        escapeCsv(ord.customerAddress || '-'),
        escapeCsv(ord.serviceName),
        escapeCsv(ord.weightKg || 0),
        escapeCsv(ord.baseAmount || 0),
        escapeCsv(ord.soapFee || 0),
        escapeCsv(ord.dropOffFee || 0),
        escapeCsv(ord.expressFee || 0),
        escapeCsv(retailDetails || '-'),
        escapeCsv(ord.retailTotal || 0),
        escapeCsv(ord.discount || 0),
        escapeCsv(ord.totalAmount || 0),
        escapeCsv(ord.paymentMethod.toUpperCase()),
        escapeCsv(ord.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM LUNAS'),
        escapeCsv(ord.amountPaid || 0),
        escapeCsv(sisaPiutang),
        escapeCsv(ord.status.toUpperCase()),
        escapeCsv(ord.notes || '-'),
      ].join(',');
    });

    // Add summary row at the bottom
    const summaryRow = [
      escapeCsv('TOTAL REKAP'),
      escapeCsv(periodLabel),
      escapeCsv(`Total ${filteredOrders.length} Pesanan`),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(metrics.totalLaundryKg),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(metrics.totalRetailRevenue),
      escapeCsv(''),
      escapeCsv(metrics.totalGrossRevenue),
      escapeCsv(''),
      escapeCsv(''),
      escapeCsv(metrics.totalRealCashIn),
      escapeCsv(metrics.totalUnpaidReceivables),
      escapeCsv(''),
      escapeCsv(''),
    ].join(',');

    // UTF-8 BOM so Excel opens with proper Indonesian formatting
    const csvContent = '\uFEFF' + [headers.join(','), ...rows, summaryRow].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const cleanPeriod = periodLabel.replace(/[/\\?%*:|"<>]/g, '-').slice(0, 30);
    link.download = `Rekap_Keuangan_Washly_${cleanPeriod}_${toLocalDateString()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Trigger standard window print for A4 report (suppresses thermal closing slip)
  const handlePrintReport = () => {
    document.body.classList.add('print-a4-report');
    const cleanup = () => {
      document.body.classList.remove('print-a4-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 2000);
  };

  // Trigger browser print for thermal closing slip (suppresses printable-report from overlapping)
  const handleSystemPrintClosingSlip = () => {
    document.body.classList.add('print-thermal-closing');
    const styleEl = document.createElement('style');
    styleEl.id = 'thermal-print-page-style';
    styleEl.innerHTML = '@media print { @page { size: 58mm auto !important; margin: 0 !important; } }';
    document.head.appendChild(styleEl);

    const cleanup = () => {
      document.body.classList.remove('print-thermal-closing');
      styleEl.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 2000);
  };

  // Trigger Bluetooth Eppos direct print for closing shift receipt
  const handleBluetoothPrintClosingSlip = async () => {
    setIsBluetoothPrinting(true);
    try {
      if (!printerService.isConnected()) {
        await printerService.connect();
      }
      await printerService.printClosingSlipReceipt({
        storeProfile,
        periodLabel: activeClosingData.periodLabel,
        printTime: formatDateTime(new Date()),
        totalOrdersCount: activeClosingData.totalOrdersCount,
        totalLaundryKg: activeClosingData.totalLaundryKg,
        totalGrossRevenue: activeClosingData.totalGrossRevenue,
        totalRealCashIn: activeClosingData.totalRealCashIn,
        totalPeriodExpenses: activeClosingData.totalPeriodExpenses,
        netCashIn: activeClosingData.netCashIn,
        netProfit: activeClosingData.netProfit,
        totalUnpaidReceivables: activeClosingData.totalUnpaidReceivables,
        cashAmount: activeClosingData.cashAmount,
        qrisAmount: activeClosingData.qrisAmount,
        transferAmount: activeClosingData.transferAmount,
        cashBalanceInDrawer: activeClosingData.cashBalanceInDrawer,
      });
      notify('success', 'Struk Dicetak', 'Struk tutup kasir berhasil dikirim ke printer thermal Eppos.');
    } catch (err: any) {
      console.error('[Bluetooth Closing Slip Error]:', err);
      notify('error', 'Gagal Mencetak', err?.message || 'Pastikan printer Bluetooth Eppos aktif dan terhubung.');
    } finally {
      setIsBluetoothPrinting(false);
    }
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'received':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">Antrean</span>;
      case 'washing':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-100 text-cyan-800 border border-cyan-200">Cuci</span>;
      case 'drying':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">Pengeringan</span>;
      case 'ironing':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">Setrika</span>;
      case 'ready':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">Siap Ambil</span>;
      case 'completed':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">Selesai</span>;
      case 'canceled':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200">Batal</span>;
      default:
        return null;
    }
  };

  return (
    <div>
      {/* 1. Printable A4 Document View (Visible ONLY when printing / print preview) */}
      <div id="printable-report" className="hidden print:block font-sans text-slate-900 w-full">
        <div className="w-full space-y-3.5">
          {/* Header Section (Unbreakable) */}
          <div className="break-inside-avoid border-b-2 border-slate-900 pb-3">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-xl font-black uppercase tracking-tight text-slate-900">
                  {storeProfile.storeName || 'WASHLY LAUNDRY & CARE'}
                </h1>
                {storeProfile.tagline && (
                  <p className="text-xs text-slate-600 font-medium">{storeProfile.tagline}</p>
                )}
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {storeProfile.address} {storeProfile.phone ? `• WA: ${storeProfile.phone}` : ''}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block px-2.5 py-1 bg-slate-900 text-white font-black text-xs uppercase tracking-wider rounded">
                  LAPORAN TUTUP KASIR / SHIFT
                </span>
                <p className="text-[11px] text-slate-700 font-semibold mt-1">
                  Periode: <strong className="text-slate-900">{periodLabel}</strong>
                </p>
                <p className="text-[10px] text-slate-400">
                  Waktu Cetak: {formatDateTime(new Date())}
                </p>
              </div>
            </div>
          </div>

          {/* Ringkasan Omset & Pengeluaran Kas (KPI Cards - Unbreakable) */}
          <div className="break-inside-avoid grid grid-cols-4 gap-2 text-center">
            <div className="p-2 border border-slate-300 rounded bg-slate-50">
              <span className="text-[10px] uppercase font-bold text-slate-600 block">TOTAL OMZET KOTOR</span>
              <span className="text-sm font-black text-slate-900 block mt-0.5">{formatRupiah(metrics.totalGrossRevenue)}</span>
            </div>
            <div className="p-2 border border-slate-300 rounded bg-slate-50">
              <span className="text-[10px] uppercase font-bold text-slate-600 block">UANG DITERIMA</span>
              <span className="text-sm font-black text-emerald-800 block mt-0.5">{formatRupiah(metrics.totalRealCashIn)}</span>
            </div>
            <div className="p-2 border border-slate-300 rounded bg-slate-50">
              <span className="text-[10px] uppercase font-bold text-slate-600 block">PENGELUARAN KAS</span>
              <span className="text-sm font-black text-rose-700 block mt-0.5">-{formatRupiah(metrics.totalPeriodExpenses)}</span>
            </div>
            <div className="p-2 border border-slate-300 rounded bg-slate-50">
              <span className="text-[10px] uppercase font-bold text-slate-600 block">ARUS KAS BERSIH</span>
              <span className={`text-sm font-black block mt-0.5 ${metrics.netCashIn < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                {formatRupiah(metrics.netCashIn)}
              </span>
            </div>
          </div>

          {/* Rincian Kas Laci & Pembayaran Digital (Structured Summary Table - Unbreakable) */}
          <div className="break-inside-avoid border border-slate-300 rounded overflow-hidden">
            <table className="w-full text-xs border-collapse">
              <tbody>
                <tr className="border-b border-slate-200 bg-slate-100 font-bold text-[10px] text-slate-700 uppercase">
                  <td colSpan={2} className="p-1.5 border-r border-slate-300 w-1/2">
                    REKONSILIASI KAS FISIK DI LACI (CASH DRAWER)
                  </td>
                  <td colSpan={2} className="p-1.5 w-1/2">
                    SALURAN NON-TUNAI (DIGITAL) & PIUTANG
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-1.5 font-semibold text-slate-700 w-1/4">1. Kas Tunai Masuk:</td>
                  <td className="p-1.5 text-right font-bold text-emerald-800 w-1/4 border-r border-slate-300">
                    {formatRupiah(metrics.cashAmount)}
                  </td>
                  <td className="p-1.5 font-semibold text-slate-700 w-1/4">• QRIS (Digital):</td>
                  <td className="p-1.5 text-right font-semibold text-slate-900 w-1/4">
                    {formatRupiah(metrics.qrisAmount)}
                  </td>
                </tr>
                <tr className="border-b border-slate-200">
                  <td className="p-1.5 font-semibold text-slate-700">2. Pengeluaran Kas Tunai:</td>
                  <td className="p-1.5 text-right font-bold text-rose-700 border-r border-slate-300">
                    -{formatRupiah(metrics.totalPeriodExpenses)}
                  </td>
                  <td className="p-1.5 font-semibold text-slate-700">• Transfer Bank:</td>
                  <td className="p-1.5 text-right font-semibold text-slate-900">
                    {formatRupiah(metrics.transferAmount)}
                  </td>
                </tr>
                <tr className="border-b border-slate-200 bg-slate-50/60 font-bold">
                  <td className="p-1.5 text-slate-900">Sisa Kas Fisik di Laci:</td>
                  <td className={`p-1.5 text-right border-r border-slate-300 ${metrics.cashAmount - metrics.totalPeriodExpenses < 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
                    {formatRupiah(metrics.cashAmount - metrics.totalPeriodExpenses)}
                  </td>
                  <td className="p-1.5 text-slate-900">Total Non-Tunai:</td>
                  <td className="p-1.5 text-right text-slate-900">
                    {formatRupiah(metrics.qrisAmount + metrics.transferAmount)}
                  </td>
                </tr>
                <tr className="bg-slate-50/40 text-[11px]">
                  <td className="p-1.5 font-semibold text-slate-600">Total Cucian Fisik:</td>
                  <td className="p-1.5 text-right font-bold text-slate-800 border-r border-slate-300">
                    {metrics.totalLaundryKg.toFixed(1)} Kg ({metrics.totalOrdersCount} Nota)
                  </td>
                  <td className="p-1.5 font-semibold text-amber-800">Sisa Piutang Belum Lunas:</td>
                  <td className="p-1.5 text-right font-bold text-amber-800">
                    {formatRupiah(metrics.totalUnpaidReceivables)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Tabel Rincian Transaksi */}
          <div>
            <div className="flex justify-between items-center mb-1 text-[11px] font-bold text-slate-900">
              <span className="uppercase tracking-wide">RINCIAN DAFTAR TRANSAKSI ({filteredOrders.length} Pesanan)</span>
              <span>Berat Cucian: {metrics.totalLaundryKg.toFixed(1)} kg</span>
            </div>
            <table className="w-full text-left print-table">
              <thead>
                <tr className="bg-slate-200 text-slate-900 font-bold uppercase tracking-tight text-[8.5pt]">
                  <th style={{ width: '4%' }} className="text-center">No</th>
                  <th style={{ width: '15%' }}>No. Nota</th>
                  <th style={{ width: '14%' }}>Waktu</th>
                  <th style={{ width: '18%' }}>Pelanggan</th>
                  <th style={{ width: '20%' }}>Layanan / Item</th>
                  <th style={{ width: '7%' }} className="text-center">Berat</th>
                  <th style={{ width: '12%' }} className="text-right">Tagihan</th>
                  <th style={{ width: '10%' }} className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-4 text-center text-slate-500 italic">
                      Tidak ada transaksi pada periode ini.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord, idx) => (
                    <tr key={ord.id}>
                      <td className="text-center font-mono text-[8pt]">{idx + 1}</td>
                      <td className="font-mono font-bold text-[8pt]">{ord.invoiceNo}</td>
                      <td className="whitespace-nowrap text-[8pt]">{formatDateTime(ord.createdAt)}</td>
                      <td className="font-semibold">{ord.customerName}</td>
                      <td>{ord.serviceName}</td>
                      <td className="text-center whitespace-nowrap">{ord.weightKg > 0 ? `${ord.weightKg} kg` : '-'}</td>
                      <td className="text-right font-bold whitespace-nowrap">{formatRupiah(ord.totalAmount)}</td>
                      <td className="text-center font-bold text-[8pt]">
                        {ord.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                  <td colSpan={5} className="text-right">TOTAL KESELURUHAN:</td>
                  <td className="text-center whitespace-nowrap">{metrics.totalLaundryKg.toFixed(1)} kg</td>
                  <td className="text-right whitespace-nowrap text-emerald-800">{formatRupiah(metrics.totalGrossRevenue)}</td>
                  <td className="text-center text-[7.5pt] whitespace-nowrap">
                    Masuk: {formatRupiah(metrics.totalRealCashIn)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Tanda Tangan Serah Terima Kasir (Unbreakable) */}
          <div className="break-inside-avoid grid grid-cols-2 gap-8 pt-6 text-center text-xs">
            <div>
              <p className="text-slate-600 font-semibold">Kasir Bertugas / Shift</p>
              <div className="h-14"></div>
              <p className="font-bold border-t border-slate-400 pt-1 w-48 mx-auto">( ........................................ )</p>
            </div>
            <div>
              <p className="text-slate-600 font-semibold">Supervisor / Pengelola</p>
              <div className="h-14"></div>
              <p className="font-bold border-t border-slate-400 pt-1 w-48 mx-auto">{storeProfile.ownerName || '( ........................................ )'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Interactive Screen UI View (Hidden completely when printing) */}
      <div id="screen-reports-view" className="space-y-6 print:hidden">
        {/* Screen Header & Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 bg-emerald-50 rounded-xl text-emerald-700 border border-emerald-100">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                  Laporan Keuangan & Rekap Transaksi
                </h2>
                <p className="text-xs text-slate-500">
                  Arsip pembukuan kas, omzet, piutang pelanggan, dan export data resmi
                </p>
              </div>
            </div>
          </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Shift Closing Receipt Button (Kasir Closing) */}
          <button
            onClick={() => setShowClosingSlip(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
            title="Cetak struk rekap thermal untuk tutup kasir/shift malam"
          >
            <Receipt className="w-4 h-4 text-slate-600" />
            Struk Tutup Kasir
          </button>

          {/* Print A4 Report */}
          <button
            onClick={handlePrintReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
            title="Cetak format cetak A4 resmi"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            Cetak Laporan
          </button>

          {/* Export Excel (.xlsx Multi-Sheet) */}
          <button
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Unduh laporan komprehensif Excel (Multi-Sheet: Rekap Transaksi, Pengeluaran Harian, Ringkasan Arus Kas)"
          >
            {isExportingExcel ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar (Period & Dropdowns) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-teal-600" />
            <span>Pilih Periode:</span>
          </div>

          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: 'yesterday', label: 'Kemarin' },
              { id: 'last7days', label: '7 Hari Terakhir' },
              { id: 'thisMonth', label: 'Bulan Ini' },
              { id: 'lastMonth', label: 'Bulan Lalu' },
              { id: 'custom', label: 'Kustom Tanggal' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriodPreset(p.id as PeriodPreset)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  periodPreset === p.id
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/60'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range Row (Shown when custom is selected) */}
        {periodPreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3 bg-teal-50/50 rounded-xl border border-teal-100 text-xs">
            <span className="font-semibold text-teal-900">Rentang Tanggal:</span>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-medium">Dari:</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-slate-600 font-medium">Sampai:</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>
          </div>
        )}

        {/* Secondary Filters: Status, Method, Search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {/* Status Bayar */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status Pembayaran</label>
            <select
              value={filterPaymentStatus}
              onChange={(e) => setFilterPaymentStatus(e.target.value as 'all' | 'paid' | 'unpaid')}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="all">Semua Status (Lunas & Belum)</option>
              <option value="paid">Hanya Lunas (Uang Masuk)</option>
              <option value="unpaid">Hanya Belum Lunas (Piutang)</option>
            </select>
          </div>

          {/* Metode Bayar */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Metode Pembayaran</label>
            <select
              value={filterPaymentMethod}
              onChange={(e) => setFilterPaymentMethod(e.target.value as 'all' | PaymentMethod)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="all">Semua Metode Pembayaran</option>
              <option value="cash">Tunai (Cash Fisik)</option>
              <option value="qris">QRIS (Scan Barcode)</option>
              <option value="transfer">Transfer Bank</option>
            </select>
          </div>

          {/* Jenis Transaksi */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kategori Transaksi</label>
            <select
              value={filterServiceType}
              onChange={(e) => setFilterServiceType(e.target.value as 'all' | 'laundry' | 'retail')}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
            >
              <option value="all">Semua Transaksi</option>
              <option value="laundry">Layanan Laundry Saja</option>
              <option value="retail">Penjualan Retail/Minuman Saja</option>
            </select>
          </div>

          {/* Search Input */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cari Nota / Pelanggan</label>
            <div className="relative">
              <input
                type="text"
                placeholder="No nota, nama, HP..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Filter Indicator */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <p>
            Menampilkan data untuk: <strong className="text-slate-800">{periodLabel}</strong> ({filteredOrders.length} transaksi ditemukan)
          </p>
          {(filterPaymentStatus !== 'all' || filterPaymentMethod !== 'all' || filterServiceType !== 'all' || searchQuery) && (
            <button
              onClick={() => {
                setFilterPaymentStatus('all');
                setFilterPaymentMethod('all');
                setFilterServiceType('all');
                setSearchQuery('');
              }}
              className="text-xs text-teal-700 hover:text-teal-900 font-semibold underline cursor-pointer"
            >
              Reset Semua Filter
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards: Executive Financial Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Total Omzet Kotor */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Omzet (Kotor)</span>
            <div className="p-2 bg-emerald-50 rounded-xl text-emerald-700">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2 tracking-tight">
            {formatRupiah(metrics.totalGrossRevenue)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>Laundry: {formatRupiah(metrics.totalLaundryRevenue)}</span>
            <span>Retail: {formatRupiah(metrics.totalRetailRevenue)}</span>
          </div>
        </div>

        {/* Total Pengeluaran Operasional */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-600 uppercase tracking-wider">Pengeluaran Kas</span>
            <div className="p-2 bg-rose-50 rounded-xl text-rose-600">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-rose-600 mt-2 tracking-tight tabular-nums">
            {formatRupiah(metrics.totalPeriodExpenses)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Dari <strong>{filteredExpenses.length}</strong> catatan pengeluaran operasional
          </p>
        </div>

        {/* Pendapatan Bersih (Net Profit) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pendapatan Bersih</span>
            <div
              className={`p-2 rounded-xl ${
                metrics.netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`text-2xl font-black mt-2 tracking-tight tabular-nums ${
              metrics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {formatRupiah(metrics.netProfit)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Omzet dikurangi pengeluaran operasional
          </p>
        </div>

        {/* Total Uang Masuk (Cash In / Lunas) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Uang Masuk Real</span>
            <div className="p-2 bg-emerald-100 rounded-xl text-emerald-800">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-2 tracking-tight">
            {formatRupiah(metrics.totalRealCashIn)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Sudah diterima dari <strong>{metrics.paidOrdersCount}</strong> transaksi lunas
          </p>
        </div>

        {/* Piutang Pelanggan (Belum Lunas) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-700 uppercase tracking-wider">Piutang (Belum Lunas)</span>
            <div className="p-2 bg-amber-50 rounded-xl text-amber-700">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-amber-700 mt-2 tracking-tight">
            {formatRupiah(metrics.totalUnpaidReceivables)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Tertunda di <strong>{metrics.unpaidOrdersCount}</strong> pesanan (bayar saat ambil)
          </p>
        </div>

        {/* Total Berat & Volume Cucian */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-teal-800 uppercase tracking-wider">Total Beban Cucian</span>
            <div className="p-2 bg-teal-50 rounded-xl text-teal-700">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2 tracking-tight">
            {metrics.totalLaundryKg.toFixed(1)} <span className="text-base font-bold text-slate-500">Kg</span>
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Rata-rata {metrics.totalOrdersCount > 0 ? (metrics.totalLaundryKg / metrics.totalOrdersCount).toFixed(1) : 0} kg per nota
          </p>
        </div>
      </div>

      {/* Financial Breakdown: Payment Channels & Service Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Payment Channels (Cash vs QRIS vs Transfer) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Saluran Kas Uang Masuk</h3>
              <p className="text-xs text-slate-400">Distribusi real uang yang terkumpul</p>
            </div>
            <Banknote className="w-5 h-5 text-teal-600" />
          </div>

          <div className="space-y-3">
            {/* Tunai (Cash) */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  Tunai / Cash di Laci
                </span>
                <span className="font-bold text-slate-900">{formatRupiah(metrics.cashAmount)}</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all"
                  style={{
                    width: `${metrics.totalRealCashIn > 0 ? (metrics.cashAmount / metrics.totalRealCashIn) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1 text-right">
                {metrics.totalRealCashIn > 0 ? ((metrics.cashAmount / metrics.totalRealCashIn) * 100).toFixed(0) : 0}% dari total uang masuk
              </p>
            </div>

            {/* QRIS */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-500"></span>
                  QRIS (Rekening Toko)
                </span>
                <span className="font-bold text-slate-900">{formatRupiah(metrics.qrisAmount)}</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-teal-500 h-full rounded-full transition-all"
                  style={{
                    width: `${metrics.totalRealCashIn > 0 ? (metrics.qrisAmount / metrics.totalRealCashIn) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1 text-right">
                {metrics.totalRealCashIn > 0 ? ((metrics.qrisAmount / metrics.totalRealCashIn) * 100).toFixed(0) : 0}% dari total uang masuk
              </p>
            </div>

            {/* Transfer Bank */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500"></span>
                  Transfer Bank
                </span>
                <span className="font-bold text-slate-900">{formatRupiah(metrics.transferAmount)}</span>
              </div>
              <div className="w-full bg-slate-200 h-1.5 rounded-full mt-2 overflow-hidden">
                <div
                  className="bg-sky-500 h-full rounded-full transition-all"
                  style={{
                    width: `${metrics.totalRealCashIn > 0 ? (metrics.transferAmount / metrics.totalRealCashIn) * 100 : 0}%`,
                  }}
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1 text-right">
                {metrics.totalRealCashIn > 0 ? ((metrics.transferAmount / metrics.totalRealCashIn) * 100).toFixed(0) : 0}% dari total uang masuk
              </p>
            </div>
          </div>
        </div>

        {/* Profit & COGS Estimation */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Estimasi Laba Operasional</h3>
              <p className="text-xs text-slate-400">Omzet dikurangi estimasi HPP barang</p>
            </div>
            <Sparkles className="w-5 h-5 text-amber-500" />
          </div>

          <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-100 text-center space-y-1">
            <p className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">
              Estimasi Laba Kotor
            </p>
            <p className="text-2xl font-black text-emerald-700">
              {formatRupiah(metrics.estimatedGrossProfit)}
            </p>
            <p className="text-[11px] text-emerald-600">
              {metrics.totalGrossRevenue > 0
                ? `${((metrics.estimatedGrossProfit / metrics.totalGrossRevenue) * 100).toFixed(1)}% Gross Margin`
                : '0% Margin'}
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Total Omzet Penjualan:</span>
              <span className="font-semibold text-slate-800">{formatRupiah(metrics.totalGrossRevenue)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Estimasi HPP Barang Retail:</span>
              <span className="font-semibold text-rose-600">-{formatRupiah(metrics.estimatedHppTotal)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Margin Laundry Bersih:</span>
              <span className="font-semibold text-slate-800">Tinggi (Berbasis Jasa)</span>
            </div>
          </div>
        </div>

        {/* Top Services Breakdown */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900">Performa Jenis Layanan</h3>
              <p className="text-xs text-slate-400">Kontribusi omzet per kategori cuci</p>
            </div>
            <Layers className="w-5 h-5 text-teal-600" />
          </div>

          <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
            {metrics.serviceBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">Belum ada data layanan pada periode ini.</p>
            ) : (
              metrics.serviceBreakdown.map((svc) => (
                <div key={svc.name} className="flex justify-between items-center text-xs p-2 rounded-lg bg-slate-50 hover:bg-slate-100/80 transition-colors">
                  <div>
                    <p className="font-semibold text-slate-800">{svc.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {svc.count}x order • {svc.kg > 0 ? `${svc.kg.toFixed(1)} kg` : 'Satuan'}
                    </p>
                  </div>
                  <span className="font-bold text-slate-900">{formatRupiah(svc.revenue)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Rekapitulasi Pendapatan Retail (Minuman, Sabun & Barang Lainnya) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-gradient-to-r from-slate-50/80 via-white to-slate-50/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/60 text-teal-700 flex items-center justify-center font-bold shadow-2xs">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">Rekapitulasi Pendapatan Retail (Minuman, Sabun & Produk)</h3>
              <p className="text-xs text-slate-500">
                Rincian omset produk retail, kontribusi per kategori, estimasi modal HPP, dan margin keuntungan
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-3 py-1 bg-teal-50 text-teal-800 rounded-full border border-teal-200">
              Total Omset Retail: {formatRupiah(metrics.totalRetailRevenue)}
            </span>
          </div>
        </div>

        {/* Highlight Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/40">
          <div className="p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Omset Retail</p>
            <p className="text-lg font-extrabold text-slate-900 mt-0.5">{formatRupiah(metrics.totalRetailRevenue)}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              {metrics.totalGrossRevenue > 0
                ? `${((metrics.totalRetailRevenue / metrics.totalGrossRevenue) * 100).toFixed(1)}% dari total omset toko`
                : '0% dari total omset'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Barang Terjual</p>
            <p className="text-lg font-extrabold text-slate-900 mt-0.5">{metrics.totalRetailItemsCount} <span className="text-xs font-normal text-slate-500">unit / pcs</span></p>
            <p className="text-[10px] text-slate-400 mt-0.5">Akumulasi seluruh produk retail</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Estimasi Modal (HPP)</p>
            <p className="text-lg font-extrabold text-rose-600 mt-0.5">-{formatRupiah(metrics.totalRetailCost)}</p>
            <p className="text-[10px] text-slate-400 mt-0.5">Berdasarkan harga modal stok</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Keuntungan Bersih Retail</p>
            <p className="text-lg font-extrabold text-emerald-700 mt-0.5">{formatRupiah(metrics.totalRetailProfit)}</p>
            <p className="text-[10px] text-emerald-600 font-medium mt-0.5">Margin {metrics.retailMarginPercent.toFixed(1)}%</p>
          </div>
        </div>

        {/* Content Body: Category Breakdown & Top Products */}
        <div className="p-5">
          {metrics.totalRetailRevenue === 0 && metrics.totalRetailItemsCount === 0 ? (
            <div className="py-8 text-center text-slate-400">
              <ShoppingBag className="w-10 h-10 mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-sm text-slate-600">Belum ada transaksi produk retail pada periode ini</p>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Penjualan minuman, sabun kemasan retail, dan barang lainnya yang diinput melalui Kasir Retail atau ditambahkan saat transaksi cuci akan otomatis terperinci di sini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Category Breakdown Cards */}
              <div className="lg:col-span-6 space-y-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                  <span>Rincian Kategori Produk</span>
                  <span className="text-[11px] text-slate-400 font-normal">Minuman, Sabun, Makanan & Lainnya</span>
                </h4>
                <div className="space-y-2.5">
                  {metrics.retailCategoryBreakdown.map((cat) => (
                    <div
                      key={cat.key}
                      className="p-3 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition-colors shadow-2xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl p-1.5 rounded-lg bg-slate-50 border border-slate-100">{cat.icon}</span>
                          <div>
                            <p className="font-bold text-xs text-slate-800">{cat.label}</p>
                            <p className="text-[11px] text-slate-500">
                              {cat.totalQty} unit terjual {cat.totalCost > 0 ? `• HPP ${formatRupiah(cat.totalCost)}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-extrabold text-xs text-slate-900">{formatRupiah(cat.totalRevenue)}</p>
                          <p className="text-[10px] text-emerald-600 font-semibold">
                            Laba: {formatRupiah(cat.profit)}
                          </p>
                        </div>
                      </div>
                      {/* Progress Bar */}
                      <div className="mt-2.5">
                        <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              cat.key === 'beverage'
                                ? 'bg-cyan-500'
                                : cat.key === 'soap'
                                ? 'bg-emerald-500'
                                : cat.key === 'snack'
                                ? 'bg-amber-500'
                                : 'bg-indigo-500'
                            }`}
                            style={{ width: `${cat.percentage}%` }}
                          />
                        </div>
                        <div className="flex justify-between items-center text-[10px] text-slate-400 mt-1">
                          <span>Kontribusi terhadap total retail</span>
                          <span className="font-semibold text-slate-600">{cat.percentage.toFixed(1)}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top Selling Products List */}
              <div className="lg:col-span-6 space-y-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between">
                  <span>Produk Retail Terlaris</span>
                  <span className="text-[11px] text-slate-400 font-normal">Berdasarkan nominal omset</span>
                </h4>
                {metrics.topRetailProducts.length === 0 ? (
                  <div className="p-4 rounded-xl border border-slate-100 bg-slate-50 text-center text-xs text-slate-400">
                    Belum ada detail produk perorangan.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[310px] overflow-y-auto pr-1">
                    {metrics.topRetailProducts.slice(0, 10).map((prod, idx) => (
                      <div
                        key={`${prod.itemId}-${idx}`}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/70 hover:bg-slate-100/80 border border-slate-100 transition-colors text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <span className="w-5 h-5 rounded-md bg-white border border-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-600 shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{prod.name}</p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {prod.categoryLabel} • <span className="font-medium text-slate-600">{prod.quantity} pcs terjual</span>
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-slate-900">{formatRupiah(prod.revenue)}</p>
                          <p className="text-[10px] text-emerald-600 font-medium">
                            +Laba {formatRupiah(prod.profit)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Transactions Recap Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-slate-900">Rincian Transaksi Periode Terpilih</h3>
            <p className="text-xs text-slate-500">
              Total {filteredOrders.length} transaksi yang tercatat dalam sistem
            </p>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Nota & Waktu</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Layanan / Item</th>
                <th className="py-3 px-4 text-center">Berat / Qty</th>
                <th className="py-3 px-4 text-right">Total Biaya</th>
                <th className="py-3 px-4 text-center">Metode</th>
                <th className="py-3 px-4 text-center">Status Bayar</th>
                <th className="py-3 px-4 text-center">Proses</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    <Package className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-medium">Tidak ada transaksi yang cocok dengan filter ini.</p>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        {order.invoiceNo}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(order.createdAt)}</p>
                    </td>

                    <td className="py-3 px-4 max-w-[190px] break-words">
                      <p className="font-semibold text-slate-800 break-words whitespace-normal">{order.customerName}</p>
                      <p className="text-[11px] text-slate-400 font-mono break-all">{order.customerPhone}</p>
                    </td>

                    <td className="py-3 px-4 max-w-[260px] break-words">
                      <p className="font-medium text-slate-800 break-words whitespace-normal">{order.serviceName}</p>
                      {order.retailItems && order.retailItems.length > 0 && (
                        <p className="text-[10px] text-teal-700 mt-0.5 break-words whitespace-normal">
                          +{order.retailItems.length} item retail ({formatRupiah(order.retailTotal)})
                        </p>
                      )}
                      {order.isExpress && (
                        <span className="inline-block text-[10px] text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.2 rounded mt-0.5">
                          ⚡ Kilat
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="font-semibold text-slate-700">
                        {order.weightKg > 0 ? `${order.weightKg} kg` : '-'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <span className="font-bold text-slate-900 text-sm">
                        {formatRupiah(order.totalAmount)}
                      </span>
                      {order.paymentStatus !== 'paid' && (
                        <p className="text-[10px] text-amber-600 font-medium">
                          Sisa: {formatRupiah(Math.max(0, order.totalAmount - (order.amountPaid || 0)))}
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                        {order.paymentMethod}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          order.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-100 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {order.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      {getStatusBadge(order.status)}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => onSelectOrder(order)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                        title="Lihat Struk Thermal"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        Struk
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {/* Table Footer with Summary */}
            {filteredOrders.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100/80 font-bold border-t-2 border-slate-200 text-slate-800 text-xs">
                  <td colSpan={3} className="py-3 px-4">
                    TOTAL RINGKASAN TABEL ({filteredOrders.length} Pesanan)
                  </td>
                  <td className="py-3 px-4 text-center text-teal-800 font-bold">
                    {filteredOrders.reduce((sum, o) => sum + (o.weightKg || 0), 0).toFixed(1)} kg
                  </td>
                  <td className="py-3 px-4 text-right text-emerald-700 text-sm font-black">
                    {formatRupiah(filteredOrders.reduce((sum, o) => sum + o.totalAmount, 0))}
                  </td>
                  <td colSpan={4} className="py-3 px-4 text-slate-600 text-right">
                    Uang Masuk: <strong className="text-emerald-700">{formatRupiah(filteredOrders.reduce((sum, o) => sum + (o.paymentStatus === 'paid' ? o.totalAmount : (o.amountPaid || 0)), 0))}</strong> • Piutang: <strong className="text-amber-700">{formatRupiah(filteredOrders.reduce((sum, o) => sum + (o.paymentStatus === 'paid' ? 0 : Math.max(0, o.totalAmount - (o.amountPaid || 0))), 0))}</strong>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <PaginationBar
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredOrders.length}
          itemsPerPage={itemsPerPage}
          itemCountOnPage={paginatedOrders.length}
          onPageChange={setCurrentPage}
          entityName="transaksi"
        />
      </div>

      {/* Modal: Struk Tutup Kasir / Closing Shift Slip (Thermal Preview) */}
      {showClosingSlip && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-teal-400" />
                <h4 className="font-bold text-sm">Struk Tutup Kasir (Closing)</h4>
              </div>
              <button
                onClick={() => setShowClosingSlip(false)}
                className="p-1 rounded-full text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scope Switcher Tabs */}
            <div className="px-4 py-2 bg-slate-900 border-t border-slate-800 flex gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setClosingScope('today')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-center transition-all cursor-pointer ${
                  closingScope === 'today'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                Shift Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setClosingScope('period')}
                className={`flex-1 py-1.5 px-2 rounded-lg font-bold text-center transition-all cursor-pointer ${
                  closingScope === 'period'
                    ? 'bg-teal-500 text-slate-950 shadow-xs'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                Periode Laporan
              </button>
            </div>

            {/* Printable Thermal Shift Slip */}
            <div id="thermal-closing-slip" className="p-5 font-mono text-xs text-slate-800 space-y-3 bg-white">
              <div className="text-center space-y-0.5 border-b border-dashed border-slate-300 pb-2">
                <h3 className="font-bold text-sm tracking-tight text-slate-900">{storeProfile.storeName || 'WASHLY LAUNDRY'}</h3>
                <p className="text-[11px] font-bold text-slate-700">LAPORAN TUTUP KASIR / SHIFT</p>
                {storeProfile.address && <p className="text-[10px] text-slate-500">{storeProfile.address}</p>}
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">Periode:</span>
                  <span className="font-bold text-slate-900">{activeClosingData.periodLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Waktu Cetak:</span>
                  <span>{formatDateTime(new Date())}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Transaksi:</span>
                  <span className="font-bold text-slate-900">{activeClosingData.totalOrdersCount} Nota</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Berat:</span>
                  <span className="font-bold text-slate-900">{activeClosingData.totalLaundryKg.toFixed(1)} Kg</span>
                </div>
              </div>

              {/* Financial Lines */}
              <div className="border-t border-b border-dashed border-slate-300 py-2 space-y-1 text-[11px]">
                <div className="flex justify-between font-bold text-xs">
                  <span>TOTAL OMZET:</span>
                  <span>{formatRupiah(activeClosingData.totalGrossRevenue)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>UANG DITERIMA:</span>
                  <span>{formatRupiah(activeClosingData.totalRealCashIn)}</span>
                </div>
                <div className="flex justify-between text-rose-700">
                  <span>PENGELUARAN KAS:</span>
                  <span>-{formatRupiah(activeClosingData.totalPeriodExpenses)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 border-t border-dashed border-slate-200 pt-1">
                  <span>ARUS KAS BERSIH:</span>
                  <span>{formatRupiah(activeClosingData.netCashIn)}</span>
                </div>
                <div className="flex justify-between text-amber-700">
                  <span>PIUTANG TERTUNDA:</span>
                  <span>{formatRupiah(activeClosingData.totalUnpaidReceivables)}</span>
                </div>
              </div>

              {/* Physical Cash Drawer Match */}
              <div className="space-y-1.5 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                <p className="font-bold text-[10px] text-slate-500 uppercase tracking-wider">REKONSILIASI KAS LACI:</p>
                <div className="flex justify-between">
                  <span>1. Kas Tunai Masuk:</span>
                  <span className="font-bold text-emerald-700">{formatRupiah(activeClosingData.cashAmount)}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>2. Pengeluaran Tunai:</span>
                  <span>-{formatRupiah(activeClosingData.totalPeriodExpenses)}</span>
                </div>
                <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                  <span>Sisa Kas Fisik di Laci:</span>
                  <span className={activeClosingData.cashBalanceInDrawer < 0 ? 'text-rose-600 font-black' : 'text-emerald-800'}>
                    {formatRupiah(activeClosingData.cashBalanceInDrawer)}
                  </span>
                </div>
              </div>

              {/* Digital & Non-Cash Channels */}
              <div className="space-y-1 text-[11px] bg-slate-50/70 p-2 rounded-lg border border-slate-200/50">
                <p className="font-bold text-[10px] text-slate-500 uppercase tracking-wider">NON-TUNAI (DIGITAL):</p>
                <div className="flex justify-between text-slate-600">
                  <span>• QRIS (Digital):</span>
                  <span>{formatRupiah(activeClosingData.qrisAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>• Transfer Bank:</span>
                  <span>{formatRupiah(activeClosingData.transferAmount)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-800 border-t border-slate-200/80 pt-0.5">
                  <span>Total Non-Tunai:</span>
                  <span>{formatRupiah(activeClosingData.qrisAmount + activeClosingData.transferAmount)}</span>
                </div>
              </div>

              {/* Signatures for Shift Handover */}
              <div className="pt-3 border-t border-dashed border-slate-300 text-center text-[10px] text-slate-500 space-y-6">
                <div className="flex justify-between px-2">
                  <div>
                    <p>Kasir Bertugas</p>
                    <div className="h-8"></div>
                    <p>( ........................ )</p>
                  </div>
                  <div>
                    <p>Supervisor / Owner</p>
                    <div className="h-8"></div>
                    <p>( ........................ )</p>
                  </div>
                </div>
                <p className="text-[9px] text-slate-400">Dicetak otomatis dari Washly Smart POS</p>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBluetoothPrintClosingSlip}
                disabled={isBluetoothPrinting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                title="Cetak langsung ke printer thermal Eppos via Bluetooth"
              >
                {isBluetoothPrinting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mencetak...</span>
                  </>
                ) : (
                  <>
                    <Bluetooth className="w-4 h-4" />
                    <span>{printerState.connected ? 'Cetak Bluetooth' : 'Hubungkan & Cetak'}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleSystemPrintClosingSlip}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                title="Cetak lewat dialog browser"
              >
                <Printer className="w-4 h-4" />
                <span>Sistem</span>
              </button>
              <button
                type="button"
                onClick={() => setShowClosingSlip(false)}
                className="py-2.5 px-3.5 rounded-xl text-xs font-semibold bg-slate-200 text-slate-700 hover:bg-slate-300 transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
