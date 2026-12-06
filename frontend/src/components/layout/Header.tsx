import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Shield,
  User as UserIcon,
  UserCog,
} from 'lucide-react';
import { alertsApi } from '../../api/alerts';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { AlertEvent } from '../../types/alert';
import { ThemeToggle } from '../ThemeToggle';

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Observability Dashboard',
  '/logs': 'Log Explorer',
  '/applications': 'Applications & Services',
  '/alerts': 'Alert Rules & Incidents',
  '/reports': 'Analytics & Reports',
  '/admin': 'Admin Console',
  '/profile': 'Profile & Security',
};

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const { user, isAdmin, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [openAlerts, setOpenAlerts] = useState<AlertEvent[]>([]);
  const [openAlertCount, setOpenAlertCount] = useState(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'CentralLog Workspace';

  const fetchOpenAlerts = useCallback(async () => {
    if (!user) return;
    try {
      const res = await alertsApi.listEvents({ status: 'open', limit: 5 });
      setOpenAlerts(res.events);
      setOpenAlertCount(res.openCount);
    } catch {
      // Non-blocking in header
    }
  }, [user]);

  useEffect(() => {
    void fetchOpenAlerts();
    const timer = setInterval(() => {
      void fetchOpenAlerts();
    }, 30_000);
    const handleRefresh = () => {
      void fetchOpenAlerts();
    };
    window.addEventListener('centrallog:alerts-updated', handleRefresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('centrallog:alerts-updated', handleRefresh);
    };
  }, [fetchOpenAlerts]);

  useEffect(() => {
    setMenuOpen(false);
    setBellOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen && !bellOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
      if (
        bellRef.current &&
        !bellRef.current.contains(event.target as Node)
      ) {
        setBellOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setBellOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, bellOpen]);

  const handleQuickAck = async (eventId: string) => {
    try {
      await alertsApi.acknowledgeEvent(eventId);
      setOpenAlerts((prev) => prev.filter((item) => item._id !== eventId));
      setOpenAlertCount((prev) => Math.max(0, prev - 1));
      toast.success('Alert acknowledged.');
    } catch {
      toast.error('Unable to acknowledge alert.');
    }
  };

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    toast.info('You have been signed out.');
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md transition-colors duration-200 dark:border-slate-800 dark:bg-[#0d1322]/90 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white sm:text-base">
            {pageTitle}
          </h2>
          <p className="hidden text-[11px] font-mono text-slate-500 dark:text-slate-400 sm:block">
            CentralLog DevOps Observability
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* In-App Alert Notification Bell */}
        {user && (
          <div className="relative" ref={bellRef}>
            <button
              type="button"
              onClick={() => {
                setBellOpen((prev) => !prev);
                setMenuOpen(false);
              }}
              aria-label="Open alert notifications"
              aria-expanded={bellOpen}
              className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white/80 p-2.5 text-slate-600 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/50 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white"
            >
              <Bell className="h-4 w-4" />
              {openAlertCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[10px] font-bold text-white shadow-sm">
                  {openAlertCount > 99 ? '99+' : openAlertCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div
                role="dialog"
                aria-label="Open alert notifications"
                className="fixed inset-x-4 top-[4.5rem] z-40 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-[#111726] dark:shadow-black/70 sm:inset-x-auto sm:absolute sm:top-auto sm:right-0 sm:mt-2 sm:w-80"
              >
                <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Open Alerts ({openAlertCount})
                  </span>
                  <Link
                    to="/alerts"
                    onClick={() => setBellOpen(false)}
                    className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    View all
                  </Link>
                </div>

                {openAlerts.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    All caught up — no open incidents.
                  </p>
                ) : (
                  <div className="max-h-72 divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
                    {openAlerts.map((alert) => (
                      <div key={alert._id} className="space-y-1.5 px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {alert.ruleName}
                          </span>
                          <span className="rounded bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-600 dark:text-red-400">
                            {alert.severity}
                          </span>
                        </div>
                        <p className="line-clamp-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {alert.message}
                        </p>
                        <div className="flex items-center justify-between pt-0.5">
                          <span className="font-mono text-[10px] text-slate-400">
                            {new Date(alert.triggeredAt).toLocaleTimeString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleQuickAck(alert._id)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            <Check className="h-2.5 w-2.5" />
                            <span>Ack</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <ThemeToggle />

        {user && (
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="User account menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white/80 px-2.5 py-1.5 text-left transition hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:border-slate-800 dark:bg-slate-800/70 dark:hover:bg-slate-800"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={`${user.name} avatar`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserIcon className="h-4 w-4" />
                )}
              </div>

              <div className="hidden sm:block">
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[120px] truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {user.name}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      user.role === 'admin'
                        ? 'border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {user.role}
                  </span>
                </div>
                <p className="max-w-[160px] truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {user.email}
                </p>
              </div>

              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-[#111726] dark:shadow-black/70"
              >
                <div className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {user.name}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {user.email}
                  </p>
                </div>

                <div className="py-1">
                  <Link
                    to="/profile"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                  >
                    <UserCog className="h-4 w-4 text-slate-400" />
                    <span>Profile &amp; Security</span>
                  </Link>

                  {isAdmin && (
                    <Link
                      to="/admin"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70"
                    >
                      <Shield className="h-4 w-4 text-amber-500" />
                      <span>Admin Console</span>
                    </Link>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-1 dark:border-slate-800">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
