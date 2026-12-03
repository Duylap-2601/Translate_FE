import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Film,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Settings,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { fetchCurrentUser } from '@/features/auth/auth.api';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/video-translator', label: 'Video', icon: Film },
  { to: '/meeting-assistant', label: 'Meeting', icon: Mic },
  { to: '/history', label: 'Library', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function BrandMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0" y="0" width="16" height="16" fill="#1E1B24" />
      <rect x="1" y="1" width="14" height="14" fill="#2B7A78" />
      <rect x="3" y="6" width="2" height="4" fill="#FAF7ED" />
      <rect x="6" y="4" width="2" height="8" fill="#FAF7ED" />
      <rect x="9" y="5" width="4" height="2" fill="#E09F3E" />
      <rect x="9" y="9" width="3" height="2" fill="#FAF7ED" />
    </svg>
  );
}

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const setUser = useAuthStore((state) => state.setUser);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();

  useEffect(() => {
    if (!accessToken || user) return;
    let cancelled = false;
    fetchCurrentUser()
      .then((profile) => {
        if (!cancelled) {
          setUser(profile);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [accessToken, user, setUser]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r-2 border-[#1E1B24] bg-[#D6D0BC] text-[#1E1B24]">
      <div className="flex h-15 items-center justify-between border-b-2 border-[#1E1B24] bg-[#FAF7ED] px-4">
        <NavLink
          to="/dashboard"
          className="flex items-center gap-2.5 text-[#1E1B24]"
          onClick={() => setMobileOpen(false)}
        >
          <BrandMark />
          <span className="font-pixel text-sm font-bold">LinguaFlow</span>
        </NavLink>
        <button
          type="button"
          className="border-2 border-[#1E1B24] bg-[#FAF7ED] p-1 text-[#1E1B24] hover:bg-[#E6E2D3] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 space-y-1.5 px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'font-pixel flex items-center gap-2.5 border-2 px-3 py-2 text-xs transition-colors',
                isActive
                  ? 'border-[#1E1B24] bg-[#FAF7ED] text-[#1E1B24] shadow-[3px_3px_0_0_#1E1B24]'
                  : 'border-transparent text-[#3E394A] hover:border-[#1E1B24] hover:bg-[#E6E2D3] hover:text-[#1E1B24]',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t-2 border-[#1E1B24] bg-[#E6E2D3] p-3.5">
        <div className="mb-3 flex items-center gap-2.5">
          <div className="font-pixel flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#1E1B24] bg-[#E09F3E] text-xs font-bold text-[#1E1B24]">
            {(user?.fullName || user?.email || 'U').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[#1E1B24]">
              {user?.fullName || 'Player 1'}
            </p>
            <p className="truncate text-[11px] text-[#575163]">{user?.email || ''}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="font-pixel pixel-btn flex w-full items-center justify-center gap-2 bg-[#FAF7ED] px-2.5 py-1.5 text-xs text-[#1E1B24] hover:bg-[#F5CECE] cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-60 lg:flex-col">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1E1B24]/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-60 max-w-[80vw]">{sidebarContent}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b-2 border-[#1E1B24] bg-[#FAF7ED] px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2 border-2 border-[#1E1B24] bg-[#E6E2D3] px-2.5 py-1 text-[#1E1B24]"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4" />
            <span className="font-pixel text-xs font-bold">LinguaFlow</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
