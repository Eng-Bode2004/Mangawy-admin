import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, FlaskConical, Info, Loader2, X } from 'lucide-react';

export const cn = clsx;

// ── Layout ──────────────────────────────────────────────────────────────

export function PageHeader({ kicker, title, description, actions }: { kicker?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && <p className="font-mono text-[11px] uppercase tracking-[0.28em] text-cyan">{kicker}</p>}
        <h1 className="mt-1 font-display text-2xl font-bold tracking-wide text-ink sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, actions, children, className, bodyClass, sample }: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  /** Marks panels that show sample data (no backend module yet). */
  sample?: boolean;
}) {
  return (
    <section className={cn('panel animate-rise', className)}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
              {title}
              {sample && <SampleBadge />}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-dim">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn('p-5', bodyClass)}>{children}</div>
    </section>
  );
}

export function SampleBadge() {
  return (
    <span title="This module has no backend yet: the data is sample data, and changes stay in this browser." className="inline-flex items-center gap-1 rounded-full border border-amber/40 bg-amber/10 px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-amber">
      <FlaskConical className="h-3 w-3" /> Sample
    </span>
  );
}

export function SampleNotice({ module }: { module: string }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber/30 bg-amber/[0.06] px-4 py-3 text-sm text-amber">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        <b>{module}</b> has no backend module yet. Everything here is sample data and changes are kept in this browser only. The screens are
        ready to connect once the API exists.
      </p>
    </div>
  );
}

// ── Data display ────────────────────────────────────────────────────────

const ACCENTS = {
  cyan: { text: 'text-cyan', bg: 'bg-cyan/10', stroke: '#22E4FF' },
  violet: { text: 'text-violet-soft', bg: 'bg-violet/10', stroke: '#8B5CFF' },
  orange: { text: 'text-orange', bg: 'bg-orange/10', stroke: '#FF7A1A' },
  mint: { text: 'text-mint', bg: 'bg-mint/10', stroke: '#2EF2A0' },
  rose: { text: 'text-rose', bg: 'bg-rose/10', stroke: '#FF3D7F' },
  amber: { text: 'text-amber', bg: 'bg-amber/10', stroke: '#FFC24B' },
} as const;
export type Accent = keyof typeof ACCENTS;
export const accentColor = (a: Accent) => ACCENTS[a].stroke;

