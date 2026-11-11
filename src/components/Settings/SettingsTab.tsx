import React, { useState, useEffect, useMemo } from 'react';
import {
  Sliders,
  Store,
  Download,
  Upload,
  RefreshCw,
  Check,
  ShieldCheck,
  Key,
  UserPlus,
  Trash2,
  Users,
  Lock,
  Crown,
  User as UserIcon,
  AlertCircle,
  Loader2,
  MessageSquare,
  QrCode,
  Send,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  X,
  Plus,
  Edit2,
  Clock,
  Search,
  RotateCcw,
  FileText,
  Eye,
  CheckCheck,
  Tag,
  Printer,
  Bluetooth,
  BluetoothOff,
} from 'lucide-react';
import {
  LaundryService,
  PricingConfig,
  StoreProfile,
  UserSession,
  WhatsAppStatus,
  NotificationTemplate,
  OrderStatus,
  SettingsSubTab,
  ProductCategoryItem,
  ServiceCategoryItem,
} from '../../types';
import { api } from '../../services/api';
import { notify } from '../../services/notification';
import { formatRupiah } from '../../utils/formatters';
import { CurrencyInput } from '../common/CurrencyInput';
import { defaultNotificationTemplates } from '../../services/sampleData';
import { printerService, PrinterState } from '../../services/printerService';

const UNIT_OPTIONS = [
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'pcs', label: 'Potong / Pcs (pcs)' },
  { value: 'mesin', label: 'Per Mesin (mesin)' },
  { value: 'pasang', label: 'Pasang (pasang)' },
  { value: 'meter', label: 'Meter Persegi (meter)' },
  { value: 'lembar', label: 'Lembar (lembar)' },
  { value: 'paket', label: 'Paket (paket)' },
];

interface SettingsTabProps {
  pricingConfig?: PricingConfig;
  storeProfile: StoreProfile;
  services?: LaundryService[];
  serviceCategories?: ServiceCategoryItem[];
  onSaveServiceCategory?: (category: ServiceCategoryItem) => Promise<void> | void;
  onDeleteServiceCategory?: (id: string) => Promise<void> | void;
  productCategories?: ProductCategoryItem[];
  onSaveProductCategory?: (category: ProductCategoryItem) => Promise<void> | void;
  onDeleteProductCategory?: (id: string) => Promise<void> | void;
  onSaveService?: (service: LaundryService) => Promise<void>;
  onDeleteService?: (id: string) => Promise<void>;
  onToggleServiceActive?: (id: string, active: boolean) => Promise<void>;
  onSavePricing?: (config: PricingConfig) => void;
  onSaveStoreProfile: (profile: StoreProfile) => Promise<void> | void;
  onExportBackup: () => void;
  onImportBackup: (jsonString: string) => boolean;
  onResetDemoData: () => void;
  currentUser?: UserSession | null;
  activeSubTab?: SettingsSubTab;
  onSubTabChange?: (tab: SettingsSubTab) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  pricingConfig: _pricingConfig,
  storeProfile,
  services = [],
  serviceCategories = [],
  onSaveServiceCategory,
  onDeleteServiceCategory,
  productCategories = [],
  onSaveProductCategory,
  onDeleteProductCategory,
  onSaveService,
  onDeleteService,
  onToggleServiceActive,
  onSavePricing: _onSavePricing,
  onSaveStoreProfile,
  onExportBackup,
  onImportBackup,
  onResetDemoData,
  currentUser,
  activeSubTab: controlledSubTab,
  onSubTabChange,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<SettingsSubTab>('pricing');
  const activeSubTab = controlledSubTab || internalSubTab;
  const _setActiveSubTab = (tab: SettingsSubTab) => {
    setInternalSubTab(tab);
    onSubTabChange?.(tab);
  };
  void _setActiveSubTab;

  // Service Catalog State (100% Configurable)
  const [serviceCategoryFilter, setServiceCategoryFilter] = useState<string>('all');
  const [serviceSearchQuery, setServiceSearchQuery] = useState<string>('');
  const [isServiceModalOpen, setIsServiceModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<LaundryService | null>(null);
  const [serviceSaving, setServiceSaving] = useState<boolean>(false);
  const [serviceToast, setServiceToast] = useState<string | null>(null);

  // Helper format durasi menit ke label ramah pengguna
  const formatDurationMinutes = (minutes: number): string => {
    const m = Number(minutes) || 1440;
    if (m < 60) {
      return `${m} Menit`;
    }
    if (m >= 1440 && m % 1440 === 0) {
      const days = m / 1440;
      return `${m} Menit (${days} Hari)`;
    }
    if (m >= 60 && m % 60 === 0) {
      const hours = m / 60;
      return `${m} Menit (${hours} Jam)`;
    }
    const hours = Math.floor(m / 60);
    const rem = m % 60;
    return `${m} Menit (${hours} Jam ${rem} Mnt)`;
  };

  // Helper auto-generate code unik dari nama layanan
  const generateServiceCode = (name: string): string => {
    const clean = name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, '')
      .split(/\s+/)
      .filter(Boolean)
      .join('_')
      .slice(0, 30);
    return clean || `SRV_${Date.now().toString(36).toUpperCase()}`;
  };

  // Initial Service Form Data (Tanpa manual input code & tanpa konfigurasi setrika)
  const defaultServiceFormData = {
    name: '',
    category: 'kiloan',
    unit: 'kg',
    pricing_model: 'per_kg' as 'per_unit' | 'per_mesin' | 'per_kg' | 'per_pcs',
    base_price: 10000,
    est_duration_minutes: 1440,
    description: '',
    badge: '',
    is_active: true,
  };

  const [serviceForm, setServiceForm] = useState(defaultServiceFormData);

  // Sub-view Switcher for Pricing / Catalog tab ('services' | 'service_categories' | 'product_categories')
  const [pricingSubView, setPricingSubView] = useState<'services' | 'service_categories' | 'product_categories'>('services');

  // Configurable Category Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [categoryModalType, setCategoryModalType] = useState<'service' | 'product'>('service');
  const [editingCategory, setEditingCategory] = useState<ServiceCategoryItem | ProductCategoryItem | null>(null);
  const [catFormName, setCatFormName] = useState('');
  const [catFormIcon, setCatFormIcon] = useState('✨');
  const [catFormId, setCatFormId] = useState('');
  const [catFormDescription, setCatFormDescription] = useState('');
  const [catFormSortOrder, setCatFormSortOrder] = useState(0);
  const [isCategorySaving, setIsCategorySaving] = useState(false);

  // Category Delete Confirmation Modal
  const [deletingCategory, setDeletingCategory] = useState<{ id: string; name: string; type: 'service' | 'product' } | null>(null);
  const [isCategoryDeleting, setIsCategoryDeleting] = useState(false);

  // Dynamic Categories from Services & configured serviceCategories
  const allServiceCategoryList = useMemo(() => {
    const list: string[] = [];
    const added = new Set<string>();
    if (serviceCategories && serviceCategories.length > 0) {
      serviceCategories.forEach((c) => {
        if (!added.has(c.id.toLowerCase())) {
          list.push(c.id);
          added.add(c.id.toLowerCase());
        }
      });
    }
    services.forEach((s) => {
      const cat = s.category?.toLowerCase();
      if (cat && !added.has(cat)) {
        list.push(cat);
        added.add(cat);
      }
    });
    return list.length > 0 ? list : ['kiloan', 'satuan'];
  }, [serviceCategories, services]);

  // Opsi dropdown kategori layanan (100% dinamis dari serviceCategories)
  const categoryDropdownOptions = useMemo(() => {
    const list: { value: string; label: string }[] = [];
    const added = new Set<string>();

    if (serviceCategories && serviceCategories.length > 0) {
      serviceCategories.forEach((cat) => {
        list.push({ value: cat.id, label: `${cat.icon} ${cat.name}` });
        added.add(cat.id.toLowerCase());
      });
    }

    services.forEach((s) => {
      const cat = s.category?.toLowerCase();
      if (cat && !added.has(cat)) {
        list.push({ value: cat, label: `✨ ${cat.charAt(0).toUpperCase() + cat.slice(1)}` });
        added.add(cat);
      }
    });

    return list.length > 0 ? list : [{ value: 'kiloan', label: '🧺 Kiloan' }, { value: 'satuan', label: '🛏️ Satuan' }];
  }, [serviceCategories, services]);

  const handleOpenAddCategory = (type: 'service' | 'product') => {
    setCategoryModalType(type);
    setEditingCategory(null);
    setCatFormName('');
    setCatFormIcon(type === 'service' ? '🧺' : '📦');
    setCatFormId('');
    setCatFormDescription('');
    setCatFormSortOrder(type === 'service' ? serviceCategories.length + 1 : productCategories.length + 1);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (type: 'service' | 'product', item: ServiceCategoryItem | ProductCategoryItem) => {
    setCategoryModalType(type);
    setEditingCategory(item);
    setCatFormName(item.name);
    setCatFormIcon(item.icon || (type === 'service' ? '✨' : '📦'));
    setCatFormId(item.id);
    setCatFormDescription(item.description || '');
    setCatFormSortOrder(item.sort_order || 0);
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catFormName.trim()) {
      notify('error', 'Validasi Gagal', 'Nama kategori wajib diisi.');
      return;
    }

    setIsCategorySaving(true);
    try {
      const payload = {
        id: catFormId.trim() || undefined,
        name: catFormName.trim(),
        icon: catFormIcon.trim() || (categoryModalType === 'service' ? '✨' : '📦'),
        description: catFormDescription.trim(),
        sort_order: Number(catFormSortOrder) || 0,
        is_active: true,
      };

      if (categoryModalType === 'service') {
        if (onSaveServiceCategory) {
          await onSaveServiceCategory(payload as ServiceCategoryItem);
        }
      } else {
        if (onSaveProductCategory) {
          await onSaveProductCategory(payload as ProductCategoryItem);
        }
      }

      setIsCategoryModalOpen(false);
      setEditingCategory(null);
    } catch {
      // Error notifications handled centrally
    } finally {
      setIsCategorySaving(false);
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deletingCategory) return;
    setIsCategoryDeleting(true);
    try {
      if (deletingCategory.type === 'service') {
        if (onDeleteServiceCategory) {
          await onDeleteServiceCategory(deletingCategory.id);
        }
      } else {
        if (onDeleteProductCategory) {
          await onDeleteProductCategory(deletingCategory.id);
        }
      }
      setDeletingCategory(null);
    } catch {
      // Error notifications handled centrally
    } finally {
      setIsCategoryDeleting(false);
    }
  };

