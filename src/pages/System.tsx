import { Activity, Cpu, Database, HardDrive, Mail, RefreshCw, Server, Timer } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { useApi, useTick } from '@/lib/hooks';
import { BarsGlow } from '@/components/charts';
import { ErrorBox, KeyValue, Loading, PageHeader, Panel, Progress, StatCard, StatusBadge, fmt } from '@/components/ui';
import { SAMPLE } from '@/lib/sample';

export default function System() {
  const tick = useTick(30000);
  const { data: h, error, loading, reload } = useApi(adminApi.health, [tick]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !h) return <Loading />;
  if (!h) return null;
  const cols = Object.entries(h.database.collections).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  return (
    <>
      <PageHeader
        kicker="System"
        title="System Health"
        description="Live status of the API server, database and email. Refreshes every 30 seconds."
        actions={<button className="btn-ghost btn-sm" onClick={reload}><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>}
      />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="API status" value={h.status === 'ok' ? 'Online' : 'Degraded'} icon={<Server className="h-5 w-5" />} accent={h.status === 'ok' ? 'mint' : 'rose'} hint={h.environment} />
          <StatCard label="Uptime" value={fmt.duration(h.uptimeSeconds)} icon={<Timer className="h-5 w-5" />} accent="cyan" hint={`since ${fmt.dateTime(h.startedAt)}`} />
          <StatCard label="DB ping" value={h.database.pingMs !== null ? `${h.database.pingMs} ms` : '—'} icon={<Database className="h-5 w-5" />} accent={h.database.ok ? 'violet' : 'rose'} hint={h.database.name ?? ''} />
          <StatCard label="Memory (RSS)" value={`${h.memory.rssMb} MB`} icon={<Cpu className="h-5 w-5" />} accent="orange" hint={`heap ${h.memory.heapUsedMb}/${h.memory.heapTotalMb} MB`} />
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel title="Runtime" className="lg:col-span-1">
            <KeyValue items={[
              ['Bun', h.runtime.bun ?? '—'],
              ['Node API', h.runtime.node],
              ['Platform', h.runtime.platform],
              ['Database size', h.database.sizeBytes ? `${(h.database.sizeBytes / 1048576).toFixed(1)} MB` : '—'],
              ['Audit entries', fmt.num(h.auditEntries)],
              ['Collections', cols.length],
            ]} />
            <div className="mt-5">
              <p className="label mb-2">Heap use</p>
              <Progress value={(h.memory.heapUsedMb / Math.max(1, h.memory.heapTotalMb)) * 100} accent="orange" />
            </div>
          </Panel>
          <Panel title="Documents per collection" className="lg:col-span-2">
            <BarsGlow data={cols} x="name" y="count" name="Documents" horizontal height={Math.max(220, cols.length * 26)} colorful />
          </Panel>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title={<span className="flex items-center gap-2"><Mail className="h-4 w-4 text-cyan" /> Email (SMTP)</span>}>
            <KeyValue items={[
              ['Status', <StatusBadge key="s" status={h.mail.configured ? 'ON' : 'OFF'} />],
              ['Host', h.mail.host ?? 'Not set (codes are only logged)'],
              ['Sender', h.mail.from],
            ]} />
          </Panel>
          <Panel title={<span className="flex items-center gap-2"><HardDrive className="h-4 w-4 text-cyan" /> Backups</span>} sample>
            <ul className="divide-y divide-line/60 text-sm">
              {SAMPLE.backups.map((b) => (
                <li key={b.id} className="flex items-center justify-between py-2.5">
                  <span>{b.kind} <span className="text-ink-dim">· {fmt.date(b.at)} · {b.sizeMb} MB</span></span>
                  <StatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
        <p className="flex items-center gap-2 text-xs text-ink-dim"><Activity className="h-3.5 w-3.5" /> Backups run on your database host; connect its API here when ready.</p>
      </div>
    </>
  );
}
