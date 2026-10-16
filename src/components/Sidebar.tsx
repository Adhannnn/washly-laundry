import React from 'react';
import {
  LayoutDashboard,
  Shirt,
  ShoppingBag,
  ClipboardList,
  Boxes,
  Sliders,
  DollarSign,
  Info,
  ChevronRight,
} from 'lucide-react';
import { DashboardSummary } from '../types';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  summary: DashboardSummary;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  summary,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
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
      badge: summary.activeOrdersCount > 0 ? `${summary.activeOrdersCount} proses` : null,
      badgeColor: 'bg-blue-100 text-blue-800',
    },
    {
      id: 'inventory',
      label: 'Manajemen Stok',
      subtitle: 'Sabun, minuman & mutasi',
      icon: Boxes,
      badge: summary.lowStockItemsCount > 0 ? `${summary.lowStockItemsCount} tipis` : null,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'settings',
      label: 'Pengaturan Tarif',
      subtitle: 'Config harga, profil & sync',
      icon: Sliders,
      badge: 'Config',
      badgeColor: 'bg-purple-100 text-purple-800',
    },
  ];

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
        className={`fixed top-16 bottom-0 left-0 z-30 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ease-in-out md:translate-x-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex-1 py-4 px-3 overflow-y-auto space-y-1">
          <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Menu Utama
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm font-medium transition-all group ${
                  isActive
                    ? 'bg-cyan-50 text-cyan-800 font-semibold shadow-xs border border-cyan-200/60'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200 group-hover:text-slate-700'
                    }`}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="truncate">
                    <div className="truncate">{item.label}</div>
                    <div className="text-[11px] font-normal text-slate-400 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>

                {item.badge && (
                  <span
                    className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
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

        {/* Free Deployment & Support Card */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/70">
          <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              <span>100% Free Deployment</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
              Dapat di-deploy gratis di Vercel/Cloudflare Pages tanpa biaya bulanan selamanya.
            </p>
            <button
              onClick={() => handleSelectTab('settings')}
              className="mt-2.5 w-full text-xs font-semibold text-cyan-700 hover:text-cyan-800 flex items-center justify-between"
            >
              <span>Lihat Panduan Deploy</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