export function Sparkline({ values, accent = 'cyan', height = 34 }: { values: number[]; accent?: Accent; height?: number }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const w = 120;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, height - ((v - min) / (max - min || 1)) * (height - 4) - 2]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const id = `sp-${accent}-${values.length}`;
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-9 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={ACCENTS[accent].stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={ACCENTS[accent].stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={ACCENTS[accent].stroke} strokeWidth="1.6" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 4px ${ACCENTS[accent].stroke})` }} />
    </svg>
  );
}

export function StatCard({ label, value, icon, accent = 'cyan', delta, trend, hint, sample }: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  accent?: Accent;
  delta?: { value: string; up: boolean } | null;
  trend?: number[];
  hint?: string;
  sample?: boolean;
}) {
  const a = ACCENTS[accent];
  return (
    <div className="panel corner group animate-rise overflow-hidden p-4">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 label">
            {label} {sample && <span className="text-amber">·sample</span>}
          </p>
          <p className="mt-2 truncate font-display text-[1.65rem] font-bold leading-none text-ink">{value}</p>
        </div>
        {icon && <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', a.bg, a.text)}>{icon}</span>}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="text-xs">
          {delta && <span className={delta.up ? 'text-mint' : 'text-rose'}>{delta.up ? '▲' : '▼'} {delta.value}</span>}
          {hint && <span className="ml-1.5 text-ink-dim">{hint}</span>}
        </div>
        {trend && (
          <div className="w-28">
            <Sparkline values={trend} accent={accent} />
          </div>
        )}
      </div>
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'border-mint/40 bg-mint/10 text-mint',
  PENDING: 'border-amber/40 bg-amber/10 text-amber',
  SUSPENDED: 'border-orange/40 bg-orange/10 text-orange',
  BANNED: 'border-rose/40 bg-rose/10 text-rose',
  REJECTED: 'border-rose/40 bg-rose/10 text-rose',
  NEW: 'border-amber/40 bg-amber/10 text-amber',
  CONFIRMED: 'border-cyan/40 bg-cyan/10 text-cyan',
  SHIPPED: 'border-violet/40 bg-violet/10 text-violet-soft',
  DELIVERED: 'border-mint/40 bg-mint/10 text-mint',
  CANCELLED: 'border-ink-dim/40 bg-white/5 text-ink-dim',
  DELETED: 'border-ink-dim/40 bg-white/5 text-ink-dim',
  REVOKED: 'border-ink-dim/40 bg-white/5 text-ink-dim',
  EXPIRED: 'border-ink-dim/40 bg-white/5 text-ink-dim',
  PUBLISHED: 'border-mint/40 bg-mint/10 text-mint',
  DRAFT: 'border-ink-dim/40 bg-white/5 text-ink-muted',
  SCHEDULED: 'border-cyan/40 bg-cyan/10 text-cyan',
  REVIEW: 'border-amber/40 bg-amber/10 text-amber',
  OPEN: 'border-rose/40 bg-rose/10 text-rose',
  RESOLVED: 'border-mint/40 bg-mint/10 text-mint',
  ONGOING: 'border-cyan/40 bg-cyan/10 text-cyan',
  COMPLETED: 'border-violet/40 bg-violet/10 text-violet-soft',
  PAID: 'border-mint/40 bg-mint/10 text-mint',
  HEALTHY: 'border-mint/40 bg-mint/10 text-mint',
  APPROVED: 'border-mint/40 bg-mint/10 text-mint',
  LIVE: 'border-mint/40 bg-mint/10 text-mint',
  REMOVED: 'border-rose/40 bg-rose/10 text-rose',
  VERIFIED: 'border-mint/40 bg-mint/10 text-mint',
  DEGRADED: 'border-amber/40 bg-amber/10 text-amber',
  DOWN: 'border-rose/40 bg-rose/10 text-rose',
  DISABLED: 'border-ink-dim/40 bg-white/5 text-ink-dim',
  UNKNOWN: 'border-ink-dim/40 bg-white/5 text-ink-dim',
  AGREEMENT_MISSING: 'border-rose/40 bg-rose/10 text-rose',
  AGREEMENT_UNVERIFIED: 'border-amber/40 bg-amber/10 text-amber',
  AGREEMENT_EXPIRED: 'border-rose/40 bg-rose/10 text-rose',
  AGREEMENT_SCOPE: 'border-amber/40 bg-amber/10 text-amber',
  FAILED: 'border-rose/40 bg-rose/10 text-rose',
  REFUNDED: 'border-amber/40 bg-amber/10 text-amber',
  SENT: 'border-mint/40 bg-mint/10 text-mint',
  ON: 'border-mint/40 bg-mint/10 text-mint',
  OFF: 'border-ink-dim/40 bg-white/5 text-ink-dim',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]', STATUS_STYLE[status] ?? 'border-line bg-white/5 text-ink-muted')}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const style =
    role === 'ADMIN'
      ? 'border-rose/40 bg-rose/10 text-rose'
      : role === 'MODERATOR'
        ? 'border-violet/40 bg-violet/10 text-violet-soft'
        : role === 'MERCHANT'
          ? 'border-orange/40 bg-orange/10 text-orange'
          : role === 'CREATOR'
            ? 'border-violet/40 bg-violet/10 text-violet-soft'
          : 'border-cyan/30 bg-cyan/5 text-cyan';
  return <span className={cn('rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider', style)}>{role}</span>;
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(/[\s_.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      className="grid shrink-0 place-items-center rounded-xl font-display text-[0.7rem] font-bold text-void"
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${hue} 90% 62%), hsl(${(hue + 50) % 360} 85% 55%))` }}
    >
      {initials}
    </span>
  );
}

export function Progress({ value, accent = 'cyan' }: { value: number; accent?: Accent }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
      <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: ACCENTS[accent].stroke, boxShadow: `0 0 10px ${ACCENTS[accent].stroke}` }} />
    </div>
  );
}

