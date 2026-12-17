import { RefreshCw, ShieldOff } from 'lucide-react';

/** Shown instead of the whole dashboard when this network is not on the admin IP allow-list. */
export default function Blocked({ ip, onRetry }: { ip: string | null; onRetry: () => void }) {
  return (
    <div className="hud-grid relative grid min-h-screen place-items-center overflow-hidden px-5">
      <div className="absolute -left-40 top-1/4 h-[420px] w-[420px] rounded-full bg-rose/15 blur-[120px]" />
      <div className="relative w-full max-w-md rounded-2xl border border-rose/30 bg-panel/80 p-8 text-center backdrop-blur">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose/10 text-rose">
          <ShieldOff className="h-7 w-7" />
        </span>
        <h1 className="mt-5 font-display text-2xl font-bold text-ink">Admin access blocked</h1>
        <p className="mt-2 text-sm text-ink-muted">The Mangawy admin dashboard can’t be used from this network.</p>
        {ip && (
          <p className="mt-4 text-sm text-ink-dim">
            Your IP: <span className="font-mono text-ink">{ip}</span>
          </p>
        )}
        <p className="mt-4 text-xs text-ink-dim">Use a network an admin has allowed in Settings → Admin IP access.</p>
        <button className="btn-ghost btn-sm mx-auto mt-6" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> Try again
        </button>
      </div>
    </div>
  );
}
