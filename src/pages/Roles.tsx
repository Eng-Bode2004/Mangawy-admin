import { useEffect, useMemo, useState } from 'react';
import { KeyRound, Lock, Plus, Save, Trash2 } from 'lucide-react';
import { adminApi, errorText, type PermissionDto, type RoleDto } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { ConfirmButton, ErrorBox, Field, Loading, Modal, PageHeader, Panel, RoleBadge, Spinner, Toggle, cn, useToast } from '@/components/ui';

function PermissionGrid({ all, value, onChange, locked }: { all: PermissionDto[]; value: Set<string>; onChange: (v: Set<string>) => void; locked: boolean }) {
  const groups = useMemo(() => {
    const m = new Map<string, PermissionDto[]>();
    for (const p of all) m.set(p.resource, [...(m.get(p.resource) ?? []), p]);
    return [...m.entries()];
  }, [all]);
  const flip = (name: string) => {
    const next = new Set(value);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    onChange(next);
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {groups.map(([resource, perms]) => (
        <div key={resource} className="rounded-xl border border-line bg-surface/50 p-3">
          <p className="label mb-2">{resource}</p>
          <ul className="space-y-1.5">
            {perms.map((p) => (
              <li key={p.id}>
                <label className={cn('flex cursor-pointer items-start gap-2.5 text-sm', locked && 'cursor-not-allowed opacity-70')}>
                  <input type="checkbox" className="mt-0.5 accent-cyan" checked={value.has(p.name)} disabled={locked} onChange={() => flip(p.name)} />
                  <span>
                    <span className="font-mono text-xs text-cyan">{p.name}</span>
                    <span className="block text-xs text-ink-dim">{p.description}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function Roles() {
  const toast = useToast();
  const { can } = useAuth();
  const roles = useApi(adminApi.roles);
  const perms = useApi(adminApi.permissions);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const manage = can('roles:manage');

  const role: RoleDto | undefined = roles.data?.items.find((r) => r.id === selected) ?? roles.data?.items[0];
  useEffect(() => {
    if (role) {
      setDraft(new Set(role.permissions ?? []));
      setDesc(role.description);
    }
  }, [role?.id, roles.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast(ok);
      await roles.reload();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (roles.error || perms.error) return <ErrorBox message={roles.error ?? perms.error!} onRetry={() => { roles.reload(); perms.reload(); }} />;
  if (!roles.data || !perms.data) return <Loading />;

  const dirty = role && (desc !== role.description || [...draft].sort().join() !== [...(role.permissions ?? [])].sort().join());
  const locked = !manage || role?.name === 'ADMIN';

  return (
    <>
      <PageHeader
        kicker="People · RBAC"
        title="Roles & Access"
        description="What each role can do. ADMIN always has every permission; dashboard access needs admin:access."
        actions={manage && (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New role
          </button>
        )}
      />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Panel title="Roles" bodyClass="p-2">
          <ul className="space-y-1">
            {roles.data.items.map((r) => (
              <li key={r.id}>
                <button
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', role?.id === r.id ? 'bg-cyan/10 shadow-[inset_0_0_0_1px_rgba(34,228,255,.3)]' : 'hover:bg-white/[0.04]')}
                  onClick={() => setSelected(r.id)}
                >
                  <KeyRound className={cn('h-4 w-4', r.isActive ? 'text-cyan' : 'text-ink-dim')} />
                  <span className="flex-1">
                    <RoleBadge role={r.name} />
                    <span className="mt-1 block text-[11px] text-ink-dim">{r.permissions?.length ?? 0} permissions{!r.isActive && ' · off'}</span>
                  </span>
                  {r.isSystem && <Lock className="h-3.5 w-3.5 text-ink-dim" aria-label="Built-in" />}
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        {role && (
          <Panel
            title={<span className="flex items-center gap-2"><RoleBadge role={role.name} /> {role.isSystem && <span className="chip">Built-in</span>}</span>}
            actions={
              manage && (
                <>
                  {role.name !== 'ADMIN' && role.name !== 'USER' && (
                    <span className="flex items-center gap-2 text-xs text-ink-muted">
                      Active <Toggle checked={role.isActive} disabled={busy} onChange={(v) => run(() => adminApi.updateRole(role.id, { isActive: v }), v ? 'Role turned on.' : 'Role turned off.')} label="Active" />
                    </span>
                  )}
                  {!role.isSystem && (
                    <ConfirmButton danger label={<Trash2 className="h-3.5 w-3.5" />} confirm={`Delete ${role.name}? Users lose it immediately.`} onConfirm={() => run(async () => { await adminApi.deleteRole(role.id); setSelected(null); }, 'Role deleted.')} />
                  )}
                </>
              )
            }
          >
            <Field label="Description">
              <input className="input" value={desc} disabled={!manage} onChange={(e) => setDesc(e.target.value)} />
            </Field>
            <div className="my-5 flex items-center justify-between">
              <p className="label">
                Permissions · {draft.size}/{perms.data.items.length}
              </p>
              {role.name === 'ADMIN' && <span className="text-xs text-ink-dim">ADMIN always has everything.</span>}
            </div>
            <PermissionGrid all={perms.data.items} value={draft} onChange={setDraft} locked={locked} />
            {manage && (
              <div className="mt-5 flex justify-end">
                <button
                  className="btn-primary"
                  disabled={!dirty || busy}
                  onClick={() => run(() => adminApi.updateRole(role.id, role.name === 'ADMIN' ? { description: desc } : { description: desc, permissions: [...draft] }), 'Role saved.')}
                >
                  {busy ? <Spinner /> : <Save className="h-4 w-4" />} Save changes
                </button>
              </div>
            )}
          </Panel>
        )}
      </div>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New role"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!newName || busy}
              onClick={() =>
                run(async () => {
                  const r = await adminApi.createRole({ name: newName, description: newDesc || undefined, permissions: [] });
                  setSelected(r.id);
                  setCreating(false);
                  setNewName('');
                  setNewDesc('');
                }, 'Role created. Now pick its permissions.')
              }
            >
              {busy && <Spinner />} Create
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name" hint="Capital letters, numbers and underscores, e.g. CONTENT_EDITOR.">
            <input className="input font-mono uppercase" value={newName} onChange={(e) => setNewName(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))} autoFocus />
          </Field>
          <Field label="Description">
            <input className="input" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </>
  );
}
