import { ReactNode, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/components/ThemeProvider';
import {
  LayoutDashboard, ShoppingCart, Package, Receipt,
  Users, BarChart3, LogOut, Menu, X, ChevronRight, Settings, Moon, Sun, Monitor,
  Building2, UserCog, CreditCard, Brain, ShieldCheck, UtensilsCrossed, CalendarClock
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import BranchSelector from '@/components/BranchSelector';
import BusinessSelector from '@/components/BusinessSelector';
import OfflineSyncBanner from '@/components/OfflineSyncBanner';
import Logo from '@/components/Logo';
import { useRole } from '@/hooks/useRole';
import { useBusinessTypes } from '@/hooks/useBusinessTypes';
import { canAccess, roleLabel } from '@/lib/permissions';

interface NavItem {
  href: string;
  icon: LucideIcon;
  label: string;
  /** Business type id that must be selected for this module to appear. */
  module?: string;
}

const navItems: NavItem[] = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/pos', icon: Monitor, label: 'POS' },
  { href: '/sales', icon: ShoppingCart, label: 'Sales' },
  { href: '/inventory', icon: Package, label: 'Inventory' },
  { href: '/expenses', icon: Receipt, label: 'Expenses' },
  { href: '/customers', icon: Users, label: 'Customers' },
  { href: '/reports', icon: BarChart3, label: 'Reports' },
  { href: '/ai-insights', icon: Brain, label: 'AI Insights' },
  { href: '/branches', icon: Building2, label: 'Branches' },
  { href: '/staff', icon: UserCog, label: 'Staff' },
  { href: '/subscription', icon: CreditCard, label: 'Subscription' },
  { href: '/restaurant', icon: UtensilsCrossed, label: 'Restaurant', module: 'restaurant' },
  { href: '/appointments', icon: CalendarClock, label: 'Appointments', module: 'salon-beauty' },
  { href: '/settings', icon: Settings, label: 'Settings' },
];

const ADMIN_EMAIL = 'kyakonyedaniel@gmail.com';

const DashboardLayout = ({ children }: { children: ReactNode }) => {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { role } = useRole();
  const businessTypes = useBusinessTypes();
  const isAdmin = user?.email === ADMIN_EMAIL;

  const allNavItems = isAdmin
    ? [...navItems, { href: '/admin/payments', icon: ShieldCheck, label: 'Admin Panel' }]
    : navItems;
  const visibleNavItems = allNavItems.filter(item =>
    canAccess(role, item.href) && (!item.module || businessTypes.includes(item.module))
  );

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const currentPage = allNavItems.find(item => item.href === location.pathname)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-background">
      {sidebarOpen && (
        <div className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar border-r border-sidebar-border transform transition-transform lg:translate-x-0 lg:static lg:z-auto",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="relative flex flex-col h-full overflow-hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_120%_100%_at_50%_0%,hsl(var(--sidebar-primary)/0.12),transparent_70%)]" aria-hidden="true" />
          <div className="relative p-6 flex items-center justify-between">
            <Link to="/dashboard" className="flex items-center gap-2.5">
              <Logo className="h-8 w-8" />
              <span className="font-heading text-lg font-semibold tracking-tight text-sidebar-accent-foreground">SmartBiz</span>
            </Link>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-sidebar-foreground">
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="relative flex-1 px-4 space-y-1 overflow-y-auto">
            {visibleNavItems.map(({ href, icon: Icon, label }) => {
              const active = location.pathname === href;
              return (
                <Link
                  key={href}
                  to={href}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
                    active
                      ? "bg-primary text-primary-foreground shadow-[0_0_24px_-6px_hsl(var(--primary)/0.7)]"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:translate-x-0.5"
                  )}
                >
                  <Icon className={cn("h-4 w-4 transition-transform", !active && "group-hover:scale-110")} />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="relative p-4 border-t border-sidebar-border space-y-2">
            <div className="flex items-center gap-3 rounded-lg bg-sidebar-accent/60 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary font-heading text-xs font-bold text-sidebar-primary-foreground">
                {(user?.email || 'S').slice(0, 2).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-sidebar-accent-foreground">{user?.email}</p>
                <p className="text-[10px] uppercase tracking-[0.15em] text-sidebar-foreground/70">{roleLabel(role)}</p>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground w-full transition-colors"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border/60 px-4 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden">
              <Menu className="h-5 w-5 text-foreground" />
            </button>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>SmartBiz</span>
              <ChevronRight className="h-3 w-3" />
              <span className="font-display text-base text-foreground">{currentPage}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <BusinessSelector />
            <BranchSelector />
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="h-9 w-9">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>
        <OfflineSyncBanner />
        <main className="relative flex-1 p-4 lg:p-8 overflow-auto">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,hsl(var(--primary)/0.08),transparent_70%)]" aria-hidden="true" />
          <div className="relative">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