  // Dynamic Units from Services
  const serviceUnits = useMemo(() => {
    const units = Array.from(new Set(services.map((s) => s.unit?.toLowerCase()))).filter(Boolean);
    return units;
  }, [services]);

  // Opsi dropdown satuan unit (menggabungkan opsi default dan satuan kustom yang ada)
  const unitDropdownOptions = useMemo(() => {
    const known = new Set(UNIT_OPTIONS.map((u) => u.value));
    const extra = serviceUnits
      .filter((u) => !known.has(u))
      .map((u) => ({ value: u, label: `${u.charAt(0).toUpperCase() + u.slice(1)} (${u})` }));
    return [...UNIT_OPTIONS, ...extra];
  }, [serviceUnits]);

  // Filtered Services List (Memastikan layanan terhapus / deleted_at tidak pernah tampil di UI)
  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      if (s.deleted_at) {
        return false;
      }
      if (serviceCategoryFilter !== 'all' && s.category?.toLowerCase() !== serviceCategoryFilter.toLowerCase()) {
        return false;
      }
      if (serviceSearchQuery.trim()) {
        const q = serviceSearchQuery.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [services, serviceCategoryFilter, serviceSearchQuery]);

  const handleOpenAddService = () => {
    setEditingService(null);
    setServiceForm(defaultServiceFormData);
    setIsServiceModalOpen(true);
  };

  const handleOpenEditService = (service: LaundryService) => {
    setEditingService(service);
    const normalizedPricing =
      service.pricing_model === 'per_pcs'
        ? 'per_unit'
        : service.pricing_model ||
          (service.unit === 'kg' ? 'per_kg' : service.unit === 'mesin' ? 'per_mesin' : 'per_unit');
    setServiceForm({
      name: service.name,
      category: service.category ? service.category.toLowerCase() : 'kiloan',
      unit: service.unit ? service.unit.toLowerCase() : 'kg',
      pricing_model: normalizedPricing,
      base_price: service.base_price,
      est_duration_minutes: service.est_duration_minutes || (service.est_duration_hours ? service.est_duration_hours * 60 : 1440),
      description: service.description || '',
      badge: service.badge || '',
      is_active: service.is_active,
    });
    setIsServiceModalOpen(true);
  };

