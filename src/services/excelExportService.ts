import writeXlsxFile, { Sheet, Row } from 'write-excel-file/browser';
import { LaundryOrder, DailyExpense, StoreProfile } from '../types';
import { formatDateTime, formatDate } from '../utils/formatters';

export interface FinancialMetricsForExport {
  totalGrossRevenue: number;
  totalRealCashIn: number;
  totalUnpaidReceivables: number;
  totalLaundryKg: number;
  totalLaundryRevenue: number;
  totalRetailRevenue: number;
  totalOrdersCount: number;
  paidOrdersCount: number;
  unpaidOrdersCount: number;
  cashAmount: number;
  qrisAmount: number;
  transferAmount: number;
  totalPeriodExpenses: number;
  netProfit: number;
  netCashIn: number;
}

export interface ExportExcelParams {
  orders: LaundryOrder[];
  expenses: DailyExpense[];
  metrics: FinancialMetricsForExport;
  periodLabel: string;
  storeProfile: StoreProfile;
}

// Styling Constants (Brand & Excel Signature)
const EXCEL_HEADER_BG = '#107C41'; // Microsoft Excel official forest green
const EXCEL_HEADER_COLOR = '#FFFFFF';
const SUMMARY_ROW_BG = '#F1F5F9'; // Soft slate-100
const ACCENT_ROW_BG = '#ECFDF5'; // Soft emerald-50
const SECTION_TITLE_BG = '#0F172A'; // Slate-900

