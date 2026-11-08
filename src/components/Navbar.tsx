import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  LogOut,
  Crown,
  User as UserIcon,
  ChevronDown,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { StoreProfile, DashboardSummary, UserSession } from '../types';

const getInitials = (name?: string): string => {
  const trimmed = name?.trim();
  if (!trimmed) return 'U';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
};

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
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
        setShowLogoutConfirm(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
        setShowLogoutConfirm(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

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

            {/* User Session Avatar Dropdown */}
            {currentUser && (
              <div className="relative sm:pl-3 sm:border-l sm:border-slate-200" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => {
                    setIsDropdownOpen((prev) => !prev);
                    setShowLogoutConfirm(false);
                  }}
                  className="flex items-center gap-1.5 p-1 rounded-full hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
                  aria-expanded={isDropdownOpen}
                  aria-haspopup="true"
                  aria-label="Menu pengguna"
                  title={`${currentUser.name} (@${currentUser.username})`}
                >
                  {/* Round Circle Avatar */}
                  <div className="relative">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-teal-600 to-cyan-700 text-white font-bold text-xs flex items-center justify-center shadow-xs">
                      {getInitials(currentUser.name)}
                    </div>
                    {currentUser.role === 'owner' ? (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 bg-amber-400 text-amber-950 p-0.5 rounded-full ring-2 ring-white shadow-xs"
                        title="Owner"
                      >
                        <Crown className="w-2.5 h-2.5" />
                      </span>
                    ) : (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 bg-teal-500 text-white p-0.5 rounded-full ring-2 ring-white shadow-xs"
                        title="Kasir"
                      >
                        <UserIcon className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 hidden sm:block ${
                      isDropdownOpen ? 'rotate-180 text-teal-600' : ''
                    }`}
                  />
                </button>

                {/* Dropdown Menu Popover */}
                {isDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    {/* User Info Header */}
                    <div className="px-4 py-2 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-600 to-cyan-700 text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
                          {getInitials(currentUser.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {currentUser.name}
                          </p>
                          <p className="text-xs text-slate-400 truncate">
                            @{currentUser.username}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            currentUser.role === 'owner'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                              : 'bg-teal-50 text-teal-700 border border-teal-200/60'
                          }`}
                        >
                          {currentUser.role === 'owner' ? (
                            <>
                              <Crown className="w-3 h-3 text-amber-500" />
                              Pemilik (Owner)
                            </>
                          ) : (
                            <>
                              <UserIcon className="w-3 h-3 text-teal-600" />
                              Kasir Laundry
                            </>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Quick navigation to settings */}
                    {currentUser.role === 'owner' && (
                      <div className="px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('settings');
                            setIsDropdownOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-teal-700 hover:bg-slate-50 rounded-xl transition-colors text-left cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4 text-slate-400" />
                          <span>Pengaturan Akun & Keamanan</span>
                        </button>
                      </div>
                    )}

                    {/* Logout Area with Confirmation */}
                    <div className="px-2 pt-1 border-t border-slate-100">
                      {!showLogoutConfirm ? (
                        <button
                          type="button"
                          onClick={() => setShowLogoutConfirm(true)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors text-left group cursor-pointer"
                        >
                          <LogOut className="w-4 h-4 text-rose-500 group-hover:translate-x-0.5 transition-transform" />
                          <span>Keluar dari Akun</span>
                        </button>
                      ) : (
                        <div className="p-2.5 bg-rose-50/80 border border-rose-200/80 rounded-xl space-y-2 mt-1 animate-in fade-in duration-150">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            <p className="text-xs font-medium text-rose-900 leading-snug">
                              Yakin ingin keluar dari akun ini?
                            </p>
                          </div>
                          <div className="flex items-center gap-2 justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => setShowLogoutConfirm(false)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsDropdownOpen(false);
                                setShowLogoutConfirm(false);
                                onLogout?.();
                              }}
                              className="px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors shadow-xs cursor-pointer"
                            >
                              Ya, Keluar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
