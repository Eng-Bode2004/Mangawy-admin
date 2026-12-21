import { useState } from 'react';
import { ChevronLeft, ChevronRight, LogOut, Plus, Search, Trash2, UserX, Users as UsersIcon, X } from 'lucide-react';
import { adminApi, errorText, type AdminUserRow } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { Avatar, ConfirmButton, Drawer, Empty, ErrorBox, Field, KeyValue, Loading, PageHeader, Panel, RoleBadge, Spinner, StatusBadge, fmt, useToast } from '@/components/ui';

const STATUSES = ['', 'ACTIVE', 'PENDING', 'SUSPENDED', 'BANNED', 'DELETED'];

function UserDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { me, can } = useAuth();
  const detail = useApi(() => adminApi.user(id), [id]);
  const sessions = useApi(() => adminApi.userSessions(id), [id]);
  const roles = useApi(adminApi.roles);
  const [reason, setReason] = useState('');
  const [newRole, setNewRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmName, setConfirmName] = useState('');
  const self = me?.user.id === id;

  const remove = async () => {
    try {
      const r = await adminApi.deleteUser(id);
      toast(`${r.username}'s account and all their data were deleted.`);
      onChanged();
      onClose();
    } catch (e) {
      toast(errorText(e), 'error');
    }
  };

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast(ok);
      await Promise.all([detail.reload(), sessions.reload()]);
      onChanged();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const d = detail.data;
  return (
    <Drawer
      open
      onClose={onClose}
      title={
        d ? (
          <span className="flex items-center gap-3">
            <Avatar name={d.profile?.displayName ?? d.user.username} />
            <span>
              {d.profile?.displayName ?? d.user.username}
              <span className="block font-mono text-xs font-normal text-ink-dim">@{d.user.username}</span>
            </span>
          </span>
        ) : (
          'User'
        )
      }
    >
      {detail.loading && !d ? (
        <Loading />
      ) : detail.error ? (
        <ErrorBox message={detail.error} onRetry={detail.reload} />
      ) : (
        d && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={d.user.accountStatus} />
              {d.roles.map((r) => (
                <RoleBadge key={r} role={r} />
              ))}
              {self && <span className="chip">This is you</span>}
            </div>
            <KeyValue
              items={[
                ['Email', d.user.email ?? '—'],
                ['Email verified', d.user.emailVerified ? `Yes · ${fmt.date(d.user.emailVerifiedAt)}` : 'No'],
                ['Joined', fmt.dateTime(d.user.createdAt)],
                ['Last sign-in', fmt.ago(d.user.lastLoginAt)],
                ['Country', d.profile?.countryCode ?? '—'],
                ['Active sessions', d.activeSessions],
                ['Sign-in methods', d.identities.map((i) => i.provider).join(', ') || '—'],
                ['Profile', d.profile?.profileVisibility ?? '—'],
              ]}
            />

            {can('users:update_status') && !self && (
              <Panel title="Account status">
                <Field label="Reason (saved in the audit log)">
                  <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. spam, harassment report #1043" />
                </Field>
                <div className="mt-3 flex flex-wrap gap-2">
                  {d.user.accountStatus !== 'ACTIVE' && (
                    <button className="btn-ghost btn-sm" disabled={busy} onClick={() => act(() => adminApi.setStatus(id, 'ACTIVE', reason || undefined), 'Account reactivated.')}>
                      Reactivate
                    </button>
                  )}
                  {d.user.accountStatus !== 'SUSPENDED' && (
                    <ConfirmButton label="Suspend" confirm="Suspending signs the person out everywhere and blocks sign-in until reactivated." onConfirm={() => act(() => adminApi.setStatus(id, 'SUSPENDED', reason || undefined), 'Account suspended.')} />
                  )}
                  {d.user.accountStatus !== 'BANNED' && (
                    <ConfirmButton danger label={<><UserX className="h-3.5 w-3.5" /> Ban</>} confirm="Banning signs the person out and permanently blocks this account." onConfirm={() => act(() => adminApi.setStatus(id, 'BANNED', reason || undefined), 'Account banned.')} />
                  )}
                  {can('sessions:revoke_any') && (
                    <ConfirmButton label={<><LogOut className="h-3.5 w-3.5" /> Sign out everywhere</>} confirm="Sign this person out of every device?" onConfirm={() => act(() => adminApi.signOutUser(id), 'Signed out of all devices.')} />
                  )}
                </div>
              </Panel>
            )}

            {can('users:update_status') && !self && (
              <Panel title="Delete account">
                <p className="text-sm text-ink-muted">
                  Deletes this account for good: sign-in methods, profile and picture, settings, devices, watch progress and history, content access, and their shop with its products. Open orders are cancelled, and sales already made stay in the numbers without the customer’s details. It can’t be undone. Episodes or files this person uploaded stay. The admin log keeps a record.
                </p>
                <Field label={`Type ${d.user.username} to confirm`}>
                  <input className="input" value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={d.user.username} autoComplete="off" />
                </Field>
                <div className="mt-3">
                  <ConfirmButton
                    danger
                    disabled={confirmName.trim() !== d.user.username}
                    label={<><Trash2 className="h-3.5 w-3.5" /> Delete account forever</>}
                    confirm={`Delete ${d.user.username}${d.user.email ? ` (${d.user.email})` : ''} and everything tied to it? This can’t be undone.`}
                    onConfirm={remove}
                  />
                </div>
              </Panel>
            )}

            {can('roles:assign') && (
              <Panel title="Roles">
                <div className="flex flex-wrap gap-2">
                  {d.roles.map((r) => (
                    <span key={r} className="chip">
                      <RoleBadge role={r} />
                      {r !== 'USER' && !(self && r === 'ADMIN') && (
                        <button className="text-ink-dim hover:text-rose" aria-label={`Remove ${r}`} disabled={busy} onClick={() => act(() => adminApi.revokeRole(id, r), `${r} removed.`)}>
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <select className="input max-w-[220px]" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                    <option value="">Add a role…</option>
                    {roles.data?.items.filter((r) => r.isActive && !d.roles.includes(r.name)).map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn-primary btn-sm"
                    disabled={!newRole || busy}
                    onClick={() =>
                      act(async () => {
                        await adminApi.grantRole(id, newRole);
                        setNewRole('');
                      }, `${newRole} granted.`)
                    }
                  >
                    {busy ? <Spinner /> : <Plus className="h-3.5 w-3.5" />} Grant
                  </button>
                </div>
              </Panel>
            )}

            <Panel title="Sign-in history" subtitle="Latest 30 sessions">
              {sessions.loading && !sessions.data ? (
                <Loading />
              ) : (
                <ul className="divide-y divide-line/60">
                  {sessions.data?.items.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate">
                          {s.deviceName ?? s.browser ?? 'Unknown device'} {s.kind === 'ADMIN' && <span className="ml-1 font-mono text-[10px] text-violet-soft">DASHBOARD</span>}
                        </p>
                        <p className="font-mono text-[11px] text-ink-dim">
                          {s.ipAddress ?? '—'} · {fmt.dateTime(s.createdAt)} · used {fmt.ago(s.lastUsedAt)}
                        </p>
                      </div>
                      <StatusBadge status={s.status ?? 'ACTIVE'} />
                    </li>
                  ))}
                  {!sessions.data?.items.length && <li className="py-4 text-center text-sm text-ink-dim">No sessions.</li>}
                </ul>
              )}
            </Panel>
          </div>
        )
      )}
    </Drawer>
  );
}

export default function Users() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const q = useDebounced(search, 300);
  const roles = useApi(adminApi.roles);
  const list = useApi(() => adminApi.users({ page, limit: 20, search: q || undefined, status: status || undefined, role: role || undefined }), [page, q, status, role]);
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.limit)) : 1;

  return (
    <>
      <PageHeader kicker="People" title="Users" description="Every Mangawy account. Open a user to change status, roles or see their sign-ins." />
      <Panel bodyClass="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
            <input
              className="input pl-9"
              placeholder="Search username, email or name…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s || 'All statuses'}
              </option>
            ))}
          </select>
          <select className="input w-auto" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Role">
            <option value="">All roles</option>
            {roles.data?.items.map((r) => (
              <option key={r.id} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
          <span className="ml-auto font-mono text-xs text-ink-dim">{list.data ? `${fmt.num(list.data.total)} users` : ''}</span>
        </div>
        {list.error ? (
          <div className="p-4">
            <ErrorBox message={list.error} onRetry={list.reload} />
          </div>
        ) : list.loading && !list.data ? (
          <Loading />
        ) : !list.data?.items.length ? (
          <Empty icon={<UsersIcon className="h-5 w-5" />} title="No users match" hint="Try another search or filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Roles</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((u: AdminUserRow) => (
                  <tr key={u.id} className="table-row cursor-pointer" onClick={() => setOpen(u.id)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.displayName} size={32} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{u.displayName}</p>
                          <p className="truncate font-mono text-[11px] text-ink-dim">@{u.username}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">
                      {u.email ?? '—'} {u.emailVerified && <span className="text-mint" title="Verified">✓</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <RoleBadge key={r} role={r} />
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={u.accountStatus} />
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{fmt.date(u.createdAt)}</td>
                    <td className="px-4 py-3 text-ink-muted">{fmt.ago(u.lastLoginAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-dim">
          <span>
            Page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </Panel>
      {open && <UserDrawer id={open} onClose={() => setOpen(null)} onChanged={list.reload} />}
    </>
  );
}
