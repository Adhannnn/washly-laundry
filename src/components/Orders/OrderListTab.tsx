import React, { useState } from 'react';
import {
  ClipboardList,
  Search,
  Filter,
  Send,
  Printer,
  CheckCircle,
  Clock,
  ArrowRight,
  DollarSign,
  AlertCircle,
  Trash2,
  Eye,
  Check,
} from 'lucide-react';
import {
  LaundryOrder,
  OrderStatus,
  PaymentStatus,
  PaymentMethod,
  StoreProfile,
} from '../../types';
import {
  formatRupiah,
  formatDateTime,
  generateWhatsAppReceiptUrl,
  generateReadyWhatsAppUrl,
} from '../../utils/formatters';

interface OrderListTabProps {
  orders: LaundryOrder[];
  storeProfile: StoreProfile;
  onUpdateStatus: (orderId: string, status: OrderStatus) => void;
  onUpdatePayment: (
    orderId: string,
    status: PaymentStatus,
    amount: number,
    method: PaymentMethod
  ) => void;
  onDeleteOrder: (orderId: string) => void;
  onSelectOrder: (order: LaundryOrder) => void;
}

export const OrderListTab: React.FC<OrderListTabProps> = ({
  orders,
  storeProfile,
  onUpdateStatus,
  onUpdatePayment,
  onDeleteOrder,
  onSelectOrder,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Payment settle modal state
  const [settleOrder, setSettleOrder] = useState<LaundryOrder | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('cash');
  const [settleAmount, setSettleAmount] = useState<number>(0);

  const filteredOrders = orders.filter((order) => {
    const matchStatus = statusFilter === 'all' || order.status === statusFilter;
    const matchPayment = paymentFilter === 'all' || order.paymentStatus === paymentFilter;
    const matchSearch =
      order.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.customerPhone.includes(searchQuery) ||
      order.invoiceNo.toLowerCase().includes(searchQuery.toLowerCase());
    return matchStatus && matchPayment && matchSearch;
  });

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'received':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">Antrean</span>;
      case 'washing':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-100 text-cyan-800">Sedang Cuci</span>;
      case 'drying':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Pengeringan</span>;
      case 'ironing':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">Disetrika</span>;
      case 'ready':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 animate-pulse">Siap Diambil</span>;
      case 'completed':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">Selesai</span>;
      case 'canceled':
        return <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">Batal</span>;
      default:
        return null;
    }
  };

  const getNextStatus = (current: OrderStatus): OrderStatus | null => {
    switch (current) {
      case 'received': return 'washing';
      case 'washing': return 'drying';
      case 'drying': return 'ironing';
      case 'ironing': return 'ready';
      case 'ready': return 'completed';
      default: return null;
    }
  };

  const getNextStatusLabel = (current: OrderStatus): string => {
    switch (current) {
      case 'received': return 'Mulai Cuci';
      case 'washing': return 'Ke Pengering';
      case 'drying': return 'Mulai Setrika';
      case 'ironing': return 'Siap Diambil';
      case 'ready': return 'Selesai / Ambil';
      default: return 'Lanjut';
    }
  };

  const handleOpenSettleModal = (order: LaundryOrder) => {
    setSettleOrder(order);
    setSettleAmount(order.totalAmount);
    setSettleMethod('cash');
  };

  const handleConfirmSettle = () => {
    if (!settleOrder) return;
    onUpdatePayment(settleOrder.id, 'paid', settleAmount, settleMethod);
    setSettleOrder(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ClipboardList className="text-cyan-600" />
            <span>Daftar Pesanan & Pelacakan Status</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Kelola tahapan cucian, reminder WhatsApp, status pembayaran, dan nota pelanggan
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          {/* Status buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {[
              { id: 'all', label: 'Semua Status' },
              { id: 'received', label: 'Antrean' },
              { id: 'washing', label: 'Cuci' },
              { id: 'drying', label: 'Kering' },
              { id: 'ironing', label: 'Setrika' },
              { id: 'ready', label: 'Siap Diambil' },
              { id: 'completed', label: 'Selesai' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-cyan-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search box */}
          <div className="relative w-full md:w-72">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama, no HP, atau nota..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 font-medium"
            />
          </div>
        </div>

        {/* Payment filter pills */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
          <span className="font-semibold">Filter Pembayaran:</span>
          {['all', 'paid', 'unpaid'].map((status) => (
            <button
              key={status}
              onClick={() => setPaymentFilter(status)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                paymentFilter === status
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status === 'all'
                ? 'Semua'
                : status === 'paid'
                ? '✅ Sudah Lunas'
                : '⚠️ Belum Lunas'}
            </button>
          ))}
          <span className="ml-auto text-xs text-slate-400">
            Ditemukan: <strong>{filteredOrders.length}</strong> transaksi
          </span>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-700">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Nota & Waktu</th>
                <th className="py-3 px-4">Pelanggan</th>
                <th className="py-3 px-4">Rincian Layanan</th>
                <th className="py-3 px-4">Biaya & Bayar</th>
                <th className="py-3 px-4">Status Proses</th>
                <th className="py-3 px-4 text-center">Update Cepat</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.map((order) => {
                const nextStatus = getNextStatus(order.status);
                const nextLabel = getNextStatusLabel(order.status);
                const waUrl =
                  order.status === 'ready'
                    ? generateReadyWhatsAppUrl(order, storeProfile)
                    : generateWhatsAppReceiptUrl(order, storeProfile);

                return (
                  <tr key={order.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Nota & Date */}
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {order.invoiceNo}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {formatDateTime(order.createdAt)}
                      </div>
                    </td>

                    {/* Customer */}
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 text-xs sm:text-sm">
                        {order.customerName}
                      </div>
                      <div className="text-[11px] text-slate-500">{order.customerPhone}</div>
                      {order.customerAddress && (
                        <div className="text-[10px] text-slate-400 truncate max-w-xs">
                          📍 {order.customerAddress}
                        </div>
                      )}
                    </td>

                    {/* Service Details */}
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-800">
                        {order.serviceName}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        <strong className="text-slate-700">{order.weightKg} kg</strong> •{' '}
                        {order.ironOption ? 'Gosok: Ya' : 'Gosok: Tidak'} •{' '}
                        {order.soapOption === 'shop_soap' ? 'Sabun Toko' : 'Sabun Sendiri'}
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {order.isExpress && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                            EXPRESS
                          </span>
                        )}
                        {order.dropOffType !== 'customer_drop' && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-cyan-100 text-cyan-800">
                            DROP-OFF / KIRIM
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Amount & Payment */}
                    <td className="py-3.5 px-4">
                      <div className="text-sm font-extrabold text-slate-900">
                        {formatRupiah(order.totalAmount)}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            order.paymentStatus === 'paid'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {order.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM LUNAS'}
                        </span>
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">
                          ({order.paymentMethod})
                        </span>
                      </div>
                      {order.paymentStatus === 'unpaid' && (
                        <button
                          onClick={() => handleOpenSettleModal(order)}
                          className="mt-1 text-[11px] font-bold text-cyan-700 hover:text-cyan-800 block underline"
                        >
                          Lunasi Sekarang
                        </button>
                      )}
                    </td>

                    {/* Status badge */}
                    <td className="py-3.5 px-4">
                      {getStatusBadge(order.status)}
                    </td>

                    {/* Quick Step Forward Button */}
                    <td className="py-3.5 px-4 text-center">
                      {nextStatus ? (
                        <button
                          onClick={() => onUpdateStatus(order.id, nextStatus)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-xs active:scale-95 transition-all"
                        >
                          <span>{nextLabel}</span>
                          <ArrowRight size={13} />
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 font-medium">Selesai</span>
                      )}
                    </td>

                    {/* Action buttons */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* WhatsApp Button */}
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors ${
                            order.status === 'ready'
                              ? 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-2xs'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                          }`}
                          title={
                            order.status === 'ready'
                              ? 'Kirim notif cucian siap diambil via WA'
                              : 'Kirim nota transaksi via WA'
                          }
                        >
                          <Send size={14} />
                          <span className="hidden sm:inline">
                            {order.status === 'ready' ? 'Siap (WA)' : 'Nota WA'}
                          </span>
                        </a>

                        {/* View / Print button */}
                        <button
                          onClick={() => onSelectOrder(order)}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          title="Cetak / Buka Nota"
                        >
                          <Printer size={15} />
                        </button>

                        {/* Delete button */}
                        <button
                          onClick={() => {
                            if (confirm(`Hapus pesanan ${order.invoiceNo}?`)) {
                              onDeleteOrder(order.id);
                            }
                          }}
                          className="p-2 rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                          title="Hapus pesanan"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredOrders.length === 0 && (
          <div className="text-center py-12 text-slate-400 text-sm">
            Tidak ada transaksi yang cocok dengan filter yang dipilih.
          </div>
        )}
      </div>

      {/* Modal Pelunasan Pembayaran */}
      {settleOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              Pelunasan Pembayaran
            </h3>
            <p className="text-xs text-slate-500">
              Pelunasan nota <strong>{settleOrder.invoiceNo}</strong> ({settleOrder.customerName})
            </p>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <div className="flex justify-between">
                <span>Total Tagihan:</span>
                <span className="font-black text-sm text-cyan-800">
                  {formatRupiah(settleOrder.totalAmount)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Metode Bayar:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettleMethod('cash')}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    settleMethod === 'cash'
                      ? 'bg-cyan-600 text-white border-cyan-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  💵 Cash
                </button>
                <button
                  type="button"
                  onClick={() => setSettleMethod('qris')}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    settleMethod === 'qris'
                      ? 'bg-cyan-600 text-white border-cyan-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  📱 QRIS
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettleOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmSettle}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md"
              >
                Tandai Lunas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
