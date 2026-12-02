import React, { useState, useEffect, useId, useMemo } from 'react';
import {
  X,
  User,
  Phone,
  MapPin,
  Scale,
  Plus,
  Minus,
  Trash2,
  Banknote,
  QrCode,
  Check,
  Clock,
  Loader2,
  FileText,
  AlertCircle,
} from 'lucide-react';
import {
  LaundryOrder,
  SelectedServiceItem,
  OrderItemRetail,
  PaymentMethod,
  PaymentStatus,
  LaundryService,
  InventoryItem,
} from '../../types';
import { formatRupiah, formatNumber } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
import { storage } from '../../services/storage';
import { api } from '../../services/api';
import {
  SELF_SCAN_QRIS_METHOD,
  checkSelfScanQrisEligibility,
  isNonCashPaymentMethod,
  isSelfScanQrisMethod,
  normalizePaymentMethod,
} from '../../utils/paymentMethods';
import {
  sortRetailProductsWithSoapAndPerfumePriority,
  isIronServiceItem,
  isSoapItem,
  matchesDropOffText,
} from '../../utils/orderWorkflow';
import {
  isMisclassifiedRetailServiceName,
  isPureRetailOrder,
  isPureRetailServiceName,
  normalizeOrderRetailItems,
} from '../../utils/retailMetrics';

interface EditOrderModalProps {
  order: LaundryOrder;
  isOpen: boolean;
  onClose: () => void;
  onSave: (orderId: string, updatedData: Partial<LaundryOrder>) => Promise<any> | void;
  services?: LaundryService[];
  inventory?: InventoryItem[];
}

