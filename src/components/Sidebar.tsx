import React from 'react';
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
} from 'lucide-react';
import { DashboardSummary, UserRole } from '../types';
import { formatRupiah } from '../utils/formatters';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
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
  summary,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  isCollapsed,
  setIsCollapsed,
  userRole,
}) => {
  const navItems = [
    {
      id: 'dashboard',
      label: 'Ringkasan',
      subtitle: 'Overview & metrik',
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: 'laundry_pos',
      label: 'Kasir Laundry',
      subtitle: 'Kiloan, setrika & drop-off',
      icon: Shirt,
      badge: 'Utama',
      badgeColor: 'bg-cyan-100 text-cyan-800',
    },
    {
      id: 'retail_pos',
      label: 'Kasir Retail',
      subtitle: 'Minuman, sabun & snack',
      icon: ShoppingBag,
      badge: null,
    },
    {
      id: 'orders',
      label: 'Daftar Pesanan',
      subtitle: 'Status proses & selesai',
      icon: ClipboardList,
      badge: (summary?.activeOrdersCount || 0) > 0 ? `${summary.activeOrdersCount} proses` : null,
      badgeColor: 'bg-blue-100 text-blue-800',
    },
    {
      id: 'customers',
      label: 'Data Pelanggan',
      subtitle: 'Riwayat & loyalitas',
      icon: Users,
      badge: null,
    },
    {
      id: 'expenses',
      label: 'Catat Pengeluaran',
      subtitle: 'Biaya operasional & kas keluar',
      icon: Wallet,
      badge: (summary?.todayExpense || 0) > 0 ? formatRupiah(summary.todayExpense) : null,
      badgeColor: 'bg-rose-100 text-rose-800',
    },
    {
      id: 'inventory',
      label: 'Manajemen Stok',
      subtitle: 'Sabun, minuman & mutasi',
      icon: Boxes,
      badge: (summary?.lowStockItemsCount || 0) > 0 ? `${summary.lowStockItemsCount} tipis` : null,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'settings',
      label: 'Pengaturan Tarif',
      subtitle: 'Config harga & profil',
      icon: Sliders,
      badge: 'Config',
      badgeColor: 'bg-purple-100 text-purple-800',
    },
  ];

  const visibleNavItems = navItems.filter((item) => {
    if (userRole === 'cashier') {
      // Kasir hanya boleh mengakses transaksi POS, daftar cucian, dan data pelanggan
      return ['laundry_pos', 'retail_pos', 'orders', 'customers', 'expenses'].includes(item.id);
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
          {/* Header text or divider */}
          {!isCollapsed ? (
            <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 truncate whitespace-nowrap">
              {userRole === 'cashier' ? 'Menu Kasir' : 'Menu Utama'}
            </div>
          ) : (
            <div className="h-4" />
          )}

          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                title={isCollapsed ? `${item.label} - ${item.subtitle}` : undefined}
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
                    {isCollapsed && item.badge && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-cyan-600 border-2 border-white" />
                    )}
                  </div>

                  {!isCollapsed && (
                    <div className="min-w-0 truncate whitespace-nowrap">
                      <div className="truncate font-medium">{item.label}</div>
                      <div className="text-[11px] font-normal text-slate-400 truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  )}
                </div>

                {!isCollapsed && item.badge && (
                  <span
                    className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      item.badgeColor || 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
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
