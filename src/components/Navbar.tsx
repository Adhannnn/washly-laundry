import React, { useState, useEffect } from 'react';
import {
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Crown,
  User as UserIcon,
  Search,
  Wallet,
} from 'lucide-react';
import { StoreProfile, DashboardSummary, UserSession } from '../types';

interface NavbarProps {
  storeProfile: StoreProfile;
  summary: DashboardSummary;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenQuickPOS?: () => void;
  onOpenTracking?: () => void;
  onOpenExpenseModal?: () => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  currentUser?: UserSession | null;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  storeProfile,
  summary,
  setActiveTab,
  onOpenTracking,
  onOpenExpenseModal,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  isSidebarCollapsed,
  onToggleSidebar,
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
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="px-4 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Left: Logo & Mobile menu toggle */}
          <div className="flex items-center gap-3">
            {/* Mobile menu toggle */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 -ml-1 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:hidden focus:outline-none focus:ring-2 focus:ring-teal-600 transition-colors"
              aria-label={isMobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
            >
              {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            {/* Desktop sidebar toggle button */}
            {onToggleSidebar && (
              <button
                onClick={onToggleSidebar}
                className="hidden md:flex p-2 -ml-1 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 transition-colors cursor-pointer"
                aria-label={isSidebarCollapsed ? 'Buka sidebar' : 'Sembunyikan sidebar'}
                title={isSidebarCollapsed ? 'Buka sidebar' : 'Sembunyikan sidebar'}
              >
                <Menu size={20} />
              </button>
            )}

            <button
              onClick={() =>
                setActiveTab(currentUser?.role === 'cashier' ? 'laundry_pos' : 'dashboard')
              }
              className="flex items-center gap-2.5 text-left focus:outline-none focus:ring-2 focus:ring-teal-600 rounded-lg p-1 -m-1"
            >
              <img
                src="/logo/logowashly.jpg"
                alt="Washly Laundry"
                className="h-8 w-auto object-contain rounded-md"
              />
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-slate-900 leading-tight">
                    {storeProfile.storeName || 'Washly Laundry'}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 leading-none">
                    POS
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-xs leading-none">
                  {storeProfile.tagline || 'Sistem Kasir & Operasional Laundry'}
                </p>
              </div>
            </button>
          </div>

          {/* Right: Operational Status, Action Buttons & User Menu */}
          <div className="flex items-center gap-2">
            {/* Clock info */}
            <div className="hidden xl:block text-right mr-2 text-xs">
              <span className="text-slate-500 font-medium">{currentTime}</span>
            </div>

            {/* Quick alert: Ready laundry count */}
            {summary.readyOrdersCount > 0 && (
              <button
                onClick={() => setActiveTab('orders')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-semibold hover:bg-emerald-100 transition-colors"
                title={`${summary.readyOrdersCount} cucian siap diambil`}
              >
                <CheckCircle2 size={13} className="text-emerald-600" />
                <span>{summary.readyOrdersCount} Siap Diambil</span>
              </button>
            )}

            {/* Quick alert: Low stock */}
            {summary.lowStockItemsCount > 0 && (
              <button
                onClick={() => setActiveTab('inventory')}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-semibold hover:bg-amber-100 transition-colors"
                title={`${summary.lowStockItemsCount} barang stok menipis`}
              >
                <AlertTriangle size={13} className="text-amber-600" />
                <span>{summary.lowStockItemsCount} Stok Tipis</span>
              </button>
            )}

            {/* Track Order shortcut */}
            {onOpenTracking && (
              <button
                onClick={onOpenTracking}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium transition-colors"
              >
                <Search size={13} className="text-slate-500" />
                <span>Cek Resi</span>
              </button>
            )}


            {/* Quick button: Catat Pengeluaran (Kas Keluar) */}
            <button
              onClick={() => {
                if (onOpenExpenseModal) {
                  onOpenExpenseModal();
                } else {
                  setActiveTab('expenses');
                }
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-xs font-semibold transition-colors cursor-pointer"
              title="Catat pengeluaran kas harian"
            >
              <Wallet size={13} className="text-rose-600" />
              <span className="hidden sm:inline">Kas Keluar</span>
            </button>

            {/* User Session & Logout */}
            {currentUser && (
              <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-slate-200 ml-1">
                <div className="hidden md:flex flex-col items-end leading-tight">
                  <span className="text-xs font-bold text-slate-800">{currentUser.name}</span>
                  <span className="text-[10px] text-slate-400 capitalize flex items-center gap-1 mt-0.5">
                    {currentUser.role === 'owner' ? (
                      <>
                        <Crown className="w-2.5 h-2.5 text-amber-500" /> Owner
                      </>
                    ) : (
                      <>
                        <UserIcon className="w-2.5 h-2.5 text-teal-600" /> Kasir
                      </>
                    )}
                  </span>
                </div>

                {onLogout && (
                  <button
                    onClick={() => {
                      if (window.confirm('Keluar dari sesi kasir sekarang?')) {
                        onLogout();
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
                    title="Keluar dari akun"
                    aria-label="Logout"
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