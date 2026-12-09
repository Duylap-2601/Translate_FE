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
import { BrandMark } from './BrandMark';

export { BrandMark } from './BrandMark';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/video-translator', label: 'Video Translator', icon: Film },
  { to: '/meeting-assistant', label: 'Meeting Assistant', icon: Mic },
  { to: '/history', label: 'Library', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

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
    <div className="flex h-full flex-col border-r border-[#DFD8C5] bg-[#FAF7ED] text-[#1E1B24]">
      <div className="flex h-16 items-center justify-between border-b border-[#EAE4D4] px-5">
        <NavLink
          to="/dashboard"
          className="flex items-center gap-3 rounded-lg text-[#1E1B24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
          onClick={() => setMobileOpen(false)}
        >
          <BrandMark />
          <div className="flex items-center gap-2">
            <span className="text-base font-bold tracking-tight">LinguaFlow</span>
            <span className="rounded-full bg-[#D2F5F2] px-2 py-0.5 text-[10px] font-semibold text-[#144B48]">
              Studio
            </span>
          </div>
        </NavLink>
        <button
          type="button"
          className="rounded-lg border border-[#918A78] bg-[#FAF7ED] p-1.5 text-[#575163] hover:bg-[#EFEAE0] hover:text-[#1E1B24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 space-y-1 px-3 py-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]',
                isActive
                  ? 'bg-[#D2F5F2] font-semibold text-[#144B48] shadow-[0_4px_10px_-6px_rgba(43,122,120,0.45),inset_0_1px_0_rgba(255,255,255,0.75)]'
                  : 'text-[#575163] hover:bg-[#F2EDE0] hover:text-[#1E1B24]',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-[#EAE4D4] p-4">
        <div className="rounded-2xl border border-[#E5DEC9] bg-[#F4F0E4] p-3.5">
          <div className="mb-3 flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFD166] text-xs font-bold text-[#1E1B24] shadow-[0_4px_8px_-4px_rgba(30,27,36,0.25),inset_0_1px_1px_rgba(255,255,255,0.7)]">
              {(user?.fullName || user?.email || 'U').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#1E1B24]">
                {user?.fullName || 'Workspace User'}
              </p>
              <p className="truncate text-xs text-[#575163]">{user?.email || ''}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="studio-btn flex w-full items-center justify-center gap-2 rounded-xl border border-[#918A78] bg-[#FAF7ED] px-3 py-2 text-xs font-semibold text-[#3E394A] shadow-xs hover:border-[#C94242]/40 hover:bg-[#FFDFD3]/70 hover:text-[#7E2121] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1E1B24]/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] shadow-2xl">{sidebarContent}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#DFD8C5] bg-[#FAF7ED]/90 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="inline-flex items-center gap-2.5 rounded-xl border border-[#918A78] bg-[#FAF7ED] px-3 py-1.5 text-sm font-semibold text-[#1E1B24] shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
            aria-label="Open navigation menu"
          >
            <Menu className="h-4 w-4 text-[#575163]" />
            <BrandMark size={22} />
            <span>LinguaFlow</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
