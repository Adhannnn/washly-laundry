import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ShoppingBag,
  Bell,
  Menu,
  X,
  CheckCircle2,
  Clock,
  Store,
  LogOut,
  Crown,
  User as UserIcon,
} from 'lucide-react';
import { StoreProfile, DashboardSummary, UserSession } from '../types';

interface NavbarProps {
  storeProfile: StoreProfile;
  summary: DashboardSummary;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenQuickPOS: () => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  currentUser?: UserSession | null;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  storeProfile,
  summary,
  setActiveTab,
  onOpenQuickPOS,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  currentUser,
  onLogout,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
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
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-xs">
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left: Brand logo & mobile hamburger */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 md:hidden focus:outline-hidden"
              aria-label="Toggle menu"
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>

            <div
              onClick={() => setActiveTab(currentUser?.role === 'cashier' ? 'laundry_pos' : 'dashboard')}
              className="flex items-center gap-3 cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20 group-hover:scale-105 transition-transform">
                <Sparkles size={22} className="animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-lg text-slate-900 tracking-tight">
                    {storeProfile.storeName}
                  </span>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200">
                    Smart POS
                  </span>
                </div>
                <p className="text-xs text-slate-500 hidden sm:block truncate max-w-xs">
                  {storeProfile.tagline || 'Dashboard Laundry Terintegrasi'}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Realtime status, Alerts, and Quick Cashier Action */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Clock display */}
            <div className="hidden lg:flex items-center gap-1.5 text-xs font-medium text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
              <Clock size={14} className="text-cyan-600" />
              <span>{currentTime}</span>
            </div>

            {/* Ready laundry notification pill */}
            {summary.readyOrdersCount > 0 && (
              <button
                onClick={() => setActiveTab('orders')}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium hover:bg-emerald-100 transition-colors"
                title={`${summary.readyOrdersCount} cucian siap diambil`}
              >
                <CheckCircle2 size={14} className="text-emerald-600" />
                <span>
                  <strong className="font-semibold">{summary.readyOrdersCount}</strong> Siap Diambil
                </span>
              </button>
            )}

            {/* Low stock alert badge */}
            {summary.lowStockItemsCount > 0 && (
              <button
                onClick={() => setActiveTab('inventory')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium hover:bg-amber-100 transition-colors animate-pulse"
                title={`${summary.lowStockItemsCount} barang butuh restock`}
              >
                <Bell size={14} className="text-amber-600" />
                <span>
                  <strong className="font-semibold">{summary.lowStockItemsCount}</strong> Stok Menipis
                </span>
              </button>
            )}

            {/* Quick POS button */}
            <button
              onClick={onOpenQuickPOS}
              className="flex items-center gap-2 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white font-medium px-3.5 py-2 rounded-xl text-sm shadow-md shadow-cyan-600/20 active:scale-98 transition-all"
            >
              <ShoppingBag size={17} />
              <span className="hidden xs:inline font-semibold">+ Transaksi Baru</span>
              <span className="xs:hidden font-semibold">+ POS</span>
            </button>

            {/* User Profile & Logout */}
            {currentUser && (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
                <div className="hidden sm:flex flex-col items-end text-right">
                  <span className="text-xs font-bold text-slate-800 leading-tight">
                    {currentUser.name}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full inline-flex items-center gap-1 mt-0.5 ${
                      currentUser.role === 'owner'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-cyan-100 text-cyan-700'
                    }`}
                  >
                    {currentUser.role === 'owner' ? (
                      <>
                        <Crown className="w-3 h-3" /> Owner
                      </>
                    ) : (
                      <>
                        <UserIcon className="w-3 h-3" /> Kasir
                      </>
                    )}
                  </span>
                </div>

                {onLogout && (
                  <button
                    onClick={() => {
                      if (window.confirm('Apakah Anda yakin ingin keluar dari akun?')) {
                        onLogout();
                      }
                    }}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors"
                    title="Keluar / Logout"
                  >
                    <LogOut size={16} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