export function KeyValue({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map(([k, v], i) => (
        <div key={i} className="min-w-0">
          <dt className="label">{k}</dt>
          <dd className="mt-1 truncate text-sm text-ink">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Empty({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      {icon && <div className="mb-1 grid h-12 w-12 place-items-center rounded-2xl border border-line bg-white/[0.03] text-ink-dim">{icon}</div>}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {hint && <p className="max-w-sm text-xs text-ink-dim">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-4 w-4 animate-spin', className)} />;
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 font-mono text-xs uppercase tracking-[0.2em] text-ink-dim">
      <Spinner className="text-cyan" /> {label}…
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose/40 bg-rose/10 px-4 py-3 text-sm text-rose">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-ghost btn-sm">
          Retry
        </button>
      )}
    </div>
  );
}

// ── Inputs ──────────────────────────────────────────────────────────────

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-dim">{hint}</span> : null}
    </label>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-40', checked ? 'border-cyan/60 bg-cyan/25 shadow-glow' : 'border-line bg-white/[0.04]')}
    >
      <span className={cn('absolute top-0.5 h-[18px] w-[18px] rounded-full transition-all', checked ? 'left-[22px] bg-cyan' : 'left-0.5 bg-ink-dim')} />
    </button>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface/70 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            'flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition',
            value === t.id ? 'bg-gradient-to-r from-cyan/20 to-violet/20 text-ink shadow-[inset_0_0_0_1px_rgba(34,228,255,.35)]' : 'text-ink-muted hover:text-ink',
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="rounded-md bg-white/10 px-1.5 font-mono text-[10px]">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Code boxes for one-time codes (paste-friendly). */
export function CodeInput({ length, value, onChange, onComplete, autoFocus, invalid }: {
  length: number;
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  autoFocus?: boolean;
  invalid?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        value={value}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        aria-label="Code"
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, length);
          onChange(v);
          if (v.length === length) onComplete?.(v);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
      <div className="flex justify-center gap-2.5" aria-hidden="true">
        {Array.from({ length }, (_, i) => {
          const filled = i < value.length;
          const active = i === Math.min(value.length, length - 1);
          return (
            <span
              key={i}
              className={cn(
                'grid h-14 w-12 place-items-center rounded-xl border font-display text-2xl font-bold transition',
                invalid ? 'border-rose/70 text-rose' : filled ? 'border-cyan/60 bg-cyan/10 text-ink shadow-glow' : active ? 'border-violet/60 bg-white/[0.03]' : 'border-line bg-white/[0.02]',
              )}
            >
              {value[i] ?? ''}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ── Overlays ────────────────────────────────────────────────────────────

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/75 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn('panel corner flex max-h-[90vh] w-full animate-rise flex-col', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="font-display text-[1rem] font-bold tracking-wide">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink-dim hover:bg-white/5 hover:text-ink" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-void/70 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside role="dialog" aria-modal="true" className={cn('flex h-full w-full animate-rise flex-col border-l border-line bg-base shadow-2xl', wide ? 'max-w-4xl' : 'max-w-xl')}>
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="min-w-0 font-display text-[1rem] font-bold">{title}</div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink-dim hover:bg-white/5 hover:text-ink" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

// ── Toasts & confirm ────────────────────────────────────────────────────

type ToastKind = 'ok' | 'error' | 'info';
const ToastCtx = createContext<(text: string, kind?: ToastKind) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; text: string; kind: ToastKind }[]>([]);
  const push = useCallback((text: string, kind: ToastKind = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((l) => [...l, { id, text, kind }]);
    window.setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cn('panel flex animate-rise items-center gap-2.5 px-4 py-3 text-sm', t.kind === 'error' ? 'border-rose/50' : t.kind === 'info' ? 'border-cyan/40' : 'border-mint/40')}>
            {t.kind === 'error' ? <AlertTriangle className="h-4 w-4 text-rose" /> : t.kind === 'info' ? <Info className="h-4 w-4 text-cyan" /> : <CheckCircle2 className="h-4 w-4 text-mint" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function ConfirmButton({ label, confirm, onConfirm, danger, className, disabled }: {
  label: ReactNode;
  confirm: string;
  onConfirm: () => Promise<unknown> | void;
  danger?: boolean;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" disabled={disabled} className={className ?? (danger ? 'btn-danger btn-sm' : 'btn-ghost btn-sm')} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Please confirm"
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              className={danger ? 'btn-danger' : 'btn-primary'}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Spinner />} Confirm
            </button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">{confirm}</p>
      </Modal>
    </>
  );
}

// ── Formatting ──────────────────────────────────────────────────────────

export const fmt = {
  num: (n: number) => new Intl.NumberFormat('en').format(n),
  compact: (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n),
  money: (n: number, currency = 'EGP') => `${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(n)} ${currency}`,
  date: (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso)) : '—'),
  dateTime: (iso: string | null | undefined) =>
    iso ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—',
  ago: (iso: string | null | undefined) => {
    if (!iso) return '—';
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  },
  duration: (seconds: number) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  },
};
