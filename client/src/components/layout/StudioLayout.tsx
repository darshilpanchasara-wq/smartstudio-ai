import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  CalendarDays,
  UploadCloud,
  ScanFace,
  Images,
  QrCode,
  BarChart3,
  HardDrive,
  Settings,
  LogOut,
  Bell,
  Search,
  Menu,
  X,
  Moon,
  Sun,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '../../app/store';
import { api } from '../../services/api';

const navItems = [
  { to: '/studio', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/studio/events', label: 'My Events', icon: CalendarDays },
  { to: '/studio/upload', label: 'Upload Photos', icon: UploadCloud },
  { to: '/studio/ai-faces', label: 'AI Face Recognition', icon: ScanFace },
  { to: '/studio/galleries', label: 'Client Galleries', icon: Images },
  { to: '/studio/qr', label: 'QR Code Generator', icon: QrCode },
  { to: '/studio/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/studio/storage', label: 'Storage Management', icon: HardDrive },
  { to: '/studio/settings', label: 'Settings', icon: Settings },
];

export function StudioLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, studio, logout, theme, toggleTheme } = useAppStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get('/notifications');
      return res.data.data as Array<{
        _id: string;
        title: string;
        body: string;
        read: boolean;
        createdAt: string;
      }>;
    },
    refetchInterval: 30000,
  });

  const markAllRead = useMutation({
    mutationFn: () => api.post('/notifications/mark-all-read'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/studio/events?search=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-navy text-white w-64 select-none">
      <div className="px-5 py-5 flex items-center gap-3 border-b border-white/10">
        <div className="w-9 h-9 rounded-xl bg-violet-500 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5 text-white" />
        </div>
        <div className="min-w-0">
          <p className="font-display font-bold text-base tracking-tight text-white truncate">
            SmartStudio AI
          </p>
          <p className="text-[11px] text-slate-400 truncate">{studio?.name || 'Studio Workspace'}</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Studio Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-violet-500 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {user?.role === 'admin' && (
          <NavLink
            to="/admin"
            className="flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-sm font-medium text-violet-200 hover:bg-white/10"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Admin Console</span>
          </NavLink>
        )}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        <Link
          to="/portal"
          className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-violet-200 transition-colors"
        >
          Open Client Portal
        </Link>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3.5 py-2.5 rounded-[10px] text-sm font-medium text-slate-300 hover:bg-red-500/15 hover:text-red-300 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas dark:bg-slate-950">
      {/* Desktop Fixed 256px Deep Navy Sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-64">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-navy/60" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 flex">
            {sidebarContent}
            <button
              onClick={() => setMobileOpen(false)}
              className="m-3 p-2 h-10 w-10 rounded-full bg-white text-navy"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Fluid Workspace */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-borderbrand dark:border-slate-800 px-4 sm:px-8 py-3.5">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-borderbrand text-navy dark:text-white"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slatebrand dark:text-slate-400">
                  Welcome back, {user?.name || 'Studio'}
                </p>
                <h1 className="font-display text-lg sm:text-xl font-bold text-navy dark:text-white truncate">
                  {title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <form onSubmit={handleSearch} className="hidden md:flex items-center relative">
                <Search className="w-4 h-4 text-slatebrand absolute left-3" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search events or codes..."
                  className="pl-9 pr-3 py-2 w-60 rounded-[10px] border border-borderbrand dark:border-slate-700 bg-canvas dark:bg-slate-800 text-sm text-navy dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </form>

              <button
                onClick={toggleTheme}
                className="p-2.5 rounded-[10px] border border-borderbrand dark:border-slate-700 text-slatebrand hover:text-navy dark:hover:text-white"
                aria-label="Toggle color theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <div className="relative">
                <button
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative p-2.5 rounded-[10px] border border-borderbrand dark:border-slate-700 text-slatebrand hover:text-navy dark:hover:text-white"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-violet-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-borderbrand dark:border-slate-700 bg-white dark:bg-slate-900 shadow-elevated p-3 z-40">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-borderbrand dark:border-slate-800">
                      <span className="text-xs font-semibold text-navy dark:text-white">
                        Notifications
                      </span>
                      <button
                        onClick={() => markAllRead.mutate()}
                        className="text-xs font-medium text-violet-500 hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-64 overflow-y-auto space-y-2">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slatebrand py-4 text-center">No notifications yet.</p>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <div
                            key={n._id}
                            className={`p-2.5 rounded-xl text-xs ${
                              n.read ? 'bg-canvas dark:bg-slate-800/50' : 'bg-lavender dark:bg-violet-950/40'
                            }`}
                          >
                            <p className="font-semibold text-navy dark:text-white">{n.title}</p>
                            <p className="text-slatebrand dark:text-slate-400 mt-0.5">{n.body}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <Link
                to="/studio/settings"
                className="hidden sm:flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full border border-borderbrand dark:border-slate-700 hover:bg-canvas dark:hover:bg-slate-800"
              >
                <div className="w-7 h-7 rounded-full bg-lavender text-violet-700 font-bold text-xs flex items-center justify-center">
                  {(studio?.name || user?.name || 'S')[0].toUpperCase()}
                </div>
                <span className="text-xs font-semibold text-navy dark:text-white max-w-[120px] truncate">
                  {studio?.name || user?.name}
                </span>
              </Link>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {subtitle && (
            <p className="text-sm text-slatebrand dark:text-slate-400 mb-6">{subtitle}</p>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
