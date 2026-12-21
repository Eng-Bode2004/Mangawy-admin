import { Link } from 'react-router-dom';
import { Activity, BadgeCheck, BookOpen, Clapperboard, Radio, Store, ShieldAlert, UserPlus, Users, Zap } from 'lucide-react';
import { adminApi, shopsApi } from '@/lib/api';
import { useApi, useTick } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { AreaGlow, BarsGlow, Donut } from '@/components/charts';
import { Avatar, ErrorBox, Loading, PageHeader, Panel, StatCard, StatusBadge, fmt } from '@/components/ui';
import { SAMPLE } from '@/lib/sample';

const ACTION_TEXT: Record<string, string> = {
  'admin.login': 'signed in to the dashboard',
  'admin.login_failed': 'failed dashboard sign-in',
  'user.status': 'changed a user’s status',
  'user.sessions_revoked': 'signed a user out everywhere',
  'role.grant': 'granted a role',
  'role.revoke': 'removed a role',
  'role.create': 'created a role',
  'role.update': 'updated a role',
  'role.delete': 'deleted a role',
  'shop.approve': 'approved a shop',
  'shop.reject': 'rejected a shop',
  'shop.suspend': 'suspended a shop',
  'security.2fa_enabled': 'turned on 2FA',
  'security.2fa_disabled': 'turned off 2FA',
};
export const actionText = (a: string) => ACTION_TEXT[a] ?? a;

function LiveFeed() {
  const tick = useTick(15000);
  const { data } = useApi(() => adminApi.audit({ limit: 8 }), [tick]);
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <Radio className="h-4 w-4 animate-pulse-dot text-rose" /> Live admin activity
        </span>
      }
      subtitle="Refreshes every 15 seconds"
      actions={<Link to="/audit" className="text-xs text-cyan hover:underline">Full log</Link>}
    >
      {!data ? (
        <Loading />
      ) : data.items.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-dim">No admin activity yet.</p>
      ) : (
        <ul className="space-y-3">
          {data.items.map((i) => (
            <li key={i.id} className="flex items-start gap-3 text-sm">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${i.action.includes('failed') ? 'bg-rose' : i.action.startsWith('security') ? 'bg-violet' : 'bg-cyan'}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  <b>{i.actorName ?? 'Someone'}</b> <span className="text-ink-muted">{actionText(i.action)}</span>
                </p>
                <p className="font-mono text-[11px] text-ink-dim">
                  {fmt.ago(i.createdAt)} · {i.ipAddress ?? '—'}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function Overview() {
  const { me } = useAuth();
  const shops = useApi(() => shopsApi.stats(30)).data;
  const { data, error, loading, reload } = useApi(adminApi.overview);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <PageHeader
        kicker="Command · Overview"
        title={`${greet}, ${me?.profile?.displayName ?? me?.user.username}`}
        description="Live numbers from the Mangawy backend: accounts, activity and sign-ins. Tiles marked “sample” are sample data until those modules have an API."
        actions={
          <button className="btn-ghost btn-sm" onClick={reload}>
            <Activity className="h-3.5 w-3.5" /> Refresh
          </button>
        }
      />
      {loading && !data ? (
        <Loading />
      ) : error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : (
        data && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Total users" value={fmt.num(data.users.total)} icon={<Users className="h-5 w-5" />} accent="cyan" trend={data.signups.map((s) => s.count)} hint={`+${data.users.new30Days} in 30 days`} />
              <StatCard label="Daily active" value={fmt.num(data.users.dau)} icon={<Zap className="h-5 w-5" />} accent="violet" hint={`WAU ${fmt.num(data.users.wau)} · MAU ${fmt.num(data.users.mau)}`} />
              <StatCard label="New today" value={fmt.num(data.users.newToday)} icon={<UserPlus className="h-5 w-5" />} accent="mint" hint={`${data.users.new7Days} this week`} />
              <StatCard
                label="Verified emails"
                value={data.users.total ? `${Math.round((data.users.verified / data.users.total) * 100)}%` : '—'}
                icon={<BadgeCheck className="h-5 w-5" />}
                accent="orange"
                hint={`${fmt.num(data.users.activeSessions)} active sessions`}
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Panel title="Signups" subtitle="New accounts per day, last 30 days" className="xl:col-span-2">
                <AreaGlow data={data.signups.map((s) => ({ day: s.date.slice(5), count: s.count }))} x="day" series={[{ key: 'count', name: 'Signups' }]} />
              </Panel>
              <LiveFeed />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="Account status">
                <Donut
                  data={Object.entries(data.users.byStatus).map(([name, value]) => ({ name, value }))}
                  center={{ value: fmt.compact(data.users.total), label: 'accounts' }}
                />
              </Panel>
              <Panel title="Roles">
                <BarsGlow data={data.roles} x="role" y="count" name="Users" horizontal colorful height={220} />
              </Panel>
              <Panel title="Newest users" actions={<Link to="/users" className="text-xs text-cyan hover:underline">All users</Link>}>
                <ul className="space-y-3">
                  {data.recentUsers.map((u) => (
                    <li key={u.id} className="flex items-center gap-3">
                      <Avatar name={u.displayName} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{u.displayName}</p>
                        <p className="truncate font-mono text-[11px] text-ink-dim">@{u.username} · {fmt.ago(u.createdAt)}</p>
                      </div>
                      <StatusBadge status={u.accountStatus} />
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard sample label="Anime titles" value={fmt.num(SAMPLE.anime.length)} icon={<Clapperboard className="h-5 w-5" />} accent="cyan" hint={`${SAMPLE.anime.reduce((s, a) => s + a.episodes, 0)} episodes`} />
              <StatCard sample label="Manga titles" value={fmt.num(SAMPLE.manga.length)} icon={<BookOpen className="h-5 w-5" />} accent="violet" hint={`${SAMPLE.manga.reduce((s, a) => s + a.episodes, 0)} chapters`} />
              <Link to="/shops" className="block" aria-label="Shops">
                <StatCard
                  label="Shop sales (30d)"
                  value={shops ? fmt.money(shops.period.revenue) : '—'}
                  icon={<Store className="h-5 w-5" />}
                  accent="orange"
                  trend={shops?.series.map((d) => d.revenue)}
                  hint={shops ? (shops.shops.pending ? `${fmt.num(shops.shops.pending)} waiting for approval` : `open shops: ${fmt.num(shops.shops.verified)}`) : undefined}
                />
              </Link>
              <StatCard sample label="Open reports" value={SAMPLE.reports.filter((r) => r.status === 'OPEN').length} icon={<ShieldAlert className="h-5 w-5" />} accent="rose" hint="Community queue" />
            </div>
          </div>
        )
      )}
    </>
  );
}
