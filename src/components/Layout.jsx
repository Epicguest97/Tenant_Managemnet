import React, { useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { Building2, LayoutDashboard, Home, FileText, CreditCard, BarChart3, LogOut, User, Menu, X } from 'lucide-react';

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const isOwner = user?.role === 'admin';
  const [mobileOpen, setMobileOpen] = useState(false);

  const ownerNav = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'Properties', path: '/properties', icon: Home },
    { label: 'Leases', path: '/leases', icon: FileText },
    { label: 'Payments', path: '/payments', icon: CreditCard },
    { label: 'Analytics', path: '/analytics', icon: BarChart3 },
  ];

  const tenantNav = [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'My Lease', path: '/leases', icon: FileText },
    { label: 'Payments', path: '/payments', icon: CreditCard },
  ];

  const nav = isOwner ? ownerNav : tenantNav;

  const closeMobile = () => setMobileOpen(false);

  const SidebarContent = () => (
    <>
      <div className="p-5 border-b border-border">
        <Link to="/" onClick={closeMobile} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <span className="font-heading font-bold text-lg text-foreground block leading-none">EstateFlow</span>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Property Mgmt</span>
            </div>
          </Link>
      </div>

      <nav className="flex-1 p-3 space-y-0.5">
        {nav.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={closeMobile}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-border">
        <div className="flex items-center gap-3 px-3 py-2.5 mb-1">
          <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center shrink-0">
            <User className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground truncate">{user?.full_name || user?.email}</p>
            <p className="text-xs text-muted-foreground capitalize">{isOwner ? 'Owner' : 'Tenant'}</p>
          </div>
        </div>
        <button
          onClick={() => logout()}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors w-full"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 bg-white border-r border-border flex-col h-screen sticky top-0 shrink-0">
        <SidebarContent />
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={closeMobile} />
          <aside className="absolute left-0 top-0 h-full w-60 bg-white flex flex-col z-50 shadow-xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile top bar */}
        <header className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white border-b border-border shrink-0">
          <button onClick={() => setMobileOpen(true)} className="p-1.5 rounded-lg hover:bg-secondary">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <Building2 className="w-4 h-4 text-primary-foreground" />
            </div>
            <span className="font-heading font-bold text-foreground">EstateFlow</span>
          </div>
        </header>

        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}