export const EditOrderModal: React.FC<EditOrderModalProps> = ({
  order,
  isOpen,
  onClose,
  onSave,
  services: servicesProp,
  inventory: inventoryProp,
}) => {
  const customerNameId = useId();
  const customerPhoneId = useId();
  const customerAddressId = useId();
  const notesId = useId();

  // 1. Customer State
  const [customerName, setCustomerName] = useState<string>(order.customerName || '');
  const [customerPhone, setCustomerPhone] = useState<string>(order.customerPhone || '');
  const [customerAddress, setCustomerAddress] = useState<string>(order.customerAddress || '');

  // 2. Weight & Services State
  const initialWeight = Number(order.weightKg ?? (order as any).weight_kg ?? 0);
  const [weightKg, setWeightKg] = useState<number>(initialWeight);
  const initialIronWeight = Number(order.ironWeightKg ?? (order as any).iron_weight_kg ?? 0);
  const [ironWeightKg, setIronWeightKg] = useState<number>(initialIronWeight);

  // 3. Live Services Catalog
  const [liveServices, setLiveServices] = useState<LaundryService[]>(() => {
    if (servicesProp && servicesProp.length > 0) return servicesProp;
    try {
      return storage.getServices();
    } catch {
      return [];
    }
  });

  // 4. Live Inventory Catalog (Directly from Stok section)
  const [liveInventory, setLiveInventory] = useState<InventoryItem[]>(() => {
    if (inventoryProp && inventoryProp.length > 0) return inventoryProp;
    try {
      return storage.getInventory();
    } catch {
      return [];
    }
  });

  // Always keep catalog fresh on open / mount so newly added products or services appear immediately
  useEffect(() => {
    if (servicesProp && servicesProp.length > 0) {
      setLiveServices(servicesProp);
    } else {
      api.getServices().then((svcs) => {
        if (svcs && svcs.length > 0) setLiveServices(svcs);
      }).catch(() => {});
    }

    if (inventoryProp && inventoryProp.length > 0) {
      setLiveInventory(inventoryProp);
    } else {
      api.getInventory().then((inv) => {
        if (inv && inv.length > 0) setLiveInventory(inv);
      }).catch(() => {});
    }
  }, [servicesProp, inventoryProp, isOpen]);

  // Available active store services
  const storeServices = useMemo<LaundryService[]>(() => {
    return liveServices.filter((s) => s.is_active !== false);
  }, [liveServices]);

  // Available inventory retail products (all items in Stok section)
  const storeInventory = useMemo<InventoryItem[]>(() => {
    const valid = liveInventory.filter((item) => item.name && item.name.trim() !== '');
    return sortRetailProductsWithSoapAndPerfumePriority(valid);
  }, [liveInventory]);

  // Parse existing services on order (never fabricate a fake service for pure retail orders)
  const initialServices: SelectedServiceItem[] = useMemo(() => {
    if (isPureRetailOrder(order, storeInventory)) {
      return [];
    }

    if (order.selectedServices && order.selectedServices.length > 0) {
      return order.selectedServices
        .filter(
          (s) =>
            s?.name &&
            !isPureRetailServiceName(s.name) &&
            !isMisclassifiedRetailServiceName(s.name, storeInventory)
        )
        .map((s) => {
          // Guarantee unit price is filled from catalog if it was 0
          let p = s.price;
          if ((!p || p <= 0) && storeServices.length > 0) {
            const matched = storeServices.find((cs) => cs.id === s.id || cs.name === s.name);
            if (matched && matched.base_price > 0) p = matched.base_price;
          }
          return { ...s, price: p || s.price || 0 };
        });
    }

    if (
      isPureRetailServiceName(order.serviceName) ||
      isMisclassifiedRetailServiceName(order.serviceName, storeInventory)
    ) {
      return [];
    }

    // Fallback if order only had single service header
    const fallbackLaundryTotal = Math.max(
      0,
      order.baseAmount || (order.totalAmount || 0) - (order.retailTotal || 0)
    );
    let matchedPrice = order.unitPrice || fallbackLaundryTotal || 0;
    if ((!matchedPrice || matchedPrice <= 0) && storeServices.length > 0) {
      const matched = storeServices.find(
        (cs) => cs.id === order.serviceType || cs.name === order.serviceName
      );
      if (matched && matched.base_price > 0) matchedPrice = matched.base_price;
    }

    return [
      {
        id: (order.serviceType || 'custom') as any,
        name: order.serviceName || 'Layanan Laundry',
        price: matchedPrice,
        amount: fallbackLaundryTotal || matchedPrice,
        quantity: order.weightKg || 1,
        qtyText: `${order.weightKg || 1} kg`,
        pricingModel: 'per_kg',
      },
    ];
  }, [order, storeServices, storeInventory]);

  const [selectedServices, setSelectedServices] = useState<SelectedServiceItem[]>(initialServices);

  // 5. Retail Items State (normalized with catalog price recovery so unitPrice & totalPrice are never 0)
  const initialRetailItems = useMemo(() => {
    return normalizeOrderRetailItems(order, storeInventory).map((r) => ({ ...r }));
  }, [order, storeInventory]);

  const originalRetailQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    normalizeOrderRetailItems(order, storeInventory).forEach((r) => {
      if (r.itemId) {
        map.set(r.itemId, (map.get(r.itemId) || 0) + r.quantity);
      }
    });
    return map;
  }, [order, storeInventory]);

  const [retailItems, setRetailItems] = useState<OrderItemRetail[]>(initialRetailItems);

  // 6. Notes State
  const [notes, setNotes] = useState<string>(order.notes || '');

  // 7. Payment State
  const initialIsPaid = order.paymentStatus === 'paid';
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    order.paymentStatus || 'unpaid'
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    normalizePaymentMethod(order.paymentMethod, order.paymentStatus) || 'cash'
  );
  const [amountPaidInput, setAmountPaidInput] = useState<number>(
    initialIsPaid ? order.amountPaid || order.totalAmount || 0 : 0
  );

  const [selectedNewServiceId, setSelectedNewServiceId] = useState<string>('');
  const [selectedNewProductId, setSelectedNewProductId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  if (!isOpen) return null;

  const hasIronService = selectedServices.some((s) => isIronServiceItem(s));

  // Real-time calculation of services
  const recalculatedServices = selectedServices.map((s) => {
    let amount = 0;
    let qtyText = '';
    const q = s.quantity || 1;

    // Ensure price is resolved
    let unitP = s.price;
    if ((!unitP || unitP <= 0) && storeServices.length > 0) {
      const matchCatalog = storeServices.find((cs) => cs.id === s.id || cs.name === s.name);
      if (matchCatalog && matchCatalog.base_price > 0) unitP = matchCatalog.base_price;
    }

    const isIron = isIronServiceItem(s);
    const effectiveW = isIron
      ? (ironWeightKg > 0 ? ironWeightKg : (weightKg > 0 ? weightKg : 0))
      : (weightKg > 0 ? weightKg : 0);

    if (s.pricingModel === 'per_mesin') {
      const effectiveMachines = Math.max(q, weightKg > 0 ? Math.ceil(weightKg / 10) : 0);
      amount = effectiveMachines * unitP;
      qtyText = weightKg > 0 ? `${effectiveMachines} Mesin • ${weightKg} kg` : `${effectiveMachines} Mesin`;
    } else if (s.pricingModel === 'per_kg') {
      amount = Math.round(effectiveW * unitP);
      qtyText = effectiveW > 0 ? `${effectiveW} kg @ ${formatRupiah(unitP)}/kg` : `- kg @ ${formatRupiah(unitP)}/kg`;
    } else {
      amount = q * unitP;
      qtyText = `${q} potong`;
    }

    return {
      ...s,
      price: unitP,
      amount,
      qtyText,
      weightKg: effectiveW,
    };
  });

  const baseAmount = recalculatedServices.reduce((sum, item) => sum + item.amount, 0);
  const retailTotal = retailItems.reduce((acc, curr) => acc + curr.totalPrice, 0);
  const discount = order.discount || 0;
  const subtotal = baseAmount + retailTotal;
  const totalAmount = Math.max(0, subtotal - discount);

  const isRetailOnlyDraft = recalculatedServices.length === 0 && retailItems.length > 0;
  const hasDropOffDraft =
    !isRetailOnlyDraft &&
    recalculatedServices.some(
      (s) =>
        matchesDropOffText(s.name) ||
        matchesDropOffText(s.category) ||
        matchesDropOffText(s.code) ||
        matchesDropOffText(s.id)
    );

  const selfScanEligibility = checkSelfScanQrisEligibility({
    selectedServices: recalculatedServices,
    retailItems,
    orderType: isRetailOnlyDraft ? 'retail_only' : hasDropOffDraft ? 'drop_off' : 'laundry_only',
    ironOption: hasIronService,
  });

  const isSelfScanResetToCash =
    isSelfScanQrisMethod(paymentMethod) && !selfScanEligibility.eligible;
  const activePaymentMethod: PaymentMethod = isSelfScanResetToCash ? 'cash' : paymentMethod;

  // Payment Calculation
  const isPaidMode = paymentStatus === 'paid';
  const effectiveAmountPaid = isPaidMode
    ? isNonCashPaymentMethod(activePaymentMethod)
      ? totalAmount
      : amountPaidInput > 0
        ? amountPaidInput
        : totalAmount
    : 0;

  const isUnderpaid =
    isPaidMode && activePaymentMethod === 'cash' && amountPaidInput > 0 && amountPaidInput < totalAmount;
  const underpaidAmount = isUnderpaid ? totalAmount - effectiveAmountPaid : 0;
  const effectiveChange =
    isPaidMode && !isUnderpaid ? Math.max(0, effectiveAmountPaid - totalAmount) : 0;
  const effectivePaymentStatus: PaymentStatus =
    isPaidMode && !isUnderpaid ? 'paid' : 'unpaid';
  const effectivePaymentMethod: PaymentMethod = isPaidMode ? activePaymentMethod : ('' as any);

  // Service Management Handlers
  const handleUpdateServiceQty = (serviceId: string, delta: number) => {
    setSelectedServices((prev) =>
      prev
        .map((s) => {
          if (s.id === serviceId) {
            const newQty = Math.max(0, (s.quantity || 1) + delta);
            if (newQty === 0) return null;
            return { ...s, quantity: newQty };
          }
          return s;
        })
        .filter(Boolean) as SelectedServiceItem[]
    );
  };

  const handleRemoveService = (serviceId: string) => {
    setSelectedServices((prev) => prev.filter((s) => s.id !== serviceId));
  };

  const handleAddService = () => {
    if (!selectedNewServiceId) return;
    const found = storeServices.find((s) => s.id === selectedNewServiceId);
    if (!found) return;

    if (selectedServices.some((s) => s.id === found.id)) {
      handleUpdateServiceQty(found.id, 1);
    } else {
      const pModel: 'per_mesin' | 'per_kg' =
        found.pricing_model === 'per_kg' || found.unit === 'kg' ? 'per_kg' : 'per_mesin';
      setSelectedServices((prev) => [
        ...prev,
        {
          id: found.id as any,
          name: found.name,
          category: found.category,
          code: found.code,
          price: found.base_price,
          amount: pModel === 'per_kg' ? Math.round(weightKg * found.base_price) : found.base_price,
          quantity: 1,
          qtyText: `${pModel === 'per_kg' ? weightKg : 1} ${found.unit}`,
          pricingModel: pModel,
          unit: found.unit,
        },
      ]);
    }
    setSelectedNewServiceId('');
  };

  // Retail Item Handlers (with available stock guard accounting for qty already held by this order)
  const getMaxAllowedRetailQty = (itemId: string): { maxQty: number; availableStock: number; unit: string; name: string } | null => {
    const inv = storeInventory.find((p) => p.id === itemId);
    if (!inv) return null;
    const reservedByOrder = order.status === 'canceled' ? 0 : (originalRetailQtyMap.get(itemId) || 0);
    const availableStock = Math.max(0, inv.stockQuantity || 0);
    return {
      maxQty: availableStock + reservedByOrder,
      availableStock,
      unit: inv.unit || 'pcs',
      name: inv.name,
    };
  };

  const handleUpdateRetailQty = (itemId: string, delta: number) => {
    if (delta > 0) {
      const limit = getMaxAllowedRetailQty(itemId);
      const currentItem = retailItems.find((r) => r.itemId === itemId);
      if (limit && currentItem && currentItem.quantity + delta > limit.maxQty) {
        setErrorMessage(
          `Stok produk "${limit.name}" hanya tersisa ${limit.availableStock} ${limit.unit} (maks. ${limit.maxQty} ${limit.unit} pada nota ini).`
        );
        return;
      }
    }
    setErrorMessage('');
    setRetailItems((prev) =>
      prev
        .map((item) => {
          if (item.itemId === itemId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            return {
              ...item,
              quantity: newQty,
              totalPrice: Math.round(newQty * item.unitPrice),
            };
          }
          return item;
        })
        .filter(Boolean) as OrderItemRetail[]
    );
  };

  const handleAddRetailProduct = () => {
    if (!selectedNewProductId) return;
    const product = storeInventory.find((p) => p.id === selectedNewProductId);
    if (!product) return;

    if ((product.sellingPrice || 0) <= 0) {
      setErrorMessage(
        `Harga jual produk "${product.name}" belum diatur (Rp 0). Silakan atur harga jual di menu Stok terlebih dahulu.`
      );
      return;
    }

    const existingIdx = retailItems.findIndex((r) => r.itemId === product.id);
    if (existingIdx >= 0) {
      handleUpdateRetailQty(product.id, 1);
    } else {
      const limit = getMaxAllowedRetailQty(product.id);
      if (limit && limit.maxQty < 1) {
        setErrorMessage(`Stok produk "${product.name}" saat ini habis.`);
        return;
      }
      setErrorMessage('');
      const price = product.sellingPrice || 0;
      setRetailItems((prev) => [
        ...prev,
        {
          itemId: product.id,
          name: product.name,
          quantity: 1,
          unitPrice: price,
          totalPrice: price,
        },
      ]);
    }
    setSelectedNewProductId('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!customerName.trim()) {
      setErrorMessage('Nama pelanggan tidak boleh kosong.');
      return;
    }

    if (selectedServices.length === 0 && retailItems.length === 0) {
      setErrorMessage('Pesanan harus memiliki minimal 1 paket layanan atau 1 produk retail.');
      return;
    }

    if (isPaidMode && isSelfScanQrisMethod(effectivePaymentMethod) && !selfScanEligibility.eligible) {
      setPaymentMethod('cash');
      setErrorMessage(
        selfScanEligibility.reason ||
          'Metode pembayaran Scan Qris Sendiri hanya berlaku untuk layanan Cuci basah, Cuci kering, dan/atau Kering saja.'
      );
      return;
    }

    const isRetailOnly = recalculatedServices.length === 0 && retailItems.length > 0;

    // Check if Drop-Off from services catalog
    const isDropOff =
      !isRetailOnly &&
      recalculatedServices.some((s) => {
        return (
          matchesDropOffText(s.name) ||
          matchesDropOffText(s.category) ||
          matchesDropOffText(s.code) ||
          matchesDropOffText(s.id)
        );
      });

    const resolvedOrderType = isRetailOnly ? 'retail_only' : isDropOff ? 'drop_off' : 'laundry_only';
    const resolvedWeight = isRetailOnly
      ? 0
      : (weightKg > 0 ? weightKg : (hasIronService && ironWeightKg > 0 ? ironWeightKg : 0));
    const resolvedIronWeight = !isRetailOnly && hasIronService ? (ironWeightKg > 0 ? ironWeightKg : 0) : 0;
    const hasSoapRetail = retailItems.some((r) => {
      const inv = storeInventory.find(
        (p) => p.id === r.itemId || p.name.toLowerCase().trim() === r.name.toLowerCase().trim()
      );
      return isSoapItem({ name: r.name, category: inv?.category });
    });
    const resolvedSoapOption: 'shop_soap' | 'bring_own' = hasSoapRetail ? 'shop_soap' : 'bring_own';

    setIsSubmitting(true);
    try {
      const updatedData: Partial<LaundryOrder> = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim() || undefined,
        weightKg: resolvedWeight,
        weight_kg: resolvedWeight,
        ironWeightKg: resolvedIronWeight,
        iron_weight_kg: resolvedIronWeight,
        ironOption: !isRetailOnly && hasIronService,
        soapOption: resolvedSoapOption,
        selectedServices: recalculatedServices,
        serviceName: isRetailOnly
          ? 'Penjualan Retail / Minuman'
          : recalculatedServices.map((s) => `${s.quantity || 1}x ${s.name}`).join(' + '),
        serviceType: isRetailOnly ? 'custom' : (recalculatedServices[0]?.id || order.serviceType),
        unitPrice: isRetailOnly ? 0 : (recalculatedServices[0]?.price || order.unitPrice),
        baseAmount: isRetailOnly ? 0 : baseAmount,
        retailItems,
        retailTotal,
        subtotal,
        totalAmount,
        notes: notes.trim() || undefined,
        paymentStatus: effectivePaymentStatus,
        paymentMethod: effectivePaymentMethod,
        amountPaid: effectiveAmountPaid,
        change: effectiveChange,
        orderType: resolvedOrderType,
        order_type: resolvedOrderType,
        dropOffType: isDropOff ? 'store_drop' : 'customer_drop',
      };

      await onSave(order.id, updatedData);
      onClose();
    } catch (err: any) {
      console.error('[Edit Order Error]:', err);
      setErrorMessage(err.message || 'Gagal menyimpan perubahan nota.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150 my-6 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-cyan-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-600/40 text-cyan-300 border border-cyan-400/30 flex items-center justify-center shadow-xs">
              <FileText size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-white">
                  Edit Nota: {order.invoiceNo}
                </h3>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-cyan-800 text-cyan-200 border border-cyan-700">
                  Tetap 1 Nota
                </span>
              </div>
              <p className="text-[11px] text-cyan-200/80 mt-0.5">
                Sesuaikan rincian layanan, berat cucian, data pelanggan, atau pembayaran nota ini
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Tutup edit nota"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-6 space-y-5 text-xs flex-1">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span className="font-medium text-xs">{errorMessage}</span>
            </div>
          )}

          {/* Section 1: Data Pelanggan */}
          <div className="bg-slate-50/70 rounded-2xl p-4 border border-slate-200/80 space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              1. Data Pelanggan
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor={customerNameId} className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Pelanggan <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3.5 top-3 text-slate-400 pointer-events-none" />
                  <input
                    id={customerNameId}
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    required
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={customerPhoneId} className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor WhatsApp
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3.5 top-3 text-slate-400 pointer-events-none" />
                  <input
                    id={customerPhoneId}
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor={customerAddressId} className="block text-xs font-medium text-slate-600 mb-1">
                Alamat / Patokan Rumah
              </label>
              <div className="relative">
                <MapPin size={15} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  id={customerAddressId}
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="Contoh: Perum Indah Blok B2 / Kos Melati"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Berat & Layanan Laundry */}
          <div className="bg-slate-50/70 rounded-2xl p-4 border border-slate-200/80 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                2. Berat Cucian & Paket Layanan
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 font-medium">Timbangan:</span>
                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-xl px-2 py-1">
                    <Scale size={14} className="text-cyan-700" />
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      placeholder="-"
                      value={weightKg > 0 ? weightKg : ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setWeightKg(!isNaN(val) && val > 0 ? val : 0);
                      }}
                      className="w-16 font-mono font-bold text-slate-900 text-xs text-center focus:outline-none"
                    />
                    <span className="font-bold text-slate-500 text-xs">kg</span>
                  </div>
                </div>

                {hasIronService && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-amber-800 font-semibold flex items-center gap-1">
                      <span>✨</span> Gosok:
                    </span>
                    <div className="flex items-center gap-1 bg-white border border-amber-300 rounded-xl px-2 py-1 focus-within:border-amber-500">
                      <Scale size={14} className="text-amber-600" />
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        placeholder="-"
                        value={ironWeightKg > 0 ? ironWeightKg : ''}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setIronWeightKg(!isNaN(val) && val > 0 ? val : 0);
                        }}
                        className="w-16 font-mono font-bold text-amber-900 text-xs text-center focus:outline-none"
                      />
                      <span className="font-bold text-amber-700 text-xs">kg</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Current Services List */}
            <div className="space-y-2">
              <div className="divide-y divide-slate-100 bg-white rounded-xl border border-slate-200 overflow-hidden">
                {recalculatedServices.length === 0 ? (
                  <p className="p-3 text-center text-slate-400 italic">Belum ada paket layanan dipilih.</p>
                ) : (
                  recalculatedServices.map((svc) => (
                    <div
                      key={svc.id}
                      className="p-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-900 break-words">{svc.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono mt-0.5">{svc.qtyText}</p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateServiceQty(svc.id, -1)}
                            className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors"
                            title="Kurang kuantitas"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="w-5 text-center font-bold text-slate-800 tabular-nums">
                            {svc.quantity || 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateServiceQty(svc.id, 1)}
                            className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors"
                            title="Tambah kuantitas"
                          >
                            <Plus size={12} />
                          </button>
                        </div>

                        <span className="font-bold font-mono text-slate-800 w-24 text-right tabular-nums">
                          {formatRupiah(svc.amount)}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleRemoveService(svc.id)}
                          className="w-6 h-6 text-slate-400 hover:text-rose-600 rounded flex items-center justify-center transition-colors"
                          title="Hapus paket"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Add New Service Dropdown (All Active Services) */}
              {storeServices.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <select
                    value={selectedNewServiceId}
                    onChange={(e) => setSelectedNewServiceId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  >
                    <option value="">+ Tambah Paket Layanan Dari Katalog...</option>
                    {storeServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} - {formatRupiah(s.base_price)} / {s.pricing_model === 'per_kg' || s.unit === 'kg' ? 'kg' : s.pricing_model === 'per_mesin' ? '10 kg (mesin)' : s.unit || 'paket'}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedNewServiceId}
                    onClick={handleAddService}
                    className="px-3.5 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-xs disabled:opacity-50 transition-colors shrink-0"
                  >
                    Tambah
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Section 3: Produk Retail Tambahan (Directly from Stok section) */}
          <div className="bg-slate-50/70 rounded-2xl p-4 border border-slate-200/80 space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
              3. Produk Retail Tambahan (Sinkron Otomatis dengan Stok)
            </span>

            {retailItems.length > 0 ? (
              <div className="divide-y divide-slate-100 bg-white rounded-xl border border-slate-200 overflow-hidden">
                {retailItems.map((r) => (
                  <div key={r.itemId} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-800 break-words">{r.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {r.quantity}x @ {formatRupiah(r.unitPrice)}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(r.itemId, -1)}
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="w-5 text-center font-bold text-slate-800 tabular-nums">
                          {r.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateRetailQty(r.itemId, 1)}
                          className="w-6 h-6 rounded flex items-center justify-center text-slate-600 hover:bg-slate-200 transition-colors"
                        >
                          <Plus size={12} />
                        </button>
                      </div>

                      <span className="font-bold font-mono text-slate-800 w-24 text-right tabular-nums">
                        {formatRupiah(r.totalPrice)}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleUpdateRetailQty(r.itemId, -r.quantity)}
                        className="w-6 h-6 text-slate-400 hover:text-rose-600 rounded flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">Tidak ada produk retail tambahan pada nota ini.</p>
            )}

            {/* Add Retail Item Dropdown (All items from Stok) */}
            {storeInventory.length > 0 && (
              <div className="flex items-center gap-2 pt-1">
                <select
                  value={selectedNewProductId}
                  onChange={(e) => setSelectedNewProductId(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600"
                >
                  <option value="">+ Tambah Produk Retail / Minuman / Sabun Dari Stok...</option>
                  {storeInventory.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} - {formatRupiah(item.sellingPrice || 0)} (Stok: {item.stockQuantity ?? 0} {item.unit || 'pcs'})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedNewProductId}
                  onClick={handleAddRetailProduct}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs disabled:opacity-50 transition-colors shrink-0"
                >
                  Tambah Item
                </button>
              </div>
            )}
          </div>

          {/* Section 4: Catatan Khusus */}
          <div>
            <label htmlFor={notesId} className="block text-xs font-medium text-slate-700 mb-1">
              Catatan Khusus Pakaian (Opsional)
            </label>
            <input
              id={notesId}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Baju putih dipisah cuci, noda di kerah"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600"
            />
          </div>

          {/* Section 5: Status & Metode Pembayaran */}
          <div className="bg-cyan-50/60 rounded-2xl p-4 border border-cyan-200/80 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-slate-800">Total Tagihan Baru:</span>
              <span className="text-base font-black font-mono text-cyan-900 tabular-nums">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            <div className="pt-2 border-t border-cyan-200/60 space-y-2">
              <label className="block text-xs font-bold text-slate-700">Status Pembayaran:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('paid')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border-2 transition-all flex items-center justify-center gap-1.5 ${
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
                  className={`py-2 px-3 rounded-xl text-xs font-bold border-2 transition-all flex items-center justify-center gap-1.5 ${
                    paymentStatus === 'unpaid'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Clock size={14} />
                  <span>Bayar Nanti (Belum Lunas)</span>
                </button>
              </div>
            </div>

            {paymentStatus === 'paid' && (
              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Metode Pembayaran:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 min-h-[40px] ${
                        activePaymentMethod === 'cash'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Banknote size={14} />
                      <span>Tunai (Cash)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qris')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 min-h-[40px] ${
                        activePaymentMethod === 'qris'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <QrCode size={14} />
                      <span>Scan QRIS</span>
                    </button>
                    <button
                      type="button"
                      disabled={!selfScanEligibility.eligible}
                      onClick={() => {
                        if (selfScanEligibility.eligible) {
                          setPaymentMethod(SELF_SCAN_QRIS_METHOD);
                        }
                      }}
                      title={selfScanEligibility.reason}
                      className={`col-span-2 py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 min-h-[40px] ${
                        activePaymentMethod === SELF_SCAN_QRIS_METHOD
                          ? 'bg-indigo-700 text-white border-indigo-700 shadow-xs cursor-pointer'
                          : selfScanEligibility.eligible
                          ? 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-50 cursor-pointer'
                          : 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <QrCode size={14} />
                      <span>Scan Qris Sendiri</span>
                    </button>
                  </div>
                  {isSelfScanResetToCash ? (
                    <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Scan Qris Sendiri dinonaktifkan karena nota memuat layanan lain / retail. Metode otomatis kembali ke Tunai.
                    </p>
                  ) : !selfScanEligibility.eligible ? (
                    <p className="text-[11px] text-slate-600">{selfScanEligibility.reason}</p>
                  ) : null}
                </div>

                {activePaymentMethod === 'cash' && (
                  <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-800">
                      Uang Diterima dari Pelanggan:
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">Rp</span>
                      <CurrencyInput
                        placeholder={formatNumber(totalAmount)}
                        value={amountPaidInput}
                        onChange={(val) => setAmountPaidInput(val)}
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-600 tabular-nums bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setAmountPaidInput(totalAmount)}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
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
                            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                          >
                            {formatRupiah(amt)}
                          </button>
                        );
                      })}
                    </div>

                    {isUnderpaid && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between mt-2">
                        <span className="text-xs font-bold uppercase tracking-wider">Kurang Bayar / Sisa:</span>
                        <span className="text-sm font-black font-mono text-amber-800 tabular-nums">
                          {formatRupiah(underpaidAmount)}
                        </span>
                      </div>
                    )}
                    {effectiveChange > 0 && (
                      <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 flex items-center justify-between mt-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider">Kembalian:</span>
                        <span className="text-base font-black font-mono tabular-nums">
                          {formatRupiah(effectiveChange)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons in Footer */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition-all cursor-pointer min-h-[44px]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || selectedServices.length === 0}
              className="px-5 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-xs shadow-xs flex items-center gap-2 transition-all cursor-pointer min-h-[44px] disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Menyimpan Perubahan...</span>
                </>
              ) : (
                <>
                  <Check size={16} strokeWidth={3} />
                  <span>Simpan Perubahan Nota</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
