import React, { useState } from 'react';
import {
  Scale,
  Sparkles,
  ShoppingBag,
  User,
  Phone,
  MapPin,
  Clock,
  Check,
  Plus,
  Minus,
  AlertCircle,
  Truck,
  Droplets,
  Flame,
  Zap,
} from 'lucide-react';
import {
  PricingConfig,
  StoreProfile,
  ServiceType,
  DropOffType,
  SoapOption,
  PerfumeOption,
  InventoryItem,
  OrderItemRetail,
  LaundryOrder,
  PaymentMethod,
  PaymentStatus,
} from '../../types';
import { formatRupiah } from '../../utils/formatters';

interface LaundryPOSTabProps {
  pricingConfig: PricingConfig;
  storeProfile: StoreProfile;
  inventory: InventoryItem[];
  recentCustomers: { name: string; phone: string; address?: string }[];
  onSubmitOrder: (order: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>) => void;
}

export const LaundryPOSTab: React.FC<LaundryPOSTabProps> = ({
  pricingConfig,
  storeProfile,
  inventory,
  recentCustomers,
  onSubmitOrder,
}) => {
  // Form State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  const [serviceType, setServiceType] = useState<ServiceType>('wash_iron');
  const [weightKg, setWeightKg] = useState<number>(3.0);
  const [isExpress, setIsExpress] = useState<boolean>(false);
  const [ironOption, setIronOption] = useState<boolean>(true);
  const [soapOption, setSoapOption] = useState<SoapOption>('shop_soap');
  const [perfumeOption, setPerfumeOption] = useState<PerfumeOption>('standard');
  const [dropOffType, setDropOffType] = useState<DropOffType>('customer_drop');
  const [notes, setNotes] = useState('');
  const [discount, setDiscount] = useState<number>(0);

  // Retail items added to order
  const [retailItems, setRetailItems] = useState<OrderItemRetail[]>([]);

  // Payment status & method
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaidInput, setAmountPaidInput] = useState<number>(0);

  // Service configuration definitions
  const serviceOptions: {
    id: ServiceType;
    name: string;
    description: string;
    pricePerKg: number;
    defaultIron: boolean;
  }[] = [
    {
      id: 'wash_iron',
      name: 'Cuci + Kering + Setrika (Komplit)',
      description: 'Dicuci bersih, dikeringkan mesin, lalu disetrika rapi wangi',
      pricePerKg: pricingConfig.wash_iron_per_kg,
      defaultIron: true,
    },
    {
      id: 'wash_dry',
      name: 'Cuci Kering (Lipat Rapi)',
      description: 'Dicuci dan dikeringkan 100%, dilipat rapi tanpa setrika',
      pricePerKg: pricingConfig.wash_dry_per_kg,
      defaultIron: false,
    },
    {
      id: 'wash_wet',
      name: 'Cuci Basah (Peras)',
      description: 'Hanya dicuci dan diperas bersih, dijemur sendiri oleh pelanggan',
      pricePerKg: pricingConfig.wash_wet_per_kg,
      defaultIron: false,
    },
    {
      id: 'iron_only',
      name: 'Gosok / Setrika Saja',
      description: 'Pakaian sudah bersih dari rumah, hanya minta disetrika dan dipacking',
      pricePerKg: pricingConfig.iron_only_per_kg,
      defaultIron: true,
    },
    {
      id: 'bedcover_small',
      name: 'Bedcover Single (Satuan)',
      description: 'Cuci komplit bedcover ukuran single/anak',
      pricePerKg: pricingConfig.bedcover_small,
      defaultIron: true,
    },
    {
      id: 'bedcover_large',
      name: 'Bedcover King/Queen (Satuan)',
      description: 'Cuci komplit bedcover ukuran besar',
      pricePerKg: pricingConfig.bedcover_large,
      defaultIron: true,
    },
  ];

  const currentService = serviceOptions.find(s => s.id === serviceType) || serviceOptions[0];

  // Dynamic Calculation
  const isPerPiece = ['bedcover_small', 'bedcover_large', 'blanket'].includes(serviceType);
  const effectiveWeight = isPerPiece ? 1 : Math.max(weightKg, pricingConfig.min_weight_kg || 0);

  const unitPrice = currentService.pricePerKg;
  const baseAmount = isPerPiece ? unitPrice * weightKg : unitPrice * effectiveWeight;

  const expressFee = isExpress
    ? (isPerPiece ? pricingConfig.express_surcharge_per_kg : pricingConfig.express_surcharge_per_kg * effectiveWeight)
    : 0;

  const soapFee = soapOption === 'shop_soap'
    ? (isPerPiece ? 0 : pricingConfig.shop_soap_fee_per_kg * effectiveWeight)
    : 0;

  const perfumeFee = perfumeOption === 'extra'
    ? (isPerPiece ? pricingConfig.perfume_extra_fee_per_kg : pricingConfig.perfume_extra_fee_per_kg * effectiveWeight)
    : 0;

  const dropOffFee = dropOffType !== 'customer_drop' ? pricingConfig.pickup_delivery_fee : 0;

  const retailTotal = retailItems.reduce((acc, curr) => acc + curr.totalPrice, 0);

  const subtotal = baseAmount + expressFee + soapFee + perfumeFee + dropOffFee + retailTotal;
  const totalAmount = Math.max(0, subtotal - discount);

  // Quick weight adjustment
  const handleAddWeight = (delta: number) => {
    const next = Math.max(0.5, parseFloat((weightKg + delta).toFixed(1)));
    setWeightKg(next);
  };

  // Add retail item to transaction
  const handleAddRetailItem = (item: InventoryItem) => {
    setRetailItems(prev => {
      const existing = prev.find(i => i.itemId === item.id);
      if (existing) {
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

  const handleUpdateRetailQty = (itemId: string, delta: number) => {
    setRetailItems(prev =>
      prev
        .map(i => {
          if (i.itemId === itemId) {
            const nextQty = i.quantity + delta;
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

  const handleSelectService = (s: typeof serviceOptions[0]) => {
    setServiceType(s.id);
    setIronOption(s.defaultIron);
    if (['bedcover_small', 'bedcover_large'].includes(s.id)) {
      setWeightKg(1); // 1 pcs
    }
  };

  const handleSelectCustomer = (c: { name: string; phone: string; address?: string }) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    if (c.address) setCustomerAddress(c.address);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      alert('Mohon masukkan nama pelanggan.');
      return;
    }
    if (!customerPhone.trim()) {
      alert('Mohon masukkan nomor WhatsApp pelanggan untuk nota.');
      return;
    }

    // Completion estimate
    const now = new Date();
    const estHours = isExpress ? 8 : 48; // 8 hours if express, 48 hours (2 days) if regular
    const estimatedCompletionAt = new Date(now.getTime() + estHours * 3600000).toISOString();

    const actualAmountPaid = paymentStatus === 'paid' ? (amountPaidInput || totalAmount) : 0;
    const change = Math.max(0, actualAmountPaid - totalAmount);

    onSubmitOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerAddress: customerAddress.trim() || undefined,
      serviceType,
      serviceName: currentService.name,
      weightKg,
      unitPrice,
      baseAmount,
      isExpress,
      expressFee,
      dropOffType,
      dropOffFee,
      soapOption,
      soapFee,
      perfumeOption,
      perfumeFee,
      ironOption,
      retailItems,
      retailTotal,
      subtotal,
      discount,
      totalAmount,
      paymentMethod,
      paymentStatus,
      amountPaid: actualAmountPaid,
      change,
      status: 'received',
      notes: notes.trim() || undefined,
      estimatedCompletionAt,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Scale className="text-cyan-600" />
            <span>Kasir Transaksi Laundry Baru</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Input kiloan, setrika, opsi sabun, layanan drop off, dan produk tambahan
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Customer & Service Configuration (8 cols) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* 1. Pelanggan */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <User size={16} className="text-cyan-600" />
                <span>1. Data Pelanggan</span>
              </h3>
              {recentCustomers.length > 0 && (
                <span className="text-[11px] text-slate-400">Pilih cepat langganan:</span>
              )}
            </div>

            {/* Quick autocomplete chips */}
            {recentCustomers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3.5">
                {recentCustomers.slice(0, 4).map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSelectCustomer(c)}
                    className="px-2.5 py-1 rounded-lg text-xs bg-slate-100 hover:bg-cyan-50 hover:text-cyan-800 text-slate-700 transition-colors border border-slate-200/80"
                  >
                    + {c.name} ({c.phone.slice(-4)})
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Pelanggan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Ibu Linda"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nomor WhatsApp <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3.5 top-3.5 text-slate-400" />
                  <input
                    type="tel"
                    required
                    placeholder="08123456789"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm font-medium"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-xs font-medium text-slate-500 mb-1">
                Alamat / Catatan Lokasi (Opsional, untuk antar-jemput)
              </label>
              <input
                type="text"
                placeholder="Jl. Melati No 12 / Apartemen Lantai 3"
                value={customerAddress}
                onChange={(e) => setCustomerAddress(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-xs text-slate-700"
              />
            </div>
          </div>

          {/* 2. Jenis Layanan & Tarif Configurable */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Sparkles size={16} className="text-cyan-600" />
                <span>2. Pilih Jenis Layanan</span>
              </h3>
              <span className="text-xs text-cyan-700 font-semibold">
                Tarif Configurable
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {serviceOptions.map((opt) => {
                const isSelected = serviceType === opt.id;
                const isPcs = ['bedcover_small', 'bedcover_large'].includes(opt.id);
                return (
                  <div
                    key={opt.id}
                    onClick={() => handleSelectService(opt)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-cyan-600 bg-cyan-50/70 shadow-xs ring-2 ring-cyan-500/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <span className="font-bold text-slate-900 text-sm">
                          {opt.name}
                        </span>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-cyan-600 text-white flex items-center justify-center shrink-0">
                            <Check size={13} strokeWidth={3} />
                          </div>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                        {opt.description}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-cyan-800">
                        {formatRupiah(opt.pricePerKg)}
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {isPcs ? '/ pcs' : '/ kg'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Timbangan Berat & Add-ons (Sabun, Gosok, Drop-off, Express) */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Scale size={16} className="text-cyan-600" />
              <span>3. Timbangan & Opsi Cucian</span>
            </h3>

            {/* Berat Input */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    {isPerPiece ? 'Jumlah (Pieces / Satuan)' : 'Berat Cucian (Kilogram)'}
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {isPerPiece
                      ? 'Satuan bedcover atau selimut'
                      : `Minimal hitungan timbangan: ${pricingConfig.min_weight_kg || 0} kg`}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddWeight(-0.5)}
                    className="w-10 h-10 rounded-xl bg-white border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 font-bold active:scale-95 shadow-2xs"
                  >
                    <Minus size={16} />
                  </button>
                  <div className="relative">
                    <input
                      type="number"
                      step={isPerPiece ? '1' : '0.1'}
                      min={isPerPiece ? '1' : '0.5'}
                      value={weightKg}
                      onChange={(e) => setWeightKg(parseFloat(e.target.value) || 0)}
                      className="w-24 text-center py-2 bg-white rounded-xl border border-slate-300 font-extrabold text-slate-900 text-lg shadow-2xs focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
                    />
                    <span className="absolute right-2.5 top-2.5 text-xs text-slate-400 font-medium">
                      {isPerPiece ? 'pcs' : 'kg'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddWeight(0.5)}
                    className="w-10 h-10 rounded-xl bg-white border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 font-bold active:scale-95 shadow-2xs"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>

              {/* Quick weight shortcuts */}
              {!isPerPiece && (
                <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-slate-200">
                  <span className="text-[11px] text-slate-400 mr-1">Cepat:</span>
                  {[2, 3, 4, 5, 7, 10].map((kg) => (
                    <button
                      key={kg}
                      type="button"
                      onClick={() => setWeightKg(kg)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                        weightKg === kg
                          ? 'bg-cyan-600 text-white shadow-2xs'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {kg} kg
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* OPSI & ADD-ONS (PAIN POINTS DARI USER) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {/* Opsi Gosok / Setrika */}
              <div
                onClick={() => setIronOption(!ironOption)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                  ironOption
                    ? 'border-purple-500 bg-purple-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-lg ${
                      ironOption ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Flame size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Gosok / Setrika
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ironOption ? 'Disetrika & wangi rapi' : 'Hanya lipat tanpa setrika'}
                    </div>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                    ironOption
                      ? 'bg-purple-600 border-purple-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {ironOption && <Check size={13} strokeWidth={3} />}
                </div>
              </div>

              {/* Opsi Sabun (Bawa sendiri vs Pakai Sabun Toko) */}
              <div
                onClick={() =>
                  setSoapOption(soapOption === 'shop_soap' ? 'bring_own' : 'shop_soap')
                }
                className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                  soapOption === 'shop_soap'
                    ? 'border-blue-500 bg-blue-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-lg ${
                      soapOption === 'shop_soap'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Droplets size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Opsi Sabun
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {soapOption === 'shop_soap'
                        ? `Sabun Toko (${formatRupiah(pricingConfig.shop_soap_fee_per_kg)}/kg)`
                        : 'Bawa Sabun Sendiri (Rp 0)'}
                    </div>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                    soapOption === 'shop_soap'
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {soapOption === 'shop_soap' && <Check size={13} strokeWidth={3} />}
                </div>
              </div>

              {/* Opsi Layanan Drop-off / Antar Jemput */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white col-span-1 sm:col-span-2">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Truck size={17} className="text-cyan-600" />
                    <span className="text-xs font-bold text-slate-900">
                      Layanan Drop-off / Pengantaran
                    </span>
                  </div>
                  {dropOffType !== 'customer_drop' && (
                    <span className="text-xs font-bold text-cyan-800">
                      +{formatRupiah(pricingConfig.pickup_delivery_fee)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'customer_drop' as DropOffType, label: 'Antar Sendiri', sub: 'Ke Outlet' },
                    { id: 'courier_pickup' as DropOffType, label: 'Jemput Toko', sub: 'Kurir Ambil' },
                    { id: 'delivery_home' as DropOffType, label: 'Antar Rumah', sub: 'Diantar Balik' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDropOffType(d.id)}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        dropOffType === d.id
                          ? 'bg-cyan-50 border-cyan-500 text-cyan-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <div className="text-xs">{d.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{d.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Layanan Kilat / Express */}
              <div
                onClick={() => setIsExpress(!isExpress)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-center justify-between col-span-1 sm:col-span-2 ${
                  isExpress
                    ? 'border-amber-500 bg-amber-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-lg ${
                      isExpress ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    <Zap size={18} />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                      <span>Layanan Kilat / Express</span>
                      {isExpress && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900">
                          SELESAI 6-8 JAM
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Prioritas pengerjaan (+{formatRupiah(pricingConfig.express_surcharge_per_kg)}/kg)
                    </div>
                  </div>
                </div>
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                    isExpress
                      ? 'bg-amber-500 border-amber-500 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isExpress && <Check size={13} strokeWidth={3} />}
                </div>
              </div>
            </div>

            {/* Catatan Khusus */}
            <div className="pt-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Catatan Khusus Cucian (Opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Pisahkan kemeja putih, jangan kena pemutih, parfum lavender"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
              />
            </div>
          </div>

          {/* 4. Produk Tambahan (Minuman, Sabun Satuan, Snack) */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ShoppingBag size={16} className="text-cyan-600" />
                <span>4. Tambah Produk Retail / Minuman (Opsional)</span>
              </h3>
              <span className="text-[11px] text-slate-400">
                Stok otomatis berkurang
              </span>
            </div>

            {/* Quick product buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              {inventory
                .filter(i => i.sellingPrice > 0 && i.stockQuantity > 0)
                .slice(0, 4)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAddRetailItem(item)}
                    className="p-2.5 rounded-xl border border-slate-200 hover:border-cyan-500 hover:bg-cyan-50/50 text-left transition-all group"
                  >
                    <div className="text-xs font-bold text-slate-800 truncate group-hover:text-cyan-900">
                      {item.name}
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[11px]">
                      <span className="font-semibold text-cyan-800">
                        {formatRupiah(item.sellingPrice)}
                      </span>
                      <span className="text-slate-400">sisa {item.stockQuantity}</span>
                    </div>
                  </button>
                ))}
            </div>

            {/* Selected items list */}
            {retailItems.length > 0 && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">Barang Ditambahkan:</div>
                {retailItems.map((item) => (
                  <div
                    key={item.itemId}
                    className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                  >
                    <span className="font-medium text-slate-800">{item.name}</span>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(item.itemId, -1)}
                          className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-slate-600"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(item.itemId, 1)}
                          className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center font-bold text-slate-600"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-bold text-slate-900 min-w-[70px] text-right">
                        {formatRupiah(item.totalPrice)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Bill Summary & Checkout (4-5 cols) */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-6">
          <div className="sticky top-20 bg-white rounded-2xl p-5 border border-slate-200 shadow-md space-y-4">
            <h3 className="font-extrabold text-slate-900 text-base pb-3 border-b border-slate-200 flex items-center justify-between">
              <span>Ringkasan Biaya</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800">
                POS Kasir
              </span>
            </h3>

            {/* Cost Breakdown */}
            <div className="space-y-2.5 text-xs text-slate-600">
              <div className="flex justify-between items-center">
                <span>
                  {currentService.name} ({weightKg} {isPerPiece ? 'pcs' : 'kg'})
                </span>
                <span className="font-semibold text-slate-900">
                  {formatRupiah(baseAmount)}
                </span>
              </div>

              {soapFee > 0 && (
                <div className="flex justify-between items-center text-blue-700">
                  <span>Sabun Toko ({weightKg} kg)</span>
                  <span className="font-semibold">+{formatRupiah(soapFee)}</span>
                </div>
              )}

              {perfumeFee > 0 && (
                <div className="flex justify-between items-center text-purple-700">
                  <span>Parfum Ekstra</span>
                  <span className="font-semibold">+{formatRupiah(perfumeFee)}</span>
                </div>
              )}

              {dropOffFee > 0 && (
                <div className="flex justify-between items-center text-slate-700">
                  <span>Biaya Drop-off / Jemput</span>
                  <span className="font-semibold">+{formatRupiah(dropOffFee)}</span>
                </div>
              )}

              {expressFee > 0 && (
                <div className="flex justify-between items-center text-amber-700">
                  <span>Layanan Kilat (Express)</span>
                  <span className="font-semibold">+{formatRupiah(expressFee)}</span>
                </div>
              )}

              {retailTotal > 0 && (
                <div className="flex justify-between items-center text-emerald-700">
                  <span>Produk Retail ({retailItems.length} item)</span>
                  <span className="font-semibold">+{formatRupiah(retailTotal)}</span>
                </div>
              )}

              {discount > 0 && (
                <div className="flex justify-between items-center text-rose-600 font-medium">
                  <span>Potongan Diskon</span>
                  <span>-{formatRupiah(discount)}</span>
                </div>
              )}
            </div>

            {/* Total Grand Amount */}
            <div className="pt-3 border-t border-slate-200">
              <div className="flex justify-between items-baseline">
                <span className="text-sm font-bold text-slate-700">Total Tagihan:</span>
                <span className="text-2xl font-black text-cyan-700">
                  {formatRupiah(totalAmount)}
                </span>
              </div>
            </div>

            {/* Status Pembayaran (Lunas vs Bayar Nanti saat Ambil) */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Status Pembayaran:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('paid')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    paymentStatus === 'paid'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Bayar Sekarang (Lunas)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus('unpaid')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    paymentStatus === 'unpaid'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Bayar Nanti (Saat Ambil)
                </button>
              </div>
            </div>

            {/* Metode Pembayaran (Cash / QRIS) */}
            {paymentStatus === 'paid' && (
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-bold text-slate-800">
                  Metode Bayar:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                      paymentMethod === 'cash'
                        ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    💵 Uang Tunai (Cash)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qris')}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                      paymentMethod === 'qris'
                        ? 'bg-cyan-600 text-white border-cyan-600 shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    📱 Scan QRIS
                  </button>
                </div>

                {paymentMethod === 'cash' && (
                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Jumlah Uang Diterima:
                    </label>
                    <input
                      type="number"
                      placeholder={totalAmount.toString()}
                      value={amountPaidInput || ''}
                      onChange={(e) => setAmountPaidInput(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-cyan-500/20"
                    />
                    {amountPaidInput > totalAmount && (
                      <div className="text-xs text-emerald-700 font-bold mt-1">
                        Kembalian: {formatRupiah(amountPaidInput - totalAmount)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white font-extrabold py-3.5 px-4 rounded-xl shadow-md shadow-cyan-600/30 text-sm active:scale-98 transition-all flex items-center justify-center gap-2 mt-4"
            >
              <Check size={18} strokeWidth={3} />
              <span>Simpan & Buat Nota Transaksi</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};
