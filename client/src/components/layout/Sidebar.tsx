import { NavLink } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Logo } from '@/components/brand/Logo';
import { cn } from '@/lib/cn';
import type { Role } from '@/types';
import { navConfig } from './navConfig';

export interface SidebarProps {
  role: Role;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

/**
 * Glassmorphism navigation sidebar:
 * - Collapsible on desktop
 * - Slide-in drawer on mobile
 */
export function Sidebar({
  role,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems = navConfig[role];

  const renderContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
        <Logo showWordmark={!collapsed || isMobileDrawer} size="sm" />

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-muted hover:bg-white/10 hover:text-text"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-muted transition hover:bg-white/10 hover:text-text lg:inline-flex"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation links */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-xl border-l-2 px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  isActive
                    ? 'border-primary bg-primary/15 text-primary shadow-[0_0_18px_rgba(79,195,242,0.2)]'
                    : 'border-transparent text-muted hover:bg-white/5 hover:text-text',
                  collapsed && !isMobileDrawer && 'justify-center px-2'
                )
              }
              title={collapsed && !isMobileDrawer ? item.label : undefined}
            >
              <Icon className="h-5 w-5 shrink-0" />
              {(!collapsed || isMobileDrawer) && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer note */}
      {(!collapsed || isMobileDrawer) && (
        <div className="border-t border-white/10 px-4 py-3 text-xs text-muted">
          Rosogolla Runtime &bull; DEV&lt;/&gt;NEXUS
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop fixed/collapsible sidebar */}
      <aside
        className={cn(
          'glass no-print hidden h-screen shrink-0 transition-all duration-300 lg:sticky lg:top-0 lg:block',
          collapsed ? 'w-20' : 'w-64'
        )}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile slide-in drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="glass relative z-10 h-full w-64 shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
