import { useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Download, FileSignature, Plus, Power, Radio, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { errorText, streamingApi, type AniListItem, type ProviderDto } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { ConfirmButton, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Panel, StatusBadge, Tabs, Toggle, cn, fmt, useToast } from '@/components/ui';

type Tab = 'providers' | 'licenses' | 'catalog' | 'anilist' | 'failures';

export default function Streaming() {
  const [tab, setTab] = useState<Tab>('providers');
  return (
    <>
      <PageHeader
        kicker="Content"
        title="Streaming"
        description="Who may stream what, where. A provider streams only with a verified, current, commercial distribution agreement and an active license for the title in the viewer's country."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'providers', label: 'Providers' },
          { id: 'licenses', label: 'Licenses' },
          { id: 'catalog', label: 'Catalogue' },
          { id: 'anilist', label: 'AniList import' },
          { id: 'failures', label: 'Failures & metrics' },
        ]}
      />
      <div className="mt-5">
        {tab === 'providers' && <Providers />}
        {tab === 'licenses' && <Licenses />}
        {tab === 'catalog' && <CatalogTab />}
        {tab === 'anilist' && <AniList />}
        {tab === 'failures' && <Failures />}
      </div>
    </>
  );
}

// ── Providers ────────────────────────────────────────────────────────────

