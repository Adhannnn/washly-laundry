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
  Clock,
  RotateCcw,
  ArrowRight,
  X,
  Receipt,
  Loader2,
  Search,
  Trash2,
  Package,
  UserCheck,
  UserPlus,
  Edit3,
  ArrowLeft,
} from 'lucide-react';
import {
  PricingConfig,
  StoreProfile,
  InventoryItem,
  OrderItemRetail,
  LaundryOrder,
  PaymentMethod,
  PaymentStatus,
  LaundryService,
  ServiceCategoryItem,
  ProductCategoryItem,
} from '../../types';
import { storage } from '../../services/storage';
import { api } from '../../services/api';
import { formatRupiah, formatNumber } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
import { NON_RETAIL_CATEGORIES } from '../../utils/constants';
import {
  sortRetailProductsWithSoapAndPerfumePriority,
  isIronServiceItem,
  matchesDropOffText,
} from '../../utils/orderWorkflow';

interface LaundryPOSTabProps {
  services?: LaundryService[];
  serviceCategories?: ServiceCategoryItem[];
  productCategories?: ProductCategoryItem[];
  pricingConfig: PricingConfig;
  storeProfile: StoreProfile;
  inventory: InventoryItem[];
  recentCustomers: { name: string; phone: string; address?: string }[];
  initialCustomer?: { name: string; phone: string; address?: string } | null;
  onSwitchTab?: (tab: 'laundry_pos' | 'retail_pos') => void;
  onSubmitOrder: (order: Omit<LaundryOrder, 'id' | 'invoiceNo' | 'createdAt'>) => Promise<void> | void;
}

