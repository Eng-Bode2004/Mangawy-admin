import { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ScrollText } from 'lucide-react';
import { adminApi, type AuditItem } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Empty, ErrorBox, Loading, PageHeader, Panel, fmt, cn } from '@/components/ui';
import { actionText } from './Overview';

const ACTIONS = ['', 'admin.login', 'admin.login_failed', 'user.status', 'user.sessions_revoked', 'role.grant', 'role.revoke', 'role.create', 'role.update', 'role.delete', 'security.2fa_enabled', 'security.2fa_disabled'];

const tone = (a: string) => (a.includes('failed') || a.includes('delete') || a.includes('disabled') ? 'text-rose' : a.startsWith('security') ? 'text-violet-soft' : a.startsWith('role') ? 'text-orange' : 'text-cyan');

function exportCsv(items: AuditItem[]) {
  const rows = [['time', 'actor', 'action', 'target_type', 'target_id', 'ip', 'details']];
  for (const i of items) rows.push([i.createdAt, i.actorName ?? '', i.action, i.targetType ?? '', i.targetId ?? '', i.ipAddress ?? '', JSON.stringify(i.details)]);
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `mangawy-audit-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Audit() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const { data, error, loading, reload } = useApi(() => adminApi.audit({ page, limit: 30, action: action || undefined }), [page, action]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <>
      <PageHeader
        kicker="System"
        title="Audit Log"
        description="Every action taken from the dashboard: who, what, when and from where. Entries can’t be edited or deleted."
        actions={data && <button className="btn-ghost btn-sm" onClick={() => exportCsv(data.items)}><Download className="h-3.5 w-3.5" /> Export page (CSV)</button>}
      />
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <select className="input w-auto" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Action">
            {ACTIONS.map((a) => <option key={a} value={a}>{a ? `${a} — ${actionText(a)}` : 'All actions'}</option>)}
          </select>
          <span className="ml-auto font-mono text-xs text-ink-dim">{data ? `${fmt.num(data.total)} entries` : ''}</span>
        </div>
        {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : loading && !data ? <Loading /> : !data?.items.length ? (
          <Empty icon={<ScrollText className="h-5 w-5" />} title="No entries" />
        ) : (
          <ul className="divide-y divide-line/60">
            {data.items.map((i) => (
              <li key={i.id}>
                <button className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm hover:bg-white/[0.025]" onClick={() => setOpen(open === i.id ? null : i.id)}>
                  <span className="w-28 shrink-0 font-mono text-[11px] text-ink-dim">{fmt.dateTime(i.createdAt)}</span>
                  <span className={cn('w-44 shrink-0 font-mono text-xs', tone(i.action))}>{i.action}</span>
                  <span className="min-w-0 flex-1 truncate"><b>{i.actorName ?? 'Unknown'}</b> <span className="text-ink-muted">{actionText(i.action)}</span>{i.targetType && <span className="text-ink-dim"> · {i.targetType}</span>}</span>
                  <span className="hidden font-mono text-[11px] text-ink-dim md:inline">{i.ipAddress ?? '—'}</span>
                </button>
                {open === i.id && (
                  <pre className="mx-4 mb-3 overflow-x-auto rounded-xl border border-line bg-surface p-3 font-mono text-xs text-ink-muted">
                    {JSON.stringify({ target: i.targetId, details: i.details, userAgent: i.userAgent }, null, 2)}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-dim">
          <span>Page {page} of {pages}</span>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
            <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </Panel>
    </>
  );
}
