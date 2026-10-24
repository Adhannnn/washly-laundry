import React, { useState, useEffect, useId } from 'react';
import {
  ShoppingBag,
  User,
  Phone,
  MapPin,
  Check,
  Plus,
  Minus,
  Banknote,
  QrCode,
  Building2,
  Clock,
  RotateCcw,
  Shirt,
  ArrowRight,
  X,
  Receipt,
  Loader2,
  Search,
  Trash2,
  Sparkles,
  Package,
} from 'lucide-react';
import {
  PricingConfig,
  StoreProfile,
  ServiceType,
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
  initialCustomer?: { name: string; phone: string; address?: string } | null;
  onSwitchTab?: (tab: 'laundry_pos' | 'retail_pos') => void;
  onSubmitOrder: (order: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>) => Promise<void> | void;
}

export const LaundryPOSTab: React.FC<LaundryPOSTabProps> = ({
  pricingConfig,
  storeProfile: _storeProfile,
  inventory,
  recentCustomers,
  initialCustomer,
  onSwitchTab,
  onSubmitOrder,
}) => {
  // Unique accessible IDs for form fields
  const customerNameId = useId();
  const customerPhoneId = useId();
  const customerAddressId = useId();
  const notesId = useId();
  const cashAmountId = useId();

  // Form State
  const [customerName, setCustomerName] = useState(() => initialCustomer?.name || '');
  const [customerPhone, setCustomerPhone] = useState(() => initialCustomer?.phone || '');
  const [customerAddress, setCustomerAddress] = useState(() => initialCustomer?.address || '');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (initialCustomer) {
      setCustomerName(initialCustomer.name || '');
      setCustomerPhone(initialCustomer.phone || '');
      setCustomerAddress(initialCustomer.address || '');
    }
  }, [initialCustomer]);

  // Service Category Filter: 'kiloan' vs 'satuan'
  const [serviceCategory, setServiceCategory] = useState<'kiloan' | 'satuan'>('kiloan');
  // Stepper Quantity Counter per service (default 0)
  const [serviceQuantities, setServiceQuantities] = useState<Record<ServiceType, number>>({
    wash_wet: 0,
    dry_only: 0,
    wash_dry: 0,
    iron_regular: 0,
    iron_express: 0,
    drop_off_wash: 0,
    drop_off_dry: 0,
    drop_off_wash_dry: 0,
    bedcover_small: 0,
    bedcover_large: 0,
    wash_iron: 0,
    iron_only: 0,
    blanket: 0,
    custom: 0,
  });
  const [weightKg, setWeightKg] = useState<number>(3.0);
  const [weightInput, setWeightInput] = useState<string>('3.0');
  const [pieceCount, setPieceCount] = useState<number>(1);
  const [notes, setNotes] = useState('');
  const [discount] = useState<number>(0);

  // Retail items added to laundry order (Sabun sachet, Minuman, Snack dsb)
  const [retailItems, setRetailItems] = useState<OrderItemRetail[]>([]);
  const [retailCategory, setRetailCategory] = useState<'all' | 'soap' | 'beverage' | 'snack' | 'other'>('all');
  const [retailSearchQuery, setRetailSearchQuery] = useState<string>('');

  // Payment status & method
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaidInput, setAmountPaidInput] = useState<number>(0);

  // Mobile Bottom Sheet State
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // Live Time
  const [currentTime, setCurrentTime] = useState<string>('');
  useEffect(() => {
    const update = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleDateString('id-ID', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    };
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, []);

  const serviceOptions: {
    id: ServiceType;
    category: 'kiloan' | 'satuan';
    name: string;
    description: string;
    price: number;
    pricingModel: 'per_mesin' | 'per_kg' | 'per_pcs';
    unitLabel: string;
    defaultIron: boolean;
    badge?: string;
  }[] = [
    {
      id: 'wash_wet',
      category: 'kiloan',
      name: 'Cuci (Cuci Basah)',
      description: 'Dicuci mesin bersih & diperas, dijemur mandiri (maks. 10 kg)',
      price: pricingConfig.wash_wet_flat ?? 10000,
      pricingModel: 'per_mesin',
      unitLabel: '/ 10 kg (mesin)',
      defaultIron: false,
    },
    {
      id: 'dry_only',
      category: 'kiloan',
      name: 'Kering (Hanya Mengeringkan)',
      description: 'Pengeringan mesin 100% kering higienis & siap lipat (maks. 10 kg)',
      price: pricingConfig.dry_only_flat ?? 10000,
      pricingModel: 'per_mesin',
      unitLabel: '/ 10 kg (mesin)',
      defaultIron: false,
    },
    {
      id: 'wash_dry',
      category: 'kiloan',
      name: 'Cuci + Kering',
      description: 'Dicuci bersih & dikeringkan 100%, siap lipat rapi (maks. 10 kg)',
      price: pricingConfig.wash_dry_flat ?? 20000,
      pricingModel: 'per_mesin',
      unitLabel: '/ 10 kg (mesin)',
      defaultIron: false,
      badge: 'Paling Laris',
    },
    {
      id: 'iron_regular',
      category: 'kiloan',
      name: 'Gosok Reguler (2 Hari)',
      description: 'Pakaian bersih dari rumah disetrika rapi & wangi parfum',
      price: pricingConfig.iron_regular_per_kg ?? 5000,
      pricingModel: 'per_kg',
      unitLabel: '/ kg',
      defaultIron: true,
      badge: '2 Hari',
    },
    {
      id: 'iron_express',
      category: 'kiloan',
      name: 'Gosok Express (1 Hari)',
      description: 'Disetrika rapi wangi prioritas kilat selesai dalam 1 hari',
      price: pricingConfig.iron_express_per_kg ?? 6000,
      pricingModel: 'per_kg',
      unitLabel: '/ kg',
      defaultIron: true,
      badge: '1 Hari Kilat',
    },
    {
      id: 'drop_off_wash',
      category: 'kiloan',
      name: 'Drop Off Cuci',
      description: 'Layanan drop off pencucian langsung ditangani staf laundry',
      price: pricingConfig.drop_off_wash_fee ?? 3000,
      pricingModel: 'per_mesin',
      unitLabel: '/ mesin',
      defaultIron: false,
    },
    {
      id: 'drop_off_dry',
      category: 'kiloan',
      name: 'Drop Off Kering',
      description: 'Layanan drop off pengeringan langsung ditangani staf laundry',
      price: pricingConfig.drop_off_dry_fee ?? 3000,
      pricingModel: 'per_mesin',
      unitLabel: '/ mesin',
      defaultIron: false,
    },
    {
      id: 'drop_off_wash_dry',
      category: 'kiloan',
      name: 'Drop Off Cuci Kering',
      description: 'Layanan drop off komplit cuci & kering sampai selesai rapi',
      price: pricingConfig.drop_off_wash_dry_fee ?? 5000,
      pricingModel: 'per_mesin',
      unitLabel: '/ mesin',
      defaultIron: false,
      badge: 'Hemat',
    },
    {
      id: 'bedcover_small',
      category: 'satuan',
      name: 'Bedcover Single',
      description: 'Cuci, pengeringan higienis & packing khusus bedcover single',
      price: pricingConfig.bedcover_small,
      pricingModel: 'per_pcs',
      unitLabel: '/ potong',
      defaultIron: true,
    },
    {
      id: 'bedcover_large',
      category: 'satuan',
      name: 'Bedcover King / Queen',
      description: 'Cuci kapasitas besar, wangi mendalam & packing tas bedcover',
      price: pricingConfig.bedcover_large,
      pricingModel: 'per_pcs',
      unitLabel: '/ potong',
      defaultIron: true,
    },
  ];

  const selectedServices = serviceOptions
    .filter((s) => (serviceQuantities[s.id] || 0) > 0)
    .map((s) => ({
      ...s,
      quantity: serviceQuantities[s.id] || 0,
    }));

  const totalSelectedCount = selectedServices.reduce((acc, s) => acc + s.quantity, 0);

  const hasWashOrDryService =
    (serviceQuantities['wash_wet'] || 0) > 0 ||
    (serviceQuantities['dry_only'] || 0) > 0 ||
    (serviceQuantities['wash_dry'] || 0) > 0;

  const hasIronService =
    (serviceQuantities['iron_regular'] || 0) > 0 ||
    (serviceQuantities['iron_express'] || 0) > 0;

  const hasDropOffService =
    (serviceQuantities['drop_off_wash'] || 0) > 0 ||
    (serviceQuantities['drop_off_dry'] || 0) > 0 ||
    (serviceQuantities['drop_off_wash_dry'] || 0) > 0;

  const hasPieceService =
    (serviceQuantities['bedcover_small'] || 0) > 0 ||
    (serviceQuantities['bedcover_large'] || 0) > 0;

  // Section 'Berat Timbangan Cucian' tampil otomatis saat memilih cuci, kering, cuci+kering, gosok, atau drop off!
  const showWeightSection = hasWashOrDryService || hasIronService || hasDropOffService;

  const handleUpdateServiceQty = (id: ServiceType, delta: number) => {
    setServiceQuantities((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [id]: next };
    });
  };

  const handleWeightInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const normalized = raw.replace(',', '.');
    if (normalized === '' || /^[0-9]*\.?[0-9]*$/.test(normalized)) {
      setWeightInput(raw);
      const parsed = parseFloat(normalized);
      if (!isNaN(parsed) && parsed > 0) {
        setWeightKg(Math.round(parsed * 100) / 100);
      }
    }
  };

  const handleWeightInputBlur = () => {
    const normalized = weightInput.replace(',', '.');
    const parsed = parseFloat(normalized);
    if (isNaN(parsed) || parsed <= 0) {
      setWeightKg(1.0);
      setWeightInput('1.0');
    } else {
      const clamped = Math.max(0.1, Math.round(parsed * 10) / 10);
      setWeightKg(clamped);
      setWeightInput(clamped.toString());
    }
  };

  const handleAddWeight = (delta: number) => {
    setWeightKg((prev) => {
      const val = Math.max(0.1, Math.round((prev + delta) * 10) / 10);
      setWeightInput(val.toString());
      return val;
    });
  };

  const handleSelectPresetKg = (kg: number) => {
    setWeightKg(kg);
    setWeightInput(kg.toString());
  };

  const handleAddPiece = (delta: number) => {
    setPieceCount((prev) => Math.max(1, prev + delta));
  };

  const handleAddRetailItem = (item: InventoryItem) => {
    setRetailItems((prev) => {
      const existing = prev.find((i) => i.itemId === item.id);
      if (existing) {
        return prev.map((i) =>
          i.itemId === item.id
            ? {
                ...i,
                quantity: i.quantity + 1,
                totalPrice: (i.quantity + 1) * i.unitPrice,
              }
            : i
        );
      }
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
    });
  };

  const handleUpdateRetailQty = (itemId: string, delta: number) => {
    setRetailItems((prev) => {
      return prev
        .map((i) => {
          if (i.itemId === itemId) {
            const nextQty = i.quantity + delta;
            if (nextQty <= 0) return null;
            return {
              ...i,
              quantity: nextQty,
              totalPrice: nextQty * i.unitPrice,
            };
          }
          return i;
        })
        .filter(Boolean) as OrderItemRetail[];
    });
  };

  const handleSelectCustomer = (c: { name: string; phone: string; address?: string }) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    if (c.address) setCustomerAddress(c.address);
  };

  const handleResetOrder = () => {
    if (customerName || retailItems.length > 0 || totalSelectedCount > 0) {
      if (!window.confirm('Reset formulir transaksi ini dan mulai dari awal?')) {
        return;
      }
    }
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setServiceQuantities({
      wash_wet: 0,
      dry_only: 0,
      wash_dry: 0,
      iron_regular: 0,
      iron_express: 0,
      drop_off_wash: 0,
      drop_off_dry: 0,
      drop_off_wash_dry: 0,
      bedcover_small: 0,
      bedcover_large: 0,
      wash_iron: 0,
      iron_only: 0,
      blanket: 0,
      custom: 0,
    });
    setServiceCategory('kiloan');
    setWeightKg(3.0);
    setWeightInput('3.0');
    setPieceCount(1);
    setNotes('');
    setRetailItems([]);
    setPaymentStatus('paid');
    setPaymentMethod('cash');
    setAmountPaidInput(0);
  };

  // Kalkulasi Biaya Transaksi Otomatis Mengikuti Semua Paket Terpilih
  const serviceBreakdown = selectedServices.map((svc) => {
    let amount = 0;
    let qtyText = '';

    if (svc.pricingModel === 'per_mesin') {
      amount = svc.quantity * svc.price;
      qtyText = `${svc.quantity} Mesin (Maks. ${svc.quantity * 10} kg)`;
    } else if (svc.pricingModel === 'per_kg') {
      amount = Math.round(svc.quantity * weightKg * svc.price);
      qtyText = `${svc.quantity > 1 ? `${svc.quantity}x ` : ''}${weightKg} kg`;
    } else {
      amount = svc.quantity * svc.price;
      qtyText = `${svc.quantity} potong`;
    }

    return {
      ...svc,
      amount,
      qtyText,
    };
  });

  const baseAmount = serviceBreakdown.reduce((sum, item) => sum + item.amount, 0);
  const primaryUnitPrice = selectedServices.length === 1 ? selectedServices[0].price : baseAmount;

  const retailTotal = retailItems.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const subtotal = baseAmount + retailTotal;
  const totalAmount = Math.max(0, subtotal - discount);

  const actualAmountPaid = paymentStatus === 'paid' ? amountPaidInput || totalAmount : 0;
  const change = Math.max(0, actualAmountPaid - totalAmount);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;
    if (!customerName.trim()) {
      alert('Mohon masukkan nama pelanggan.');
      return;
    }
    if (!customerPhone.trim()) {
      alert('Mohon masukkan nomor WhatsApp pelanggan.');
      return;
    }
    if (selectedServices.length === 0) {
      alert('Mohon pilih minimal satu paket layanan.');
      return;
    }

    const now = new Date();
    // Estimasi jam penyelesaian:
    let estHours = 24;
    if ((serviceQuantities['iron_express'] || 0) > 0) {
      estHours = 24;
    } else if ((serviceQuantities['iron_regular'] || 0) > 0) {
      estHours = 48;
    } else {
      estHours = 12;
    }
    const estimatedCompletionAt = new Date(now.getTime() + estHours * 3600000).toISOString();

    const orderWeight = weightKg;
    const combinedServiceName = selectedServices.map((s) => `${s.quantity}x ${s.name}`).join(' + ');
    const primaryServiceType = selectedServices[0]?.id || 'wash_dry';

    // Deteksi apakah pelanggan membeli sabun cuci / deterjen dari retail
    const hasSoapFromRetail = retailItems.some((r) => {
      const inv = inventory.find((i) => i.id === r.itemId);
      const name = r.name.toLowerCase();
      return (
        inv?.category === 'soap' ||
        name.includes('sabun') ||
        name.includes('deterjen')
      );
    });
    // Default tidak ada sabun (bawa sendiri), kecuali jika beli sabun dari retail
    const determinedSoapOption: 'shop_soap' | 'bring_own' = hasSoapFromRetail ? 'shop_soap' : 'bring_own';

    setIsSubmitting(true);
    try {
      await onSubmitOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim() || undefined,
        serviceType: primaryServiceType,
        serviceName: combinedServiceName,
        selectedServices: serviceBreakdown.map((s) => ({
          id: s.id,
          name: s.name,
          price: s.price,
          amount: s.amount,
          quantity: s.quantity,
          qtyText: s.qtyText,
          pricingModel: s.pricingModel,
        })),
        weightKg: orderWeight,
        unitPrice: primaryUnitPrice,
        baseAmount,
        isExpress: (serviceQuantities['iron_express'] || 0) > 0,
        expressFee: 0,
        dropOffType: 'customer_drop',
        dropOffFee: 0,
        soapOption: determinedSoapOption,
        soapFee: 0,
        perfumeOption: 'standard',
        perfumeFee: 0,
        ironOption: hasIronService,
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

      setIsMobileDrawerOpen(false);
    } catch (err: any) {
      alert('Gagal menyimpan pesanan: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredServices = serviceOptions.filter((s) => s.category === serviceCategory);

  // Available Retail Products (sellingPrice > 0)
  const retailProducts = inventory.filter((item) => item.sellingPrice > 0);

  const isSoapItem = (item: InventoryItem) => {
    const name = item.name.toLowerCase();
    return (
      item.category === 'soap' ||
      name.includes('sabun') ||
      name.includes('deterjen') ||
      name.includes('detergent') ||
      name.includes('pewangi') ||
      name.includes('softener') ||
      name.includes('parfum')
    );
  };

  const isBeverageItem = (item: InventoryItem) => {
    const name = item.name.toLowerCase();
    return (
      item.category === 'beverage' ||
      name.includes('minum') ||
      name.includes('aqua') ||
      name.includes('minerale') ||
      name.includes('teh') ||
      name.includes('kopi') ||
      name.includes('cola') ||
      name.includes('jus')
    );
  };

  const isSnackItem = (item: InventoryItem) => {
    const name = item.name.toLowerCase();
    return (
      item.category === 'snack' ||
      item.category === 'food' ||
      name.includes('snack') ||
      name.includes('keripik') ||
      name.includes('makan') ||
      name.includes('roti') ||
      name.includes('biskuit')
    );
  };

  const filteredRetailProducts = retailProducts.filter((item) => {
    // Category Filter
    if (retailCategory === 'soap' && !isSoapItem(item)) return false;
    if (retailCategory === 'beverage' && !isBeverageItem(item)) return false;
    if (retailCategory === 'snack' && !isSnackItem(item)) return false;
    if (retailCategory === 'other' && (isSoapItem(item) || isBeverageItem(item) || isSnackItem(item))) return false;

    // Search Query Filter
    if (retailSearchQuery.trim()) {
      const q = retailSearchQuery.toLowerCase().trim();
      const matchName = item.name.toLowerCase().includes(q);
      const matchSku = item.sku?.toLowerCase().includes(q);
      return matchName || matchSku;
    }
    return true;
  });

  const soapCount = retailProducts.filter(isSoapItem).length;
  const beverageCount = retailProducts.filter(isBeverageItem).length;
  const snackCount = retailProducts.filter(isSnackItem).length;
  const otherCount = retailProducts.filter(
    (i) => !isSoapItem(i) && !isBeverageItem(i) && !isSnackItem(i)
  ).length;

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* 1. Header Kasir & Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Outlet Info & Live Clock */}
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Terminal Kasir Aktif
              </span>
              {currentTime && (
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                  <Clock size={12} className="text-slate-500" />
                  <span>{currentTime}</span>
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-0.5">
              Kasir Laundry Washly
            </h1>
          </div>

          {/* Quick POS Navigation & Reset */}
          <div className="flex items-center gap-2 self-start md:self-auto">
            {onSwitchTab && (
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs flex items-center gap-1.5"
                >
                  <Shirt size={14} className="text-cyan-700" />
                  <span>Kasir Laundry</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchTab('retail_pos')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag size={14} />
                  <span>Kasir Retail</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleResetOrder}
              title="Reset Formulir"
              className="p-2 sm:px-3 sm:py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-600 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={14} />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Order Builder (7 cols on desktop, 12 on mobile) */}
        <div className="lg:col-span-7 xl:col-span-7 space-y-4 min-w-0">
          {/* STEP 1: Data Pelanggan */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Data Pelanggan</h2>
                  <p className="text-[11px] text-slate-500">Nama dan WhatsApp untuk nota digital</p>
                </div>
              </div>
              {recentCustomers.length > 0 && (
                <span className="text-[11px] font-semibold text-slate-500 hidden sm:inline">
                  ⚡ Klik nama pelanggan langganan
                </span>
              )}
            </div>

            {/* Recent Customers Quick Chips */}
            {recentCustomers.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block sm:hidden">
                  Pelanggan Sering Datang:
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {recentCustomers.slice(0, 6).map((c, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSelectCustomer(c)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all border flex items-center gap-1.5 cursor-pointer ${
                        customerPhone === c.phone
                          ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <User size={12} className={customerPhone === c.phone ? 'text-white' : 'text-slate-400'} />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Inputs: Nama & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor={customerNameId} className="block text-xs font-bold text-slate-800 mb-1">
                  Nama Pelanggan <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <User size={16} className="absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                  <input
                    id={customerNameId}
                    type="text"
                    required
                    placeholder="Contoh: Ibu Rina"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 transition-all bg-slate-50/40 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={customerPhoneId} className="block text-xs font-bold text-slate-800 mb-1">
                  Nomor WhatsApp <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <Phone size={16} className="absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                  <input
                    id={customerPhoneId}
                    type="tel"
                    required
                    placeholder="08123456789"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 transition-all bg-slate-50/40 focus:bg-white font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Alamat Input (Opsional) */}
            <div>
              <label htmlFor={customerAddressId} className="block text-xs font-medium text-slate-600 mb-1">
                Alamat / Patokan Rumah (Opsional untuk Antar-Jemput)
              </label>
              <div className="relative">
                <MapPin size={15} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  id={customerAddressId}
                  type="text"
                  placeholder="Contoh: Perum Indah Blok B2 / Kos Melati No 12"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all"
                />
              </div>
            </div>
          </div>

          {/* STEP 2: Pilih Layanan */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs">
                  2
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">Pilih Paket Layanan</h2>
                    {totalSelectedCount > 0 && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-700 text-white tracking-wide">
                        {totalSelectedCount} Layanan Aktif
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Gunakan tombol (-) dan (+) untuk menentukan jumlah paket yang dipesan
                  </p>
                </div>
              </div>

              {/* Segmented Category Filter */}
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setServiceCategory('kiloan')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    serviceCategory === 'kiloan'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>🧺 Layanan Laundry</span>
                  {selectedServices.filter((s) => s.category === 'kiloan').length > 0 && (
                    <span className="w-4 h-4 rounded-full bg-cyan-700 text-white text-[9px] font-black flex items-center justify-center">
                      {selectedServices.filter((s) => s.category === 'kiloan').length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setServiceCategory('satuan')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    serviceCategory === 'satuan'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>🛏️ Satuan / Bedcover</span>
                  {selectedServices.filter((s) => s.category === 'satuan').length > 0 && (
                    <span className="w-4 h-4 rounded-full bg-cyan-700 text-white text-[9px] font-black flex items-center justify-center">
                      {selectedServices.filter((s) => s.category === 'satuan').length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Service Cards Grid - Stepper Quantity Counter Enabled */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {filteredServices.map((opt) => {
                const qty = serviceQuantities[opt.id] || 0;
                const isSelected = qty > 0;
                return (
                  <div
                    key={opt.id}
                    onClick={() => {
                      if (qty === 0) {
                        handleUpdateServiceQty(opt.id, 1);
                      }
                    }}
                    className={`p-3.5 rounded-2xl border-2 transition-all flex flex-col justify-between select-none group ${
                      isSelected
                        ? 'border-cyan-600 bg-cyan-50/50 shadow-xs ring-1 ring-cyan-600/30'
                        : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60 cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 text-sm leading-tight">
                            {opt.name}
                          </span>
                          {opt.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-100 text-cyan-800">
                              {opt.badge}
                            </span>
                          )}
                        </div>

                        {/* Active count badge if selected */}
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-700 text-white tracking-wide shrink-0">
                            {qty}x
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                        {opt.description}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-xs sm:text-sm font-black text-cyan-800 block tabular-nums">
                          {formatRupiah(opt.price)}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          {opt.unitLabel}
                        </span>
                      </div>

                      {/* Quantity Counter (Stepper: - / qty / +) */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 shadow-2xs"
                      >
                        <button
                          type="button"
                          disabled={qty === 0}
                          onClick={() => handleUpdateServiceQty(opt.id, -1)}
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center transition-all ${
                            qty > 0
                              ? 'bg-white hover:bg-rose-50 hover:text-rose-600 text-slate-700 shadow-xs cursor-pointer active:scale-90'
                              : 'text-slate-300 bg-transparent cursor-not-allowed'
                          }`}
                          title={`Kurangi ${opt.name}`}
                          aria-label={`Kurangi ${opt.name}`}
                        >
                          <Minus size={14} strokeWidth={2.5} />
                        </button>

                        <span
                          className={`w-7 text-center font-black text-sm tabular-nums ${
                            qty > 0 ? 'text-cyan-900 font-mono' : 'text-slate-400'
                          }`}
                        >
                          {qty}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleUpdateServiceQty(opt.id, 1)}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white shadow-xs flex items-center justify-center cursor-pointer active:scale-90 transition-all"
                          title={`Tambah ${opt.name}`}
                          aria-label={`Tambah ${opt.name}`}
                        >
                          <Plus size={14} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* STEP 3: Berat Timbangan Cucian (Tampil otomatis saat memilih Cuci, Kering, Cuci+Kering, Gosok, atau Drop Off) */}
          {showWeightSection && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs">
                    3
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Berat Timbangan Cucian</h2>
                    <p className="text-[11px] text-slate-500">
                      {hasIronService
                        ? 'Dihitung murni per kg untuk paket setrika & dicatat pada nota'
                        : 'Timbangan riil pakaian dicatat pada nota pelanggan (kapasitas maks 10 kg/mesin)'}
                    </p>
                  </div>
                </div>

                {hasIronService && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {selectedServices
                      .filter((s) => s.pricingModel === 'per_kg')
                      .map((s) => (
                        <span key={s.id} className="text-xs font-bold text-cyan-800 bg-cyan-50 px-2.5 py-1 rounded-lg border border-cyan-200/60">
                          {s.name}: {formatRupiah(s.price)}/kg
                        </span>
                      ))}
                  </div>
                )}
              </div>

              {/* Visual Digital Scale Controller */}
              <div className="p-4 sm:p-5 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-inner space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Digital Scale Direct Manual Input Display */}
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse" />
                      <label
                        htmlFor="manual-weight-scale-input"
                        className="text-[11px] font-mono tracking-wider text-cyan-300 font-bold uppercase"
                      >
                        TIMBANGAN DIGITAL (BISA DIKETIK MANUAL)
                      </label>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="relative inline-flex items-center bg-slate-950/90 border-2 border-slate-700 hover:border-slate-600 focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/40 rounded-xl px-3.5 py-1.5 transition-all shadow-inner group">
                        <input
                          id="manual-weight-scale-input"
                          type="text"
                          inputMode="decimal"
                          value={weightInput}
                          onChange={handleWeightInputChange}
                          onBlur={handleWeightInputBlur}
                          placeholder="0.0"
                          className="w-28 sm:w-36 text-3xl sm:text-4xl font-black font-mono tracking-tight text-cyan-400 bg-transparent text-left focus:outline-none tabular-nums placeholder:text-slate-700"
                          aria-label="Isi berat timbangan manual dalam kilogram"
                        />
                        <span className="text-xl sm:text-2xl font-black font-mono text-cyan-300 ml-1 select-none">
                          KG
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 hidden sm:block leading-tight">
                        <span className="font-semibold text-slate-300">Input Manual Aktif</span>
                        <br />
                        <span className="text-slate-500">Ketik langsung (misal: 3.5 atau 4)</span>
                      </div>
                    </div>

                    {hasIronService ? (
                      <p className="text-xs text-slate-300 mt-1">
                        Total Gosok:{' '}
                        <strong className="text-cyan-300">
                          {formatRupiah(
                            serviceBreakdown
                              .filter((s) => s.pricingModel === 'per_kg')
                              .reduce((sum, item) => sum + item.amount, 0)
                          )}
                        </strong>{' '}
                        ({weightKg} kg)
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 mt-1">
                        Kapasitas per mesin: maks. 10 kg (cucian di bawah 10 kg tetap tarif 1 mesin)
                      </p>
                    )}
                  </div>

                  {/* Tactile Big Stepper */}
                  <div className="flex items-center gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleAddWeight(-0.5)}
                      className="w-12 h-12 sm:w-13 sm:h-13 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 text-white font-black text-2xl flex items-center justify-center transition-all cursor-pointer"
                      aria-label="Kurangi berat 0.5 kg"
                      title="-0.5 kg"
                    >
                      <Minus size={22} strokeWidth={3} />
                    </button>

                    <div className="bg-slate-800/90 px-3 py-2 rounded-xl border border-slate-700 text-center min-w-[76px]">
                      <span className="text-[10px] text-slate-400 uppercase block font-semibold">Step</span>
                      <span className="font-mono font-bold text-sm text-cyan-300">±0.5 kg</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddWeight(0.5)}
                      className="w-12 h-12 sm:w-13 sm:h-13 rounded-xl bg-cyan-600 hover:bg-cyan-500 active:scale-95 text-white font-black text-2xl flex items-center justify-center transition-all cursor-pointer shadow-xs"
                      aria-label="Tambah berat 0.5 kg"
                      title="+0.5 kg"
                    >
                      <Plus size={22} strokeWidth={3} />
                    </button>
                  </div>
                </div>

                {/* Quick Weight Chips */}
                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 font-semibold mr-1">Preset Cepat:</span>
                  {[2, 3, 4, 5, 7, 8, 10, 15].map((kg) => (
                    <button
                      key={kg}
                      type="button"
                      onClick={() => handleSelectPresetKg(kg)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        weightKg === kg
                          ? 'bg-cyan-500 text-slate-900 shadow-xs'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                      }`}
                    >
                      {kg} kg
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3b (Alternatif untuk Satuan Bedcover) */}
          {hasPieceService && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs">
                    {showWeightSection ? '3b' : '3'}
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Jumlah Potong (Satuan / Bedcover)</h2>
                    <p className="text-[11px] text-slate-500">Hitung kuantitas item satuan</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-cyan-800 bg-cyan-50 px-2.5 py-1 rounded-lg border border-cyan-200/60">
                  Total Satuan:{' '}
                  {formatRupiah(
                    serviceBreakdown
                      .filter((s) => s.pricingModel === 'per_pcs')
                      .reduce((sum, item) => sum + item.amount, 0)
                  )}
                </span>
              </div>

              <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-inner flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono tracking-wider text-slate-400 uppercase">
                    QUANTITY COUNTER
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-4xl sm:text-5xl font-black font-mono tracking-tight text-cyan-400 tabular-nums">
                      {pieceCount}
                    </span>
                    <span className="text-lg font-bold font-mono text-slate-300">
                      pcs
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-center sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleAddPiece(-1)}
                    className="w-13 h-13 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 text-white font-black text-2xl flex items-center justify-center transition-all cursor-pointer"
                  >
                    <Minus size={22} strokeWidth={3} />
                  </button>
                  <div className="bg-slate-800/90 px-3 py-2 rounded-xl border border-slate-700 text-center min-w-[80px]">
                    <span className="text-[10px] text-slate-400 uppercase block font-semibold">Jumlah</span>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={pieceCount}
                      onChange={(e) => setPieceCount(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-16 text-center bg-transparent font-mono font-bold text-lg text-white focus:outline-none tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddPiece(1)}
                    className="w-13 h-13 rounded-xl bg-cyan-600 hover:bg-cyan-500 active:scale-95 text-white font-black text-2xl flex items-center justify-center transition-all cursor-pointer shadow-xs"
                  >
                    <Plus size={22} strokeWidth={3} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Produk Retail, Sabun & Minuman (1 Nota Transaksi) */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
            {/* Header Section */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-sm">
                  4
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Produk Retail, Sabun & Minuman
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      1 Nota
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih sabun sachet/botol, minuman, atau snack untuk digabung langsung dalam 1 nota transaksi
                  </p>
                </div>
              </div>

              {retailItems.length > 0 && (
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="text-xs font-bold text-cyan-800 bg-cyan-50 px-2.5 py-1 rounded-lg border border-cyan-200">
                    {retailItems.reduce((sum, r) => sum + r.quantity, 0)} item ({formatRupiah(retailTotal)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setRetailItems([])}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:underline px-2 py-1 rounded-md cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>

            {/* Soap Reminder Notice Banner */}
            <div className="p-3 bg-amber-50/90 rounded-xl border border-amber-200/80 flex items-start gap-2.5 text-xs text-amber-900">
              <Sparkles size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold block">Pilihan Sabun Laundry di Katalog Retail:</span>
                <span className="text-amber-800 leading-relaxed block">
                  Tarif cuci mesin default <strong>belum termasuk sabun toko</strong> (bawa sendiri). Jika pelanggan ingin sabun toko, silakan pilih produk sabun sachet atau botol di tab <strong>Sabun & Deterjen</strong> di bawah agar otomatis masuk ke nota transaksi ini.
                </span>
              </div>
            </div>

            {/* Controls: Category Filter Tabs & Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setRetailCategory('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                    retailCategory === 'all'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                >
                  <span>Semua</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    retailCategory === 'all' ? 'bg-slate-700 text-white' : 'bg-white text-slate-600'
                  }`}>
                    {retailProducts.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRetailCategory('soap')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                    retailCategory === 'soap'
                      ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                      : 'bg-cyan-50/80 hover:bg-cyan-100/70 text-cyan-800 border-cyan-200'
                  }`}
                >
                  <span>🧼 Sabun & Deterjen</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    retailCategory === 'soap' ? 'bg-cyan-800 text-white' : 'bg-white text-cyan-700'
                  }`}>
                    {soapCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRetailCategory('beverage')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                    retailCategory === 'beverage'
                      ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                >
                  <span>🥤 Minuman</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    retailCategory === 'beverage' ? 'bg-cyan-800 text-white' : 'bg-white text-slate-600'
                  }`}>
                    {beverageCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRetailCategory('snack')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                    retailCategory === 'snack'
                      ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                  }`}
                >
                  <span>🍿 Snack</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    retailCategory === 'snack' ? 'bg-cyan-800 text-white' : 'bg-white text-slate-600'
                  }`}>
                    {snackCount}
                  </span>
                </button>

                {otherCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setRetailCategory('other')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                      retailCategory === 'other'
                        ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span>📦 Lainnya</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      retailCategory === 'other' ? 'bg-cyan-800 text-white' : 'bg-white text-slate-600'
                    }`}>
                      {otherCount}
                    </span>
                  </button>
                )}
              </div>

              {/* Search Bar */}
              <div className="relative min-w-[180px] sm:w-56">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari barang retail..."
                  value={retailSearchQuery}
                  onChange={(e) => setRetailSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 bg-slate-50 focus:bg-white"
                />
                {retailSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setRetailSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Retail Items Grid */}
            {filteredRetailProducts.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                <Package size={24} className="mx-auto text-slate-400 mb-1.5" />
                <p className="font-semibold text-slate-700">Tidak ada produk retail yang ditemukan</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Coba ubah kata kunci pencarian atau ganti kategori.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {filteredRetailProducts.map((item) => {
                  const cartItem = retailItems.find((r) => r.itemId === item.id);
                  const selectedQty = cartItem ? cartItem.quantity : 0;
                  const isOutOfStock = item.stockQuantity <= 0;
                  const isLowStock = !isOutOfStock && item.stockQuantity <= item.minStockAlert;

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border-2 transition-all flex flex-col justify-between select-none ${
                        isOutOfStock
                          ? 'border-slate-200 bg-slate-50/70 opacity-60'
                          : selectedQty > 0
                          ? 'border-cyan-600 bg-cyan-50/50 shadow-2xs ring-1 ring-cyan-600/30'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50 shadow-2xs'
                      }`}
                    >
                      <div>
                        {/* Top: Category Tag & Selected Badge */}
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 truncate">
                            {isSoapItem(item)
                              ? '🧼 Sabun'
                              : isBeverageItem(item)
                              ? '🥤 Minuman'
                              : isSnackItem(item)
                              ? '🍿 Snack'
                              : '📦 Retail'}
                          </span>
                          {selectedQty > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-cyan-700 text-white shrink-0">
                              {selectedQty}x
                            </span>
                          )}
                        </div>

                        {/* Name */}
                        <div className="text-xs font-bold text-slate-900 line-clamp-2 leading-tight">
                          {item.name}
                        </div>

                        {/* Stock status */}
                        <div className="text-[10px] font-medium mt-1">
                          {isOutOfStock ? (
                            <span className="text-rose-600 font-bold">Stok Habis</span>
                          ) : isLowStock ? (
                            <span className="text-amber-700 font-semibold">Sisa {item.stockQuantity} {item.unit}</span>
                          ) : (
                            <span className="text-slate-500">Stok: {item.stockQuantity} {item.unit}</span>
                          )}
                        </div>
                      </div>

                      {/* Bottom Price & Add/Counter Actions */}
                      <div className="flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100">
                        <span className="text-xs font-black text-cyan-800 tabular-nums">
                          {formatRupiah(item.sellingPrice)}
                        </span>

                        {isOutOfStock ? (
                          <span className="text-[10px] text-slate-400 font-bold">Habis</span>
                        ) : selectedQty > 0 ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateRetailQty(item.id, -1);
                              }}
                              className="w-5 h-5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center cursor-pointer"
                              title="Kurangi"
                            >
                              -
                            </button>
                            <span className="text-xs font-black w-4 text-center tabular-nums">
                              {selectedQty}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddRetailItem(item);
                              }}
                              className="w-5 h-5 rounded bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-xs flex items-center justify-center cursor-pointer shadow-xs"
                              title="Tambah"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddRetailItem(item)}
                            className="px-2 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200/80 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                          >
                            <Plus size={12} strokeWidth={3} />
                            <span>Tambah</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Selected Retail Items Summary Box */}
            {retailItems.length > 0 && (
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <div className="flex items-center gap-1.5 text-slate-800">
                    <ShoppingBag size={14} className="text-cyan-700" />
                    <span>Rincian Retail dalam Nota ({retailItems.length} barang):</span>
                  </div>
                  <span className="text-cyan-800 font-black tabular-nums">
                    Total: {formatRupiah(retailTotal)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {retailItems.map((item) => (
                    <div
                      key={item.itemId}
                      className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-2xs text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-semibold text-slate-800 truncate block">{item.name}</span>
                        <span className="text-[10px] text-slate-500">
                          {formatRupiah(item.unitPrice)} / item
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(item.itemId, -1)}
                          className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-bold w-5 text-center tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(item.itemId, 1)}
                          className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                        <span className="font-black text-slate-900 w-20 text-right tabular-nums">
                          {formatRupiah(item.totalPrice)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(item.itemId, -item.quantity)}
                          className="w-6 h-6 text-slate-400 hover:text-rose-600 rounded flex items-center justify-center transition-colors cursor-pointer ml-1"
                          title="Hapus"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Catatan Khusus Pakaian (Opsional) */}
            <div className="pt-2 border-t border-slate-100">
              <label htmlFor={notesId} className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Khusus Pakaian (Opsional)
              </label>
              <input
                id={notesId}
                type="text"
                placeholder="Contoh: Baju putih dipisah cuci, noda saus di kerah kemeja"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all bg-slate-50/50 focus:bg-white"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Sticky POS Ticket & Payment Panel (Desktop/Tablet) */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-5 min-w-0">
          <div className="sticky top-20 bg-white rounded-2xl border-2 border-slate-200 shadow-sm p-5 space-y-4">
            {/* Ticket Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-cyan-700" />
                <span className="font-black text-sm text-slate-900 uppercase tracking-wider">
                  Tiket Kasir / Nota
                </span>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                LIVE TICKET
              </span>
            </div>

            {/* Customer Summary Tag */}
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Pelanggan</span>
                <span className="font-bold text-slate-800">
                  {customerName ? customerName : 'Belum diisi'}
                </span>
              </div>
              <span className="font-mono text-slate-600">
                {customerPhone ? customerPhone : '-'}
              </span>
            </div>

            {/* Breakdown Itemized */}
            <div className="space-y-2 text-xs text-slate-700 pt-1">
              <div className="space-y-1.5 pb-2 border-b border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Layanan ({serviceBreakdown.length}):
                </span>
                {serviceBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-1">Belum ada paket dipilih</p>
                ) : (
                  serviceBreakdown.map((item) => (
                    <div key={item.id} className="flex justify-between items-center">
                      <div className="pr-2">
                        <span className="font-semibold text-slate-900 block">{item.name}</span>
                        <span className="text-[11px] text-slate-500">{item.qtyText}</span>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatRupiah(item.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {showWeightSection && weightKg > 0 && (
                <div className="flex justify-between items-center text-slate-600 pb-1">
                  <span>Timbangan Cucian</span>
                  <span className="font-bold tabular-nums text-slate-800">{weightKg} kg</span>
                </div>
              )}

              {retailTotal > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  <div className="flex justify-between items-center text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <span>Retail ({retailItems.length} item)</span>
                    <span className="text-cyan-800 font-black tabular-nums">+{formatRupiah(retailTotal)}</span>
                  </div>
                  {retailItems.map((r) => (
                    <div key={r.itemId} className="flex justify-between items-center text-xs">
                      <span className="text-slate-700 truncate pr-2">
                        {r.quantity}x {r.name}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(r.totalPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Grand Total Readout */}
            <div className="pt-3 border-t-2 border-dashed border-slate-200 flex justify-between items-baseline">
              <div>
                <span className="text-xs font-bold text-slate-600 block">TOTAL TAGIHAN</span>
                <span className="text-[10px] text-slate-400">Termasuk seluruh opsi</span>
              </div>
              <span className="text-3xl font-black text-slate-900 tabular-nums tracking-tight">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            {/* Payment Status Switcher: Lunas vs Bayar Nanti */}
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Status Pembayaran:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('paid')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    paymentStatus === 'paid'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Check size={14} strokeWidth={3} />
                  <span>Lunas Sekarang</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus('unpaid')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    paymentStatus === 'unpaid'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Clock size={14} />
                  <span>Bayar Nanti (Saat Ambil)</span>
                </button>
              </div>
            </div>

            {/* Payment Method & Cash Quick-Pad */}
            {paymentStatus === 'paid' && (
              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Metode Pembayaran:</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        paymentMethod === 'cash'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Banknote size={14} />
                      <span>Tunai</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qris')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        paymentMethod === 'qris'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <QrCode size={14} />
                      <span>QRIS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('transfer')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                        paymentMethod === 'transfer'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Building2 size={14} />
                      <span>Transfer</span>
                    </button>
                  </div>
                </div>

                {/* Cash Calculator & Quick Presets */}
                {paymentMethod === 'cash' && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <label htmlFor={cashAmountId} className="block text-xs font-bold text-slate-800">
                      Uang Diterima dari Pelanggan:
                    </label>

                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                      <input
                        id={cashAmountId}
                        type="number"
                        placeholder={totalAmount.toString()}
                        value={amountPaidInput || ''}
                        onChange={(e) => setAmountPaidInput(parseFloat(e.target.value) || 0)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white font-mono font-black text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums"
                      />
                    </div>

                    {/* Quick Cash Buttons */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setAmountPaidInput(totalAmount)}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                      >
                        Uang Pas
                      </button>
                      {[20000, 50000, 100000, 200000].map((amt) => {
                        if (amt < totalAmount) return null;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setAmountPaidInput(amt)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer"
                          >
                            {formatRupiah(amt)}
                          </button>
                        );
                      })}
                    </div>

                    {/* Change Display */}
                    {amountPaidInput > totalAmount && (
                      <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 flex items-center justify-between mt-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider">Kembalian:</span>
                        <span className="text-lg font-black font-mono tabular-nums">
                          {formatRupiah(amountPaidInput - totalAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Submit Action Button */}
            <button
              type="button"
              disabled={totalSelectedCount === 0 || isSubmitting}
              onClick={() => handleSubmit()}
              className={`w-full py-4 px-4 rounded-xl font-black text-sm tracking-wide shadow-md transition-all flex items-center justify-center gap-2 ${
                totalSelectedCount === 0 || isSubmitting
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                  : 'bg-cyan-700 hover:bg-cyan-800 active:scale-[0.99] text-white cursor-pointer'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>MEMPROSES PESANAN...</span>
                </>
              ) : (
                <>
                  <Check size={18} strokeWidth={3} />
                  <span>{totalSelectedCount === 0 ? 'PILIH MINIMAL 1 LAYANAN' : 'SIMPAN & BUAT NOTA'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE STICKY FLOATING CHECKOUT BAR (< 1024px) */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 sm:p-4 shadow-lg">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 truncate max-w-[200px]">
              {selectedServices.length > 0
                ? selectedServices.map((s) => `${s.quantity}x ${s.name}`).join(' + ')
                : 'Belum ada paket dipilih'}
              {retailItems.length > 0 ? ` + ${retailItems.length} retail` : ''}
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
              {formatRupiah(totalAmount)}
            </div>
          </div>

          <button
            type="button"
            disabled={totalSelectedCount === 0}
            onClick={() => setIsMobileDrawerOpen(true)}
            className={`flex-1 max-w-[200px] py-3 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all ${
              totalSelectedCount === 0
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-cyan-700 hover:bg-cyan-800 active:scale-95 text-white cursor-pointer'
            }`}
          >
            <Receipt size={16} />
            <span>Bayar / Nota</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* MOBILE BOTTOM SHEET DRAWER */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col justify-end">
          <div
            className="fixed inset-0"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-hidden="true"
          />

          <div className="relative bg-white rounded-t-3xl border-t border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4">
            {/* Sheet Handle & Close */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-cyan-700" />
                <span className="font-black text-base text-slate-900">Rincian Pembayaran</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer"
                aria-label="Tutup rincian"
              >
                <X size={18} />
              </button>
            </div>

            {/* Customer Summary */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Pelanggan</span>
                <span className="font-bold text-slate-900">{customerName || 'Belum diisi'}</span>
              </div>
              <span className="font-mono text-slate-600">{customerPhone || '-'}</span>
            </div>

            {/* Breakdown */}
            <div className="space-y-2 text-xs text-slate-700 py-1">
              <div className="space-y-1.5 pb-2 border-b border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Layanan ({serviceBreakdown.length}):
                </span>
                {serviceBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-1">Belum ada paket dipilih</p>
                ) : (
                  serviceBreakdown.map((item) => (
                    <div key={item.id} className="flex justify-between items-center">
                      <span className="font-medium text-slate-800">{item.name} ({item.qtyText})</span>
                      <span className="font-bold text-slate-900 tabular-nums">{formatRupiah(item.amount)}</span>
                    </div>
                  ))
                )}
              </div>

              {showWeightSection && weightKg > 0 && (
                <div className="flex justify-between items-center text-slate-600 pb-1">
                  <span>Timbangan Cucian</span>
                  <span className="font-bold tabular-nums text-slate-800">{weightKg} kg</span>
                </div>
              )}

              {retailTotal > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  <div className="flex justify-between items-center text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    <span>Retail ({retailItems.length} item)</span>
                    <span className="text-cyan-800 font-black tabular-nums">+{formatRupiah(retailTotal)}</span>
                  </div>
                  {retailItems.map((r) => (
                    <div key={r.itemId} className="flex justify-between items-center text-xs">
                      <span className="text-slate-700 truncate pr-2">
                        {r.quantity}x {r.name}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatRupiah(r.totalPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Grand Total */}
            <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
              <span className="text-xs font-bold text-slate-600">TOTAL TAGIHAN:</span>
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            {/* Status Switcher */}
            <div className="space-y-1.5 pt-1">
              <label className="block text-xs font-bold text-slate-700">Status Bayar:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('paid')}
                  className={`py-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                    paymentStatus === 'paid'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  ✓ Lunas Sekarang
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus('unpaid')}
                  className={`py-2 rounded-xl text-xs font-bold border-2 transition-all cursor-pointer ${
                    paymentStatus === 'unpaid'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  ⏳ Bayar Nanti
                </button>
              </div>
            </div>

            {/* Payment Method */}
            {paymentStatus === 'paid' && (
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-bold text-slate-700">Metode Bayar:</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      paymentMethod === 'cash'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    💵 Tunai
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('qris')}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      paymentMethod === 'qris'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    📱 QRIS
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('transfer')}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      paymentMethod === 'transfer'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    🏦 Transfer
                  </button>
                </div>

                {paymentMethod === 'cash' && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Uang Diterima:</label>
                    <input
                      type="number"
                      placeholder={totalAmount.toString()}
                      value={amountPaidInput || ''}
                      onChange={(e) => setAmountPaidInput(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 text-base tabular-nums bg-white"
                    />

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setAmountPaidInput(totalAmount)}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700"
                      >
                        Uang Pas
                      </button>
                      {[20000, 50000, 100000, 200000].map((amt) => {
                        if (amt < totalAmount) return null;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setAmountPaidInput(amt)}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700"
                          >
                            {formatRupiah(amt)}
                          </button>
                        );
                      })}
                    </div>

                    {amountPaidInput > totalAmount && (
                      <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase">Kembalian:</span>
                        <span className="text-base font-black font-mono">
                          {formatRupiah(amountPaidInput - totalAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Confirm Submit */}
            <button
              type="button"
              disabled={totalSelectedCount === 0 || isSubmitting}
              onClick={() => handleSubmit()}
              className={`w-full py-4 px-4 rounded-xl text-white font-black text-sm tracking-wide shadow-md transition-all flex items-center justify-center gap-2 ${
                totalSelectedCount === 0 || isSubmitting
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                  : 'bg-cyan-700 active:bg-cyan-800 cursor-pointer'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>MEMPROSES PESANAN...</span>
                </>
              ) : (
                <>
                  <Check size={18} strokeWidth={3} />
                  <span>{totalSelectedCount === 0 ? 'PILIH MINIMAL 1 LAYANAN' : 'SIMPAN & SELESAIKAN NOTA'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