  const handleSaveServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.name.trim()) {
      alert('Nama layanan wajib diisi.');
      return;
    }

    const priceNum = Number(serviceForm.base_price);
    if (isNaN(priceNum) || priceNum < 0) {
      alert('Tarif dasar harus berupa angka yang valid.');
      return;
    }

    setServiceSaving(true);
    try {
      // Otomatis isi code dari nama layanan, jika nama berubah perbarui code
      const isEditing = Boolean(editingService);
      const codeVal =
        isEditing && editingService!.name.trim() === serviceForm.name.trim() && editingService!.code
          ? editingService!.code
          : generateServiceCode(serviceForm.name);
      const idVal = editingService?.id || `srv_${codeVal.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString().slice(-4)}`;
      const durationMin = Number(serviceForm.est_duration_minutes) || 1440;

      const payload: LaundryService = {
        id: idVal,
        code: codeVal,
        name: serviceForm.name.trim(),
        category: serviceForm.category.trim().toLowerCase() || 'kiloan',
        unit: serviceForm.unit.trim().toLowerCase() || 'kg',
        pricing_model: serviceForm.pricing_model,
        base_price: priceNum,
        est_duration_minutes: durationMin,
        est_duration_hours: Math.round(durationMin / 60),
        description: serviceForm.description.trim(),
        badge: serviceForm.badge.trim() || undefined,
        is_active: serviceForm.is_active,
      };

      if (onSaveService) {
        await onSaveService(payload);
      }
      setServiceToast(`Layanan "${payload.name}" berhasil disimpan!`);
      setTimeout(() => setServiceToast(null), 3000);
      setIsServiceModalOpen(false);
      setEditingService(null);
    } catch (err: any) {
      console.error('[Settings] Gagal menyimpan layanan:', err);
    } finally {
      setServiceSaving(false);
    }
  };

  const handleDeleteServiceClick = async (service: LaundryService) => {
    if (!confirm(`Hapus layanan "${service.name}"? Layanan ini akan dihapus secara permanen.`)) {
      return;
    }
    try {
      if (onDeleteService) {
        await onDeleteService(service.id);
      }
      setServiceToast(`Layanan "${service.name}" berhasil dihapus.`);
      setTimeout(() => setServiceToast(null), 3000);
    } catch (err: any) {
      alert('Gagal menghapus layanan: ' + (err?.message || 'Terjadi kesalahan'));
    }
  };

  const handleToggleServiceClick = async (service: LaundryService) => {
    try {
      if (onToggleServiceActive) {
        await onToggleServiceActive(service.id, !service.is_active);
      }
    } catch (err: any) {
      alert('Gagal memperbarui status layanan: ' + (err?.message || 'Terjadi kesalahan'));
    }
  };

  // Profile Form State
  const [profile, setProfile] = useState<StoreProfile>(storeProfile);
  const [profileSavedToast, setProfileSavedToast] = useState(false);
  const [isProfileSaving, setIsProfileSaving] = useState(false);

  // Sync profile form state whenever storeProfile prop updates
  useEffect(() => {
    setProfile(storeProfile);
  }, [storeProfile]);

  // Bluetooth Thermal Printer (Eppos EP-5881) State
  const [printerState, setPrinterState] = useState<PrinterState>(() => printerService.getState());
  const [testPrinting, setTestPrinting] = useState<boolean>(false);
  const [printerToast, setPrinterToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unsubscribe = printerService.subscribe((state) => {
      setPrinterState(state);
    });
    return unsubscribe;
  }, []);

  const handleConnectPrinter = async () => {
    setPrinterToast(null);
    try {
      await printerService.connect();
      const current = printerService.getState();
      setPrinterToast({
        type: 'success',
        text: `Printer ${current.deviceName || 'EPPOS EP-5881'} berhasil tersambung!`,
      });
      notify('success', 'Printer Terhubung', `Terhubung ke ${current.deviceName || 'EPPOS EP-5881'}`);
      setTimeout(() => setPrinterToast(null), 4000);
    } catch (err: any) {
      if (err.name === 'NotFoundError') {
        return;
      }
      setPrinterToast({
        type: 'error',
        text: err.message || 'Gagal menyambungkan ke printer Bluetooth.',
      });
      notify('error', 'Gagal Terhubung', err.message || 'Periksa koneksi Bluetooth printer.');
      setTimeout(() => setPrinterToast(null), 5000);
    }
  };

  const handleDisconnectPrinter = async () => {
    await printerService.disconnect();
    setPrinterToast({
      type: 'success',
      text: 'Printer Bluetooth berhasil diputuskan.',
    });
    setTimeout(() => setPrinterToast(null), 3000);
  };

  const handleTestPrint = async () => {
    if (!printerState.connected) {
      setPrinterToast({
        type: 'error',
        text: 'Printer belum terhubung. Sambungkan printer terlebih dahulu.',
      });
      return;
    }

    setTestPrinting(true);
    setPrinterToast(null);
    try {
      await printerService.printTestReceipt(storeProfile.storeName || 'Washly Laundry');
      setPrinterToast({
        type: 'success',
        text: 'Perintah cetak uji coba berhasil dikirim ke printer Eppos!',
      });
      notify('success', 'Uji Coba Berhasil', 'Struk tes berhasil dikirim ke printer Eppos.');
      setTimeout(() => setPrinterToast(null), 4000);
    } catch (err: any) {
      setPrinterToast({
        type: 'error',
        text: err.message || 'Gagal mengirim instruksi cetak ke printer.',
      });
      notify('error', 'Gagal Mencetak', err.message || 'Periksa koneksi Bluetooth printer.');
      setTimeout(() => setPrinterToast(null), 5000);
    } finally {
      setTestPrinting(false);
    }
  };

  const handleToggleAutoPrint = (enabled: boolean) => {
    printerService.setAutoPrint(enabled);
  };

  // WhatsApp Automation (WAHA) State
  const [waStatus, setWaStatus] = useState<WhatsAppStatus | null>(null);
  const [waLoading, setWaLoading] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrData, setQrData] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testMessage, setTestMessage] = useState('');
  const [testSending, setTestSending] = useState(false);
  const [testToast, setTestToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Configurable WhatsApp Notification Templates State
  const [notificationTemplates, setNotificationTemplates] = useState<NotificationTemplate[]>(defaultNotificationTemplates);
  const [activeTemplateStatus, setActiveTemplateStatus] = useState<OrderStatus>('ready');
  const [templatesLoading, setTemplatesLoading] = useState<boolean>(false);
  const [templatesSaving, setTemplatesSaving] = useState<boolean>(false);
  const [templatesToast, setTemplatesToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadNotificationTemplates = async () => {
    setTemplatesLoading(true);
    try {
      const data = await api.getNotificationTemplates();
      if (data && data.length > 0) {
        setNotificationTemplates(data);
      } else {
        setNotificationTemplates(defaultNotificationTemplates);
      }
    } catch {
      setNotificationTemplates(defaultNotificationTemplates);
    } finally {
      setTemplatesLoading(false);
    }
  };

  const handleToggleTemplateActive = (status: OrderStatus) => {
    setNotificationTemplates((prev) =>
      prev.map((t) => (t.status === status ? { ...t, is_active: !t.is_active } : t))
    );
  };

  const handleTemplateContentChange = (status: OrderStatus, content: string) => {
    setNotificationTemplates((prev) =>
      prev.map((t) => (t.status === status ? { ...t, template: content } : t))
    );
  };

  const handleInsertVariable = (status: OrderStatus, tag: string) => {
    setNotificationTemplates((prev) =>
      prev.map((t) => {
        if (t.status !== status) return t;
        const separator = t.template && !t.template.endsWith(' ') && !t.template.endsWith('\n') ? ' ' : '';
        return { ...t, template: t.template + separator + tag };
      })
    );
  };

  const handleResetTemplate = (status: OrderStatus) => {
    const defaultTmpl = defaultNotificationTemplates.find((d) => d.status === status);
    if (!defaultTmpl) return;
    if (confirm(`Kembalikan template "${defaultTmpl.title}" ke format standar?`)) {
      setNotificationTemplates((prev) =>
        prev.map((t) => (t.status === status ? { ...t, template: defaultTmpl.template, is_active: defaultTmpl.is_active } : t))
      );
    }
  };

  const handleSaveNotificationTemplates = async () => {
    setTemplatesSaving(true);
    setTemplatesToast(null);
    try {
      await api.updateNotificationTemplates(notificationTemplates);
      setTemplatesToast({ type: 'success', text: 'Semua template notifikasi WhatsApp berhasil disimpan!' });
      notify('success', 'Template Notifikasi Disimpan', 'Template pesan WhatsApp berhasil diperbarui.');
      setTimeout(() => setTemplatesToast(null), 3500);
    } catch (err: any) {
      setTemplatesToast({ type: 'error', text: 'Gagal menyimpan template: ' + (err?.message || 'Terjadi kesalahan') });
      notify('error', 'Gagal Menyimpan Template', err?.message || 'Terjadi kesalahan.');
    } finally {
      setTemplatesSaving(false);
    }
  };

  const renderTemplatePreview = (templateText: string, status: OrderStatus): string => {
    const statusNames: Record<string, string> = {
      received: 'Pesanan Masuk / Diterima',
      washing: 'Sedang Dicuci (Washing)',
      drying: 'Sedang Dikeringkan (Drying)',
      ironing: 'Sedang Disetrika (Ironing)',
      ready: 'Siap Diambil (Ready)',
      completed: 'Selesai / Sudah Diambil',
      canceled: 'Dibatalkan',
    };

    return templateText
      .replace(/{customer_name}/g, 'Budi Santoso')
      .replace(/{invoice_no}/g, 'WSH-261103-001')
      .replace(/{store_name}/g, storeProfile.storeName || 'Washly Laundry')
      .replace(/{store_phone}/g, storeProfile.phone || '081298765432')
      .replace(/{store_address}/g, storeProfile.address || 'Jl. Melati Raya No. 18, Jakarta Selatan')
      .replace(/{status_name}/g, statusNames[status] || status)
      .replace(/{service_name}/g, 'Cuci Komplit Wangi')
      .replace(/{items}/g, '\n• Cuci Komplit Wangi (3.5 kg)\n• Parfum Sakura (1 paket)')
      .replace(/{total_amount}/g, '24.500')
      .replace(/{payment_status}/g, '✅ Lunas')
      .replace(/{rack_location}/g, '\n📍 Nomor Rak: Lemari A-04')
      .replace(/{tracking_url}/g, 'https://washlylaundry.my.id/track?nota=WSH-261103-001')
      .replace(/{notes}/g, 'Pakaian warna putih tolong dipisah');
  };

  const loadWhatsAppStatus = async () => {
    setWaLoading(true);
    try {
      const data = await api.getWhatsAppStatus();
      setWaStatus(data);
    } catch {
      setWaStatus({
        connected: false,
        status: 'OFFLINE',
        error: 'Tidak dapat menghubungi WhatsApp Gateway',
      });
    } finally {
      setWaLoading(false);
    }
  };

  const openQrModal = async () => {
    setQrModalOpen(true);
    setQrLoading(true);
    setQrData(null);
    try {
      const res = await api.getWhatsAppQR();
      setQrData(res.qr);
    } catch (err: any) {
      alert('Gagal mengambil QR WhatsApp: ' + (err.message || ''));
    } finally {
      setQrLoading(false);
    }
  };

  const handleRestartWASession = async () => {
    if (!confirm('Restart sesi WhatsApp Gateway?')) return;
    setWaLoading(true);
    try {
      await api.restartWhatsAppSession();
      notify('success', 'WhatsApp Gateway Di-restart', 'Memulai ulang sesi gateway...');
      setTimeout(loadWhatsAppStatus, 1500);
    } catch (err: any) {
      notify('error', 'Gagal Me-restart WhatsApp', err.message || 'Terjadi kesalahan.');
      setWaLoading(false);
    }
  };

  const handleDeleteWASession = async () => {
    const confirmMsg = waStatus?.connected
      ? 'Hapus sesi WhatsApp saat ini? Akun WhatsApp yang terhubung akan diputus (logout) sehingga Anda dapat menghubungkan nomor baru.'
      : 'Hapus dan bersihkan sesi WhatsApp untuk menghubungkan nomor baru?';
    if (!confirm(confirmMsg)) return;

    setWaLoading(true);
    try {
      await api.deleteWhatsAppSession();
      notify('success', 'Sesi WhatsApp Dihapus', 'Silakan klik "Scan QR WhatsApp" untuk menghubungkan nomor baru.');
      setTimeout(loadWhatsAppStatus, 1500);
    } catch (err: any) {
      notify('error', 'Gagal Menghapus Sesi WhatsApp', err?.message || 'Terjadi kesalahan.');
    } finally {
      setWaLoading(false);
    }
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone) return;
    setTestSending(true);
    setTestToast(null);
    try {
      const res = await api.sendTestWhatsApp(testPhone, testMessage);
      setTestToast({ type: 'success', text: res.message || 'Pesan uji coba berhasil dikirim!' });
      notify('success', 'Pesan Uji Coba Terkirim', 'Pesan WhatsApp berhasil dikirim ke nomor tujuan.');
      setTimeout(() => setTestToast(null), 5000);
    } catch (err: any) {
      setTestToast({ type: 'error', text: err.message || 'Gagal mengirim pesan uji coba' });
      notify('error', 'Gagal Mengirim Pesan WhatsApp', err.message || 'Gagal mengirim pesan.');
    } finally {
      setTestSending(false);
    }
  };

  // Account & Security State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordToast, setPasswordToast] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // User Management State (Owner Only)
  const [users, setUsers] = useState<UserSession[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newCashierPass, setNewCashierPass] = useState('');
  const [createUserLoading, setCreateUserLoading] = useState(false);
  const [userActionMsg, setUserActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadUsers = async () => {
    if (currentUser?.role !== 'owner') return;
    setUsersLoading(true);
    try {
      const data = await api.getUsers();
      setUsers(data);
    } catch (err: any) {
      console.error('[Load Users Error]:', err);
      setUserActionMsg({
        type: 'error',
        text: 'Gagal memuat daftar kasir: ' + (err.message || 'server database tidak merespons.'),
      });
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    if (activeSubTab === 'account' && currentUser?.role === 'owner') {
      setUsersLoading(true);
      api
        .getUsers()
        .then((data) => {
          if (isMounted) setUsers(data);
        })
        .catch((_err: any) => {
          if (isMounted) {
            setUserActionMsg({
              type: 'error',
              text: 'Gagal memuat daftar kasir dari server database.',
            });
          }
        })
        .finally(() => {
          if (isMounted) setUsersLoading(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, [activeSubTab, currentUser]);

  useEffect(() => {
    if (activeSubTab === 'whatsapp') {
      loadWhatsAppStatus();
      loadNotificationTemplates();
    }
  }, [activeSubTab]);

  // Polling status when QR modal is open to auto-detect successful scan
  useEffect(() => {
    if (!qrModalOpen) return;
    const interval = setInterval(async () => {
      try {
        const res = await api.getWhatsAppStatus();
        setWaStatus(res);
        if (res.connected) {
          setQrModalOpen(false);
          notify('success', 'WhatsApp Terhubung', 'WhatsApp Toko berhasil ditautkan dan siap digunakan.');
        }
      } catch {}
    }, 4000);

    return () => clearInterval(interval);
  }, [qrModalOpen]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      setPasswordError('Password saat ini dan password baru wajib diisi.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi password tidak cocok dengan password baru.');
      return;
    }

    setPasswordLoading(true);
    setPasswordError(null);
    setPasswordToast(null);

    try {
      await api.changePassword(currentPassword, newPassword);
      setPasswordToast('Password berhasil diubah!');
      notify('success', 'Password Berhasil Diubah', 'Kata sandi akun Anda telah diperbarui di database.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordToast(null), 4000);
    } catch (err: any) {
      setPasswordError(err.message || 'Gagal mengubah password.');
      notify('error', 'Gagal Mengubah Password', err.message || 'Terjadi kesalahan saat mengubah kata sandi.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleCreateCashier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newName.trim() || !newCashierPass) {
      setUserActionMsg({ type: 'error', text: 'Semua kolom kasir baru wajib diisi.' });
      return;
    }

    setCreateUserLoading(true);
    setUserActionMsg(null);

    try {
      await api.createUser({
        username: newUsername.trim(),
        name: newName.trim(),
        password: newCashierPass,
        role: 'cashier',
      });
      setUserActionMsg({ type: 'success', text: `Akun kasir "${newName}" berhasil dibuat!` });
      notify('success', 'Akun Kasir Dibuat', `Akun kasir "${newName}" (@${newUsername.trim()}) tersimpan ke database.`);
      setNewUsername('');
      setNewName('');
      setNewCashierPass('');
      loadUsers();
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message || 'Gagal membuat akun kasir.' });
      notify('error', 'Gagal Membuat Akun Kasir', err.message || 'Gagal menyimpan akun kasir ke server database.');
    } finally {
      setCreateUserLoading(false);
    }
  };

  const handleDeleteCashier = async (user: UserSession) => {
    if (!confirm(`Hapus akun kasir "${user.name}" (@${user.username})?`)) return;

    try {
      await api.deleteUser(user.id);
      setUserActionMsg({ type: 'success', text: `Akun "${user.name}" berhasil dihapus.` });
      notify('success', 'Akun Kasir Dihapus', `Akun kasir "${user.name}" telah dihapus dari database.`);
      loadUsers();
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message || 'Gagal menghapus akun.' });
      notify('error', 'Gagal Menghapus Akun Kasir', err.message || 'Gagal menghapus akun dari server database.');
    }
  };

  const handleSaveProfileForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isProfileSaving) return;
    setIsProfileSaving(true);
    try {
      await onSaveStoreProfile(profile);
      setProfileSavedToast(true);
      setTimeout(() => setProfileSavedToast(false), 3000);
    } catch (err) {
      console.error('[Settings] Gagal menyimpan profil toko:', err);
    } finally {
      setIsProfileSaving(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = onImportBackup(content);
        if (success) {
          alert('Data berhasil di-restore dari file backup!');
        } else {
          alert('Gagal memulihkan file. Pastikan format file JSON valid.');
        }
      }
    };
    reader.readAsText(file);
  };

  const subTabMeta = {
    pricing: {
      title: 'Layanan & Tarif',
      description: 'Konfigurasi katalog paket cuci kiloan, satuan, bedcover, dan add-on operasional',
      icon: Sliders,
    },
    profile: {
      title: 'Profil Outlet',
      description: 'Kelola identitas usaha, kontak WhatsApp nota, alamat toko, dan running text struk',
      icon: Store,
    },
    printer: {
      title: 'Printer Kasir (EPPOS EP-5881)',
      description: 'Hubungkan printer thermal Bluetooth Eppos, atur cetak otomatis, dan lakukan uji coba cetak',
      icon: Printer,
    },
    whatsapp: {
      title: 'Otomasi WhatsApp (WAHA)',
      description: 'Status sesi gateway WAHA, scan QR code WhatsApp resmi, dan pengaturan template pesan',
      icon: MessageSquare,
    },
    backup: {
      title: 'Cadangan & Restore Data',
      description: 'Ekspor data master & transaksi ke file JSON atau pulihkan data dari file cadangan',
      icon: Download,
    },
    account: {
      title: 'Akun & Keamanan',
      description: 'Ubah kata sandi akun pribadi dan kelola hak akses staf kasir oleh Owner',
      icon: ShieldCheck,
    },
  }[activeSubTab];

  const CurrentSubIcon = subTabMeta.icon;

  return (
    <div className="space-y-6">
      {/* Dynamic Header based on Active Sub-menu */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <span>Pengaturan</span>
            <span>&bull;</span>
            <span className="text-cyan-700">{subTabMeta.title}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-100 text-cyan-800 shrink-0">
              <CurrentSubIcon size={20} />
            </div>
            <span>{subTabMeta.title}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {subTabMeta.description}
          </p>
        </div>
      </div>

      {/* 1. CONFIGURABLE SERVICES & PRICING TAB */}
      {activeSubTab === 'pricing' && (
        <div className="space-y-6">
          {/* Toast Notification */}
          {serviceToast && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>{serviceToast}</span>
            </div>
          )}

          {/* Sub-view Switcher: Layanan, Kategori Layanan, Kategori Produk */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-100 rounded-2xl border border-slate-200/80 w-fit">
            <button
              type="button"
              onClick={() => setPricingSubView('services')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                pricingSubView === 'services'
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>🧺 Layanan Laundry</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                pricingSubView === 'services' ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-200 text-slate-600'
              }`}>
                {services.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPricingSubView('service_categories')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                pricingSubView === 'service_categories'
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>🏷️ Kategori Layanan</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                pricingSubView === 'service_categories' ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-200 text-slate-600'
              }`}>
                {serviceCategories.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPricingSubView('product_categories')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                pricingSubView === 'product_categories'
                  ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/60'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📦 Kategori Produk & Retail</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                pricingSubView === 'product_categories' ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-200 text-slate-600'
              }`}>
                {productCategories.length}
              </span>
            </button>
          </div>

          {/* VIEW 1: DAFTAR LAYANAN LAUNDRY */}
          {pricingSubView === 'services' && (
            <div className="space-y-6">
              {/* Catalog Header Card */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                    <h3 className="font-black text-slate-900 text-base sm:text-lg">
                      Katalog Layanan & Tarif Laundry
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-[10px] font-bold">
                      {services.length} Layanan Terdaftar
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 max-w-xl">
                    Tambah, ubah, nonaktifkan, atau hapus layanan secara mandiri. Semua perubahan akan langsung terhubung ke kasir POS dan nota pelanggan tanpa ada yang di-hardcode.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenAddService}
                  className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Plus size={16} strokeWidth={2.5} />
                  <span>Tambah Layanan Baru</span>
                </button>
              </div>

              {/* Category Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* Category Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setServiceCategoryFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                      serviceCategoryFilter === 'all'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    <span>Semua</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                      serviceCategoryFilter === 'all' ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {services.length}
                    </span>
                  </button>

                  {allServiceCategoryList.map((cat) => {
                    const count = services.filter((s) => s.category?.toLowerCase() === cat.toLowerCase()).length;
                    const isActive = serviceCategoryFilter.toLowerCase() === cat.toLowerCase();
                    const catObj = serviceCategories.find((c) => c.id.toLowerCase() === cat.toLowerCase());
                    const icon = catObj?.icon || '✨';
                    const name = catObj?.name || cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setServiceCategoryFilter(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-all capitalize cursor-pointer flex items-center gap-1.5 ${
                          isActive
                            ? 'bg-cyan-700 text-white shadow-xs'
                            : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        <span>{icon} {name}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                          isActive ? 'bg-cyan-900 text-white' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

            {/* Search Box */}
            <div className="relative min-w-[220px]">
              <Search size={14} className="absolute left-3 top-3 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari layanan..."
                value={serviceSearchQuery}
                onChange={(e) => setServiceSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600 transition-all"
              />
              {serviceSearchQuery && (
                <button
                  type="button"
                  onClick={() => setServiceSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Service Cards Grid */}
          {filteredServices.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Sliders size={24} />
              </div>
              <h4 className="font-bold text-slate-800 text-sm">Tidak ada layanan yang sesuai</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {serviceSearchQuery || serviceCategoryFilter !== 'all'
                  ? 'Coba ubah kata kunci pencarian atau ganti filter kategori.'
                  : 'Belum ada layanan yang ditambahkan. Buat layanan pertamamu sekarang!'}
              </p>
              <button
                type="button"
                onClick={handleOpenAddService}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-600 hover:text-cyan-700 bg-cyan-50 px-3 py-1.5 rounded-xl border border-cyan-200 cursor-pointer"
              >
                <Plus size={14} />
                <span>Tambah Layanan Baru</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredServices.map((svc) => (
                <div
                  key={svc.id}
                  className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between shadow-2xs ${
                    svc.is_active
                      ? 'border-slate-200 hover:border-slate-300'
                      : 'border-slate-200/60 bg-slate-50/50 opacity-75'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Top Row: Service Name, Badge & Status indicator */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug">
                            {svc.name}
                          </h4>
                          {svc.badge && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800">
                              {svc.badge}
                            </span>
                          )}
                        </div>
                        {svc.description && (
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                            {svc.description}
                          </p>
                        )}
                      </div>

                      {/* Status indicator */}
                      <button
                        type="button"
                        onClick={() => handleToggleServiceClick(svc)}
                        title={svc.is_active ? 'Klik untuk nonaktifkan' : 'Klik untuk aktifkan'}
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                          svc.is_active
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            svc.is_active ? 'bg-emerald-600' : 'bg-slate-400'
                          }`}
                        />
                        <span>{svc.is_active ? 'Aktif' : 'Nonaktif'}</span>
                      </button>
                    </div>

                    {/* Metadata & Attributes */}
                    <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
                      {/* Price */}
                      <div className="bg-slate-50 p-2 rounded-xl">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Tarif Dasar
                        </span>
                        <span className="font-black text-cyan-900 text-sm tabular-nums">
                          {formatRupiah(svc.base_price)}
                        </span>
                        <span className="text-[10px] font-bold text-slate-500 ml-1">
                          / {svc.unit}
                        </span>
                      </div>

                      {/* Pricing Model & Unit */}
                      <div className="bg-slate-50 p-2 rounded-xl">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Model Tarif
                        </span>
                        <span className="font-bold text-slate-800 text-xs">
                          {svc.pricing_model === 'per_kg'
                            ? 'Timbangan Kg'
                            : svc.pricing_model === 'per_mesin'
                            ? 'Flat Per Mesin'
                            : `Satuan (${svc.unit})`}
                        </span>
                      </div>
                    </div>

                    {/* Duration Info */}
                    <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
                      <span className="flex items-center gap-1 font-semibold">
                        <Clock size={12} className="text-slate-400" />
                        <span>Estimasi: {formatDurationMinutes(svc.est_duration_minutes || (svc.est_duration_hours ? svc.est_duration_hours * 60 : 1440))}</span>
                      </span>
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenEditService(svc)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-cyan-50 hover:text-cyan-800 hover:border-cyan-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 size={13} />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteServiceClick(svc)}
                      className="p-1.5 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-400 transition-all cursor-pointer"
                      title="Hapus Layanan"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Modal Add / Edit Service */}
          {isServiceModalOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
              <div className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <Sliders size={18} className="text-cyan-600" />
                    <h3 className="font-extrabold text-slate-900 text-base">
                      {editingService ? `Edit Layanan: ${editingService.name}` : 'Tambah Layanan Baru'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsServiceModalOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSaveServiceSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                  {/* Nama Layanan */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nama Layanan <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Cuci Komplit Wangi, Cuci Karpet Masjid, Cuci Sepatu Kanvas"
                      value={serviceForm.name}
                      onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>

                  {/* Label Promosi / Badge */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Label Promosi / Badge (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Terlaris, 1 Hari Kilat, Hemat"
                      value={serviceForm.badge}
                      onChange={(e) => setServiceForm({ ...serviceForm, badge: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>

                  {/* Kategori & Satuan Unit (Dropdown) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Kategori Layanan <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={serviceForm.category}
                        onChange={(e) =>
                          setServiceForm({ ...serviceForm, category: e.target.value.toLowerCase() })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-sm text-slate-900 bg-white focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600 cursor-pointer"
                      >
                        {categoryDropdownOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Satuan Unit <span className="text-rose-600">*</span>
                      </label>
                      <select
                        required
                        value={serviceForm.unit}
                        onChange={(e) => {
                          const newUnit = e.target.value.toLowerCase();
                          let autoPricing = serviceForm.pricing_model;
                          if (newUnit === 'kg') autoPricing = 'per_kg';
                          else if (newUnit === 'mesin') autoPricing = 'per_mesin';
                          else autoPricing = 'per_unit';

                          setServiceForm({
                            ...serviceForm,
                            unit: newUnit,
                            pricing_model: autoPricing,
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-sm text-slate-900 bg-white focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600 cursor-pointer"
                      >
                        {unitDropdownOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Model Perhitungan Tarif */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Model Perhitungan Tarif <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        {
                          id: 'per_kg',
                          label: 'Per Kilogram',
                          desc: 'Dikalikan timbangan fisik pakaian (kg)',
                        },
                        {
                          id: 'per_mesin',
                          label: 'Flat Per Mesin',
                          desc: 'Dikalikan per mesin cuci / pengering',
                        },
                        {
                          id: 'per_unit',
                          label: 'Per Satuan / Unit',
                          desc: 'Dikalikan jumlah potong/pasang/pcs',
                        },
                      ].map((m) => {
                        const isSelected =
                          serviceForm.pricing_model === m.id ||
                          (m.id === 'per_unit' && serviceForm.pricing_model === 'per_pcs');
                        return (
                          <div
                            key={m.id}
                            onClick={() =>
                              setServiceForm({
                                ...serviceForm,
                                pricing_model: m.id as typeof serviceForm.pricing_model,
                              })
                            }
                            className={`p-2.5 rounded-xl border cursor-pointer transition-all select-none ${
                              isSelected
                                ? 'border-cyan-600 bg-cyan-50/60 ring-1 ring-cyan-600/30'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <span className="font-extrabold text-xs text-slate-900 block">
                              {m.label}
                            </span>
                            <span className="text-[10px] text-slate-500 block mt-0.5 leading-snug">
                              {m.desc}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tarif Dasar & Estimasi Durasi */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Tarif Dasar (Rp) <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                        <CurrencyInput
                          required
                          value={serviceForm.base_price}
                          onChange={(val) =>
                            setServiceForm({
                              ...serviceForm,
                              base_price: val,
                            })
                          }
                          className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        Harga per {serviceForm.unit || 'satuan'}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Estimasi Waktu Selesai (Menit)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min={10}
                          step={10}
                          value={serviceForm.est_duration_minutes}
                          onChange={(e) =>
                            setServiceForm({
                              ...serviceForm,
                              est_duration_minutes: parseInt(e.target.value, 10) || 1440,
                            })
                          }
                          className="w-full pl-3 pr-14 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                        />
                        <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">Menit</span>
                      </div>
                      {/* Pilihan Cepat Menit */}
                      <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                        {[
                          { label: '60 mnt (1 Jam)', val: 60 },
                          { label: '120 mnt (2 Jam)', val: 120 },
                          { label: '360 mnt (6 Jam)', val: 360 },
                          { label: '1440 mnt (1 Hari)', val: 1440 },
                          { label: '2880 mnt (2 Hari)', val: 2880 },
                          { label: '4320 mnt (3 Hari)', val: 4320 },
                        ].map((preset) => (
                          <button
                            key={preset.val}
                            type="button"
                            onClick={() =>
                              setServiceForm({ ...serviceForm, est_duration_minutes: preset.val })
                            }
                            className={`text-[10px] px-2 py-0.5 rounded-md font-semibold transition-all ${
                              serviceForm.est_duration_minutes === preset.val
                                ? 'bg-cyan-100 text-cyan-800 border border-cyan-300 font-bold'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Status Aktif */}
                  <div>
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={serviceForm.is_active}
                        onChange={(e) =>
                          setServiceForm({ ...serviceForm, is_active: e.target.checked })
                        }
                        className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-500 border-slate-300"
                      />
                      <span className="text-xs font-bold text-slate-800">
                        Layanan Aktif (Tampil di Kasir POS)
                      </span>
                    </label>
                  </div>

                  {/* Deskripsi */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Deskripsi Layanan (Opsional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Jelaskan detail layanan atau perlakuan khusus untuk pelanggan..."
                      value={serviceForm.description}
                      onChange={(e) =>
                        setServiceForm({ ...serviceForm, description: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>

                  {/* Modal Buttons */}
                  <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={serviceSaving}
                      onClick={() => setIsServiceModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={serviceSaving}
                      className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {serviceSaving && <Loader2 size={14} className="animate-spin" />}
                      <span>
                        {serviceSaving
                          ? 'Menyimpan...'
                          : editingService
                          ? 'Simpan Perubahan'
                          : 'Tambah Layanan'}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
          </div>
          )}

          {/* VIEW 2: KATEGORI LAYANAN LAUNDRY */}
          {pricingSubView === 'service_categories' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                    <h3 className="font-black text-slate-900 text-base sm:text-lg">
                      Kategori Layanan Laundry (Configurable)
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-[10px] font-bold">
                      {serviceCategories.length} Kategori
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 max-w-xl">
                    Kelola kategori cucian seperti Kiloan, Satuan, Sepatu, Bedcover, Helm, Gorden, Stroller, dll. Semua kategori ini otomatis muncul sebagai filter di kasir POS Laundry dan opsi saat menambah layanan baru.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenAddCategory('service')}
                  className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Plus size={16} strokeWidth={2.5} />
                  <span>Tambah Kategori Layanan</span>
                </button>
              </div>

              {/* Table Kategori Layanan */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Ikon & Nama Kategori</th>
                        <th className="py-3 px-4">Slug ID</th>
                        <th className="py-3 px-4">Deskripsi</th>
                        <th className="py-3 px-4 text-center">Jumlah Layanan</th>
                        <th className="py-3 px-4 text-center">Urutan</th>
                        <th className="py-3 px-4 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {serviceCategories.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-400">
                            Belum ada kategori layanan. Klik tombol di atas untuk menambah.
                          </td>
                        </tr>
                      ) : (
                        serviceCategories.map((cat) => {
                          const serviceCount = services.filter(
                            (s) => s.category?.toLowerCase() === cat.id.toLowerCase() && !s.deleted_at
                          ).length;
                          return (
                            <tr key={cat.id} className="hover:bg-slate-50/60 transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  <span className="text-xl p-1 bg-slate-100 rounded-lg">{cat.icon || '✨'}</span>
                                  <span className="font-bold text-slate-900 text-sm">{cat.name}</span>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">{cat.id}</td>
                              <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{cat.description || '-'}</td>
                              <td className="py-3 px-4 text-center">
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-700 text-[11px]">
                                  {serviceCount} layanan
                                </span>
                              </td>
                              <td className="py-3 px-4 text-center font-bold text-slate-500">{cat.sort_order ?? 0}</td>
                              <td className="py-3 px-4 text-center">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditCategory('service', cat)}
                                    className="p-1.5 text-cyan-600 hover:text-cyan-800 hover:bg-cyan-50 rounded-lg transition-colors cursor-pointer"
                                    title="Edit Kategori"
                                  >
                                    <Edit2 size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeletingCategory({ id: cat.id, name: cat.name, type: 'service' })}
                                    className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                    title="Hapus Kategori"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 3: KATEGORI PRODUK RETAIL & STOK */}
          {pricingSubView === 'product_categories' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                    <h3 className="font-black text-slate-900 text-base sm:text-lg">
                      Kategori Produk & Retail (Configurable)
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-[10px] font-bold">
                      {productCategories.length} Kategori
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 max-w-xl">
                    Kelola kategori produk retail dan stok barang (Sabun & Deterjen, Minuman Dingin, Snack, Perlengkapan, dll). Kategori ini otomatis muncul sebagai filter di kasir Retail POS, Kasir Laundry POS (Step 4), dan Manajemen Stok Inventaris.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenAddCategory('product')}
                  className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs sm:text-sm shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Plus size={16} strokeWidth={2.5} />
                  <span>Tambah Kategori Produk</span>
                </button>
              </div>

              {/* Table Kategori Produk */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4">Ikon & Nama Kategori</th>
                        <th className="py-3 px-4">Slug ID</th>
                        <th className="py-3 px-4">Deskripsi</th>
                        <th className="py-3 px-4 text-center">Urutan</th>
                        <th className="py-3 px-4 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {productCategories.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400">
                            Belum ada kategori produk. Klik tombol di atas untuk menambah.
                          </td>
                        </tr>
                      ) : (
                        productCategories.map((cat) => (
                          <tr key={cat.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <span className="text-xl p-1 bg-slate-100 rounded-lg">{cat.icon || '📦'}</span>
                                <span className="font-bold text-slate-900 text-sm">{cat.name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">{cat.id}</td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{cat.description || '-'}</td>
                            <td className="py-3 px-4 text-center font-bold text-slate-500">{cat.sort_order ?? 0}</td>
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditCategory('product', cat)}
                                  className="p-1.5 text-cyan-600 hover:text-cyan-800 hover:bg-cyan-50 rounded-lg transition-colors cursor-pointer"
                                  title="Edit Kategori"
                                >
                                  <Edit2 size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingCategory({ id: cat.id, name: cat.name, type: 'product' })}
                                  className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Hapus Kategori"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SHARED CATEGORY MODAL (ADD / EDIT) */}
          {isCategoryModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
              <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
                  <div className="flex items-center gap-2">
                    <Tag size={18} className="text-cyan-600" />
                    <h3 className="font-black text-slate-900 text-base">
                      {editingCategory
                        ? `Edit Kategori ${categoryModalType === 'service' ? 'Layanan' : 'Produk'}`
                        : `Tambah Kategori ${categoryModalType === 'service' ? 'Layanan' : 'Produk'} Baru`}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSaveCategorySubmit} className="p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nama Kategori <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={categoryModalType === 'service' ? 'Contoh: Cuci Sepatu, Karpet, Helm' : 'Contoh: Sabun Cair, Snack, Minuman'}
                      value={catFormName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCatFormName(val);
                        if (!editingCategory) {
                          setCatFormId(val.toLowerCase().trim().replace(/[^a-z0-9_]/g, '_'));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ikon / Emoji Kategori
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={catFormIcon}
                        onChange={(e) => setCatFormIcon(e.target.value)}
                        className="w-16 px-3 py-2 text-center text-xl rounded-xl border border-slate-300 font-bold focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                      />
                      <div className="flex items-center gap-1 overflow-x-auto py-1">
                        {['🧺', '🛏️', '👟', '🏠', '🪖', '🪟', '🍼', '🧸', '👔', '🫧', '🥤', '🍪', '🍿', '📦', '🏷️', '🛍️'].map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setCatFormIcon(em)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-base cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ID / Slug Sistem (Unik)
                    </label>
                    <input
                      type="text"
                      disabled={Boolean(editingCategory)}
                      placeholder="contoh: cuci_sepatu"
                      value={catFormId}
                      onChange={(e) => setCatFormId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-xs text-slate-900 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600 disabled:opacity-60"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Digunakan untuk relasi database internal. Hanya huruf kecil, angka, dan underscore.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Deskripsi Singkat (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="Penjelasan ringkas peruntukan kategori..."
                      value={catFormDescription}
                      onChange={(e) => setCatFormDescription(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Urutan Tampil (Sort Order)
                    </label>
                    <input
                      type="number"
                      value={catFormSortOrder}
                      onChange={(e) => setCatFormSortOrder(parseInt(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-600"
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={isCategorySaving}
                      onClick={() => setIsCategoryModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isCategorySaving}
                      className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isCategorySaving && <Loader2 size={14} className="animate-spin" />}
                      <span>{isCategorySaving ? 'Menyimpan...' : editingCategory ? 'Simpan Perubahan' : 'Tambah Kategori'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* DELETE CATEGORY CONFIRMATION MODAL */}
          {deletingCategory && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
              <div className="bg-white rounded-3xl max-w-sm w-full shadow-2xl border border-slate-200 p-6 space-y-4 animate-in zoom-in-95 text-center">
                <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                  <AlertTriangle size={24} />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">Hapus Kategori?</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Apakah Anda yakin ingin menghapus kategori <strong>{deletingCategory.name}</strong>? Tindakan ini tidak dapat dibatalkan.
                  </p>
                </div>
                <div className="flex justify-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isCategoryDeleting}
                    onClick={() => setDeletingCategory(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isCategoryDeleting}
                    onClick={handleConfirmDeleteCategory}
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isCategoryDeleting && <Loader2 size={14} className="animate-spin" />}
                    <span>{isCategoryDeleting ? 'Menghapus...' : 'Hapus Kategori'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. STORE PROFILE TAB */}
      {activeSubTab === 'profile' && (
        <form onSubmit={handleSaveProfileForm} className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Identitas & Outlet Washly Laundry
                </h3>
                <p className="text-xs text-slate-500">
                  Data ini tercetak otomatis pada struk kasir dan nota WhatsApp pelanggan
                </p>
              </div>
              {profileSavedToast && (
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1 animate-in fade-in">
                  <Check size={14} /> Profil Disimpan!
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nama Laundry</label>
                <input
                  type="text"
                  required
                  value={profile.storeName}
                  onChange={(e) => setProfile({ ...profile, storeName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Slogan / Tagline</label>
                <input
                  type="text"
                  value={profile.tagline}
                  onChange={(e) => setProfile({ ...profile, tagline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nomor WhatsApp Toko</label>
                <input
                  type="text"
                  required
                  placeholder="08123456789"
                  value={profile.phone}
                  onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nama Pemilik / Pengelola</label>
                <input
                  type="text"
                  value={profile.ownerName}
                  onChange={(e) => setProfile({ ...profile, ownerName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Alamat Outlet Lengkap</label>
                <input
                  type="text"
                  value={profile.address}
                  onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Info Rekening Bank (Transfer)</label>
                <input
                  type="text"
                  placeholder="BCA: 8820-1928-33 a.n Washly Laundry"
                  value={profile.bankAccountInfo || ''}
                  onChange={(e) => setProfile({ ...profile, bankAccountInfo: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">URL Gambar QRIS (Opsional)</label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={profile.qrisImageUrl || ''}
                  onChange={(e) => setProfile({ ...profile, qrisImageUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Catatan Kaki Struk Nota</label>
                <input
                  type="text"
                  value={profile.receiptFooterMessage}
                  onChange={(e) => setProfile({ ...profile, receiptFooterMessage: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={isProfileSaving}
                className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-6 rounded-xl text-xs sm:text-sm shadow-md active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {isProfileSaving && <Loader2 size={16} className="animate-spin" />}
                <span>{isProfileSaving ? 'Menyimpan Profil...' : 'Simpan Profil Toko'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* PRINTER KASIR (EPPOS EP-5881) TAB */}
      {activeSubTab === 'printer' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Feedback Toast */}
          {printerToast && (
            <div
              className={`p-4 rounded-2xl text-xs sm:text-sm font-semibold flex items-center gap-2.5 transition-all shadow-xs ${
                printerToast.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {printerToast.type === 'success' ? (
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={18} className="text-rose-600 shrink-0" />
              )}
              <span>{printerToast.text}</span>
            </div>
          )}

          {/* Compatibility Notice if Web Bluetooth is unavailable */}
          {!printerService.isSupported() && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-amber-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                <span>Web Bluetooth API Tidak Tersedia di Browser Ini</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Untuk menghubungkan printer Bluetooth secara langsung tanpa dialog print browser, gunakan{' '}
                <strong>Google Chrome</strong> atau <strong>Microsoft Edge</strong> pada tablet Android, Laptop Windows, atau Mac.
                Jika membuka dari perangkat yang tidak mendukung (seperti Safari di iPad/iPhone), struk tetap dapat dicetak menggunakan opsi <em>Cetak Lewat Dialog Sistem</em>.
              </p>
            </div>
          )}

          {/* Connection Status & Pairing Card */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                  <Printer className="text-cyan-700" size={20} />
                  <span>Koneksi Printer Bluetooth Eppos EP-5881</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hubungkan tablet atau laptop kasir ke printer thermal mini via Bluetooth
                </p>
              </div>

              {/* Status Badge */}
              <div className="flex items-center gap-2">
                {printerState.connected ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                    <span>Terhubung: {printerState.deviceName || 'EPPOS EP-5881'}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    <span>Belum Terhubung</span>
                  </span>
                )}
              </div>
            </div>

            {/* Pairing Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                <span className="text-xs font-bold text-slate-700 block">Status Perangkat</span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {printerState.connected
                    ? `Printer ${printerState.deviceName} siap menerima data cetak kasir secara nirkabel.`
                    : 'Nyalakan printer Eppos EP-5881 dan aktifkan Bluetooth pada tablet/komputer Anda, lalu klik tombol di bawah.'}
                </p>
                <div className="pt-2 flex items-center gap-2">
                  {printerState.connected ? (
                    <button
                      type="button"
                      onClick={handleDisconnectPrinter}
                      className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <BluetoothOff size={15} />
                      <span>Putuskan Koneksi</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConnectPrinter}
                      disabled={printerState.isConnecting}
                      className="px-5 py-2.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer flex items-center gap-2"
                    >
                      {printerState.isConnecting ? (
                        <>
                          <Loader2 size={15} className="animate-spin" />
                          <span>Mencari Perangkat...</span>
                        </>
                      ) : (
                        <>
                          <Bluetooth size={16} />
                          <span>Hubungkan Printer Eppos</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Test Print Box */}
              <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                <span className="text-xs font-bold text-slate-700 block">Uji Coba Cetak (Test Print)</span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Cetak struk percobaan untuk memastikan hasil print jelas, rapi, dan pemotongan kertas pas.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleTestPrint}
                    disabled={!printerState.connected || testPrinting}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
                  >
                    {testPrinting ? (
                      <>
                        <Loader2 size={15} className="animate-spin" />
                        <span>Mencetak...</span>
                      </>
                    ) : (
                      <>
                        <Printer size={15} />
                        <span>Cetak Struk Uji Coba</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Auto-Print Setting Toggle */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-slate-900 text-base">Preferensi Cetak Otomatis Kasir</h3>
            <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="space-y-1">
                <label htmlFor="auto-print-toggle" className="text-sm font-bold text-slate-900 cursor-pointer">
                  Cetak Otomatis Setelah Transaksi Selesai
                </label>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Jika diaktifkan, struk nota akan langsung dicetak otomatis ke printer Eppos begitu transaksi pembayaran selesai di kasir POS.
                </p>
              </div>
              <div className="shrink-0 pt-0.5">
                <input
                  id="auto-print-toggle"
                  type="checkbox"
                  checked={printerState.autoPrint}
                  onChange={(e) => handleToggleAutoPrint(e.target.checked)}
                  className="w-5 h-5 rounded text-cyan-600 focus:ring-cyan-500 cursor-pointer accent-cyan-600"
                />
              </div>
            </div>
          </div>

          {/* Specifications Info Card */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-3">
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider">
              Spesifikasi Format Struk 58mm (EPPOS EP-5881)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[11px] font-medium">Lebar Kertas</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">58 mm (Area cetak 48 mm)</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[11px] font-medium">Batas Karakter</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">32 Kolom (Font A Standar)</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[11px] font-medium">Protokol Cetak</span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">ESC/POS Biner Raw Bytes</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP AUTOMATION (WAHA) TAB */}
      {activeSubTab === 'whatsapp' && (
        <div className="space-y-6 animate-in fade-in">
          {/* 1. Connection Status Card */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                  <MessageSquare className="text-emerald-600" size={20} />
                  <span>WhatsApp Automation Gateway (WAHA - Baileys)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Engine pengiriman pesan otomatis headless ringan (~50MB RAM) tanpa browser berat.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadWhatsAppStatus}
                  disabled={waLoading}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                  title="Segarkan status gateway"
                >
                  <RefreshCw size={14} className={waLoading ? 'animate-spin' : ''} />
                  <span>Cek Status</span>
                </button>
                <button
                  type="button"
                  onClick={openQrModal}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-1.5 active:scale-95"
                >
                  <QrCode size={14} />
                  <span>Scan QR WhatsApp</span>
                </button>
              </div>
            </div>

            {/* Gateway Status Badge */}
            <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-3.5 h-3.5 rounded-full ${
                    waStatus?.connected
                      ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50 animate-pulse'
                      : waStatus?.status === 'SCAN_QR_CODE'
                      ? 'bg-amber-500 animate-pulse'
                      : 'bg-rose-500'
                  }`}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">
                      Status:{' '}
                      {waStatus?.connected
                        ? '🟢 Terhubung & Siap Kirim'
                        : waStatus?.status === 'SCAN_QR_CODE'
                        ? '🟡 Menunggu Scan QR Code'
                        : waStatus?.status === 'STARTING'
                        ? '🔵 Sedang Memulai Engine...'
                        : '🔴 Gateway Belum Terhubung'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-mono">
                      Engine: NOWEB (Baileys)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {waStatus?.connected && waStatus.phone
                      ? `Nomor WhatsApp Toko Terhubung: +${waStatus.phone}`
                      : waStatus?.error || 'Koneksikan WhatsApp smartphone outlet Anda dengan menekan tombol Scan QR di atas.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {waStatus?.connected && (
                  <>
                    <button
                      type="button"
                      onClick={handleRestartWASession}
                      disabled={waLoading}
                      className="text-xs text-slate-500 hover:text-slate-800 font-semibold transition-colors underline"
                      title="Restart service WhatsApp bot jika pengiriman macet"
                    >
                      Restart Sesi
                    </button>
                    <span className="text-slate-300">|</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleDeleteWASession}
                  disabled={waLoading}
                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs text-rose-700 font-bold transition-all flex items-center gap-1 active:scale-95 disabled:opacity-50"
                  title="Putus koneksi dan bersihkan sesi untuk ganti nomor WhatsApp lain"
                >
                  <Trash2 size={13} />
                  <span>Hapus Sesi / Ganti Nomor</span>
                </button>
              </div>
            </div>

            {/* Features Info Box */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
              <div className="p-3.5 rounded-xl border border-slate-100 bg-emerald-50/40">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs mb-1">
                  <CheckCircle2 size={16} />
                  <span>Otomatis Cucian Siap</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Saat status pesanan digeser ke <strong>Siap Diambil</strong>, pesan notifikasi dan nomor nota otomatis dikirim ke WhatsApp pelanggan.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-100 bg-sky-50/40">
                <div className="flex items-center gap-2 text-sky-800 font-bold text-xs mb-1">
                  <Smartphone size={16} />
                  <span>Background Go Worker</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Pengiriman dieksekusi asinkron di server Go tanpa membuat kasir menunggu atau browser terasa lambat.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-100 bg-purple-50/40">
                <div className="flex items-center gap-2 text-purple-800 font-bold text-xs mb-1">
                  <Send size={16} />
                  <span>Kirim Ulang Manual</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Jika nomor pelanggan sempat sibuk/gagal, kasir tetap dapat mengirim ulang notifikasi 1-klik di tabel pesanan.
                </p>
              </div>
            </div>
          </div>

          {/* 2. Configurable Notification Templates Card */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                  <FileText className="text-emerald-600" size={20} />
                  <span>Template Notifikasi WhatsApp per Tahapan Status</span>
                  {templatesLoading && <Loader2 size={16} className="animate-spin text-emerald-600 ml-1" />}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sesuaikan kata-kata pesan otomatis untuk setiap proses laundry. Pesan otomatis mengikuti alur layanan yang dipilih pada nota.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleSaveNotificationTemplates}
                  disabled={templatesSaving}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50"
                >
                  {templatesSaving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                  <span>{templatesSaving ? 'Menyimpan...' : 'Simpan Semua Template'}</span>
                </button>
              </div>
            </div>

            {templatesToast && (
              <div
                className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                  templatesToast.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {templatesToast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <span>{templatesToast.text}</span>
              </div>
            )}

            {/* Status Steps Pill Navigation */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Pilih Tahapan Status Cucian
              </label>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {[
                  { status: 'received' as OrderStatus, label: '1. Diterima', title: 'Pesanan Diterima' },
                  { status: 'washing' as OrderStatus, label: '2. Dicuci', title: 'Mulai Dicuci' },
                  { status: 'drying' as OrderStatus, label: '3. Dikeringkan', title: 'Pengeringan' },
                  { status: 'ironing' as OrderStatus, label: '4. Disetrika', title: 'Penyetrikaan' },
                  { status: 'ready' as OrderStatus, label: '5. Siap Diambil', title: 'Siap Diambil' },
                  { status: 'completed' as OrderStatus, label: '6. Selesai', title: 'Pesanan Selesai' },
                  { status: 'canceled' as OrderStatus, label: '7. Batal', title: 'Dibatalkan' },
                ].map((step) => {
                  const tmpl = notificationTemplates.find((t) => t.status === step.status);
                  const isSelected = activeTemplateStatus === step.status;
                  const isActive = tmpl ? tmpl.is_active : true;

                  return (
                    <button
                      key={step.status}
                      type="button"
                      onClick={() => setActiveTemplateStatus(step.status)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap border shrink-0 ${
                        isSelected
                          ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActive
                            ? isSelected
                              ? 'bg-emerald-400'
                              : 'bg-emerald-500'
                            : 'bg-slate-300'
                        }`}
                      />
                      <span>{step.label}</span>
                      {!isActive && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-medium">
                          Nonaktif
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Template Editor Box */}
            {(() => {
              const currentTmpl =
                notificationTemplates.find((t) => t.status === activeTemplateStatus) ||
                defaultNotificationTemplates.find((t) => t.status === activeTemplateStatus) || {
                  status: activeTemplateStatus,
                  title: 'Template Notifikasi',
                  template: '',
                  is_active: true,
                };

              const variableChips = [
                { tag: '{customer_name}', label: 'Nama Pelanggan', desc: 'Budi Santoso' },
                { tag: '{invoice_no}', label: 'No. Nota', desc: 'WSH-261103-001' },
                { tag: '{service_name}', label: 'Nama Layanan', desc: 'Cuci Komplit Wangi' },
                { tag: '{items}', label: 'Daftar Cucian', desc: 'Detail item/paket' },
                { tag: '{total_amount}', label: 'Total Bayar', desc: 'Rp 24.500' },
                { tag: '{payment_status}', label: 'Status Lunas', desc: 'Lunas / Belum' },
                { tag: '{rack_location}', label: 'No. Rak Simpan', desc: 'Lemari A-04' },
                { tag: '{tracking_url}', label: 'Tautan Cek Nota', desc: 'washlylaundry.my.id/track' },
                { tag: '{store_name}', label: 'Nama Laundry', desc: storeProfile.storeName || 'Washly' },
                { tag: '{store_phone}', label: 'No. HP Laundry', desc: storeProfile.phone || '-' },
                { tag: '{store_address}', label: 'Alamat Outlet', desc: storeProfile.address || '-' },
                { tag: '{notes}', label: 'Catatan Nota', desc: 'Catatan pakaian' },
              ];

              return (
                <div className="space-y-4 pt-1">
                  {/* Status Setting Header Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-sm">
                          {currentTmpl.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            currentTmpl.is_active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {currentTmpl.is_active ? 'Notifikasi Aktif' : 'Notifikasi Dinonaktifkan'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {activeTemplateStatus === 'received' && 'Pesan otomatis dikirim saat kasir baru selesai membuat nota baru.'}
                        {activeTemplateStatus === 'washing' && 'Pesan dikirim saat cucian mulai dimasukkan ke mesin pencuci.'}
                        {activeTemplateStatus === 'drying' && 'Pesan dikirim saat cucian dipindahkan ke mesin pengering.'}
                        {activeTemplateStatus === 'ironing' && 'Pesan dikirim saat cucian masuk ke meja setrika uap.'}
                        {activeTemplateStatus === 'ready' && 'Pesan dikirim saat cucian selesai dipacking dan siap diambil pelanggan.'}
                        {activeTemplateStatus === 'completed' && 'Pesan dikirim tanda terima kasih saat pelanggan sudah mengambil cucian.'}
                        {activeTemplateStatus === 'canceled' && 'Pesan dikirim jika nota dibatalkan oleh kasir/owner.'}
                        {' '}<em>(Hanya dikirim jika tahapan ini termasuk dalam paket layanan yang dipilih).</em>
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={currentTmpl.is_active}
                          onChange={() => handleToggleTemplateActive(activeTemplateStatus)}
                          className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                        />
                        <span className="text-xs font-bold text-slate-700">
                          Kirim Notifikasi Tahapan Ini
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Variables Helper Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Tag size={13} className="text-emerald-600" />
                        <span>Variabel Dinamis (Klik untuk Sisipkan ke Pesan):</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleResetTemplate(activeTemplateStatus)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1 transition-colors"
                        title="Kembalikan template ini ke standar bawaan sistem"
                      >
                        <RotateCcw size={12} />
                        <span>Reset ke Default</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
                      {variableChips.map((chip) => (
                        <button
                          key={chip.tag}
                          type="button"
                          onClick={() => handleInsertVariable(activeTemplateStatus, chip.tag)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-[11px] font-mono hover:border-emerald-500 hover:text-emerald-700 hover:bg-emerald-50/50 transition-all active:scale-95 flex items-center gap-1 shadow-2xs"
                          title={`Contoh: ${chip.desc}`}
                        >
                          <span className="font-semibold">{chip.tag}</span>
                          <span className="text-[10px] text-slate-400 font-sans">({chip.label})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Two-Column Editor & Live Phone Preview */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
                    {/* Left: Textarea Editor */}
                    <div className="lg:col-span-7 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-slate-700">
                          Isi Template Pesan WhatsApp
                        </label>
                        <span className="text-[11px] text-slate-400">
                          {currentTmpl.template.length} karakter
                        </span>
                      </div>

                      <textarea
                        rows={14}
                        value={currentTmpl.template}
                        onChange={(e) => handleTemplateContentChange(activeTemplateStatus, e.target.value)}
                        placeholder="Ketik isi pesan WhatsApp di sini..."
                        className="w-full p-3.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 leading-relaxed focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all resize-y"
                      />

                      <p className="text-[11px] text-slate-500 leading-normal">
                        💡 <strong>Tips Format WhatsApp:</strong> Gunakan tanda bintang <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700 font-mono">*tebal*</code> untuk huruf tebal, tanda garis bawah <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700 font-mono">_miring_</code> untuk miring, dan emotikon emoji agar pesan lebih ramah.
                      </p>
                    </div>

                    {/* Right: Live WhatsApp Phone Simulator Preview */}
                    <div className="lg:col-span-5 space-y-2">
                      <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Eye size={14} className="text-emerald-600" />
                        <span>Simulasi Tampilan di HP Pelanggan</span>
                      </label>

                      <div className="rounded-2xl border border-slate-200 overflow-hidden shadow-xs bg-[#efeae2]">
                        {/* WhatsApp Top Header Bar */}
                        <div className="bg-[#075e54] text-white px-3.5 py-2.5 flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-emerald-700 flex items-center justify-center font-bold text-xs text-white border border-white/20">
                              {(storeProfile.storeName || 'Washly').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-xs font-bold leading-tight">
                                {storeProfile.storeName || 'Washly Laundry'}
                              </div>
                              <div className="text-[10px] text-emerald-100 font-light">
                                Akun Bisnis Resmi
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] bg-emerald-800/80 px-2 py-0.5 rounded text-emerald-100 font-mono">
                            Preview
                          </span>
                        </div>

                        {/* WhatsApp Chat Body */}
                        <div className="p-3.5 min-h-[300px] max-h-[380px] overflow-y-auto space-y-3">
                          <div className="flex justify-center">
                            <span className="px-2.5 py-1 rounded-md bg-white/80 text-[10px] text-slate-500 font-medium shadow-2xs">
                              HARI INI
                            </span>
                          </div>

                          {!currentTmpl.is_active && (
                            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-snug">
                              ⚠️ <strong>Notifikasi status ini nonaktif.</strong> Pesan ini tidak akan dikirim otomatis ke WhatsApp pelanggan.
                            </div>
                          )}

                          {/* Chat Bubble */}
                          <div className="flex justify-start">
                            <div className="bg-white rounded-2xl rounded-tl-xs p-3.5 shadow-xs max-w-[92%] border border-slate-200/60">
                              <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap break-words font-sans">
                                {renderTemplatePreview(currentTmpl.template, activeTemplateStatus)}
                              </div>
                              <div className="flex items-center justify-end gap-1 mt-1.5 text-[10px] text-slate-400">
                                <span>10:45</span>
                                <CheckCheck size={13} className="text-sky-500" />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* WhatsApp Bottom Bar Dummy */}
                        <div className="bg-[#f0f2f5] px-3 py-2 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400">
                          <span>Ketik pesan...</span>
                          <Send size={14} className="text-slate-400" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Save Button at the Bottom */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <p className="text-xs text-slate-500">
                      Perubahan template disimpan ke server outlet dan dapat disesuaikan kembali kapan saja.
                    </p>
                    <button
                      type="button"
                      onClick={handleSaveNotificationTemplates}
                      disabled={templatesSaving}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50"
                    >
                      {templatesSaving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                      <span>{templatesSaving ? 'Menyimpan...' : 'Simpan Semua Template Notifikasi'}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 3. Live Test Message Card */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <Send className="text-cyan-600" size={18} />
              <span>Uji Coba Pengiriman Pesan WhatsApp</span>
            </h3>
            <p className="text-xs text-slate-500">
              Kirim pesan uji coba ke nomor Anda sendiri untuk memverifikasi bahwa bot WhatsApp dapat mengirim pesan dengan lancar.
            </p>

            {testToast && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  testToast.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {testToast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <span>{testToast.text}</span>
              </div>
            )}

            <form onSubmit={handleSendTestMessage} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor WhatsApp Tujuan
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: 08123456789 atau 628123456789"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Isi Pesan (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Kosongkan untuk menggunakan pesan uji coba default"
                    value={testMessage}
                    onChange={(e) => setTestMessage(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={testSending || !testPhone}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50"
                >
                  {testSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  <span>{testSending ? 'Mengirim...' : 'Kirim Pesan Uji Coba'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR CODE MODAL FOR PAIRING WHATSAPP */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-slate-900 font-extrabold text-base">
                <QrCode className="text-emerald-600" size={20} />
                <span>Pindai QR WhatsApp Outlet</span>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200/80 min-h-[260px]">
              {qrLoading ? (
                <div className="flex flex-col items-center gap-3 text-slate-500 text-xs font-medium">
                  <Loader2 className="animate-spin text-emerald-600" size={32} />
                  <span>Mengambil QR Code dari WAHA Gateway...</span>
                </div>
              ) : qrData ? (
                <div className="flex flex-col items-center gap-3">
                  <img
                    src={qrData}
                    alt="WhatsApp QR Code"
                    className="w-56 h-56 object-contain rounded-xl bg-white p-2 shadow-xs border border-slate-200"
                  />
                  <span className="text-[11px] text-slate-400 font-medium">
                    QR diperbarui secara otomatis setiap beberapa detik
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 text-rose-500 text-xs font-semibold text-center p-4">
                  <AlertCircle size={28} />
                  <span>Tidak dapat memuat QR Code. Pastikan container WAHA aktif.</span>
                  <button
                    type="button"
                    onClick={openQrModal}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                  >
                    Coba Lagi
                  </button>
                </div>
              )}
            </div>

            <div className="text-xs text-slate-600 space-y-1.5 bg-emerald-50/60 p-4 rounded-2xl border border-emerald-100">
              <p className="font-bold text-emerald-900 mb-1">Langkah Menghubungkan:</p>
              <p>1. Buka <strong>WhatsApp</strong> di HP toko/kasir.</p>
              <p>2. Buka menu titik tiga (Android) atau <strong>Pengaturan</strong> (iOS) &gt; <strong>Perangkat Tertaut</strong>.</p>
              <p>3. Pilih <strong>Tautkan Perangkat</strong> lalu arahkan kamera ke QR Code di atas.</p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={async () => {
                  if (confirm('Hapus sesi dan generate QR code baru?')) {
                    setQrLoading(true);
                    try {
                      await api.deleteWhatsAppSession();
                      await openQrModal();
                    } catch (e: any) {
                      alert('Gagal reset sesi: ' + (e?.message || 'Terjadi kesalahan'));
                      setQrLoading(false);
                    }
                  }
                }}
                disabled={qrLoading}
                className="text-xs text-rose-600 hover:text-rose-700 font-semibold flex items-center gap-1 transition-colors disabled:opacity-50"
                title="Hapus sesi lama dan muat QR code baru"
              >
                <Trash2 size={13} />
                <span>Reset Sesi / QR Baru</span>
              </button>

              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. BACKUP & RESTORE TAB */}
      {activeSubTab === 'backup' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-slate-900 text-base">
              Cadangkan & Pulihkan Database Laundry
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Data transaksi, tarif, dan persediaan tersimpan aman. Anda dapat mengunduh file cadangan JSON secara berkala agar data tidak hilang saat membersihkan cache atau ganti perangkat.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {/* Backup Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between">
                <div>
                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Download size={16} className="text-cyan-600" />
                    <span>Ekspor Cadangan (Download JSON)</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Unduh seluruh data nota, mutasi stok sabun/minuman, dan pengaturan harga ke dalam 1 file aman.
                  </p>
                </div>
                <button
                  onClick={onExportBackup}
                  className="mt-4 w-full bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs shadow-xs transition-all flex items-center justify-center gap-2"
                >
                  <Download size={15} />
                  <span>Download Backup JSON</span>
                </button>
              </div>

              {/* Restore Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between">
                <div>
                  <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Upload size={16} className="text-emerald-600" />
                    <span>Pulihkan Data (Import JSON)</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload file backup yang sebelumnya diekspor untuk mengembalikan data bisnis.
                  </p>
                </div>
                <label className="mt-4 w-full bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold py-2.5 px-4 rounded-xl text-xs shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer">
                  <Upload size={15} />
                  <span>Pilih File Backup JSON</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Reset Demo Data */}
            <div className="pt-6 border-t border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-bold text-xs text-slate-800">
                  Reset ke Data Awal / Starter Pack
                </div>
                <div className="text-[11px] text-slate-400">
                  Mengembalikan contoh transaksi dan stok default Washly Laundry
                </div>
              </div>
              <button
                onClick={() => {
                  if (confirm('Yakin ingin mereset data ke contoh awal? Semua data saat ini akan diganti dengan starter pack.')) {
                    onResetDemoData();
                  }
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors flex items-center gap-1.5"
              >
                <RefreshCw size={13} />
                <span>Reset Demo Data</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. ACCOUNT & SECURITY TAB */}
      {activeSubTab === 'account' && (
        <div className="space-y-6">
          {/* Change Password Card */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-3 mb-4 pb-4 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Ganti Password Akun Saya
                </h3>
                <p className="text-xs text-slate-500">
                  Perbarui kata sandi untuk akun <strong className="text-slate-800">@{currentUser?.username || 'admin'}</strong> ({currentUser?.name})
                </p>
              </div>
            </div>

            {passwordToast && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{passwordToast}</span>
              </div>
            )}

            {passwordError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password Lama
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    placeholder="Masukkan password lama"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Password Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    placeholder="Minimal 6 karakter"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    placeholder="Ulangi password baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={passwordLoading}
                className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-5 rounded-xl text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-70"
              >
                {passwordLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Perbarui Password
                  </>
                )}
              </button>
            </form>
          </div>

          {/* User Management Section (Owner Only) */}
          {currentUser?.role === 'owner' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Kelola Akun Kasir & Staf Laundry
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tambah akun baru untuk karyawan kasir dengan hak akses khusus kasir
                  </p>
                </div>
              </div>

              {userActionMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                    userActionMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {userActionMsg.type === 'success' ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{userActionMsg.text}</span>
                </div>
              )}

              {/* Add Cashier Form */}
              <form onSubmit={handleCreateCashier} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-cyan-600" />
                  Tambah Akun Kasir Baru
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nama Kasir
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Rina Kasir"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      className="w-full px-3 py-2 bg-white rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Username Login
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: rina"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="w-full px-3 py-2 bg-white rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Password Awal
                    </label>
                    <input
                      type="password"
                      placeholder="Minimal 6 karakter"
                      value={newCashierPass}
                      onChange={(e) => setNewCashierPass(e.target.value)}
                      className="w-full px-3 py-2 bg-white rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={createUserLoading}
                    className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded-lg text-xs shadow-xs transition-all flex items-center gap-1.5 disabled:opacity-70"
                  >
                    {createUserLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Simpan Akun Kasir</span>
                  </button>
                </div>
              </form>

              {/* Users List Table */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Daftar Akun Pengguna Aktif
                </h4>

                {usersLoading ? (
                  <div className="p-4 text-center text-xs text-slate-400">Memuat data pengguna...</div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {users.map((u) => (
                      <div
                        key={u.id}
                        className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                              u.role === 'owner'
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-cyan-100 text-cyan-700'
                            }`}
                          >
                            {u.role === 'owner' ? <Crown className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-800">{u.name}</p>
                            <p className="text-[11px] text-slate-400">@{u.username}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              u.role === 'owner'
                                ? 'bg-purple-100 text-purple-700 border border-purple-200'
                                : 'bg-cyan-100 text-cyan-700 border border-cyan-200'
                            }`}
                          >
                            {u.role === 'owner' ? '👑 Owner' : '👤 Kasir'}
                          </span>

                          {u.id !== currentUser?.id && u.role !== 'owner' && (
                            <button
                              onClick={() => handleDeleteCashier(u)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Hapus Akun"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
