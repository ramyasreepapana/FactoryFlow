import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  LayoutDashboard,
  ShoppingCart,
  ClipboardList,
  CheckSquare,
  FileText,
  Truck,
  CreditCard,
  Factory,
  Boxes,
  BarChart3,
  Database,
  LogOut,
  Wifi,
  WifiOff,
  RefreshCw,
  Bell,
  Globe,
  Menu,
  X,
  UserCheck,
} from 'lucide-react';

export default function AppLayout() {
  const { user, logout, isOnline, pendingSyncCount, syncOfflineQueue } = useAuth();
  const { lang, toggleLanguage, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const navigate = useNavigate();

  const handleSync = async () => {
    setSyncing(true);
    await syncOfflineQueue();
    setSyncing(false);
  };

  const role = user?.role || 'SALESMAN';

  // Navigation configuration based on user role
  const navItems = [
    { label: t('dashboard'), to: '/dashboard', icon: LayoutDashboard, roles: ['OWNER', 'ADMIN', 'PRODUCTION', 'AUDITOR', 'SALESMAN'] },
    // Salesman items
    { label: t('newOrder'), to: '/sales/order', icon: ShoppingCart, roles: ['SALESMAN', 'ADMIN', 'OWNER'] },
    { label: t('orders'), to: '/sales/orders', icon: ClipboardList, roles: ['SALESMAN', 'ADMIN', 'OWNER', 'AUDITOR'] },
    // Admin items
    { label: t('orderVerification'), to: '/admin/orders', icon: CheckSquare, roles: ['ADMIN', 'OWNER'] },
    { label: t('invoices'), to: '/admin/invoices', icon: FileText, roles: ['ADMIN', 'OWNER', 'AUDITOR'] },
    { label: t('dispatch'), to: '/admin/dispatch', icon: Truck, roles: ['ADMIN', 'OWNER'] },
    { label: t('payments'), to: '/admin/payments', icon: CreditCard, roles: ['ADMIN', 'OWNER', 'AUDITOR'] },
    // Production items
    { label: t('production'), to: '/production', icon: Factory, roles: ['PRODUCTION', 'ADMIN', 'OWNER', 'AUDITOR'] },
    // Inventory items
    { label: t('inventorySummary'), to: '/inventory', icon: Boxes, roles: ['PRODUCTION', 'ADMIN', 'OWNER', 'AUDITOR', 'SALESMAN'] },
    // Reports items
    { label: t('reports'), to: '/reports', icon: BarChart3, roles: ['AUDITOR', 'ADMIN', 'OWNER'] },
    // Master data
    { label: t('masterData'), to: '/master', icon: Database, roles: ['ADMIN', 'OWNER', 'PRODUCTION'] },
  ].filter((item) => item.roles.includes(role));

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Mobile Top Header */}
      <header className="md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-md sticky top-0 z-50">
        <div className="flex items-center space-x-2">
          <Factory className="w-6 h-6 text-emerald-400" />
          <span className="font-bold tracking-tight text-lg">FactoryFlow</span>
        </div>
        <div className="flex items-center space-x-2">
          {pendingSyncCount > 0 && (
            <button
              onClick={handleSync}
              className="bg-amber-500/20 text-amber-300 text-xs px-2 py-1 rounded flex items-center space-x-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{pendingSyncCount}</span>
            </button>
          )}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 text-slate-300 hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Sidebar for Desktop & Mobile Slideout */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } md:block md:w-64 bg-slate-900 text-slate-300 flex-shrink-0 flex flex-col justify-between z-40 fixed md:sticky top-0 h-screen shadow-xl`}
      >
        <div>
          {/* Logo Brand */}
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500 flex items-center justify-center text-slate-950 font-bold shadow-md shadow-emerald-500/20">
                <Factory className="w-5 h-5 text-slate-950" />
              </div>
              <div>
                <h1 className="font-bold text-white text-base tracking-tight leading-none">FactoryFlow</h1>
                <p className="text-[11px] text-slate-400 mt-1">Enterprise Food ERP</p>
              </div>
            </div>
          </div>

          {/* User Role Card */}
          <div className="mx-3 my-3 p-3 bg-slate-800/80 rounded-lg border border-slate-700/60 flex items-center space-x-3">
            <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-emerald-400 font-semibold text-xs">
              {user?.name?.slice(0, 2).toUpperCase() || 'FF'}
            </div>
            <div className="overflow-hidden flex-1">
              <p className="text-xs font-medium text-white truncate">{user?.name}</p>
              <span className="inline-block px-1.5 py-0.5 mt-0.5 text-[10px] font-semibold bg-emerald-950 text-emerald-400 border border-emerald-800 rounded">
                {user?.roleName || user?.role}
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="px-3 py-2 space-y-1 overflow-y-auto max-h-[calc(100vh-270px)]">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center space-x-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Footer info & Logout */}
        <div className="p-3 border-t border-slate-800 space-y-2">
          {/* Offline / Online indicator */}
          <div className="flex items-center justify-between text-xs px-2 py-1.5 rounded bg-slate-800/50">
            <div className="flex items-center space-x-2">
              {isOnline ? (
                <span className="flex h-2 w-2 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
              ) : (
                <span className="h-2 w-2 rounded-full bg-amber-500"></span>
              )}
              <span className="text-[11px] text-slate-300">
                {isOnline ? 'Online' : 'Offline Mode'}
              </span>
            </div>
            {pendingSyncCount > 0 && (
              <button
                onClick={handleSync}
                disabled={syncing || !isOnline}
                className="text-[10px] bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded flex items-center space-x-1"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sync {pendingSyncCount}</span>
              </button>
            )}
          </div>

          {/* Language Toggle & Sign Out */}
          <div className="flex space-x-2">
            <button
              onClick={toggleLanguage}
              className="flex-1 flex items-center justify-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
              title="Toggle English / Tamil"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{lang === 'en' ? 'தமிழ்' : 'English'}</span>
            </button>
            <button
              onClick={logout}
              className="flex items-center justify-center px-3 py-1.5 rounded-lg text-xs bg-red-950/40 text-red-300 hover:bg-red-900/60 hover:text-white border border-red-900/50 transition"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Navbar */}
        <div className="hidden md:flex bg-white border-b border-slate-200 px-6 py-3 items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center space-x-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">NIT Trichy CDI Internship Project</span>
            <span>•</span>
            <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Order-to-Audit FactoryFlow
            </span>
          </div>

          <div className="flex items-center space-x-4">
            {pendingSyncCount > 0 && (
              <div className="flex items-center space-x-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3 py-1 rounded-md">
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{pendingSyncCount} orders pending sync</span>
                {isOnline && (
                  <button
                    onClick={handleSync}
                    className="font-semibold underline ml-1 hover:text-amber-950"
                  >
                    Sync Now
                  </button>
                )}
              </div>
            )}
            <div className="flex items-center space-x-2">
              <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span className="text-xs text-slate-600 font-medium">
                {isOnline ? 'System Online' : 'IndexedDB Offline Cache'}
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Route Pages */}
        <div className="p-4 md:p-6 flex-1">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
