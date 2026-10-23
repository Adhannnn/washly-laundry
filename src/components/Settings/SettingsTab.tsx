import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Store,
  DollarSign,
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
} from 'lucide-react';
import { PricingConfig, StoreProfile, UserSession, WhatsAppStatus } from '../../types';
import { api } from '../../services/api';

interface SettingsTabProps {
  pricingConfig: PricingConfig;
  storeProfile: StoreProfile;
  onSavePricing: (config: PricingConfig) => void;
  onSaveStoreProfile: (profile: StoreProfile) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonString: string) => boolean;
  onResetDemoData: () => void;
  currentUser?: UserSession | null;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  pricingConfig,
  storeProfile,
  onSavePricing,
  onSaveStoreProfile,
  onExportBackup,
  onImportBackup,
  onResetDemoData,
  currentUser,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'pricing' | 'profile' | 'whatsapp' | 'backup' | 'account'>('pricing');

  // Pricing Form State
  const [pricing, setPricing] = useState<PricingConfig>(pricingConfig);
  const [pricingSavedToast, setPricingSavedToast] = useState(false);

  // Profile Form State
  const [profile, setProfile] = useState<StoreProfile>(storeProfile);
  const [profileSavedToast, setProfileSavedToast] = useState(false);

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
      setTimeout(loadWhatsAppStatus, 1500);
    } catch (err: any) {
      alert('Gagal restart sesi: ' + (err.message || ''));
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
      setTimeout(() => setTestToast(null), 5000);
    } catch (err: any) {
      setTestToast({ type: 'error', text: err.message || 'Gagal mengirim pesan uji coba' });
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
    } catch {
      // Ignore if offline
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
        .catch(() => {})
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
          alert('Selamat! WhatsApp Toko berhasil ditautkan dan siap digunakan.');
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
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordToast(null), 4000);
    } catch (err: any) {
      setPasswordError(err.message || 'Gagal mengubah password.');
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
      setNewUsername('');
      setNewName('');
      setNewCashierPass('');
      loadUsers();
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message || 'Gagal membuat akun kasir.' });
    } finally {
      setCreateUserLoading(false);
    }
  };

  const handleDeleteCashier = async (user: UserSession) => {
    if (!confirm(`Hapus akun kasir "${user.name}" (@${user.username})?`)) return;

    try {
      await api.deleteUser(user.id);
      setUserActionMsg({ type: 'success', text: `Akun "${user.name}" berhasil dihapus.` });
      loadUsers();
    } catch (err: any) {
      setUserActionMsg({ type: 'error', text: err.message || 'Gagal menghapus akun.' });
    }
  };

  const handleSavePricingForm = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePricing(pricing);
    setPricingSavedToast(true);
    setTimeout(() => setPricingSavedToast(false), 3000);
  };

  const handleSaveProfileForm = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveStoreProfile(profile);
    setProfileSavedToast(true);
    setTimeout(() => setProfileSavedToast(false), 3000);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Sliders className="text-cyan-600" />
            <span>Pengaturan Tarif & Toko</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Konfigurasi tarif cuci fleksibel, profil outlet, dan pencadangan data
          </p>
        </div>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1">
        {[
          { id: 'pricing', label: '💵 Tarif Layanan (Configurable)', icon: DollarSign },
          { id: 'profile', label: '🏪 Profil Outlet Washly', icon: Store },
          { id: 'whatsapp', label: '💬 Otomasi WhatsApp (WAHA)', icon: MessageSquare },
          { id: 'backup', label: '💾 Cadangan & Restore Data', icon: Download },
          { id: 'account', label: '🔐 Akun & Keamanan', icon: ShieldCheck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as typeof activeSubTab)}
              className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
                isActive
                  ? 'border-cyan-600 text-cyan-800'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. CONFIGURABLE PRICING TAB */}
      {activeSubTab === 'pricing' && (
        <form onSubmit={handleSavePricingForm} className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Tarif Layanan Per Mesin (Flat Maks. 10 Kg)
                </h3>
                <p className="text-xs text-slate-500">
                  Hitungan per mesin: cucian berapapun (&le; 10 kg) tetap dikenakan tarif flat per mesin
                </p>
              </div>
              {pricingSavedToast && (
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1 animate-in fade-in">
                  <Check size={14} /> Tersimpan!
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuci (Cuci Basah)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.wash_wet_flat ?? 10000}
                    onChange={(e) =>
                      setPricing({ ...pricing, wash_wet_flat: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">flat per mesin (&le; 10 kg)</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kering (Hanya Mengeringkan)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.dry_only_flat ?? 10000}
                    onChange={(e) =>
                      setPricing({ ...pricing, dry_only_flat: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">flat per mesin (&le; 10 kg)</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuci + Kering
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.wash_dry_flat ?? 20000}
                    onChange={(e) =>
                      setPricing({ ...pricing, wash_dry_flat: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">flat per mesin (&le; 10 kg)</span>
                </div>
              </div>
            </div>

            {/* TARIF GOSOK / SETRIKA (MURNI PER KG) */}
            <div className="pt-4 border-t border-slate-200">
              <div className="mb-3">
                <h4 className="font-extrabold text-slate-900 text-sm">
                  Tarif Gosok / Setrika (Murni Per Kg)
                </h4>
                <p className="text-xs text-slate-500">
                  Hitungan murni berdasarkan timbangan fisik cucian pakaian
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gosok Reguler (2 Hari)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.iron_regular_per_kg ?? 5000}
                      onChange={(e) =>
                        setPricing({ ...pricing, iron_regular_per_kg: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">per kilogram (selesai 2 hari)</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gosok Express (1 Hari)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.iron_express_per_kg ?? 6000}
                      onChange={(e) =>
                        setPricing({ ...pricing, iron_express_per_kg: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">per kilogram (prioritas kilat 1 hari)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* TARIF DROP OFF */}
            <div className="pt-4 border-t border-slate-200">
              <div className="mb-3">
                <h4 className="font-extrabold text-slate-900 text-sm">
                  Tarif Layanan Drop Off
                </h4>
                <p className="text-xs text-slate-500">
                  Biaya jasa penanganan cucian oleh petugas kasir / staf laundry
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Drop Off Cuci
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.drop_off_wash_fee ?? 3000}
                      onChange={(e) =>
                        setPricing({ ...pricing, drop_off_wash_fee: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">per mesin / paket</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Drop Off Kering
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.drop_off_dry_fee ?? 3000}
                      onChange={(e) =>
                        setPricing({ ...pricing, drop_off_dry_fee: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">per mesin / paket</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Drop Off Cuci Kering
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.drop_off_wash_dry_fee ?? 5000}
                      onChange={(e) =>
                        setPricing({ ...pricing, drop_off_wash_dry_fee: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">per mesin / paket komplit</span>
                  </div>
                </div>
              </div>
            </div>

            {/* OPSI & ADD-ONS */}
            <div className="pt-4 border-t border-slate-200">
              <h4 className="font-bold text-slate-900 text-sm mb-3">
                Tarif Opsi Tambahan & Add-ons
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Biaya Sabun Toko (Per Kg)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.shop_soap_fee_per_kg}
                      onChange={(e) =>
                        setPricing({ ...pricing, shop_soap_fee_per_kg: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Jika pelanggan pakai sabun toko (0 jika gratis)
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Biaya Antar-Jemput (Drop-off Flat)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.pickup_delivery_fee}
                      onChange={(e) =>
                        setPricing({ ...pricing, pickup_delivery_fee: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Tarif kurir jemput/antar per nota
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Surcharge Kilat / Express (Per Kg)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.express_surcharge_per_kg}
                      onChange={(e) =>
                        setPricing({ ...pricing, express_surcharge_per_kg: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Tambahan prioritas selesai 6-8 jam
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Minimal Berat Timbangan (Kg)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      value={pricing.min_weight_kg}
                      onChange={(e) =>
                        setPricing({ ...pricing, min_weight_kg: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      Contoh: cucian di bawah 2 kg tetap dihitung 2 kg
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* SATUAN / BEDCOVER */}
            <div className="pt-4 border-t border-slate-200">
              <h4 className="font-bold text-slate-900 text-sm mb-3">
                Tarif Satuan (Bedcover / Selimut)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bedcover Single / Anak
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.bedcover_small}
                      onChange={(e) =>
                        setPricing({ ...pricing, bedcover_small: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Bedcover King / Queen Besar
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.bedcover_large}
                      onChange={(e) =>
                        setPricing({ ...pricing, bedcover_large: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Selimut Tebal
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                    <input
                      type="number"
                      value={pricing.blanket}
                      onChange={(e) =>
                        setPricing({ ...pricing, blanket: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-6 rounded-xl text-xs sm:text-sm shadow-md active:scale-95 transition-all"
              >
                Simpan Konfigurasi Tarif
              </button>
            </div>
          </div>
        </form>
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
                className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-6 rounded-xl text-xs sm:text-sm shadow-md active:scale-95 transition-all"
              >
                Simpan Profil Toko
              </button>
            </div>
          </div>
        </form>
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

              {waStatus?.connected && (
                <button
                  type="button"
                  onClick={handleRestartWASession}
                  className="text-xs text-slate-500 hover:text-rose-600 font-semibold transition-colors underline text-left sm:text-right"
                >
                  Restart Sesi WhatsApp
                </button>
              )}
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

          {/* 2. Live Test Message Card */}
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

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all"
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
