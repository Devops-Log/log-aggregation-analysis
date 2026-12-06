import React, { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  BellRing,
  FileBarChart2,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  Shield,
  Terminal,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Log Explorer', to: '/logs', icon: Terminal },
  { label: 'Applications', to: '/applications', icon: Server },
  { label: 'Alerts', to: '/alerts', icon: BellRing },
  { label: 'Reports', to: '/reports', icon: FileBarChart2 },
  { label: 'Admin', to: '/admin', icon: Shield, adminOnly: true },
  { label: 'Profile', to: '/profile', icon: UserCog },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { isAdmin } = useAuth();

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const renderLinks = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-1.5 px-3 py-4">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            title={isCollapsed ? item.label : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                isActive
                  ? 'border border-blue-500/25 bg-blue-600/10 text-blue-700 shadow-sm dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300'
                  : 'border border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100'
              } ${isCollapsed ? 'justify-center px-2' : ''}`
            }
          >
            <Icon className="h-4.5 w-4.5 shrink-0" />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col md:sticky md:top-0 md:h-screen shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0d1322] transition-all duration-200 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-slate-200 dark:border-slate-800 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link
            to="/dashboard"
            aria-label="CentralLog Home"
            title="Go to Dashboard"
            className="flex items-center gap-2.5 overflow-hidden rounded-xl transition hover:opacity-90"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 p-0.5 shadow-md shadow-blue-500/20">
              <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-white transition-colors dark:bg-[#090d16]">
                <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <span className="block truncate font-bold text-base tracking-tight text-slate-900 dark:text-white">
                  CentralLog
                </span>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  Telemetry Hub
                </p>
              </div>
            )}
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-slate-200 py-2 dark:border-slate-800">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderLinks(collapsed)}

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <div
            className={`flex items-center gap-2 rounded-xl border border-emerald-300/70 bg-emerald-50 px-3 py-2 text-xs font-mono text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-400 ${
              collapsed ? 'justify-center px-2' : ''
            }`}
            title="System Operational"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {!collapsed && <span className="truncate">System Operational</span>}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          <aside className="relative z-10 flex h-full w-72 flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0d1322]">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <Link
                to="/dashboard"
                onClick={onCloseMobile}
                aria-label="CentralLog Home"
                className="flex items-center gap-2.5 rounded-xl transition hover:opacity-90"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 p-0.5">
                  <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-white transition-colors dark:bg-[#090d16]">
                    <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                </div>
                <div>
                  <span className="font-bold text-base text-slate-900 dark:text-white">
                    CentralLog
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    DevOps Telemetry Hub
                  </p>
                </div>
              </Link>

              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderLinks(false, onCloseMobile)}

            <div className="border-t border-slate-200 p-3 dark:border-slate-800">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-300/70 bg-emerald-50 px-3 py-2 font-mono text-xs text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>System Operational</span>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