export const LaundryPOSTab: React.FC<LaundryPOSTabProps> = ({
  services,
  serviceCategories: serviceCategoriesProp,
  productCategories: productCategoriesProp,
  pricingConfig: _pricingConfig,
  storeProfile: _storeProfile,
  inventory,
  recentCustomers,
  initialCustomer,
  onSwitchTab: _onSwitchTab,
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
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>('');
  const [isSearchingCustomer, setIsSearchingCustomer] = useState<boolean>(false);
  const [remoteCustomers, setRemoteCustomers] = useState<{ name: string; phone: string; address?: string }[]>([]);
  const [isManualCustomerMode, setIsManualCustomerMode] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Debounce customer search: shows loading animation immediately during 300ms typing pause
  useEffect(() => {
    const query = customerSearchQuery.trim();
    if (!query) {
      setIsSearchingCustomer(false);
      setRemoteCustomers([]);
      return;
    }

    // Immediately trigger loading spinner so user knows search is in progress
    setIsSearchingCustomer(true);

    const timer = setTimeout(async () => {
      try {
        const fetched = await api.getCustomers(query);
        setRemoteCustomers(fetched);
      } catch (err) {
        console.error('[Customer Search Error]:', err);
        // Fallback to local filtering
        const clean = query.toLowerCase();
        const digits = clean.replace(/\D/g, '');
        const fallback = recentCustomers.filter((c) => {
          const matchName = c.name.toLowerCase().includes(clean);
          const matchPhone = digits ? c.phone.replace(/\D/g, '').includes(digits) : false;
          return matchName || matchPhone;
        });
        setRemoteCustomers(fallback);
      } finally {
        setIsSearchingCustomer(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [customerSearchQuery, recentCustomers]);

  useEffect(() => {
    if (initialCustomer) {
      setCustomerName(initialCustomer.name || '');
      setCustomerPhone(initialCustomer.phone || '');
      setCustomerAddress(initialCustomer.address || '');
      setIsManualCustomerMode(false);
      setCustomerSearchQuery('');
    }
  }, [initialCustomer]);

  // Service Category Filter: 'all' or any specific dynamic category
  const [serviceCategory, setServiceCategory] = useState<string>('all');
  // Stepper Quantity Counter per service (keyed by service id, default 0)
  const [serviceQuantities, setServiceQuantities] = useState<Record<string, number>>({});
  const [weightKg, setWeightKg] = useState<number>(0);
  const [weightInput, setWeightInput] = useState<string>('');
  const [machineWeights, setMachineWeights] = useState<number[]>([0]);
  const [machineWeightInputs, setMachineWeightInputs] = useState<string[]>(['']);
  const [ironWeightKg, setIronWeightKg] = useState<number>(0);
  const [ironWeightInput, setIronWeightInput] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [discount] = useState<number>(0);

  // Retail items added to laundry order (Sabun sachet, Minuman, Snack dsb)
  const [retailItems, setRetailItems] = useState<OrderItemRetail[]>([]);
  const [retailCategory, setRetailCategory] = useState<string>('all');
  const [retailSearchQuery, setRetailSearchQuery] = useState<string>('');

  // Payment status & method
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountPaidInput, setAmountPaidInput] = useState<number>(0);

  // Mobile Bottom Sheet State
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // Dynamic active services from prop or fallback storage
  const activeServices = React.useMemo(() => {
    const list = services && services.length > 0 ? services : storage.getServices();
    return list.filter((s) => s.is_active);
  }, [services]);

  // Dynamic service categories (100% configurable, no hardcoded fallbacks)
  const serviceCategories = React.useMemo(() => {
    if (serviceCategoriesProp && serviceCategoriesProp.length > 0) {
      return serviceCategoriesProp.filter((c) => c.is_active !== false).map((c) => c.id);
    }
    const cats = Array.from(new Set(activeServices.map((s) => s.category))).filter(Boolean);
    return cats;
  }, [serviceCategoriesProp, activeServices]);

  // Dynamic product categories list for Step 4 Retail items (100% configurable, no hardcoded fallbacks)
  const productCategoriesList = React.useMemo(() => {
    const list: ProductCategoryItem[] = [];
    const seen = new Set<string>();

    if (productCategoriesProp && productCategoriesProp.length > 0) {
      for (const cat of productCategoriesProp) {
        if (cat.is_active !== false && !seen.has(cat.id.toLowerCase())) {
          seen.add(cat.id.toLowerCase());
          list.push(cat);
        }
      }
    }

    if (inventory && inventory.length > 0) {
      for (const item of inventory) {
        if (item.category && !seen.has(item.category.toLowerCase())) {
          seen.add(item.category.toLowerCase());
          list.push({
            id: item.category,
            name: item.category.charAt(0).toUpperCase() + item.category.slice(1),
            icon: '📦',
          });
        }
      }
    }

    return list;
  }, [productCategoriesProp, inventory]);

  const serviceOptions = React.useMemo(() => {
    return activeServices.map((s) => {
      const pModel: 'per_mesin' | 'per_kg' =
        s.pricing_model === 'per_kg' || s.unit === 'kg'
          ? 'per_kg'
          : 'per_mesin';

      const unitLabel =
        pModel === 'per_kg'
          ? '/ kg'
          : '/ 10 kg (mesin)';

      return {
        id: s.id,
        code: s.code,
        category: s.category,
        name: s.name,
        description: s.description || '',
        price: s.base_price,
        pricingModel: pModel,
        unitLabel,
        unit: s.unit,
        estDurationMinutes:
          s.est_duration_minutes ||
          (s.est_duration_hours ? s.est_duration_hours * 60 : 1440),
        estDurationHours:
          s.est_duration_hours ||
          Math.round(
            (s.est_duration_minutes ||
              (s.est_duration_hours ? s.est_duration_hours * 60 : 1440)) / 60
          ),
      };
    });
  }, [activeServices]);

  const selectedServices = serviceOptions
    .filter((s) => (serviceQuantities[s.id] || 0) > 0)
    .map((s) => ({
      ...s,
      quantity: serviceQuantities[s.id] || 0,
    }));

  const totalSelectedCount = selectedServices.reduce((acc, s) => acc + s.quantity, 0);

  // Setrika / gosok terdeteksi otomatis dari layanan yang dipilih (setrika adalah bagian dari katalog layanan)
  const hasIronService = selectedServices.some((s) => isIronServiceItem(s));

  // Machine capacity & count calculations (10 kg max capacity per machine)
  const maxMachineServiceQty = selectedServices
    .filter((s) => s.pricingModel === 'per_mesin')
    .reduce((max, s) => Math.max(max, s.quantity), 0);
  const requiredMachines = Math.max(1, Math.ceil(weightKg / 10));
  const totalMachines = Math.max(maxMachineServiceQty, requiredMachines);

  // Keep machine weights array synchronized with machine count
  useEffect(() => {
    setMachineWeights((prev) => {
      if (prev.length === totalMachines) return prev;
      const next = [...prev];
      while (next.length < totalMachines) {
        next.push(0);
      }
      return next.slice(0, totalMachines);
    });
    setMachineWeightInputs((prev) => {
      if (prev.length === totalMachines) return prev;
      const next = [...prev];
      while (next.length < totalMachines) {
        next.push('0');
      }
      return next.slice(0, totalMachines);
    });
  }, [totalMachines]);

  const updateMachineWeightsFromTotal = (total: number, machinesCount: number) => {
    if (machinesCount > 1) {
      const perMachine = Math.round((total / machinesCount) * 10) / 10;
      const updated = Array(machinesCount).fill(perMachine);
      const sumExceptLast = perMachine * (machinesCount - 1);
      updated[machinesCount - 1] = Math.max(0, Math.round((total - sumExceptLast) * 10) / 10);
      setMachineWeights(updated);
      setMachineWeightInputs(updated.map((w) => (w > 0 ? w.toString() : '')));
    } else {
      setMachineWeights([total]);
      setMachineWeightInputs([total > 0 ? total.toString() : '']);
    }
  };

  const handleMachineWeightInputChange = (index: number, raw: string) => {
    const normalized = raw.replace(',', '.');
    if (normalized === '' || /^[0-9]*\.?[0-9]*$/.test(normalized)) {
      setMachineWeightInputs((prev) => {
        const next = [...prev];
        while (next.length < totalMachines) next.push('');
        next[index] = raw;
        return next;
      });

      const parsed = parseFloat(normalized);
      if (!isNaN(parsed) && parsed >= 0) {
        setMachineWeights((prev) => {
          const next = [...prev];
          while (next.length < totalMachines) next.push(0);
          next[index] = Math.round(parsed * 10) / 10;
          return next;
        });
      }
    }
  };

  const handleMachineWeightInputBlur = (index: number) => {
    const currentInput = machineWeightInputs[index];
    const normalized = (currentInput || '').replace(',', '.');
    const parsed = parseFloat(normalized);
    if (isNaN(parsed) || parsed < 0) {
      const fallback = machineWeights[index] !== undefined ? machineWeights[index] : 0;
      setMachineWeightInputs((prev) => {
        const next = [...prev];
        while (next.length < totalMachines) next.push('0');
        next[index] = fallback.toString();
        return next;
      });
    } else {
      const rounded = Math.round(parsed * 10) / 10;
      setMachineWeights((prev) => {
        const next = [...prev];
        while (next.length < totalMachines) next.push(0);
        next[index] = rounded;
        return next;
      });
      setMachineWeightInputs((prev) => {
        const next = [...prev];
        while (next.length < totalMachines) next.push('0');
        next[index] = rounded.toString();
        return next;
      });
    }
  };

  // Section 'Berat Timbangan Cucian' hanya muncul jika kasir telah memilih paket layanan
  const showWeightSection = totalSelectedCount > 0;

  const handleUpdateServiceQty = (id: string, delta: number) => {
    setServiceQuantities((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const handleWeightInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const normalized = raw.replace(',', '.');
    if (normalized === '' || /^[0-9]*\.?[0-9]*$/.test(normalized)) {
      setWeightInput(raw);
      if (normalized === '' || normalized === '.') {
        setWeightKg(0);
        updateMachineWeightsFromTotal(0, totalMachines);
      } else {
        const parsed = parseFloat(normalized);
        if (!isNaN(parsed) && parsed >= 0) {
          const rounded = Math.round(parsed * 10) / 10;
          setWeightKg(rounded);
          updateMachineWeightsFromTotal(rounded, totalMachines);
        }
      }
    }
  };

  const handleWeightInputBlur = () => {
    const trimmed = weightInput.trim();
    if (!trimmed) {
      setWeightKg(0);
      setWeightInput('');
      updateMachineWeightsFromTotal(0, totalMachines);
      return;
    }
    const normalized = trimmed.replace(',', '.');
    const parsed = parseFloat(normalized);
    if (isNaN(parsed) || parsed <= 0) {
      setWeightKg(0);
      setWeightInput('');
      updateMachineWeightsFromTotal(0, totalMachines);
    } else {
      const clamped = Math.round(parsed * 10) / 10;
      setWeightKg(clamped);
      setWeightInput(clamped.toString());
      updateMachineWeightsFromTotal(clamped, totalMachines);
    }
  };

  const handleAddWeight = (delta: number) => {
    setWeightKg((prev) => {
      const current = prev > 0 ? prev : 0;
      const val = Math.max(0, Math.round((current + delta) * 10) / 10);
      setWeightInput(val > 0 ? val.toString() : '');
      updateMachineWeightsFromTotal(val, totalMachines);
      return val;
    });
  };

  const handleSelectPresetKg = (kg: number) => {
    setWeightKg(kg);
    setWeightInput(kg.toString());
    const targetMachines = Math.max(maxMachineServiceQty, Math.max(1, Math.ceil(kg / 10)));
    updateMachineWeightsFromTotal(kg, targetMachines);
  };

  const handleIronWeightInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const normalized = raw.replace(',', '.');
    if (normalized === '' || /^[0-9]*\.?[0-9]*$/.test(normalized)) {
      setIronWeightInput(raw);
      if (normalized === '' || normalized === '.') {
        setIronWeightKg(0);
      } else {
        const parsed = parseFloat(normalized);
        if (!isNaN(parsed) && parsed >= 0) {
          setIronWeightKg(Math.round(parsed * 10) / 10);
        }
      }
    }
  };

  const handleIronWeightInputBlur = () => {
    const trimmed = ironWeightInput.trim();
    if (!trimmed) {
      setIronWeightKg(0);
      setIronWeightInput('');
      return;
    }
    const normalized = trimmed.replace(',', '.');
    const parsed = parseFloat(normalized);
    if (isNaN(parsed) || parsed <= 0) {
      setIronWeightKg(0);
      setIronWeightInput('');
    } else {
      const clamped = Math.round(parsed * 10) / 10;
      setIronWeightKg(clamped);
      setIronWeightInput(clamped.toString());
    }
  };

  const handleAddIronWeight = (delta: number) => {
    setIronWeightKg((prev) => {
      const current = prev > 0 ? prev : 0;
      const val = Math.max(0, Math.round((current + delta) * 10) / 10);
      setIronWeightInput(val > 0 ? val.toString() : '');
      return val;
    });
  };

  const handleSelectPresetIronKg = (kg: number) => {
    setIronWeightKg(kg);
    setIronWeightInput(kg.toString());
  };

  const handleAddRetailItem = (item: InventoryItem) => {
    if (item.sellingPrice <= 0) {
      alert(`Harga jual produk "${item.name}" belum diatur (Rp 0). Silakan atur harga jual di menu Stok & Inventaris terlebih dahulu.`);
      return;
    }
    if (item.stockQuantity <= 0) {
      alert(`Stok produk "${item.name}" saat ini habis.`);
      return;
    }
    const existing = retailItems.find((i) => i.itemId === item.id);
    if (existing && existing.quantity >= item.stockQuantity) {
      alert(`Stok produk "${item.name}" hanya tersisa ${item.stockQuantity} ${item.unit || 'pcs'}.`);
      return;
    }
    setRetailItems((prev) => {
      const found = prev.find((i) => i.itemId === item.id);
      if (found) {
        if (found.quantity >= item.stockQuantity) return prev;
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
    if (delta > 0) {
      const invItem = inventory.find((p) => p.id === itemId);
      const current = retailItems.find((i) => i.itemId === itemId);
      if (invItem && current && current.quantity + delta > invItem.stockQuantity) {
        alert(`Stok produk "${invItem.name}" hanya tersisa ${invItem.stockQuantity} ${invItem.unit || 'pcs'}.`);
        return;
      }
    }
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
    setCustomerAddress(c.address || '');
    setCustomerSearchQuery('');
    setIsManualCustomerMode(false);
  };

  const resetFormFields = () => {
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setCustomerSearchQuery('');
    setIsManualCustomerMode(false);
    setServiceQuantities({});
    setServiceCategory('all');
    setWeightKg(0);
    setWeightInput('');
    setMachineWeights([0]);
    setMachineWeightInputs(['']);
    setIronWeightKg(0);
    setIronWeightInput('');
    setNotes('');
    setRetailItems([]);
    setPaymentStatus('paid');
    setPaymentMethod('cash');
    setAmountPaidInput(0);
  };

  const handleResetOrder = () => {
    if (customerName || retailItems.length > 0 || totalSelectedCount > 0) {
      if (!window.confirm('Reset formulir transaksi ini dan mulai dari awal?')) {
        return;
      }
    }
    resetFormFields();
  };

  // Kalkulasi Biaya Transaksi Otomatis Mengikuti Semua Paket Terpilih
  const serviceBreakdown = selectedServices.map((svc) => {
    let amount = 0;
    let qtyText = '';

    if (svc.pricingModel === 'per_mesin') {
      const effectiveMachines = Math.max(svc.quantity, weightKg > 0 ? Math.ceil(weightKg / 10) : 0);
      amount = effectiveMachines * svc.price;
      const machineDetail =
        effectiveMachines > 1 && machineWeights.length >= effectiveMachines && weightKg > 0
          ? ` (${machineWeights.slice(0, effectiveMachines).map((w, idx) => `M${idx + 1}: ${w > 0 ? `${w}kg` : '-'}`).join(', ')})`
          : '';
      qtyText = weightKg > 0
        ? `${effectiveMachines} Mesin • ${weightKg} kg (Maks. ${effectiveMachines * 10} kg)${machineDetail}`
        : `${effectiveMachines} Mesin (Maks. ${effectiveMachines * 10} kg)`;
    } else if (svc.pricingModel === 'per_kg') {
      const isIron = isIronServiceItem(svc);
      const effectiveWeight = isIron
        ? (ironWeightKg > 0 ? ironWeightKg : (weightKg > 0 ? weightKg : 0))
        : (weightKg > 0 ? weightKg : 0);

      amount = Math.round(svc.quantity * effectiveWeight * svc.price);
      qtyText = effectiveWeight > 0
        ? `${effectiveWeight} kg @ ${formatRupiah(svc.price)}/kg`
        : `- @ ${formatRupiah(svc.price)}/kg`;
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

  const isPaidMode = paymentStatus === 'paid';
  const effectiveAmountPaid = isPaidMode
    ? paymentMethod === 'qris'
      ? totalAmount
      : (amountPaidInput > 0 ? amountPaidInput : totalAmount)
    : 0;

  const isUnderpaid = isPaidMode && paymentMethod === 'cash' && amountPaidInput > 0 && amountPaidInput < totalAmount;
  const underpaidAmount = isUnderpaid ? totalAmount - effectiveAmountPaid : 0;
  const change = isPaidMode && !isUnderpaid ? Math.max(0, effectiveAmountPaid - totalAmount) : 0;
  const effectivePaymentStatus: PaymentStatus = (isPaidMode && !isUnderpaid) ? 'paid' : 'unpaid';
  const effectivePaymentMethod: PaymentMethod = isPaidMode ? paymentMethod : ('' as any);

  // Filter pencarian data pelanggan untuk validasi cepat (Backend on-demand + local fallback)
  const cleanSearchQuery = customerSearchQuery.trim().toLowerCase();
  const digitsSearchQuery = cleanSearchQuery.replace(/\D/g, '');
  const matchingCustomers = remoteCustomers.length > 0
    ? remoteCustomers
    : (!isSearchingCustomer && cleanSearchQuery !== ''
        ? recentCustomers.filter((c) => {
            const matchName = c.name.toLowerCase().includes(cleanSearchQuery);
            const cleanCustomerPhone = c.phone.replace(/\D/g, '');
            const matchPhone = digitsSearchQuery ? cleanCustomerPhone.includes(digitsSearchQuery) : false;
            return matchName || matchPhone;
          })
        : []);
  const isCustomerSelected = Boolean(customerName.trim());

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;
    if (!customerName.trim()) {
      alert('Mohon masukkan nama pelanggan.');
      return;
    }
    if (selectedServices.length === 0) {
      alert('Mohon pilih minimal satu paket layanan.');
      return;
    }

    // Tampilkan modal konfirmasi sebelum menyimpan pesanan
    setShowConfirmModal(true);
  };

  const handleConfirmSubmitOrder = async () => {
    if (isSubmitting) return;

    const now = new Date();
    // Estimasi penyelesaian: ambil durasi terpanjang dalam menit dari paket yang dipilih (default 1440 menit = 24 jam)
    const maxEstMinutes = selectedServices.reduce(
      (max, s) => Math.max(max, s.estDurationMinutes || 1440),
      1440
    );
    const estimatedCompletionAt = new Date(now.getTime() + maxEstMinutes * 60000).toISOString();

    const parsedInput = parseFloat(weightInput.replace(',', '.'));
    const orderWeight = !isNaN(parsedInput) && parsedInput > 0 ? Math.round(parsedInput * 10) / 10 : (weightKg > 0 ? weightKg : 0);

    const parsedIronInput = parseFloat(ironWeightInput.replace(',', '.'));
    const resolvedIronWeight = !isNaN(parsedIronInput) && parsedIronInput > 0 ? Math.round(parsedIronInput * 10) / 10 : (ironWeightKg > 0 ? ironWeightKg : 0);

    const effectiveMainWeight = orderWeight > 0
      ? orderWeight
      : (hasIronService && resolvedIronWeight > 0 ? resolvedIronWeight : 0);
    const combinedServiceName = selectedServices.map((s) => `${s.quantity}x ${s.name}`).join(' + ');
    const primaryServiceType = selectedServices[0]?.id || 'custom';

    const isExpressOrder = selectedServices.some(
      (s) =>
        s.name.toLowerCase().includes('express') ||
        s.name.toLowerCase().includes('kilat') ||
        (s.estDurationMinutes && s.estDurationMinutes <= 720)
    );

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

    // Deteksi apakah pesanan bertipe Drop-Off / Titip dari nama paket, kategori, kode, atau id
    const isDropOffOrder =
      selectedServices.some((s) => {
        return (
          matchesDropOffText(s.name) ||
          matchesDropOffText(s.category) ||
          matchesDropOffText(s.code) ||
          matchesDropOffText(s.description) ||
          matchesDropOffText(s.id)
        );
      });

    setIsSubmitting(true);
    try {
      await onSubmitOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim() || undefined,
        serviceType: primaryServiceType,
        serviceName: combinedServiceName,
        orderType: isDropOffOrder ? 'drop_off' : 'laundry_only',
        selectedServices: serviceBreakdown.map((s) => {
          const isIron = isIronServiceItem(s);
          const svcWeight = isIron
            ? (resolvedIronWeight > 0 ? resolvedIronWeight : (effectiveMainWeight > 0 ? effectiveMainWeight : 0))
            : (effectiveMainWeight > 0 ? effectiveMainWeight : 0);

          return {
            id: s.id,
            name: s.name,
            category: s.category,
            code: s.code,
            price: s.price,
            amount: s.amount,
            quantity: s.pricingModel === 'per_kg' ? svcWeight : s.quantity,
            qtyText: s.qtyText,
            pricingModel: s.pricingModel,
            weightKg: svcWeight,
          };
        }),
        weightKg: effectiveMainWeight,
        weight_kg: effectiveMainWeight,
        ironWeightKg: hasIronService ? resolvedIronWeight : 0,
        iron_weight_kg: hasIronService ? resolvedIronWeight : 0,
        unitPrice: primaryUnitPrice,
        baseAmount,
        isExpress: isExpressOrder,
        expressFee: 0,
        dropOffType: isDropOffOrder ? 'store_drop' : 'customer_drop',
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
        paymentMethod: effectivePaymentMethod,
        paymentStatus: effectivePaymentStatus,
        amountPaid: effectiveAmountPaid,
        change,
        status: 'received',
        notes: notes.trim() || undefined,
        estimatedCompletionAt,
      });

      // Reset formulir secara otomatis untuk transaksi berikutnya
      resetFormFields();
      setShowConfirmModal(false);
      setIsMobileDrawerOpen(false);
    } catch (err: any) {
      console.error('[POS] Gagal menyimpan pesanan laundry:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredServices =
    serviceCategory === 'all'
      ? serviceOptions
      : serviceOptions.filter((s) => s.category === serviceCategory);

  // Available Retail Products (sellingPrice > 0, or retail products without price configured)
  const retailProducts = inventory.filter(
    (item) => item.sellingPrice > 0 || !NON_RETAIL_CATEGORIES.includes((item.category || '').toLowerCase())
  );

  const filteredRetailProducts = React.useMemo(() => {
    const list = retailProducts.filter((item) => {
      // Dynamic Category Filter
      if (retailCategory !== 'all' && (item.category || '').toLowerCase() !== retailCategory.toLowerCase()) {
        return false;
      }

      // Search Query Filter
      if (retailSearchQuery.trim()) {
        const q = retailSearchQuery.toLowerCase().trim();
        const matchName = (item.name || '').toLowerCase().includes(q);
        const matchSku = (item.sku || '').toLowerCase().includes(q);
        return matchName || matchSku;
      }
      return true;
    });

    return sortRetailProductsWithSoapAndPerfumePriority(list);
  }, [retailProducts, retailCategory, retailSearchQuery]);

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      {/* 1. Header Kasir & Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Kasir Laundry Washly
            </h1>
          </div>

          {/* Reset Action */}
          <div className="flex items-center gap-2 self-start md:self-auto">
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
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Data Pelanggan</h2>
                </div>
              </div>
              {isCustomerSelected && !isManualCustomerMode && (
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/60 flex items-center gap-1">
                  <Check size={12} strokeWidth={3} />
                  <span>Data Valid</span>
                </span>
              )}
            </div>

            {/* Mode 1: Pelanggan Tervalidasi (Clean Card) */}
            {isCustomerSelected && !isManualCustomerMode ? (
              <div className="bg-emerald-50/60 border border-emerald-200/90 rounded-2xl p-4 space-y-3 animate-in fade-in duration-150">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-emerald-200/60">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                      <UserCheck size={18} />
                    </div>
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-800 block">
                        Pelanggan Terpilih
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setIsManualCustomerMode(true)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-slate-700 hover:text-cyan-800 hover:bg-slate-50 border border-slate-200 shadow-xs flex items-center gap-1.5 transition-all cursor-pointer min-h-[38px]"
                      title="Ubah nama, nomor, atau alamat"
                    >
                      <Edit3 size={13} />
                      <span>Ubah Data</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomerName('');
                        setCustomerPhone('');
                        setCustomerAddress('');
                        setCustomerSearchQuery('');
                        setIsManualCustomerMode(false);
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-rose-700 hover:bg-rose-50 border border-rose-200/80 shadow-xs flex items-center gap-1.5 transition-all cursor-pointer min-h-[38px]"
                      title="Ganti dengan pelanggan lain"
                    >
                      <RotateCcw size={13} />
                      <span>Ganti Pelanggan</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="bg-white/90 rounded-xl p-2.5 border border-emerald-100 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Nama Pelanggan
                    </span>
                    <p className="text-sm font-bold text-slate-900 break-words leading-snug">
                      {customerName}
                    </p>
                  </div>

                  <div className="bg-white/90 rounded-xl p-2.5 border border-emerald-100 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Nomor WhatsApp
                    </span>
                    <p className="text-sm font-bold font-mono text-emerald-900 flex items-center gap-1.5 break-words">
                      <Phone size={13} className="text-emerald-600 shrink-0" />
                      <span>{customerPhone || <span className="text-slate-400 font-sans italic font-normal text-xs">Tanpa No. WhatsApp</span>}</span>
                    </p>
                  </div>

                  <div className="bg-white/90 rounded-xl p-2.5 border border-emerald-100 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Alamat / Patokan
                    </span>
                    <p className="text-xs font-medium text-slate-700 break-words leading-relaxed" title={customerAddress || 'Tanpa alamat'}>
                      {customerAddress || <span className="text-slate-400 italic">Tidak dicatat</span>}
                    </p>
                  </div>
                </div>
              </div>
            ) : isManualCustomerMode ? (
              /* Mode 2: Form Input Pelanggan Baru / Edit Manual */
              <div className="space-y-3 bg-slate-50/70 p-4 rounded-2xl border border-slate-200 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-1">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs">
                      <UserPlus size={13} />
                    </div>
                    <span className="text-xs font-bold text-slate-900">
                      {customerName || customerPhone ? 'Ubah Data Pelanggan' : 'Form Pelanggan Baru'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualCustomerMode(false);
                      setCustomerSearchQuery('');
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft size={13} />
                    <span>Kembali ke Pencarian</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 transition-all bg-white"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor={customerPhoneId} className="block text-xs font-bold text-slate-800">
                        Nomor WhatsApp
                      </label>
                      <span className="text-[10px] text-slate-400 font-medium">Opsional</span>
                    </div>
                    <div className="relative">
                      <Phone size={16} className="absolute left-3.5 top-3.5 text-slate-400 pointer-events-none" />
                      <input
                        id={customerPhoneId}
                        type="tel"
                        placeholder="08123456789 (Boleh kosong jika pelanggan tidak hafal)"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 transition-all bg-white font-mono placeholder:font-sans"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label htmlFor={customerAddressId} className="block text-xs font-medium text-slate-600 mb-1">
                    Alamat / Patokan Rumah (Opsional)
                  </label>
                  <div className="relative">
                    <MapPin size={15} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                    <input
                      id={customerAddressId}
                      type="text"
                      placeholder="Contoh: Perum Indah Blok B2 / Kos Melati No 12"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 transition-all bg-white"
                    />
                  </div>
                </div>

                {customerName.trim() && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setIsManualCustomerMode(false)}
                      className="px-3.5 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 active:scale-98 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer min-h-[44px]"
                    >
                      <Check size={14} />
                      <span>Gunakan & Validasi Data</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Mode 3: Pencarian Cepat Data Pelanggan */
              <div className="space-y-3">
                <div>
                  <label htmlFor="customer-search-input" className="block text-xs font-bold text-slate-800 mb-1.5">
                    Cari & Validasi Data Pelanggan
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch gap-2">
                    <div className="relative flex-1">
                      <Search size={18} className="absolute left-3.5 top-3 text-slate-400 pointer-events-none" />
                      <input
                        id="customer-search-input"
                        type="text"
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                        placeholder="Ketik nama atau nomor WhatsApp (misal: Rina / 0812)..."
                        className="w-full pl-10 pr-24 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:border-cyan-600 transition-all bg-slate-50/50 focus:bg-white"
                        autoComplete="off"
                      />
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
                        {isSearchingCustomer && (
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded-md border border-cyan-200/60 animate-pulse">
                            <Loader2 size={13} className="animate-spin text-cyan-600" />
                            <span>Mencari...</span>
                          </div>
                        )}
                        {customerSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setCustomerSearchQuery('')}
                            className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                            aria-label="Bersihkan pencarian"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = customerSearchQuery.trim();
                        if (trimmed) {
                          const isDigits = /^[0-9+\s-]+$/.test(trimmed);
                          if (isDigits) {
                            setCustomerPhone(trimmed);
                            setCustomerName('');
                          } else {
                            setCustomerName(trimmed);
                            setCustomerPhone('');
                          }
                        }
                        setIsManualCustomerMode(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 active:scale-98 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 min-h-[44px]"
                    >
                      <UserPlus size={16} />
                      <span>+ Pelanggan Baru</span>
                    </button>
                  </div>
                </div>

                {/* Dropdown Hasil Pencarian */}
                {customerSearchQuery.trim() !== '' && (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-md animate-in fade-in duration-150">
                    {isSearchingCustomer ? (
                      <div className="p-6 text-center space-y-2.5">
                        <Loader2 size={24} className="animate-spin text-cyan-700 mx-auto" />
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-slate-800">
                            Mencari data pelanggan "{customerSearchQuery}"...
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Memeriksa database riwayat pelanggan toko
                          </p>
                        </div>
                      </div>
                    ) : matchingCustomers.length > 0 ? (
                      <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                        <div className="p-2.5 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                          <span>Ditemukan {matchingCustomers.length} Pelanggan</span>
                          <span className="text-slate-400 font-normal">Klik untuk memilih</span>
                        </div>
                        {matchingCustomers.map((c, idx) => (
                          <div
                            key={`${c.phone || c.name}-${idx}`}
                            onClick={() => handleSelectCustomer(c)}
                            className="w-full text-left p-3 hover:bg-cyan-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group cursor-pointer border-b border-slate-100 last:border-b-0"
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleSelectCustomer(c);
                              }
                            }}
                          >
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-sm shrink-0 group-hover:bg-cyan-700 group-hover:text-white transition-colors mt-0.5">
                                {c.name ? c.name.slice(0, 1).toUpperCase() : '?'}
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-cyan-900 break-words leading-tight">
                                  {c.name}
                                </p>
                                <p className="text-[11px] sm:text-xs font-mono text-slate-500 flex items-center gap-1">
                                  <Phone size={11} className="text-slate-400 shrink-0" />
                                  <span>{c.phone || <span className="text-slate-400 font-sans italic">Tanpa No. WhatsApp</span>}</span>
                                </p>
                                {c.address && (
                                  <p className="text-[11px] sm:text-xs text-slate-500 flex items-start gap-1 pt-0.5 break-words leading-relaxed">
                                    <MapPin size={11} className="text-slate-400 shrink-0 mt-0.5" />
                                    <span>{c.address}</span>
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="sm:self-center shrink-0 flex justify-end">
                              <span className="text-[11px] font-bold text-cyan-700 bg-cyan-50 group-hover:bg-cyan-700 group-hover:text-white px-3 py-1.5 rounded-xl border border-cyan-200/60 group-hover:border-cyan-700 transition-all">
                                Pilih Pelanggan ↵
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-5 text-center space-y-2.5">
                        <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                          <Search size={20} />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-slate-800">
                            Pelanggan "{customerSearchQuery}" Tidak Ditemukan
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Belum ada riwayat pesanan dengan nama atau nomor WhatsApp tersebut
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = customerSearchQuery.trim();
                            const isDigits = /^[0-9+\s-]+$/.test(trimmed);
                            if (isDigits) {
                              setCustomerPhone(trimmed);
                              setCustomerName('');
                            } else {
                              setCustomerName(trimmed);
                              setCustomerPhone('');
                            }
                            setCustomerAddress('');
                            setIsManualCustomerMode(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-xs shadow-xs transition-all cursor-pointer min-h-[44px]"
                        >
                          <Plus size={15} />
                          <span>Daftarkan Sebagai Pelanggan Baru</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Hint saat belum mengetik pencarian */}
                {customerSearchQuery.trim() === '' && (
                  <p className="text-[11px] text-slate-500 pt-0.5">
                    Ketik nama atau nomor WhatsApp untuk validasi data pelanggan toko, atau klik tombol <strong>+ Pelanggan Baru</strong> di atas untuk input data manual.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* STEP 2: Pilih Paket Layanan */}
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
                      <>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan-700 text-white tracking-wide">
                          {totalSelectedCount} Layanan Dipilih
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                          ⚖️ {weightKg > 0 ? `${weightKg} kg` : '-'}
                        </span>
                        {hasIronService && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            ✨ Gosok: {ironWeightKg > 0 ? `${ironWeightKg} kg` : '-'}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Gunakan tombol (-) dan (+) untuk menentukan jumlah paket yang dipesan
                  </p>
                </div>
              </div>

              {/* Segmented Category Filter */}
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto overflow-x-auto max-w-full no-scrollbar">
                <button
                  type="button"
                  onClick={() => setServiceCategory('all')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                    serviceCategory === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Semua</span>
                  {totalSelectedCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-cyan-700 text-white text-[9px] font-black flex items-center justify-center">
                      {totalSelectedCount}
                    </span>
                  )}
                </button>

                {serviceCategories.map((cat) => {
                  const selCount = selectedServices.filter((s) => s.category?.toLowerCase() === cat.toLowerCase()).length;
                  const isCatActive = serviceCategory.toLowerCase() === cat.toLowerCase();
                  const catObj = serviceCategoriesProp?.find((c) => c.id.toLowerCase() === cat.toLowerCase());
                  const emoji = catObj?.icon || '✨';
                  const label = catObj?.name || cat;

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setServiceCategory(cat)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 capitalize ${
                        isCatActive
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{emoji} {label}</span>
                      {selCount > 0 && (
                        <span className="w-4 h-4 rounded-full bg-cyan-700 text-white text-[9px] font-black flex items-center justify-center">
                          {selCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Service Cards Grid - Stepper Quantity Counter Enabled */}
            {filteredServices.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl">
                <p className="text-sm font-semibold text-slate-700">Belum ada layanan laundry</p>
                <p className="text-xs text-slate-500 mt-1">
                  Tambahkan layanan baru melalui menu Pengaturan &gt; Tarif &amp; Layanan.
                </p>
              </div>
            ) : (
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
            )}
          </div>

          {/* STEP 3: Berat Timbangan Cucian (Kondisional: Hanya muncul setelah kasir memilih paket layanan) */}
          {totalSelectedCount > 0 && (
            <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-xs space-y-2.5 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-xs shrink-0">
                    3
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900">Berat Timbangan Cucian</h2>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200/80">
                        {totalMachines > 1
                          ? `${totalMachines} Mesin (Kapasitas maks. ${totalMachines * 10} kg)`
                          : 'Maks. 10 kg / Mesin'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Timbang pakaian cucian: angka timbangan tercatat akurat pada nota struk dan tarif dihitung presisi.
                    </p>
                  </div>
                </div>

                {/* Peringatan kapasitas mesin jika berat melebihi mesin yang dipilih */}
                {maxMachineServiceQty > 0 && weightKg > 0 && weightKg > maxMachineServiceQty * 10 && (
                  <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200 flex items-center gap-1 self-start sm:self-auto">
                    <span>⚠️ {weightKg} kg &gt; {maxMachineServiceQty * 10} kg (Otomatis dihitung {requiredMachines} mesin)</span>
                  </span>
                )}
              </div>

              {/* Visual Digital Scale Controller (Elegan, Lembut & Ergonomis) */}
              <div className="p-3 sm:p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Input Digital Manual */}
                  <div className="flex items-center gap-3">
                    <div className="relative inline-flex items-center bg-white border border-slate-300 hover:border-slate-400 focus-within:border-cyan-600 focus-within:ring-2 focus-within:ring-cyan-600/20 rounded-xl px-3 py-1 transition-all shadow-xs group">
                      <span className="w-2 h-2 rounded-full bg-cyan-600 mr-2" />
                      <input
                        id="manual-weight-scale-input"
                        type="text"
                        inputMode="decimal"
                        value={weightInput}
                        onChange={handleWeightInputChange}
                        onBlur={handleWeightInputBlur}
                        placeholder="0.0"
                        className="w-20 sm:w-24 text-2xl font-bold font-mono tracking-tight text-slate-900 bg-transparent text-left focus:outline-none tabular-nums placeholder:text-slate-300"
                        aria-label="Isi berat timbangan manual dalam kilogram"
                      />
                      <span className="text-base font-bold font-mono text-cyan-700 ml-1 select-none">
                        KG
                      </span>
                    </div>

                    <div className="text-[11px] leading-tight text-slate-600">
                      <span className="font-bold text-slate-800">Input Manual Bebas</span>
                      <p className="text-[10px] text-slate-500">Ketik angka langsung (misal: 3.5)</p>
                    </div>
                  </div>

                  {/* Tactile Compact Stepper */}
                  <div className="flex items-center gap-1.5 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => handleAddWeight(-0.5)}
                      className="w-9 h-9 rounded-lg bg-white hover:bg-slate-100 active:scale-95 border border-slate-300 text-slate-700 font-bold flex items-center justify-center transition-all cursor-pointer shadow-xs"
                      title="-0.5 kg"
                    >
                      <Minus size={16} strokeWidth={2.5} />
                    </button>

                    <div className="bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-center min-w-[56px] shadow-2xs">
                      <span className="font-mono font-bold text-xs text-slate-700">±0.5 kg</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAddWeight(0.5)}
                      className="w-9 h-9 rounded-lg bg-cyan-600 hover:bg-cyan-700 active:scale-95 text-white font-bold flex items-center justify-center transition-all cursor-pointer shadow-xs"
                      title="+0.5 kg"
                    >
                      <Plus size={16} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>

                {/* Quick Weight Chips - Ringkas & Cepat */}
                <div className="pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-500 mr-1">Preset:</span>
                  {[2, 3, 4, 5, 7, 8, 10, 12, 15, 20].map((kg) => (
                    <button
                      key={kg}
                      type="button"
                      onClick={() => handleSelectPresetKg(kg)}
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        weightKg === kg
                          ? 'bg-cyan-600 text-white shadow-xs font-bold'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80 shadow-2xs'
                      }`}
                    >
                      {kg} kg
                    </button>
                  ))}
                </div>

                {/* Multi-Mesin Breakdown (Jika > 1 Mesin Dipilih atau Dibutuhkan) */}
                {totalMachines > 1 && (
                  <div className="pt-2 border-t border-slate-200/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <span>⚙️ Alokasi Berat Per Mesin ({totalMachines} Mesin):</span>
                      </span>
                      <span className="text-[10px] text-slate-500">
                        Total: <strong className="text-cyan-700">{weightKg > 0 ? `${weightKg} kg` : '-'}</strong> (Kapasitas {totalMachines * 10} kg)
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {Array.from({ length: totalMachines }).map((_, idx) => (
                        <div key={idx} className="bg-white p-2 rounded-xl border border-slate-200 shadow-2xs space-y-1">
                          <label className="text-[10px] uppercase font-bold text-slate-500 block">
                            Mesin {idx + 1}
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={
                                machineWeightInputs[idx] !== undefined
                                  ? machineWeightInputs[idx]
                                  : machineWeights[idx] !== undefined
                                  ? machineWeights[idx].toString()
                                  : ''
                              }
                              onChange={(e) => handleMachineWeightInputChange(idx, e.target.value)}
                              onBlur={() => handleMachineWeightInputBlur(idx)}
                              className="w-full px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 text-center focus:outline-none focus:border-cyan-600 focus:ring-1 focus:ring-cyan-600 tabular-nums transition-colors"
                              placeholder="0.0"
                            />
                            <span className="text-[10px] text-slate-500 font-mono">kg</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Berat Timbangan Khusus Gosok (Kondisional: Muncul saat layanan Gosok/Setrika dipilih) */}
                {hasIronService && (
                  <div className="mt-3 p-3 sm:p-3.5 bg-amber-50/70 rounded-xl border border-amber-200/80 space-y-2.5 animate-in fade-in duration-200">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-200/60">
                      <div className="flex items-center gap-2">
                        <span className="text-base select-none">✨</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-xs sm:text-sm font-bold text-amber-950">
                              Berat Timbangan Khusus Gosok
                            </h3>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                              Khusus Gosok
                            </span>
                          </div>
                          <p className="text-[10px] text-amber-800/80">
                            Timbang khusus pakaian yang disetrika (bisa sebagian atau seluruh cucian).
                          </p>
                        </div>
                      </div>

                      {ironWeightKg > 0 && (
                        <span className="text-xs font-black text-amber-900 bg-amber-100/90 px-2.5 py-1 rounded-lg border border-amber-300 self-start sm:self-auto tabular-nums">
                          Timbangan Gosok: {ironWeightKg} kg
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {/* Input Digital Manual Khusus Gosok */}
                      <div className="flex items-center gap-3">
                        <div className="relative inline-flex items-center bg-white border border-amber-300 hover:border-amber-400 focus-within:border-amber-600 focus-within:ring-2 focus-within:ring-amber-500/20 rounded-xl px-3 py-1 transition-all shadow-xs group">
                          <span className="w-2 h-2 rounded-full bg-amber-600 mr-2" />
                          <input
                            id="manual-iron-weight-scale-input"
                            type="text"
                            inputMode="decimal"
                            value={ironWeightInput}
                            onChange={handleIronWeightInputChange}
                            onBlur={handleIronWeightInputBlur}
                            placeholder="0.0"
                            className="w-20 sm:w-24 text-2xl font-bold font-mono tracking-tight text-slate-900 bg-transparent text-left focus:outline-none tabular-nums placeholder:text-slate-300"
                            aria-label="Isi berat timbangan khusus gosok manual dalam kilogram"
                          />
                          <span className="text-base font-bold font-mono text-amber-700 ml-1 select-none">
                            KG
                          </span>
                        </div>

                        <div className="text-[11px] leading-tight text-amber-950">
                          <span className="font-bold text-slate-800">Timbangan Gosok Manual</span>
                          <p className="text-[10px] text-amber-800/70">Ketik angka langsung (misal: 2.5)</p>
                        </div>
                      </div>

                      {/* Stepper Khusus Gosok */}
                      <div className="flex items-center gap-1.5 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleAddIronWeight(-0.5)}
                          className="w-9 h-9 rounded-lg bg-white hover:bg-amber-100 active:scale-95 border border-amber-300 text-slate-700 font-bold flex items-center justify-center transition-all cursor-pointer shadow-xs"
                          title="-0.5 kg gosok"
                          aria-label="Kurangi 0.5 kg timbangan gosok"
                        >
                          <Minus size={16} strokeWidth={2.5} />
                        </button>

                        <div className="bg-white px-2.5 py-1 rounded-lg border border-amber-200 text-center min-w-[56px] shadow-2xs">
                          <span className="font-mono font-bold text-xs text-amber-900">±0.5 kg</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddIronWeight(0.5)}
                          className="w-9 h-9 rounded-lg bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold flex items-center justify-center transition-all cursor-pointer shadow-xs"
                          title="+0.5 kg gosok"
                          aria-label="Tambah 0.5 kg timbangan gosok"
                        >
                          <Plus size={16} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>

                    {/* Quick Presets Khusus Gosok */}
                    <div className="pt-2 border-t border-amber-200/60 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase font-bold text-amber-800/80 mr-1">Preset Gosok:</span>
                      {[1, 2, 3, 4, 5, 7, 8, 10].map((kg) => (
                        <button
                          key={kg}
                          type="button"
                          onClick={() => handleSelectPresetIronKg(kg)}
                          className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            ironWeightKg === kg
                              ? 'bg-amber-600 text-white shadow-xs font-bold'
                              : 'bg-white hover:bg-amber-50 text-slate-700 border border-amber-200 shadow-2xs'
                          }`}
                        >
                          {kg} kg
                        </button>
                      ))}
                    </div>
                  </div>
                )}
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

                {productCategoriesList.map((cat) => {
                  const count = retailProducts.filter((item) => item.category?.toLowerCase() === cat.id.toLowerCase()).length;
                  const isActive = retailCategory.toLowerCase() === cat.id.toLowerCase();
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setRetailCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 border ${
                        isActive
                          ? 'bg-cyan-700 text-white border-cyan-700 shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      }`}
                    >
                      <span>{cat.icon} {cat.name}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        isActive ? 'bg-cyan-800 text-white' : 'bg-white text-slate-600'
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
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
                  const hasPrice = item.sellingPrice > 0;
                  const isOutOfStock = item.stockQuantity <= 0;
                  const isLowStock = !isOutOfStock && item.stockQuantity <= item.minStockAlert;

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border-2 transition-all flex flex-col justify-between select-none ${
                        !hasPrice
                          ? 'border-amber-200 bg-amber-50/20 hover:border-amber-300'
                          : isOutOfStock
                          ? 'border-slate-200 bg-slate-50/70 opacity-60'
                          : selectedQty > 0
                          ? 'border-cyan-600 bg-cyan-50/50 shadow-2xs ring-1 ring-cyan-600/30'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/50 shadow-2xs'
                      }`}
                    >
                      <div>
                        {/* Top: Category Tag & Selected Badge */}
                        <div className="flex items-center justify-between gap-1 mb-1">
                          {(() => {
                            const catObj = productCategoriesList.find((c) => c.id.toLowerCase() === item.category?.toLowerCase());
                            return (
                              <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-500 truncate flex items-center gap-1">
                                <span>{catObj?.icon || '📦'}</span>
                                <span>{catObj?.name || 'Retail'}</span>
                              </span>
                            );
                          })()}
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
                        {hasPrice ? (
                          <span className="text-xs font-black text-cyan-800 tabular-nums">
                            {formatRupiah(item.sellingPrice)}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-800">
                            Rp 0 (Belum diatur)
                          </span>
                        )}

                        {!hasPrice ? (
                          <button
                            type="button"
                            onClick={() => handleAddRetailItem(item)}
                            className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px] flex items-center gap-1 transition-all cursor-pointer"
                          >
                            Atur Harga
                          </button>
                        ) : isOutOfStock ? (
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
            <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
              <Receipt size={18} className="text-cyan-700" />
              <span className="font-black text-sm text-slate-900 uppercase tracking-wider">
                Tiket Kasir / Nota
              </span>
            </div>

            {/* Customer Summary Tag */}
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">Pelanggan</span>
                  <span className="font-bold text-slate-800 break-words">
                    {customerName ? customerName : 'Belum diisi'}
                  </span>
                </div>
                <span className="font-mono text-slate-600">
                  {customerPhone ? customerPhone : '-'}
                </span>
              </div>
              {customerAddress && (
                <p className="text-[11px] text-slate-500 break-words flex items-start gap-1 pt-1 border-t border-slate-200/60">
                  <MapPin size={11} className="text-slate-400 shrink-0 mt-0.5" />
                  <span>{customerAddress}</span>
                </p>
              )}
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

              {showWeightSection && (
                <div className="flex justify-between items-center text-slate-600 pb-1">
                  <span>Timbangan Cucian</span>
                  <span className="font-bold tabular-nums text-slate-800">{weightKg > 0 ? `${weightKg} kg` : '-'}</span>
                </div>
              )}
              {hasIronService && (
                <div className="flex justify-between items-center text-amber-800 pb-1">
                  <span>Timbangan Gosok</span>
                  <span className="font-bold tabular-nums text-amber-900">{ironWeightKg > 0 ? `${ironWeightKg} kg` : '-'}</span>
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
                  <div className="grid grid-cols-2 gap-2">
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
                      <CurrencyInput
                        id={cashAmountId}
                        placeholder={formatNumber(totalAmount)}
                        value={amountPaidInput}
                        onChange={(val) => setAmountPaidInput(val)}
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

                    {/* Underpayment / Change Display */}
                    {amountPaidInput > 0 && amountPaidInput < totalAmount && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between mt-2">
                        <span className="text-xs font-bold uppercase tracking-wider">Kurang Bayar:</span>
                        <span className="text-sm font-black font-mono tabular-nums text-amber-800">
                          {formatRupiah(totalAmount - amountPaidInput)}
                        </span>
                      </div>
                    )}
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

              {showWeightSection && (
                <div className="flex justify-between items-center text-slate-600 pb-1">
                  <span>Timbangan Cucian</span>
                  <span className="font-bold tabular-nums text-slate-800">{weightKg > 0 ? `${weightKg} kg` : '-'}</span>
                </div>
              )}
              {hasIronService && (
                <div className="flex justify-between items-center text-amber-800 pb-1">
                  <span>Timbangan Gosok</span>
                  <span className="font-bold tabular-nums text-amber-900">{ironWeightKg > 0 ? `${ironWeightKg} kg` : '-'}</span>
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
                <div className="grid grid-cols-2 gap-2">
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
                </div>

                {paymentMethod === 'cash' && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">Uang Diterima:</label>
                    <CurrencyInput
                      placeholder={formatNumber(totalAmount)}
                      value={amountPaidInput}
                      onChange={(val) => setAmountPaidInput(val)}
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

                    {amountPaidInput > 0 && amountPaidInput < totalAmount && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider">Kurang Bayar:</span>
                        <span className="text-sm font-black font-mono tabular-nums text-amber-800">
                          {formatRupiah(totalAmount - amountPaidInput)}
                        </span>
                      </div>
                    )}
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

      {/* Modal Konfirmasi Transaksi Baru */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 to-cyan-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-600/40 text-cyan-300 border border-cyan-400/30 flex items-center justify-center shadow-xs">
                  <Receipt size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base text-white">
                    Konfirmasi Transaksi Laundry
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={isSubmitting}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Tutup konfirmasi"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body: Summary */}
            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto text-xs">
              {/* Pelanggan Box */}
              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Data Pelanggan</span>
                  <span className="text-emerald-700 font-bold bg-emerald-100/70 px-2 py-0.5 rounded-md">
                    Tervalidasi
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900 break-words">{customerName}</p>
                    <p className="text-xs font-mono text-slate-600 flex items-center gap-1.5 mt-0.5">
                      <Phone size={12} className="text-cyan-700 shrink-0" />
                      <span>{customerPhone || 'Tanpa No. WhatsApp'}</span>
                    </p>
                  </div>
                  {customerAddress && (
                    <div className="flex-1 sm:text-right pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-200/60">
                      <p className="text-[11px] text-slate-600 break-words leading-relaxed">
                        📍 {customerAddress}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Layanan & Item Box */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Rincian Layanan ({selectedServices.length} Paket)
                </span>
                <div className="bg-slate-50/70 rounded-2xl p-3 border border-slate-200/80 divide-y divide-slate-100 space-y-1.5">
                  {serviceBreakdown.map((s) => (
                    <div key={s.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-bold text-slate-900">{s.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">{s.qtyText}</p>
                      </div>
                      <span className="font-bold font-mono text-slate-800">
                        {formatRupiah(s.amount)}
                      </span>
                    </div>
                  ))}

                  {retailItems.length > 0 && (
                    <div className="pt-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                        Produk Retail Tambahan
                      </span>
                      {retailItems.map((r) => (
                        <div key={r.itemId} className="flex items-center justify-between text-xs py-0.5">
                          <span className="text-slate-700">{r.quantity}x {r.name}</span>
                          <span className="font-mono text-slate-800 font-medium">{formatRupiah(r.totalPrice)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Total & Pembayaran Box */}
              <div className="bg-cyan-50/60 rounded-2xl p-3.5 border border-cyan-200/80 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-slate-800">Total Tagihan:</span>
                  <span className="text-base font-black font-mono text-cyan-900">
                    {formatRupiah(totalAmount)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-cyan-200/60">
                  <span className="text-slate-600">Status & Metode:</span>
                  <span className="font-bold uppercase flex items-center gap-1.5">
                    {paymentStatus === 'unpaid' ? (
                      <>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-amber-100 text-amber-900">
                          BELUM LUNAS (BAYAR NANTI)
                        </span>
                        <span className="text-slate-500 font-normal lowercase italic">(belum ditentukan)</span>
                      </>
                    ) : isUnderpaid ? (
                      <>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-900">
                          KURANG BAYAR (BELUM LUNAS)
                        </span>
                        <span className="text-slate-700">({paymentMethod.toUpperCase()})</span>
                      </>
                    ) : (
                      <>
                        <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-100 text-emerald-900">
                          LUNAS
                        </span>
                        <span className="text-slate-700">({paymentMethod.toUpperCase()})</span>
                      </>
                    )}
                  </span>
                </div>

                {paymentStatus === 'paid' && paymentMethod === 'cash' && (
                  <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                    {isUnderpaid ? (
                      <>
                        <span>Uang Diterima / Kurang Bayar:</span>
                        <span className="font-mono font-bold text-slate-800">
                          {formatRupiah(effectiveAmountPaid)} / <span className="text-rose-700 font-black">Sisa: {formatRupiah(underpaidAmount)}</span>
                        </span>
                      </>
                    ) : (
                      <>
                        <span>Uang Diterima / Kembalian:</span>
                        <span className="font-mono font-bold text-slate-800">
                          {formatRupiah(effectiveAmountPaid)} / <span className="text-emerald-700 font-black">{formatRupiah(change)}</span>
                        </span>
                      </>
                    )}
                  </div>
                )}
                {paymentStatus === 'paid' && paymentMethod === 'qris' && (
                  <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                    <span>Nominal Dibayar (QRIS):</span>
                    <span className="font-mono font-bold text-emerald-800">
                      {formatRupiah(totalAmount)} (Lunas Pas)
                    </span>
                  </div>
                )}
              </div>

              {notes && (
                <p className="text-[11px] text-slate-500 italic bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  Catatan: "{notes}"
                </p>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={isSubmitting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 active:scale-98 text-slate-700 font-bold text-xs transition-all cursor-pointer min-h-[44px]"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmitOrder}
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 active:scale-98 text-white font-bold text-xs shadow-xs flex items-center gap-2 transition-all cursor-pointer min-h-[44px] disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Menyimpan Pesanan...</span>
                  </>
                ) : (
                  <>
                    <Check size={16} strokeWidth={3} />
                    <span>Ya, Simpan & Buat Nota</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
