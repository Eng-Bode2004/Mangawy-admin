import { Link } from 'react-router-dom';
import { Copy, Fingerprint, KeyRound, Lock, ShieldAlert, ShieldCheck, UserCog } from 'lucide-react';
import { adminApi, meApi } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Avatar, ErrorBox, KeyValue, Loading, PageHeader, Panel, RoleBadge, StatCard, StatusBadge, fmt, useToast } from '@/components/ui';
import { SAMPLE } from '@/lib/sample';

export default function Security() {
  const toast = useToast();
  const health = useApi(adminApi.health);
  const sec = useApi(meApi.security);
  const admins = useApi(async () => {
    const [a, m] = await Promise.all([adminApi.users({ role: 'ADMIN', limit: 50 }), adminApi.users({ role: 'MODERATOR', limit: 50 })]);
    const seen = new Set<string>();
    return [...a.items, ...m.items].filter((u) => !seen.has(u.id) && seen.add(u.id));
  });
  const failed = useApi(() => adminApi.audit({ action: 'admin.login_failed', limit: 10 }));

  if (health.error) return <ErrorBox message={health.error} onRetry={health.reload} />;
  if (!health.data || !sec.data) return <Loading />;
  const s = health.data.security;

  return (
    <>
      <PageHeader kicker="System" title="Security" description="Who can reach the dashboard, how sign-in is protected, and recent failed attempts." />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Your 2FA" value={sec.data.twoFactorEnabled ? 'On' : 'Off'} icon={sec.data.twoFactorEnabled ? <ShieldCheck className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />} accent={sec.data.twoFactorEnabled ? 'mint' : 'amber'} hint={sec.data.twoFactorEnabled ? `${sec.data.recoveryCodesLeft} recovery codes` : 'Turn it on in Settings'} />
          <StatCard label="Dashboard staff" value={admins.data?.length ?? '…'} icon={<UserCog className="h-5 w-5" />} accent="violet" hint="Admins + moderators" />
          <StatCard label="Failed sign-ins" value={failed.data?.total ?? '…'} icon={<Fingerprint className="h-5 w-5" />} accent="rose" hint="All time, dashboard" />
          <StatCard label="Lockout" value={`${s.lockAfterFailures} tries`} icon={<Lock className="h-5 w-5" />} accent="cyan" hint={`then ${s.lockMinutes} min lock`} />
        </div>

        {!sec.data.twoFactorEnabled && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber/40 bg-amber/[0.07] px-4 py-3 text-sm text-amber">
            <ShieldAlert className="h-4 w-4" /> Your account doesn’t have two-factor authentication yet.
            <Link to="/settings" className="btn-ghost btn-sm ml-auto">Turn on 2FA</Link>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Sign-in policy">
            <KeyValue items={[
              ['Dashboard sign-in', 'Password → email code → 2FA (if on)'],
              ['Owner email(s)', s.adminEmails.join(', ')],
              ['Access token', `${s.accessTokenMinutes} minutes`],
              ['Dashboard session', '12 hours, no extension'],
              ['App refresh token', `${s.refreshTokenDays} days`],
              ['Password hashing', 'Argon2id'],
            ]} />
          </Panel>
          <Panel title="Recent failed dashboard sign-ins" actions={<Link to="/audit" className="text-xs text-cyan hover:underline">Audit log</Link>}>
            {!failed.data ? <Loading /> : failed.data.items.length === 0 ? <p className="py-6 text-center text-sm text-ink-dim">None. 🎉</p> : (
              <ul className="divide-y divide-line/60 text-sm">
                {failed.data.items.map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="font-mono text-xs">{String(f.details.email ?? '—')} <span className="text-rose">{String(f.details.reason ?? '')}</span></span>
                    <span className="font-mono text-[11px] text-ink-dim">{f.ipAddress ?? '—'} · {fmt.ago(f.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Dashboard staff" subtitle="Accounts with ADMIN or MODERATOR. Change roles from Users or Roles & Access.">
          {!admins.data ? <Loading /> : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {admins.data.map((u) => (
                <li key={u.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface/50 p-3">
                  <Avatar name={u.displayName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u.displayName}</p>
                    <p className="truncate font-mono text-[11px] text-ink-dim">{u.email ?? `@${u.username}`} · {fmt.ago(u.lastLoginAt)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {u.roles.filter((r) => r !== 'USER').map((r) => <RoleBadge key={r} role={r} />)}
                    <StatusBadge status={u.accountStatus} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-cyan" /> API keys</span>} sample subtitle="Key management isn’t in the backend yet.">
          <table className="w-full text-sm">
            <thead><tr className="table-head"><th className="py-2">Name</th><th>Key</th><th>Scopes</th><th>Last used</th><th /></tr></thead>
            <tbody>
              {SAMPLE.apiKeys.map((k) => (
                <tr key={k.id} className="table-row">
                  <td className="py-2.5">{k.name}</td>
                  <td className="font-mono text-xs text-ink-muted">{k.prefix}••••••••</td>
                  <td>{k.scopes.map((sc) => <span key={sc} className="chip mr-1">{sc}</span>)}</td>
                  <td className="text-ink-muted">{fmt.ago(k.lastUsed)}</td>
                  <td className="text-right"><button className="btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(k.prefix); toast('Key prefix copied.', 'info'); }} aria-label="Copy"><Copy className="h-3.5 w-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