function Providers() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi(() => streamingApi.providers(), []);
  const [agreementFor, setAgreementFor] = useState<ProviderDto | null>(null);
  const [creating, setCreating] = useState(false);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
    } catch (e) {
      toast(errorText(e));
    }
    await reload();
  };

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  return (
    <Panel
      title="Content providers"
      subtitle="Adapters: Mangawy storage (files Mangawy hosts) or a licensed partner origin. Unlicensed sources cannot be added."
      actions={<button className="btn-primary btn-sm" onClick={() => setCreating(true)}><Plus className="h-3.5 w-3.5" /> Add licensed origin</button>}
      bodyClass="p-0"
    >
      {!data?.items.length ? (
        <Empty icon={<Radio className="h-5 w-5" />} title="No providers yet" />
      ) : (
        <ul className="divide-y divide-line/60">
          {data.items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <b>{p.name}</b>
                  <StatusBadge status={p.isActive ? 'ACTIVE' : 'DISABLED'} />
                  <StatusBadge status={p.agreementStatus} />
                  {p.health?.status && <StatusBadge status={p.health.status} />}
                </div>
                <p className="mt-1 font-mono text-[11px] text-ink-dim">
                  {p.adapter} · {p.providerType} · {p.assets} assets · {p.activeLicenses} active licenses · breaker {p.runtime.breaker.state}
                  {p.health?.latency_ms ? ` · ${p.health.latency_ms} ms` : ''}
                </p>
                {p.agreement?.reference && (
                  <p className="mt-1 text-xs text-ink-muted">
                    Agreement <b>{p.agreement.reference}</b> · {p.agreement.territories.join(', ')} · {p.agreement.distribution_types.join(', ')} · until {fmt.date(p.agreement.expires_at)}
                    {p.agreement.commercial_use ? '' : ' · non-commercial'}
                  </p>
                )}
                {p.configurationProblems.length > 0 && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-amber"><AlertTriangle className="h-3.5 w-3.5" /> {p.configurationProblems.join(' ')}</p>
                )}
                {p.health?.message && p.health.status !== 'HEALTHY' && <p className="mt-1 text-xs text-rose">{p.health.message}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-ghost btn-sm" onClick={() => setAgreementFor(p)}><FileSignature className="h-3.5 w-3.5" /> Agreement</button>
                <button className="btn-ghost btn-sm" onClick={() => act(async () => {
                  const h = await streamingApi.healthCheck(p.id);
                  if (h.status !== 'HEALTHY') throw new Error(`${h.status}: ${h.message ?? ''}`);
                }, 'Provider is healthy')}><Activity className="h-3.5 w-3.5" /> Health check</button>
                {p.isActive ? (
                  <ConfirmButton danger label={<><Power className="h-3.5 w-3.5" /> Disable</>} confirm={`Stop streaming from ${p.name}? Running sessions end on their next refresh.`} onConfirm={() => act(() => streamingApi.disable(p.id), 'Provider disabled')} />
                ) : (
                  <button className="btn-primary btn-sm" onClick={() => act(() => streamingApi.enable(p.id), 'Provider enabled')}><Power className="h-3.5 w-3.5" /> Enable</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {agreementFor && <AgreementModal provider={agreementFor} onClose={() => setAgreementFor(null)} onSaved={reload} />}
      {creating && <ProviderModal onClose={() => setCreating(false)} onSaved={reload} />}
    </Panel>
  );
}

const list = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');

function AgreementModal({ provider, onClose, onSaved }: { provider: ProviderDto; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const a = provider.agreement;
  const [reference, setReference] = useState(a?.reference ?? '');
  const [territories, setTerritories] = useState(a?.territories.join(', ') ?? 'EG');
  const [types, setTypes] = useState(a?.distribution_types.join(', ') ?? 'STREAMING');
  const [commercial, setCommercial] = useState(a?.commercial_use ?? true);
  const [starts, setStarts] = useState(day(a?.starts_at) || new Date().toISOString().slice(0, 10));
  const [expires, setExpires] = useState(day(a?.expires_at));
  const [notes, setNotes] = useState(a?.notes ?? '');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await streamingApi.recordAgreement(provider.id, {
        reference,
        territories: list(territories).map((t) => t.toUpperCase()),
        distribution_types: list(types).map((t) => t.toUpperCase()),
        commercial_use: commercial,
        starts_at: new Date(starts).toISOString(),
        expires_at: new Date(expires).toISOString(),
        notes: notes || null,
      });
      toast('Agreement recorded and verified by you');
      onSaved();
      onClose();
    } catch (e2) {
      setErr(errorText(e2));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Distribution agreement — ${provider.name}`} footer={<button form="agreement" className="btn-primary btn-sm" disabled={busy}>Record as verified</button>}>
      <form id="agreement" onSubmit={save} className="space-y-3">
        <p className="flex items-start gap-2 rounded-xl border border-amber/30 bg-amber/10 p-3 text-xs text-amber">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          Record only a signed agreement you have checked. Your account is stored as the verifier and the change is audited.
        </p>
        <Field label="Contract reference"><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} required minLength={3} /></Field>
        <Field label="Territories" hint="ISO country codes, or WW for worldwide"><input className="input" value={territories} onChange={(e) => setTerritories(e.target.value)} required /></Field>
        <Field label="Distribution types" hint="STREAMING, DOWNLOAD, …"><input className="input" value={types} onChange={(e) => setTypes(e.target.value)} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts"><input className="input" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} required /></Field>
          <Field label="Expires"><input className="input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} required /></Field>
        </div>
        <Toggle checked={commercial} onChange={setCommercial} label="Commercial use allowed" />
        <Field label="Notes"><textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {err && <ErrorBox message={err} />}
      </form>
    </Modal>
  );
}

function ProviderModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [type, setType] = useState('DISTRIBUTOR');
  const [origin, setOrigin] = useState('https://');
  const [hosts, setHosts] = useState('');
  const [signing, setSigning] = useState('HMAC_QUERY');
  const [secretEnv, setSecretEnv] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const host = (() => {
        try {
          return new URL(origin).host;
        } catch {
          return '';
        }
      })();
      await streamingApi.createProvider({
        name,
        provider_type: type,
        adapter: 'LICENSED_ORIGIN',
        configuration: { origin_base_url: origin, allowed_hosts: hosts ? list(hosts) : [host], url_signing: signing, ...(signing === 'HMAC_QUERY' ? { secret_env: secretEnv } : {}), protocols: ['HLS', 'DASH', 'MP4'] },
      });
      toast('Provider added (disabled until its agreement is recorded)');
      onSaved();
      onClose();
    } catch (e2) {
      setErr(errorText(e2));
    }
  };

  return (
    <Modal open onClose={onClose} title="Add a licensed origin" footer={<button form="provider" className="btn-primary btn-sm">Add provider</button>}>
      <form id="provider" onSubmit={save} className="space-y-3">
        <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} /></Field>
        <Field label="Type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {['DISTRIBUTOR', 'PUBLISHER', 'STREAMING'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Origin base URL" hint="The partner's HTTPS media origin. Stream files are referenced relative to it."><input className="input" value={origin} onChange={(e) => setOrigin(e.target.value)} required /></Field>
        <Field label="Allowed hosts" hint="Defaults to the origin host; .example.com allows subdomains"><input className="input" value={hosts} onChange={(e) => setHosts(e.target.value)} /></Field>
        <Field label="URL signing">
          <select className="input" value={signing} onChange={(e) => setSigning(e.target.value)}>
            <option value="HMAC_QUERY">HMAC query (expires + token)</option>
            <option value="NONE">None (public origin)</option>
          </select>
        </Field>
        {signing === 'HMAC_QUERY' && (
          <Field label="Secret environment variable" hint="Name only, e.g. PARTNER_SIGNING_KEY. The value lives in the server environment, never here.">
            <input className="input font-mono" value={secretEnv} onChange={(e) => setSecretEnv(e.target.value.toUpperCase())} required pattern="[A-Z][A-Z0-9_]{2,63}" />
          </Field>
        )}
        {err && <ErrorBox message={err} />}
      </form>
    </Modal>
  );
}

// ── Licenses ─────────────────────────────────────────────────────────────

function Licenses() {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const { data, error, loading, reload } = useApi(() => streamingApi.licenses({ status: status || undefined, limit: 50 }), [status]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  return (
    <Panel bodyClass="p-0" title="Content licenses" subtitle="Per provider and title: territories, dates and status. Expired licenses stop playback immediately.">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          {['', 'ACTIVE', 'PENDING', 'EXPIRED', 'REVOKED'].map((s) => <option key={s} value={s}>{s || 'All statuses'}</option>)}
        </select>
        <span className="ml-auto font-mono text-xs text-ink-dim">{data ? `${fmt.num(data.total)} licenses` : ''}</span>
      </div>
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon={<FileSignature className="h-5 w-5" />} title="No licenses" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left font-mono text-[10px] uppercase tracking-[0.14em] text-ink-dim">
              <tr><th className="p-3">Reference</th><th className="p-3">Provider</th><th className="p-3">Content</th><th className="p-3">Territories</th><th className="p-3">Ends</th><th className="p-3">Status</th><th className="p-3" /></tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {data.items.map((l) => (
                <tr key={l._id}>
                  <td className="p-3 font-mono text-xs">{l.license_reference}</td>
                  <td className="p-3">{l.providerName ?? '—'}</td>
                  <td className="p-3 font-mono text-[11px] text-ink-muted">{l.content_type} {l.content_id.slice(0, 8)}</td>
                  <td className="p-3">{l.territory_codes.join(', ')}</td>
                  <td className={cn('p-3', l.status === 'ACTIVE' && l.daysLeft < 30 ? 'text-amber' : '')}>{fmt.date(l.ends_at)}{l.status === 'ACTIVE' ? ` (${l.daysLeft}d)` : ''}</td>
                  <td className="p-3"><StatusBadge status={l.status} /></td>
                  <td className="p-3 text-right">
                    {l.status === 'ACTIVE' && <ConfirmButton danger label="Revoke" confirm={`Revoke ${l.license_reference}? Playback under it stops at once.`} onConfirm={async () => { await streamingApi.revokeLicense(l._id); toast('License revoked'); await reload(); }} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

// ── Catalogue ────────────────────────────────────────────────────────────

function CatalogTab() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const { data, error, loading, reload, setData } = useApi(() => streamingApi.anime({ q: q || undefined, limit: 50 }), [q]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  return (
    <Panel bodyClass="p-0" title="Anime catalogue" subtitle="Published titles appear in the apps. Episodes play only where a license and an access rule exist.">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-dim" />
          <input className="input pl-9" placeholder="Search titles" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <span className="font-mono text-xs text-ink-dim">{data ? `${fmt.num(data.total)} titles` : ''}</span>
      </div>
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon={<Radio className="h-5 w-5" />} title="No titles" hint="Import from AniList or create titles through the API." /> : (
        <ul className="divide-y divide-line/60">
          {data.items.map((a) => (
            <li key={a.id} className="flex items-center gap-4 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <b className="truncate">{a.title}</b>
                <p className="font-mono text-[11px] text-ink-dim">{a.format} · {a.status} · {a.seasonYear ?? '—'} · {a.publishedEpisodes}/{a.episodes} episodes published · updated {fmt.ago(a.updatedAt)}</p>
              </div>
              <Toggle
                checked={a.isPublished}
                label={a.isPublished ? 'Published' : 'Hidden'}
                onChange={async (v) => {
                  try {
                    await streamingApi.setPublished(a.id, v);
                    setData((d) => d && { ...d, items: d.items.map((x) => (x.id === a.id ? { ...x, isPublished: v } : x)) });
                    toast(v ? 'Title published' : 'Title hidden');
                  } catch (e) {
                    toast(errorText(e));
                  }
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ── AniList metadata import ──────────────────────────────────────────────

function AniList() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<AniListItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [imported, setImported] = useState<Record<number, string>>({});

  const run = async (fn: () => Promise<{ items: AniListItem[] }>) => {
    setBusy(true);
    setErr(null);
    try {
      setItems((await fn()).items);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title="AniList metadata" subtitle="Titles, synopses, genres, covers and episode slots. Metadata only: no video comes from AniList. Imports start hidden.">
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) void run(() => streamingApi.aniListSearch(q.trim())); }} className="flex flex-wrap gap-2">
        <input className="input min-w-[220px] flex-1" placeholder="Search AniList" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn-primary btn-sm" disabled={busy}><Search className="h-3.5 w-3.5" /> Search</button>
        {['TRENDING', 'POPULAR', 'UPCOMING', 'SEASONAL'].map((k) => (
          <button key={k} type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => run(() => streamingApi.aniListBrowse(k))}>{k.toLowerCase()}</button>
        ))}
      </form>
      <div className="mt-4">
        {err ? <ErrorBox message={err} /> : busy ? <Loading /> : items === null ? null : !items.length ? <Empty title="Nothing found" /> : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((m) => (
              <div key={m.anilistId} className="flex gap-3 rounded-xl border border-line p-3">
                {m.coverUrl ? <img src={m.coverUrl} alt="" className="h-24 w-16 shrink-0 rounded-lg object-cover" loading="lazy" /> : <div className="h-24 w-16 shrink-0 rounded-lg bg-white/5" />}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-bold">{m.title}</p>
                  <p className="font-mono text-[11px] text-ink-dim">{[m.format, m.seasonYear, m.episodes ? `${m.episodes} eps` : null, m.averageScore ? `${m.averageScore}%` : null].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 line-clamp-1 text-[11px] text-ink-muted">{m.genres.join(', ')}</p>
                  {imported[m.anilistId] ? (
                    <p className="mt-2 flex items-center gap-1 text-xs text-mint"><CheckCircle2 className="h-3.5 w-3.5" /> {imported[m.anilistId]}</p>
                  ) : (
                    <button
                      className="btn-ghost btn-sm mt-2"
                      onClick={async () => {
                        try {
                          const r = await streamingApi.aniListImport(m.anilistId);
                          setImported((x) => ({ ...x, [m.anilistId]: r.created ? `Imported (${r.episodesCreated} episode slots)` : 'Already in catalogue' }));
                          toast(`${r.title}: ${r.created ? 'imported' : 'already imported'}`);
                        } catch (e) {
                          toast(errorText(e));
                        }
                      }}
                    >
                      <Download className="h-3.5 w-3.5" /> Import metadata
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

// ── Failures and metrics ─────────────────────────────────────────────────

function Failures() {
  const failures = useApi(() => streamingApi.failures({ limit: 50 }), []);
  const metrics = useApi(() => streamingApi.metrics(), []);
  const counters = Object.entries(metrics.data?.counters ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const timings = Object.entries(metrics.data?.timings ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return (
    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <Panel
        title="Provider failures"
        subtitle="Classified errors from probes, resolves and health checks (kept 30 days)."
        bodyClass="p-0"
        actions={<button className="btn-ghost btn-sm" onClick={() => { void failures.reload(); void metrics.reload(); }}><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>}
      >
        {failures.error ? <div className="p-4"><ErrorBox message={failures.error} /></div> : failures.loading && !failures.data ? <Loading /> : !failures.data?.items.length ? (
          <Empty icon={<CheckCircle2 className="h-5 w-5" />} title="No failures recorded" />
        ) : (
          <ul className="divide-y divide-line/60">
            {failures.data.items.map((f) => (
              <li key={f.id} className="px-4 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-ink-dim">{fmt.dateTime(f.occurredAt)}</span>
                  <span className="font-mono text-xs text-rose">{f.code}</span>
                  <span className="text-ink-muted">{f.providerName ?? '—'} · {f.operation ?? '—'}</span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">{f.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Live counters" subtitle="Since the API process started.">
        {metrics.error ? <ErrorBox message={metrics.error} /> : !counters.length && !timings.length ? <Empty title="No traffic yet" /> : (
          <div className="space-y-1 font-mono text-[11px]">
            {counters.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="truncate text-ink-muted">{k}</span><b>{fmt.num(v)}</b></div>)}
            {timings.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="truncate text-ink-muted">{k}</span><b>{v.count}× · avg {v.avgMs} ms · max {v.maxMs} ms</b></div>)}
          </div>
        )}
      </Panel>
    </div>
  );
}
