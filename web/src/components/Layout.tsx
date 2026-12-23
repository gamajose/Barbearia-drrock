import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  Calendar,
  CalendarSync,
  DollarSign,
  Download,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Package,
  Scissors,
  Settings,
  Store,
  Users,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { formatDateTimeBr } from '../lib/format';

export const Layout: React.FC = () => {
  const {
    user,
    businessName,
    shops,
    selectedShopId,
    setSelectedShopId,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    canInstallPwa,
    installPwa,
    logout,
    toast,
  } = useAuth();
  const [showNotif, setShowNotif] = useState(false);
  const navigate = useNavigate();

  const isAdminOrManager = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const navItems = [
    { to: '/', label: 'Painel', icon: LayoutDashboard, show: true },
    { to: '/agenda', label: 'Agenda', icon: Calendar, show: true },
    { to: '/clientes', label: 'Clientes', icon: Users, show: true },
    { to: '/catalogo', label: 'Serviços & Produtos', icon: Package, show: isAdminOrManager },
    { to: '/financeiro', label: 'Financeiro', icon: DollarSign, show: true },
    { to: '/lojas', label: 'Lojas & Equipe', icon: Store, show: isAdminOrManager },
    { to: '/calendario', label: 'Sincronizar Agenda', icon: CalendarSync, show: true },
    { to: '/configuracoes', label: 'WhatsApp & Túnel', icon: Settings, show: isAdminOrManager },
  ].filter((i) => i.show);

  const mobileNav = navItems.slice(0, 5);

  const requestBrowserNotif = () => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0b0b0f] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-800/80 bg-[#101016] lg:flex">
        <div className="flex items-center gap-3 border-b border-zinc-800/80 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 shadow-lg shadow-amber-500/20">
            <Scissors className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-extrabold tracking-wide text-amber-400 uppercase">
              {businessName}
            </h1>
            <p className="text-[11px] text-zinc-400">Barber OS v2.0</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                    : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100 border border-transparent'
                }`
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="space-y-2 border-t border-zinc-800/80 p-3">
          <a
            href="/agendar"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-amber-500/40 hover:text-amber-300"
          >
            <span>Portal do Cliente</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <div className="flex items-center justify-between rounded-xl bg-zinc-900/50 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-200">{user?.name}</p>
              <p className="text-[11px] text-zinc-500">
                {user?.role === 'ADMIN' ? 'Dono / Admin' : user?.role === 'MANAGER' ? 'Gerente' : 'Barbeiro'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              title="Sair"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-rose-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-zinc-800/80 bg-[#0b0b0f]/90 px-4 py-3 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 lg:hidden">
              <Scissors className="h-4 w-4" />
            </div>
            {/* Multi-Shop Selector */}
            {shops.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#14141b] px-3 py-1.5">
                <Building2 className="h-4 w-4 text-amber-400" />
                <select
                  value={selectedShopId}
                  onChange={(e) => setSelectedShopId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-zinc-100 focus:outline-none sm:text-sm"
                >
                  {(user?.role === 'ADMIN' || shops.length > 1) && (
                    <option value="ALL" className="bg-zinc-900">
                      Todas as Lojas ({shops.length})
                    </option>
                  )}
                  {shops.map((s) => (
                    <option key={s.id} value={s.id} className="bg-zinc-900">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canInstallPwa && (
              <button
                type="button"
                onClick={installPwa}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Instalar App</span>
              </button>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  requestBrowserNotif();
                  setShowNotif((v) => !v);
                }}
                className="relative rounded-xl border border-zinc-800 bg-[#14141b] p-2 text-zinc-300 hover:border-amber-500/40 hover:text-amber-400"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotif && (
                <div className="absolute right-0 mt-2 w-80 max-w-[92vw] rounded-2xl border border-zinc-800 bg-[#14141b] shadow-2xl">
                  <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                      Notificações em Tempo Real
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="flex items-center gap-1 text-xs text-amber-400 hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" /> Ler todas
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-zinc-800/60">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-center text-xs text-zinc-500">Nenhuma notificação ainda.</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-3 text-xs ${n.read ? 'opacity-60' : 'bg-amber-500/5'}`}
                        >
                          <p className="font-semibold text-zinc-100">{n.title}</p>
                          <p className="mt-0.5 text-zinc-400">{n.message}</p>
                          <p className="mt-1 text-[10px] text-zinc-500">{formatDateTimeBr(n.created_at)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="rounded-xl border border-zinc-800 bg-[#14141b] p-2 text-zinc-400 hover:text-rose-400 lg:hidden"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Realtime Toast Alert */}
        {toast && (
          <div className="fixed right-4 bottom-20 z-50 max-w-sm rounded-2xl border border-amber-500/40 bg-[#171721] px-4 py-3 shadow-2xl lg:bottom-5">
            <p className="text-xs font-bold text-amber-400">{toast.title}</p>
            <p className="mt-0.5 text-xs text-zinc-300">{toast.message}</p>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 flex items-center justify-around border-t border-zinc-800 bg-[#101016]/95 px-2 py-2 backdrop-blur-md lg:hidden">
        {mobileNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-medium ${
                isActive ? 'text-amber-400' : 'text-zinc-400'
              }`
            }
          >
            <item.icon className="h-5 w-5" />
            <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
          </NavLink>
        ))}
        {isAdminOrManager && (
          <NavLink
            to="/configuracoes"
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-medium ${
                isActive ? 'text-amber-400' : 'text-zinc-400'
              }`
            }
          >
            <Settings className="h-5 w-5" />
            <span>Config</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
};
