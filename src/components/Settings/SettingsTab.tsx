import React, { useState } from 'react';
import {
  Sliders,
  Store,
  DollarSign,
  Cloud,
  Download,
  Upload,
  RefreshCw,
  Check,
  Globe,
  ShieldCheck,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { PricingConfig, StoreProfile } from '../../types';
import { formatRupiah } from '../../utils/formatters';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  SUPABASE_SQL_SCHEMA,
} from '../../services/supabase';
import { getBackendApiUrl, setBackendApiUrl, api } from '../../services/api';
import { Server, Activity } from 'lucide-react';

interface SettingsTabProps {
  pricingConfig: PricingConfig;
  storeProfile: StoreProfile;
  onSavePricing: (config: PricingConfig) => void;
  onSaveStoreProfile: (profile: StoreProfile) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonString: string) => boolean;
  onResetDemoData: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  pricingConfig,
  storeProfile,
  onSavePricing,
  onSaveStoreProfile,
  onExportBackup,
  onImportBackup,
  onResetDemoData,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'pricing' | 'profile' | 'deployment' | 'backup'>('pricing');

  // Backend API URL State
  const [backendUrl, setBackendUrl] = useState<string>(getBackendApiUrl());
  const [backendStatus, setBackendStatus] = useState<'idle' | 'testing' | 'connected' | 'disconnected'>('idle');
  const [backendSavedToast, setBackendSavedToast] = useState(false);

  // Pricing Form State
  const [pricing, setPricing] = useState<PricingConfig>(pricingConfig);
  const [pricingSavedToast, setPricingSavedToast] = useState(false);

  // Profile Form State
  const [profile, setProfile] = useState<StoreProfile>(storeProfile);
  const [profileSavedToast, setProfileSavedToast] = useState(false);

  // Supabase Cloud Sync Form State
  const [supabaseUrl, setSupabaseUrl] = useState(getSupabaseConfig().url);
  const [supabaseKey, setSupabaseKey] = useState(getSupabaseConfig().anonKey);
  const [cloudSavedToast, setCloudSavedToast] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const handleSaveBackendUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setBackendApiUrl(backendUrl);
    setBackendSavedToast(true);
    setTimeout(() => setBackendSavedToast(false), 3000);
  };

  const handleTestBackend = async () => {
    setBackendStatus('testing');
    setBackendApiUrl(backendUrl);
    const ok = await api.checkHealth();
    setBackendStatus(ok ? 'connected' : 'disconnected');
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

  const handleSaveCloudConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveSupabaseConfig({ url: supabaseUrl, anonKey: supabaseKey });
    setCloudSavedToast(true);
    setTimeout(() => setCloudSavedToast(false), 3000);
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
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
            <span>Pengaturan Tarif, Toko & Deployment</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Konfigurasi tarif cuci fleksibel, profil outlet, integrasi cloud gratis, dan pencadangan data
          </p>
        </div>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1">
        {[
          { id: 'pricing', label: '💵 Tarif Layanan (Configurable)', icon: DollarSign },
          { id: 'profile', label: '🏪 Profil Outlet Washly', icon: Store },
          { id: 'deployment', label: '🚀 Deployment 100% Free', icon: Globe },
          { id: 'backup', label: '💾 Cadangan & Restore Data', icon: Download },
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
                  Tarif Layanan Laundry Kiloan (Per Kg)
                </h3>
                <p className="text-xs text-slate-500">
                  Ubah tarif kapan saja, kasir akan otomatis menggunakan harga terbaru ini
                </p>
              </div>
              {pricingSavedToast && (
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1 animate-in fade-in">
                  <Check size={14} /> Tersimpan!
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuci Komplit (Cuci + Kering + Setrika)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.wash_iron_per_kg}
                    onChange={(e) =>
                      setPricing({ ...pricing, wash_iron_per_kg: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">per kilogram</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuci Kering (Lipat Rapi)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.wash_dry_per_kg}
                    onChange={(e) =>
                      setPricing({ ...pricing, wash_dry_per_kg: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">per kilogram</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cuci Basah (Peras Bersih)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.wash_wet_per_kg}
                    onChange={(e) =>
                      setPricing({ ...pricing, wash_wet_per_kg: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">per kilogram</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Gosok / Setrika Saja
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-xs text-slate-400 font-bold">Rp</span>
                  <input
                    type="number"
                    value={pricing.iron_only_per_kg}
                    onChange={(e) =>
                      setPricing({ ...pricing, iron_only_per_kg: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 font-bold text-sm text-slate-900 focus:ring-2 focus:ring-cyan-500/20"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">per kilogram</span>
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

      {/* 3. 100% FREE DEPLOYMENT TAB */}
      {activeSubTab === 'deployment' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-cyan-950 p-6 rounded-2xl text-white shadow-lg">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              <ShieldCheck size={18} />
              <span>Jaminan 100% Gratis Selamanya (Zero Cost)</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black mt-1">
              Panduan Deployment Gratis Washly Laundry
            </h3>
            <p className="text-emerald-100/80 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
              Aplikasi ini dirancang dengan arsitektur <em>jamstack & local-first</em> sehingga bisa langsung di-host di layanan serverless gratis terbaik dunia tanpa kartu kredit.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Opsi 1: Vercel Free */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <span className="w-6 h-6 rounded-lg bg-black text-white flex items-center justify-center text-xs">▲</span>
                <span>Opsi 1: Vercel (Paling Cepat & Mudah)</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Hosting gratis selamanya dengan bandwidth 100GB/bulan, SSL otomatis, dan domain gratis <code>washly.vercel.app</code>.
              </p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono text-xs text-slate-800 space-y-1">
                <div className="text-slate-400"># Jalankan perintah ini di terminal:</div>
                <div className="font-bold">npx vercel</div>
              </div>
              <div className="text-[11px] text-slate-500">
                Tinggal tekan Enter untuk setiap pertanyaan, dalam 30 detik dashboard sudah online dan bisa dibuka di HP kasir!
              </div>
            </div>

            {/* Opsi 2: Cloudflare Pages */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <span className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center text-xs">⚡</span>
                <span>Opsi 2: Cloudflare Pages</span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Unlimited bandwidth gratis tanpa batas dari jaringan edge Cloudflare tercepat di Indonesia.
              </p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 font-mono text-xs text-slate-800 space-y-1">
                <div className="text-slate-400"># Build & Deploy via Wrangler:</div>
                <div>npm run build</div>
                <div className="font-bold">npx wrangler pages deploy dist</div>
              </div>
            </div>
          </div>

          {/* Self-Hosted Laptop Backend (Express.js + PostgreSQL) */}
          <div className="bg-white p-6 rounded-2xl border border-cyan-200 shadow-2xs space-y-4 ring-1 ring-cyan-500/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold">
                  <Server size={20} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <span>Backend Express.js + PostgreSQL di Laptop Pribadi</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-cyan-100 text-cyan-800">
                      SELF-HOSTED
                    </span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Gunakan laptop yang selalu nyala sebagai server database PostgreSQL mandiri.
                  </p>
                </div>
              </div>

              {/* Status Badge */}
              <div className="flex items-center gap-2">
                {backendStatus === 'connected' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Terhubung ke Backend Laptop</span>
                  </span>
                )}
                {backendStatus === 'disconnected' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Backend Belum Terkoneksi (Fallback Local-First)</span>
                  </span>
                )}
                {backendStatus === 'testing' && (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1.5">
                    <Activity size={13} className="animate-spin" />
                    <span>Mengecek Koneksi...</span>
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveBackendUrl} className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    URL Backend API (Laptop Server atau Cloudflare Tunnel)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="http://localhost:5000 atau https://washly-api.trycloudflare.com"
                    value={backendUrl}
                    onChange={(e) => setBackendUrl(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-medium focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>

                <div className="sm:col-span-4 flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 bg-cyan-600 hover:bg-cyan-700 text-white font-bold py-2.5 px-3 rounded-xl text-xs transition-colors"
                  >
                    {backendSavedToast ? 'Tersimpan!' : 'Simpan URL'}
                  </button>
                  <button
                    type="button"
                    onClick={handleTestBackend}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold py-2.5 px-3 rounded-xl text-xs transition-colors flex items-center justify-center gap-1"
                  >
                    <Activity size={13} />
                    <span>Tes Ping</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Quick Setup Instructions */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-2">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <span>⚡ Cara Menjalankan Backend di Laptopmu & Cloudflare Tunnel (100% Free):</span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
                <li>
                  Masuk ke folder server dan jalankan backend: <code className="bg-slate-200 px-1 py-0.5 rounded font-mono text-[11px]">cd server && npm start</code> (berjalan di port 5000).
                </li>
                <li>
                  Buka tunnel gratis agar bisa diakses dari HP/laptop kasir di luar rumah:
                  <div className="mt-1 p-2 bg-slate-900 text-emerald-400 rounded-lg font-mono text-[11px]">
                    cloudflared tunnel --url http://localhost:5000
                  </div>
                </li>
                <li>
                  Salin URL publik yang muncul (contoh: <code className="text-cyan-700 font-bold">https://xyz-abc.trycloudflare.com</code>) lalu tempelkan ke input di atas. Selesai!
                </li>
              </ol>
            </div>
          </div>

          {/* Cloud Database (Supabase Free Tier) */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <Cloud size={20} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Sinkronisasi Multi-Kasir Cloud (Supabase 100% Free)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Opsional: Jika ingin data kasir di laptop dan di HP karyawan sinkron otomatis secara realtime.
                  </p>
                </div>
              </div>

              <button
                onClick={handleCopySql}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Copy size={13} />
                <span>{copiedSql ? 'Tersalin!' : 'Copy SQL Skema'}</span>
              </button>
            </div>

            <form onSubmit={handleSaveCloudConfig} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Supabase Project URL
                </label>
                <input
                  type="text"
                  placeholder="https://xyzcompany.supabase.co"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Supabase Anon Key
                </label>
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsIn..."
                  value={supabaseKey}
                  onChange={(e) => setSupabaseKey(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">
                  Buat project gratis di <a href="https://supabase.com" target="_blank" rel="noreferrer" className="text-emerald-600 font-bold underline">supabase.com</a> (Free 500MB DB).
                </span>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
                >
                  {cloudSavedToast ? 'Tersambung!' : 'Simpan Kredensial Cloud'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. BACKUP & RESTORE TAB */}
      {activeSubTab === 'backup' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-4">
            <h3 className="font-extrabold text-slate-900 text-base">
              Cadangkan & Pulihkan Database Laundry
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Data transaksi, tarif, dan persediaan tersimpan aman di browser lokal. Anda dapat mengunduh file cadangan JSON secara berkala agar data tidak hilang saat membersihkan cache atau ganti perangkat.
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
    </div>
  );
};
