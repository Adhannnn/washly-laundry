import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Shirt,
  ShoppingBag,
  ClipboardList,
  Boxes,
  Users,
  Sliders,
  ChevronLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Wallet,
  Store,
  MessageSquare,
  Download,
  ShieldCheck,
  ChevronDown,
  Printer,
  FileSpreadsheet,
  Coins,
} from 'lucide-react';
import { DashboardSummary, UserRole, SettingsSubTab } from '../types';

export type { SettingsSubTab };

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  settingsSubTab?: SettingsSubTab;
  setSettingsSubTab?: (subTab: SettingsSubTab) => void;
  summary: DashboardSummary;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  userRole?: UserRole;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  settingsSubTab = 'pricing',
  setSettingsSubTab,
  summary,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  isCollapsed,
  setIsCollapsed,
  userRole,
}) => {
  const [isSettingsExpanded, setIsSettingsExpanded] = useState<boolean>(() => activeTab === 'settings');

  useEffect(() => {
    if (activeTab === 'settings') {
      setIsSettingsExpanded(true);
    }
  }, [activeTab]);

  const settingsSubItems: { id: SettingsSubTab; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
    { id: 'pricing', label: 'Layanan & Tarif', icon: Sliders },
    { id: 'profile', label: 'Profil Outlet', icon: Store },
    { id: 'printer', label: 'Printer Kasir (Eppos)', icon: Printer },
    { id: 'whatsapp', label: 'Otomasi WhatsApp', icon: MessageSquare },
    { id: 'backup', label: 'Cadangan Data', icon: Download },
    { id: 'account', label: 'Akun & Keamanan', icon: ShieldCheck },
  ];

  const navItems = [
    {
      id: 'dashboard',
      label: 'Ringkasan',
      icon: LayoutDashboard,
      hasDot: false,
    },
    {
      id: 'laundry_pos',
      label: 'Kasir Laundry',
      icon: Shirt,
      hasDot: false,
    },
    {
      id: 'retail_pos',
      label: 'Kasir Retail',
      icon: ShoppingBag,
      hasDot: false,
    },
    {
      id: 'orders',
      label: 'Daftar Pesanan',
      icon: ClipboardList,
      hasDot: (summary?.activeOrdersCount || 0) > 0,
      dotTitle: `${summary?.activeOrdersCount || 0} pesanan aktif`,
    },
    {
      id: 'customers',
      label: 'Data Pelanggan',
      icon: Users,
      hasDot: false,
    },
    {
      id: 'expenses',
      label: 'Catat Pengeluaran',
      icon: Wallet,
      hasDot: false,
    },
    {
      id: 'drop_off_commission',
      label: 'Drop-Off Karyawan',
      icon: Coins,
      hasDot: false,
    },
    {
      id: 'reports',
      label: 'Laporan',
      icon: FileSpreadsheet,
      hasDot: false,
    },
    {
      id: 'inventory',
      label: 'Stok',
      icon: Boxes,
      hasDot: false,
    },
    {
      id: 'settings',
      label: 'Pengaturan',
      icon: Sliders,
      hasDot: false,
    },
  ];

  const visibleNavItems = navItems.filter((item) => {
    if (userRole === 'cashier') {
      // Kasir boleh mengakses transaksi POS, daftar pesanan, data pelanggan, pengeluaran, komisi drop-off, dan laporan
      return ['laundry_pos', 'retail_pos', 'orders', 'customers', 'expenses', 'drop_off_commission', 'reports'].includes(item.id);
    }
    return true; // Owner memiliki akses penuh
  });

  const handleSelectTab = (id: string) => {
    setActiveTab(id);
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-30 md:hidden"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`bg-white border-r border-slate-200 flex flex-col transition-[width,transform] duration-300 ease-in-out overflow-x-hidden fixed top-16 bottom-0 left-0 z-30 w-64 md:sticky md:top-16 md:self-start md:h-[calc(100vh-4rem)] md:shrink-0 md:z-10 md:bottom-auto md:left-auto ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${isCollapsed ? 'md:w-20' : 'md:w-64'}`}
      >
        <div className="flex-1 py-4 px-3 overflow-y-auto overflow-x-hidden space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isSettingsItem = item.id === 'settings';

            if (isSettingsItem) {
              return (
                <div key={item.id} className="space-y-0.5">
                  <button
                    onClick={() => {
                      if (isCollapsed) {
                        setIsCollapsed(false);
                      }
                      if (activeTab !== 'settings') {
                        setActiveTab('settings');
                        setSettingsSubTab?.(settingsSubTab || 'pricing');
                        setIsSettingsExpanded(true);
                      } else {
                        setIsSettingsExpanded((prev) => !prev);
                      }
                    }}
                    title={isCollapsed ? item.label : undefined}
                    className={`w-full flex items-center rounded-xl text-left text-sm font-medium transition-all group relative cursor-pointer ${
                      isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2.5'
                    } ${
                      isActive
                        ? 'bg-cyan-50 text-cyan-800 font-semibold shadow-xs border border-cyan-200/60'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                      <div
                        className={`p-2 rounded-lg transition-colors relative shrink-0 ${
                          isActive
                            ? 'bg-cyan-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200 group-hover:text-slate-700'
                        }`}
                      >
                        <Icon size={19} />
                      </div>

                      {!isCollapsed && (
                        <span className="truncate font-medium text-sm">{item.label}</span>
                      )}
                    </div>

                    {!isCollapsed && (
                      <ChevronDown
                        size={15}
                        className={`text-slate-400 transition-transform duration-200 shrink-0 ml-2 ${
                          isSettingsExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </button>

                  {/* Sub-menu accordion */}
                  {!isCollapsed && isSettingsExpanded && (
                    <div className="ml-5 pl-3 border-l-2 border-slate-200/80 space-y-1 my-1 animate-in fade-in duration-150">
                      {settingsSubItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = isActive && settingsSubTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            onClick={() => {
                              setActiveTab('settings');
                              setSettingsSubTab?.(sub.id);
                              setIsMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-all text-left cursor-pointer ${
                              isSubActive
                                ? 'bg-cyan-100 text-cyan-900 font-bold shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                            }`}
                          >
                            <SubIcon
                              size={14}
                              className={isSubActive ? 'text-cyan-700 shrink-0' : 'text-slate-400 shrink-0'}
                            />
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`w-full flex items-center rounded-xl text-left text-sm font-medium transition-all group relative cursor-pointer ${
                  isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-cyan-50 text-cyan-800 font-semibold shadow-xs border border-cyan-200/60'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center' : 'gap-3'}`}>
                  <div
                    className={`p-2 rounded-lg transition-colors relative shrink-0 ${
                      isActive
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200 group-hover:text-slate-700'
                    }`}
                  >
                    <Icon size={19} />
                    {/* Tiny badge dot when collapsed */}
                    {isCollapsed && item.hasDot && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-cyan-600 border-2 border-white" />
                    )}
                  </div>

                  {!isCollapsed && (
                    <span className="truncate font-medium text-sm">{item.label}</span>
                  )}
                </div>

                {!isCollapsed && item.hasDot && (
                  <span
                    className="w-2 h-2 rounded-full bg-cyan-600 ring-4 ring-cyan-100 shrink-0 ml-2"
                    title={item.dotTitle}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Collapse Toggle Button */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/70 hidden md:block shrink-0">
          <button
            onClick={() => setIsCollapsed((prev) => !prev)}
            title={isCollapsed ? 'Buka Sidebar' : 'Sembunyikan Sidebar'}
            className={`w-full flex items-center rounded-xl py-2 px-3 text-xs font-semibold text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all border border-transparent hover:border-slate-200 cursor-pointer ${
              isCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {isCollapsed ? (
                <PanelLeftOpen size={18} className="text-cyan-600 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose size={18} className="text-slate-500 shrink-0" />
                  <span className="truncate whitespace-nowrap">Sembunyikan Sidebar</span>
                </>
              )}
            </div>
            {!isCollapsed && <ChevronLeft size={15} className="text-slate-400 shrink-0" />}
          </button>
        </div>
      </aside>
    </>
  );
};
