import React, { useState, useEffect } from 'react';
import {
  Menu,
  X,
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
  setActiveTab,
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

          {/* Right: Date/Time info & User Profile (Pintasan Kas Keluar, Cek Resi, dan status badge dialihkan ke Sidebar & Dashboard) */}
          <div className="flex items-center gap-3">
            {/* Clock info */}
            <div className="hidden sm:block text-right text-xs">
              <span className="text-slate-500 font-medium">{currentTime}</span>
            </div>

            {/* User Session & Logout */}
            {currentUser && (
              <div className="flex items-center gap-2 sm:pl-3 sm:border-l sm:border-slate-200">
                <div className="flex flex-col items-end leading-tight">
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
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500 ml-1"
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
