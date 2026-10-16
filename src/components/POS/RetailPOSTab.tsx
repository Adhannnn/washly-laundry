import React, { useState } from 'react';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Check,
  CreditCard,
  Banknote,
  Search,
  Package,
} from 'lucide-react';
import { InventoryItem, OrderItemRetail, PaymentMethod, ProductCategory } from '../../types';
import { formatRupiah } from '../../utils/formatters';

interface RetailPOSTabProps {
  inventory: InventoryItem[];
  onCompleteRetailSale: (
    items: OrderItemRetail[],
    totalAmount: number,
    paymentMethod: PaymentMethod,
    amountPaid: number,
    customerName?: string
  ) => void;
}

export const RetailPOSTab: React.FC<RetailPOSTabProps> = ({
  inventory,
  onCompleteRetailSale,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<OrderItemRetail[]>([]);
  const [customerName, setCustomerName] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaid, setAmountPaid] = useState<number>(0);

  // Available sellable items
  const sellableItems = inventory.filter(
    item => item.sellingPrice > 0 && item.stockQuantity > 0
  );

  const filteredItems = sellableItems.filter(item => {
    const matchCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        item.sku.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  const cartTotal = cart.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const change = Math.max(0, (amountPaid || cartTotal) - cartTotal);

  const handleAddToCart = (item: InventoryItem) => {
    setCart(prev => {
      const existing = prev.find(i => i.itemId === item.id);
      if (existing) {
        if (existing.quantity >= item.stockQuantity) {
          alert(`Stok ${item.name} hanya tersisa ${item.stockQuantity} ${item.unit}.`);
          return prev;
        }
        return prev.map(i =>
          i.itemId === item.id
            ? { ...i, quantity: i.quantity + 1, totalPrice: (i.quantity + 1) * i.unitPrice }
            : i
        );
      } else {
        return [
          ...prev,
          {
            itemId: item.id,
            name: item.name,
            quantity: 1,
            unitPrice: item.sellingPrice,
            totalPrice: item.sellingPrice,
          },
        ];
      }
    });
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    const inventoryItem = inventory.find(i => i.id === itemId);
    setCart(prev =>
      prev
        .map(i => {
          if (i.itemId === itemId) {
            const nextQty = i.quantity + delta;
            if (inventoryItem && nextQty > inventoryItem.stockQuantity) {
              alert(`Stok tidak mencukupi. Sisa: ${inventoryItem.stockQuantity}`);
              return i;
            }
            return {
              ...i,
              quantity: nextQty,
              totalPrice: nextQty * i.unitPrice,
            };
          }
          return i;
        })
        .filter(i => i.quantity > 0)
    );
  };

  const handleClearCart = () => setCart([]);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      alert('Keranjang masih kosong!');
      return;
    }

    const finalAmountPaid = paymentMethod === 'cash' ? (amountPaid || cartTotal) : cartTotal;
    onCompleteRetailSale(
      cart,
      cartTotal,
      paymentMethod,
      finalAmountPaid,
      customerName.trim() || undefined
    );
    setCart([]);
    setCustomerName('');
    setAmountPaid(0);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingBag className="text-cyan-600" />
            <span>Kasir Retail Toko (Minuman, Sabun & Snack)</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Penjualan langsung produk eceran kasir dengan pengurangan stok otomatis
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Products catalog (7 cols) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {/* Filters & Search */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row gap-3 items-center justify-between">
            {/* Category tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'beverage', label: '🥤 Minuman' },
                { id: 'soap', label: '🫧 Sabun' },
                { id: 'snack', label: '🍪 Snack' },
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === c.id
                      ? 'bg-cyan-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Search input */}
            <div className="relative w-full sm:w-60">
              <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari barang..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
              />
            </div>
          </div>

          {/* Products Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                onClick={() => handleAddToCart(item)}
                className="bg-white p-3.5 rounded-2xl border border-slate-200/90 hover:border-cyan-500 hover:shadow-md cursor-pointer transition-all flex flex-col justify-between group active:scale-98"
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="uppercase font-semibold tracking-wider">{item.category}</span>
                    <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-mono text-[10px]">
                      Sisa {item.stockQuantity}
                    </span>
                  </div>
                  <h4 className="font-bold text-slate-800 text-xs sm:text-sm mt-1.5 group-hover:text-cyan-700 transition-colors line-clamp-2">
                    {item.name}
                  </h4>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="font-extrabold text-slate-900 text-xs sm:text-sm">
                    {formatRupiah(item.sellingPrice)}
                  </span>
                  <div className="w-7 h-7 rounded-lg bg-cyan-50 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white flex items-center justify-center transition-colors">
                    <Plus size={15} strokeWidth={2.5} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredItems.length === 0 && (
            <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-200">
              <Package size={36} className="mx-auto text-slate-300" />
              <p className="text-sm font-semibold text-slate-600 mt-2">Tidak ada barang yang cocok</p>
              <p className="text-xs text-slate-400">Coba ubah kata kunci atau cek stok barang di tab Inventaris.</p>
            </div>
          )}
        </div>

        {/* RIGHT: Cart & Checkout (5 cols) */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-4">
          <div className="sticky top-20 bg-white rounded-2xl p-5 border border-slate-200 shadow-md flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                  <ShoppingBag size={17} className="text-cyan-600" />
                  <span>Keranjang Belanja ({cart.length})</span>
                </h3>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCart}
                    className="text-xs text-rose-600 hover:text-rose-700 font-semibold"
                  >
                    Kosongkan
                  </button>
                )}
              </div>

              {/* Items List */}
              <div className="py-3 max-h-64 overflow-y-auto space-y-2.5">
                {cart.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">
                    Klik produk di sebelah kiri untuk memasukkan ke keranjang
                  </div>
                ) : (
                  cart.map((item) => (
                    <div
                      key={item.itemId}
                      className="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-bold text-slate-800 truncate">{item.name}</div>
                        <div className="text-slate-400 text-[11px]">
                          @{formatRupiah(item.unitPrice)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(item.itemId, -1)}
                            className="w-5 h-5 rounded hover:bg-slate-100 flex items-center justify-center font-bold text-slate-600"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-6 text-center font-bold text-slate-800">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(item.itemId, 1)}
                            className="w-5 h-5 rounded hover:bg-slate-100 flex items-center justify-center font-bold text-slate-600"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <span className="font-extrabold text-slate-900 w-16 text-right">
                          {formatRupiah(item.totalPrice)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Total */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-bold text-slate-600">Total Pembayaran:</span>
                  <span className="text-2xl font-black text-cyan-700">
                    {formatRupiah(cartTotal)}
                  </span>
                </div>
              </div>

              {/* Payment Details */}
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Pembeli (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Pelanggan umum / walk-in"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Metode Bayar:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                        paymentMethod === 'cash'
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      💵 Tunai (Cash)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qris')}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                        paymentMethod === 'qris'
                          ? 'bg-cyan-600 text-white border-cyan-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      📱 QRIS
                    </button>
                  </div>

                  {paymentMethod === 'cash' && cartTotal > 0 && (
                    <div className="pt-2">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <span className="text-[11px] text-slate-400">Nominal pas:</span>
                        <button
                          type="button"
                          onClick={() => setAmountPaid(cartTotal)}
                          className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                        >
                          Uang Pas
                        </button>
                        {[10000, 20000, 50000].map(amt => (
                          amt >= cartTotal && (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setAmountPaid(amt)}
                              className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                            >
                              {formatRupiah(amt)}
                            </button>
                          )
                        ))}
                      </div>

                      <input
                        type="number"
                        placeholder="Uang diterima..."
                        value={amountPaid || ''}
                        onChange={(e) => setAmountPaid(parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-300 text-sm font-bold focus:ring-2 focus:ring-cyan-500/20"
                      />

                      {amountPaid > cartTotal && (
                        <div className="text-xs text-emerald-700 font-bold mt-1">
                          Kembalian: {formatRupiah(change)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={cart.length === 0}
              className={`w-full font-bold py-3 px-4 rounded-xl shadow-md text-sm transition-all flex items-center justify-center gap-2 mt-4 ${
                cart.length > 0
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white shadow-cyan-600/30 active:scale-98 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Check size={18} strokeWidth={3} />
              <span>Selesaikan Transaksi Retail</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
