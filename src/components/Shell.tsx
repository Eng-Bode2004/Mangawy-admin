import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ChevronsLeft, LogOut, Menu, Search, ShieldAlert, ShieldCheck, X, CornerDownLeft } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { API_TARGET } from '@/lib/api';
import { NAV, NAV_GROUPS } from '@/lib/nav';
import { Avatar, cn } from './ui';

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="hidden font-mono text-xs tabular-nums text-ink-muted md:inline">
      {now.toLocaleTimeString('en-GB')} <span className="text-ink-dim">Cairo {now.toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' })}</span>
    </span>
  );
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    return NAV.filter((n) => !s || `${n.label} ${n.group} ${n.keywords ?? ''}`.toLowerCase().includes(s));
  }, [q]);
  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
      setTimeout(() => input.current?.focus(), 10);
    }
  }, [open]);
  if (!open) return null;
  const go = (path: string) => {
    navigate(path);
    onClose();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-void/70 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="panel corner w-full max-w-xl animate-rise overflow-hidden" role="dialog" aria-label="Jump to">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 text-cyan" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, results.length - 1));
              if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
              if (e.key === 'Enter' && results[active]) go(results[active].path);
            }}
            placeholder="Jump to a module… (users, 2fa, anime, audit)"
            className="h-14 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-dim"
          />
          <kbd className="rounded border border-line px-1.5 font-mono text-[10px] text-ink-dim">ESC</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">
          {results.map((r, i) => (
            <li key={r.path}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r.path)}
                className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm', i === active ? 'bg-cyan/10 text-ink' : 'text-ink-muted')}
              >
                <r.icon className={cn('h-4 w-4', i === active ? 'text-cyan' : 'text-ink-dim')} />
                <span className="flex-1">{r.label}</span>
                <span className="label">{r.group}</span>
                {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-cyan" />}
              </button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-6 text-center text-sm text-ink-dim">Nothing matches “{q}”.</li>}
        </ul>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mangawy_admin:collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const location = useLocation();

  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => localStorage.setItem('mangawy_admin:collapsed', collapsed ? '1' : '0'), [collapsed]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const name = me?.profile?.displayName ?? me?.user.username ?? 'Admin';
  const apiHost = (() => {
    try {
      return new URL(API_TARGET).host;
    } catch {
      return API_TARGET;
    }
  })();
  const local = /localhost|127\.0\.0\.1/.test(apiHost);

  const sidebar = (
    <nav className="flex h-full flex-col" aria-label="Main">
      <div className={cn('flex h-16 items-center gap-3 border-b border-line px-4', collapsed && 'lg:justify-center lg:px-0')}>
        <img src="/logo.png" alt="" className="h-9 w-9 shrink-0 rounded-xl shadow-glow-orange" />
        <div className={cn('min-w-0', collapsed && 'lg:hidden')}>
          <p className="font-display text-sm font-bold tracking-[0.22em]">MANGAWY</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.3em] text-cyan">Command Center</p>
        </div>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((g) => (
          <div key={g}>
            <p className={cn('label mb-1.5 px-2', collapsed && 'lg:hidden')}>{g}</p>
            <ul className="space-y-0.5">
              {NAV.filter((n) => n.group === g).map((n) => (
                <li key={n.path}>
                  <NavLink
                    to={n.path}
                    end={n.path === '/'}
                    title={n.label}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm transition',
                        collapsed && 'lg:justify-center',
                        isActive ? 'bg-gradient-to-r from-cyan/15 to-transparent text-ink' : 'text-ink-muted hover:bg-white/[0.04] hover:text-ink',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-cyan shadow-glow" />}
                        <n.icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-cyan' : 'text-ink-dim group-hover:text-ink-muted')} />
                        <span className={cn('flex-1 truncate', collapsed && 'lg:hidden')}>{n.label}</span>
                        {!n.live && <span className={cn('h-1.5 w-1.5 rounded-full bg-amber/70', collapsed && 'lg:hidden')} title="Sample data" />}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className={cn('border-t border-line p-3', collapsed && 'lg:hidden')}>
        <p className="flex items-center gap-2 px-1 text-[11px] text-ink-dim">
          <span className="h-1.5 w-1.5 rounded-full bg-amber/70" /> Sample data (no API yet)
        </p>
      </div>
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="hidden items-center justify-center gap-2 border-t border-line py-3 text-xs text-ink-dim hover:text-ink lg:flex"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        <ChevronsLeft className={cn('h-4 w-4 transition', collapsed && 'rotate-180')} />
        <span className={cn(collapsed && 'hidden')}>Collapse</span>
      </button>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className={cn('sticky top-0 hidden h-screen shrink-0 border-r border-line bg-base/80 backdrop-blur-xl transition-all lg:block', collapsed ? 'w-[76px]' : 'w-64')}>{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-void/70 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)}>
          <aside className="h-full w-72 border-r border-line bg-base" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="absolute right-4 top-4 rounded-lg p-2 text-ink-dim" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-void/75 px-4 backdrop-blur-xl sm:px-6">
          <button type="button" className="rounded-lg p-2 text-ink-muted hover:bg-white/5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setPalette(true)}
            className="flex h-10 w-full max-w-md items-center gap-3 rounded-xl border border-line bg-surface/70 px-3.5 text-sm text-ink-dim transition hover:border-cyan/40"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">Search modules…</span>
            <kbd className="hidden rounded border border-line px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-4">
            <Clock />
            <span
              className={cn('hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider sm:flex', local ? 'border-amber/40 text-amber' : 'border-mint/40 text-mint')}
              title={API_TARGET}
            >
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-current" />
              {local ? 'Local API' : 'Live API'}
            </span>
            <div className="flex items-center gap-2.5 border-l border-line pl-4">
              <Avatar name={name} size={34} />
              <div className="hidden leading-tight md:block">
                <p className="text-sm font-semibold">{name}</p>
                <p className="flex items-center gap-1 text-[11px] text-ink-dim">
                  {me?.roles.includes('ADMIN') ? <ShieldCheck className="h-3 w-3 text-mint" /> : <ShieldAlert className="h-3 w-3 text-amber" />}
                  {me?.roles.filter((r) => r !== 'USER').join(' · ') || 'Staff'}
                </p>
              </div>
              <button type="button" onClick={() => signOut()} className="ml-1 rounded-lg p-2 text-ink-dim transition hover:bg-rose/10 hover:text-rose" title="Sign out" aria-label="Sign out">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}