export function buildFinancialReportSheets({
  orders,
  expenses,
  metrics,
  periodLabel,
  storeProfile,
}: ExportExcelParams): Sheet<any>[] {
  // ==========================================
  // SHEET 1: REKAP TRANSAKSI LAUNDRY & RETAIL
  // ==========================================
  const sheet1Rows: Row[] = [];

  // Sheet 1: Title Header
  sheet1Rows.push([
    {
      value: `${storeProfile.storeName.toUpperCase()} - REKAP TRANSAKSI LAUNDRY & RETAIL`,
      fontWeight: 'bold',
      fontSize: 14,
      textColor: '#0F172A',
    },
  ]);
  sheet1Rows.push([
    {
      value: `Periode: ${periodLabel} | Waktu Ekspor: ${formatDateTime(new Date())}`,
      fontSize: 10,
      textColor: '#475569',
    },
  ]);
  sheet1Rows.push([]); // Empty spacer row

  // Sheet 1: Table Headers
  const sheet1Headers = [
    'No.',
    'No. Nota',
    'Tanggal Transaksi',
    'Nama Pelanggan',
    'No. Telepon',
    'Layanan / Barang yang Dibeli',
    'Berat (Kg)',
    'Total Tagihan (Rp)',
    'Diterima (Rp)',
    'Sisa Piutang (Rp)',
    'Metode Bayar',
    'Status Bayar',
    'Status Pengerjaan',
    'Catatan',
  ];

  sheet1Rows.push(
    sheet1Headers.map((header) => ({
      value: header,
      fontWeight: 'bold',
      backgroundColor: EXCEL_HEADER_BG,
      textColor: EXCEL_HEADER_COLOR,
      align: 'center',
    }))
  );

  // Sheet 1: Data Rows
  if (orders.length === 0) {
    sheet1Rows.push([
      {
        value: 'Tidak ada transaksi pada periode yang dipilih.',
        textColor: '#64748B',
      },
    ]);
  } else {
    orders.forEach((order, index) => {
      // Build detailed description of services & retail goods
      const details: string[] = [];
      if (order.serviceName) {
        const weightText = order.weightKg ? ` (${order.weightKg} Kg)` : '';
        details.push(`${order.serviceName}${weightText}`);
      }
      if (order.isExpress) details.push('Kilat Express');
      if (order.soapOption === 'shop_soap') details.push('Sabun Toko');
      if (order.perfumeOption && order.perfumeOption !== 'none') {
        details.push(`Parfum: ${order.perfumeOption}`);
      }
      if (order.dropOffType === 'delivery_home') details.push('Antar-Jemput');

      if (order.retailItems && order.retailItems.length > 0) {
        const retailList = order.retailItems
          .map((item) => `${item.name} (${item.quantity}x)`)
          .join(', ');
        details.push(`Retail: ${retailList}`);
      }

      const serviceSummary = details.length > 0 ? details.join(' | ') : 'Layanan Laundry';
      const unpaidReceivable =
        order.paymentStatus === 'paid'
          ? 0
          : Math.max(0, order.totalAmount - (order.amountPaid || 0));

      const paymentMethodLabel =
        order.paymentMethod === 'cash'
          ? 'Tunai (Cash)'
          : order.paymentMethod === 'qris'
          ? 'QRIS'
          : 'Transfer Bank';

      const paymentStatusLabel = order.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM LUNAS';

      sheet1Rows.push([
        {
          type: Number,
          value: index + 1,
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: order.invoiceNo,
          fontWeight: 'bold',
          alignVertical: 'top',
        },
        {
          value: formatDateTime(order.createdAt),
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: order.customerName,
          wrap: true,
          alignVertical: 'top',
        },
        {
          value: order.customerPhone || '-',
          alignVertical: 'top',
        },
        {
          value: serviceSummary,
          wrap: true,
          alignVertical: 'top',
        },
        {
          type: Number,
          value: order.weightKg || 0,
          format: '0.0',
          align: 'right',
          alignVertical: 'top',
        },
        {
          type: Number,
          value: order.totalAmount,
          format: '#,##0',
          align: 'right',
          fontWeight: 'bold',
          alignVertical: 'top',
        },
        {
          type: Number,
          value: order.amountPaid || 0,
          format: '#,##0',
          align: 'right',
          alignVertical: 'top',
        },
        {
          type: Number,
          value: unpaidReceivable,
          format: '#,##0',
          align: 'right',
          textColor: unpaidReceivable > 0 ? '#B91C1C' : '#047857',
          alignVertical: 'top',
        },
        {
          value: paymentMethodLabel,
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: paymentStatusLabel,
          align: 'center',
          fontWeight: 'bold',
          textColor: order.paymentStatus === 'paid' ? '#047857' : '#B91C1C',
          alignVertical: 'top',
        },
        {
          value: order.status.toUpperCase(),
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: order.notes || '-',
          wrap: true,
          alignVertical: 'top',
        },
      ]);
    });

    // Sheet 1: Summary Row
    sheet1Rows.push([
      {
        value: 'TOTAL REKAP',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'center',
      },
      {
        value: `${orders.length} Transaksi`,
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        type: Number,
        value: metrics.totalLaundryKg,
        format: '0.0',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'right',
      },
      {
        type: Number,
        value: metrics.totalGrossRevenue,
        format: '#,##0',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'right',
      },
      {
        type: Number,
        value: metrics.totalRealCashIn,
        format: '#,##0',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'right',
      },
      {
        type: Number,
        value: metrics.totalUnpaidReceivables,
        format: '#,##0',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'right',
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
    ]);
  }

  const sheet1Columns = [
    { width: 6 }, // No
    { width: 22 }, // No. Nota
    { width: 20 }, // Tanggal
    { width: 22 }, // Pelanggan
    { width: 16 }, // Telepon
    { width: 36 }, // Layanan / Barang
    { width: 12 }, // Berat
    { width: 18 }, // Total Tagihan
    { width: 18 }, // Diterima
    { width: 18 }, // Sisa Piutang
    { width: 16 }, // Metode
    { width: 16 }, // Status Bayar
    { width: 16 }, // Status Pengerjaan
    { width: 24 }, // Catatan
  ];

  // ==========================================
  // SHEET 2: REKAP CATATAN PENGELUARAN HARIAN
  // ==========================================
  const sheet2Rows: Row[] = [];

  sheet2Rows.push([
    {
      value: `${storeProfile.storeName.toUpperCase()} - REKAP PENGELUARAN OPERASIONAL HARIAN`,
      fontWeight: 'bold',
      fontSize: 14,
      textColor: '#0F172A',
    },
  ]);
  sheet2Rows.push([
    {
      value: `Periode: ${periodLabel} | Waktu Ekspor: ${formatDateTime(new Date())}`,
      fontSize: 10,
      textColor: '#475569',
    },
  ]);
  sheet2Rows.push([]); // Spacer

  const sheet2Headers = [
    'No.',
    'Tanggal',
    'Keterangan / Jenis Pengeluaran',
    'Rincian / Catatan Tambahan',
    'Nominal Pengeluaran (Rp)',
    'Dicatat Oleh',
    'Waktu Pencatatan',
  ];

  sheet2Rows.push(
    sheet2Headers.map((header) => ({
      value: header,
      fontWeight: 'bold',
      backgroundColor: EXCEL_HEADER_BG,
      textColor: EXCEL_HEADER_COLOR,
      align: 'center',
    }))
  );

  let totalExpensesCalculated = 0;

  if (expenses.length === 0) {
    sheet2Rows.push([
      {
        value: 'Tidak ada catatan pengeluaran pada periode yang dipilih.',
        textColor: '#64748B',
      },
    ]);
  } else {
    expenses.forEach((exp, index) => {
      totalExpensesCalculated += exp.amount;
      const expenseDateDisplay = exp.date ? formatDate(exp.date) : formatDate(exp.createdAt);

      sheet2Rows.push([
        {
          type: Number,
          value: index + 1,
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: expenseDateDisplay,
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: exp.category || 'Operasional Umum',
          fontWeight: 'bold',
          wrap: true,
          alignVertical: 'top',
        },
        {
          value: exp.notes || '-',
          wrap: true,
          alignVertical: 'top',
        },
        {
          type: Number,
          value: exp.amount,
          format: '#,##0',
          align: 'right',
          fontWeight: 'bold',
          alignVertical: 'top',
        },
        {
          value: exp.recordedBy || 'Kasir',
          align: 'center',
          alignVertical: 'top',
        },
        {
          value: formatDateTime(exp.createdAt),
          align: 'center',
          alignVertical: 'top',
        },
      ]);
    });

    // Sheet 2: Summary Row
    sheet2Rows.push([
      {
        value: 'TOTAL PENGELUARAN',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'center',
      },
      {
        value: `${expenses.length} Catatan`,
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        type: Number,
        value: totalExpensesCalculated,
        format: '#,##0',
        fontWeight: 'bold',
        backgroundColor: SUMMARY_ROW_BG,
        align: 'right',
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
      {
        value: '',
        backgroundColor: SUMMARY_ROW_BG,
      },
    ]);
  }

  const sheet2Columns = [
    { width: 6 }, // No
    { width: 18 }, // Tanggal
    { width: 32 }, // Keterangan / Jenis
    { width: 34 }, // Rincian
    { width: 24 }, // Nominal (Rp)
    { width: 20 }, // Dicatat Oleh
    { width: 22 }, // Waktu Pencatatan
  ];

  // ==========================================
  // SHEET 3: RINGKASAN LAPORAN KEUANGAN & ARUS KAS
  // ==========================================
  const sheet3Rows: Row[] = [];

  sheet3Rows.push([
    {
      value: `${storeProfile.storeName.toUpperCase()} - RINGKASAN ARUS KAS & LAPORAN KEUANGAN`,
      fontWeight: 'bold',
      fontSize: 14,
      textColor: '#0F172A',
    },
  ]);
  sheet3Rows.push([
    {
      value: `Periode Laporan: ${periodLabel}`,
      fontWeight: 'bold',
      fontSize: 11,
      textColor: '#334155',
    },
  ]);
  sheet3Rows.push([
    {
      value: `Alamat Outlet: ${storeProfile.address || '-'} | Telepon: ${storeProfile.phone || '-'}`,
      fontSize: 10,
      textColor: '#64748B',
    },
  ]);
  sheet3Rows.push([
    {
      value: `Tanggal Unduh: ${formatDateTime(new Date())}`,
      fontSize: 10,
      textColor: '#64748B',
    },
  ]);
  sheet3Rows.push([]); // Spacer

  // Section 1: Ringkasan Arus Kas Utama
  sheet3Rows.push([
    {
      value: '1. RINGKASAN KEUANGAN UTAMA (NET PROFIT & ARUS KAS)',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
    },
    {
      value: 'NOMINAL (RP)',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
      align: 'right',
    },
    {
      value: 'KETERANGAN',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Total Pemasukan Kotor (Gross Revenue)',
      fontWeight: 'bold',
    },
    {
      type: Number,
      value: metrics.totalGrossRevenue,
      format: '#,##0',
      fontWeight: 'bold',
      align: 'right',
    },
    {
      value: 'Akumulasi total tagihan dari seluruh transaksi laundry dan retail',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Total Pengeluaran Operasional Harian',
      fontWeight: 'bold',
    },
    {
      type: Number,
      value: metrics.totalPeriodExpenses,
      format: '#,##0',
      fontWeight: 'bold',
      align: 'right',
      textColor: '#B91C1C',
    },
    {
      value: 'Akumulasi seluruh pengeluaran operasional outlet pada periode ini',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'PENDAPATAN BERSIH (NET PROFIT ESTIMASI)',
      fontWeight: 'bold',
      backgroundColor: ACCENT_ROW_BG,
    },
    {
      type: Number,
      value: metrics.netProfit,
      format: '#,##0',
      fontWeight: 'bold',
      backgroundColor: ACCENT_ROW_BG,
      align: 'right',
      textColor: metrics.netProfit >= 0 ? '#047857' : '#B91C1C',
    },
    {
      value: 'Total Pemasukan Kotor dikurangi Total Pengeluaran Operasional',
      backgroundColor: ACCENT_ROW_BG,
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Total Uang Masuk Riil (Real Cash In)',
    },
    {
      type: Number,
      value: metrics.totalRealCashIn,
      format: '#,##0',
      align: 'right',
    },
    {
      value: 'Uang yang sudah benar-benar diterima (lunas atau DP diterima)',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Total Sisa Piutang (Belum Tertagih)',
    },
    {
      type: Number,
      value: metrics.totalUnpaidReceivables,
      format: '#,##0',
      align: 'right',
      textColor: '#D97706',
    },
    {
      value: 'Sisa tagihan pelanggan yang belum lunas (akan ditagih saat cucian diambil)',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'ARUS KAS BERSIH (NET CASH FLOW)',
      fontWeight: 'bold',
      backgroundColor: SUMMARY_ROW_BG,
    },
    {
      type: Number,
      value: metrics.netCashIn,
      format: '#,##0',
      fontWeight: 'bold',
      backgroundColor: SUMMARY_ROW_BG,
      align: 'right',
      textColor: metrics.netCashIn >= 0 ? '#047857' : '#B91C1C',
    },
    {
      value: 'Uang Masuk Riil dikurangi Pengeluaran Operasional',
      backgroundColor: SUMMARY_ROW_BG,
    },
  ]);

  sheet3Rows.push([]); // Spacer

  // Section 2: Rincian Saluran Pembayaran
  sheet3Rows.push([
    {
      value: '2. RINCIAN SALURAN PEMBAYARAN MASUK',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
    },
    {
      value: 'NOMINAL (RP)',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
      align: 'right',
    },
    {
      value: 'PERSENTASE DARI TOTAL MASUK',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
      align: 'center',
    },
  ]);

  const calcPercentage = (val: number, total: number) => {
    if (!total || total === 0) return '0.0%';
    return `${((val / total) * 100).toFixed(1)}%`;
  };

  sheet3Rows.push([
    {
      value: 'Kas Tunai Fisik (Laci Kasir)',
    },
    {
      type: Number,
      value: metrics.cashAmount,
      format: '#,##0',
      align: 'right',
    },
    {
      value: calcPercentage(metrics.cashAmount, metrics.totalRealCashIn),
      align: 'center',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'QRIS (Pembayaran Digital)',
    },
    {
      type: Number,
      value: metrics.qrisAmount,
      format: '#,##0',
      align: 'right',
    },
    {
      value: calcPercentage(metrics.qrisAmount, metrics.totalRealCashIn),
      align: 'center',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Transfer Bank Langsung',
    },
    {
      type: Number,
      value: metrics.transferAmount,
      format: '#,##0',
      align: 'right',
    },
    {
      value: calcPercentage(metrics.transferAmount, metrics.totalRealCashIn),
      align: 'center',
    },
  ]);

  sheet3Rows.push([]); // Spacer

  // Section 3: Ringkasan Volume Operasional
  sheet3Rows.push([
    {
      value: '3. RINGKASAN VOLUME OPERASIONAL OUTLET',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
    },
    {
      value: 'JUMLAH / VOLUME',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
      align: 'right',
    },
    {
      value: 'KETERANGAN',
      fontWeight: 'bold',
      backgroundColor: SECTION_TITLE_BG,
      textColor: '#FFFFFF',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Total Volume Cucian (Kilogram)',
    },
    {
      type: Number,
      value: metrics.totalLaundryKg,
      format: '0.0',
      align: 'right',
      fontWeight: 'bold',
    },
    {
      value: 'Kg total seluruh cucian kiloan yang diproses pada periode ini',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Total Jumlah Nota Transaksi',
    },
    {
      type: Number,
      value: metrics.totalOrdersCount,
      align: 'right',
    },
    {
      value: 'Total pesanan aktif dan selesai (tidak termasuk yang dibatalkan)',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Pesanan Lunas vs Belum Lunas',
    },
    {
      value: `${metrics.paidOrdersCount} Lunas / ${metrics.unpaidOrdersCount} Belum Lunas`,
      align: 'right',
    },
    {
      value: 'Perbandingan jumlah nota yang sudah beres dibayar vs masih piutang',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Omset Layanan Laundry',
    },
    {
      type: Number,
      value: metrics.totalLaundryRevenue,
      format: '#,##0',
      align: 'right',
    },
    {
      value: 'Pendapatan murni dari jasa cuci pakaian dan add-on',
    },
  ]);

  sheet3Rows.push([
    {
      value: 'Omset Penjualan Retail & Minuman',
    },
    {
      type: Number,
      value: metrics.totalRetailRevenue,
      format: '#,##0',
      align: 'right',
    },
    {
      value: 'Pendapatan dari penjualan minuman dingin, sabun sachet, dan snack',
    },
  ]);

  // Apply wrapText and vertical alignment to Sheet 3 data cells
  sheet3Rows.forEach((row, rIdx) => {
    // Skip main title headers (first 5 rows)
    if (rIdx < 5) return;
    row.forEach((cell, colIdx) => {
      if (cell && typeof cell === 'object') {
        const c = cell as any;
        if (!c.alignVertical) c.alignVertical = 'top';
        if (colIdx === 0 || colIdx === 2) {
          c.wrap = true;
        }
      }
    });
  });

  const sheet3Columns = [
    { width: 44 }, // Metrik
    { width: 26 }, // Nominal
    { width: 60 }, // Keterangan
  ];

  // ==========================================
  // COMPILE WORKBOOK SHEETS
  // ==========================================
  const sheets: Sheet<any>[] = [
    {
      data: sheet1Rows,
      sheet: 'Rekap Transaksi',
      columns: sheet1Columns,
    },
    {
      data: sheet2Rows,
      sheet: 'Catatan Pengeluaran',
      columns: sheet2Columns,
    },
    {
      data: sheet3Rows,
      sheet: 'Ringkasan Laporan Keuangan',
      columns: sheet3Columns,
    },
  ];

  return sheets;
}

export async function exportFinancialReportToExcel(params: ExportExcelParams): Promise<void> {
  const sheets = buildFinancialReportSheets(params);
  const sanitizedPeriod = params.periodLabel.replace(/[/\\?%*:|"<>]/g, '-').slice(0, 30);
  const now = new Date();
  const dateSuffix = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const fileName = `Washly_Laporan_${sanitizedPeriod}_${dateSuffix}.xlsx`;

  await writeXlsxFile(sheets).toFile(fileName);
}
