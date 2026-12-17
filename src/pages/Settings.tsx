import { useState } from 'react';
import QRCode from 'qrcode';
import { Construction, Flag, Globe, KeyRound, MonitorSmartphone, Network, Plus, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { useLocal } from '@/lib/hooks';
import { SAMPLE } from '@/lib/sample';
import { adminApi, errorText, meApi } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { CodeInput, ConfirmButton, ErrorBox, Field, Loading, PageHeader, Panel, Progress, SampleNotice, Spinner, StatusBadge, Tabs, Toggle, cn, fmt, useToast } from '@/components/ui';

function TwoFactor() {
  const toast = useToast();
  const { data: sec, error, loading, reload } = useApi(meApi.security);
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loading />;
  if (error || !sec) return <ErrorBox message={error ?? 'Could not load security settings.'} onRetry={reload} />;

  return (
    <Panel title="Two-factor authentication" subtitle="After the emailed code, sign-in will also ask for a code from your authenticator app.">
      <div className="mb-4 flex items-center gap-3">
        {sec.twoFactorEnabled ? <ShieldCheck className="h-5 w-5 text-mint" /> : <ShieldOff className="h-5 w-5 text-amber" />}
        <StatusBadge status={sec.twoFactorEnabled ? 'ON' : 'OFF'} />
        {sec.twoFactorEnabled && <span className="text-xs text-ink-dim">{sec.recoveryCodesLeft} recovery codes left</span>}
      </div>

      {codes && (
        <div className="mb-4 rounded-xl border border-mint/40 bg-mint/[0.06] p-4">
          <p className="mb-2 text-sm text-mint">Save these recovery codes somewhere safe. Each works once, and they won’t be shown again.</p>
          <div className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-4">
            {codes.map((c) => (
              <span key={c} className="rounded-lg bg-white/5 px-2 py-1 text-center">{c}</span>
            ))}
          </div>
        </div>
      )}

      {!sec.twoFactorEnabled && !setup && (
        <button
          className="btn-primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const s = await meApi.totpSetup();
              setSetup({ secret: s.secret, qr: await QRCode.toDataURL(s.otpauthUrl, { margin: 1, width: 220, color: { dark: '#04050B', light: '#E8ECFF' } }) });
            })
          }
        >
          {busy ? <Spinner /> : <ShieldCheck className="h-4 w-4" />} Turn on 2FA
        </button>
      )}

      {!sec.twoFactorEnabled && setup && (
        <div className="grid gap-6 sm:grid-cols-[220px_1fr]">
          <img src={setup.qr} alt="QR code for your authenticator app" className="rounded-xl" />
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">Scan the code with Google Authenticator, Microsoft Authenticator or 1Password, then type the 6-digit code it shows.</p>
            <p className="break-all font-mono text-xs text-ink-dim">Or enter this key by hand: {setup.secret}</p>
            <CodeInput length={6} value={code} onChange={setCode} autoFocus invalid={!!err} />
            <button
              className="btn-primary"
              disabled={busy || code.length !== 6}
              onClick={() =>
                run(async () => {
                  const r = await meApi.totpEnable(code);
                  setCodes(r.recoveryCodes);
                  setSetup(null);
                  setCode('');
                  toast('Two-factor authentication is on.');
                  await reload();
                })
              }
            >
              {busy && <Spinner />} Confirm and turn on
            </button>
          </div>
        </div>
      )}

      {sec.twoFactorEnabled && (
        <div className="max-w-sm space-y-3">
          <Field label="Authenticator or recovery code" hint="Needed to turn 2FA off or get new recovery codes.">
            <input className="input font-mono" value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="123456" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-ghost btn-sm"
              disabled={busy || code.length < 6}
              onClick={() =>
                run(async () => {
                  setCodes((await meApi.recoveryCodes(code)).recoveryCodes);
                  setCode('');
                  await reload();
                })
              }
            >
              New recovery codes
            </button>
            <ConfirmButton
              danger
              disabled={code.length < 6}
              label="Turn off 2FA"
              confirm="Sign-in will only need your password and the emailed code. Continue?"
              onConfirm={() =>
                run(async () => {
                  await meApi.twoFactorDisable(code);
                  setCode('');
                  setCodes(null);
                  toast('Two-factor authentication is off.', 'info');
                  await reload();
                })
              }
            />
          </div>
        </div>
      )}
      {err && <p role="alert" className="mt-3 text-sm text-rose">{err}</p>}
    </Panel>
  );
}

function Password() {
  const toast = useToast();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title={<span className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-cyan" /> Change password</span>}>
      <form
        className="max-w-sm space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            const r = await meApi.changePassword(cur, next);
            toast(`Password changed. ${r.signedOutDevices} other device(s) signed out.`);
            setCur('');
            setNext('');
          } catch (e2) {
            setErr(errorText(e2));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Current password"><input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="New password" hint="At least 10 characters."><input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        {err && <p className="text-sm text-rose">{err}</p>}
        <button className="btn-primary" disabled={busy || !cur || next.length < 10}>{busy && <Spinner />} Save</button>
      </form>
    </Panel>
  );
}

function Sessions() {
  const { data, error, loading, reload } = useApi(meApi.sessions);
  return (
    <Panel title={<span className="flex items-center gap-2"><MonitorSmartphone className="h-4 w-4 text-cyan" /> My signed-in devices</span>}>
      {loading ? <Loading /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <ul className="divide-y divide-line/60">
          {data!.items.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="text-ink">{s.deviceName ?? s.browser ?? 'Unknown device'} {s.current && <span className="ml-2 text-xs text-mint">this device</span>}</p>
                <p className="text-xs text-ink-dim">{s.ipAddress ?? '—'} · last used {fmt.ago(s.lastUsedAt)}</p>
              </div>
              {!s.current && <ConfirmButton label="Sign out" confirm="Sign this device out?" onConfirm={async () => { await meApi.revokeSession(s.id); await reload(); }} />}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Platform() {
  const toast = useToast();
  const [m, setM] = useLocal('maintenance', { on: false, message: 'Mangawy is getting an upgrade. Back soon! ماوي بيتجدد، راجعين قريب!', allowStaff: true });
  const [flags, setFlags] = useLocal('feature-flags', SAMPLE.featureFlags);
  const [general, setGeneral] = useLocal('platform-general', { defaultLanguage: 'ar', languages: ['ar', 'en', 'fr', 'ja', 'es'], registrations: true, merchantSignups: true, minAppVersion: '1.4.0', supportEmail: 'mangawyplatform@gmail.com' });
  const LANGS: [string, string][] = [['ar', 'العربية'], ['en', 'English'], ['fr', 'Français'], ['ja', '日本語'], ['es', 'Español']];
  return (
    <>
      <SampleNotice module="Platform settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><Construction className="h-4 w-4 text-orange" /> Maintenance mode</span>} sample className={cn(m.on && 'shadow-glow-orange')}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm">{m.on ? 'The apps show the maintenance screen.' : 'Mangawy is open to everyone.'}</p>
              <p className="text-xs text-ink-dim">Applies to the mobile app and website.</p>
            </div>
            <Toggle checked={m.on} onChange={(v) => { setM({ ...m, on: v }); toast(v ? 'Maintenance mode on (sample).' : 'Maintenance mode off.', v ? 'error' : 'ok'); }} label="Maintenance mode" />
          </div>
          <Field label="Message shown to users"><textarea className="input min-h-[80px]" value={m.message} onChange={(e) => setM({ ...m, message: e.target.value })} /></Field>
          <label className="mt-3 flex items-center justify-between text-sm">Let staff accounts in <Toggle checked={m.allowStaff} onChange={(v) => setM({ ...m, allowStaff: v })} label="Allow staff" /></label>
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><Globe className="h-4 w-4 text-cyan" /> General</span>} sample>
          <div className="space-y-4">
            <Field label="Default language">
              <select className="input" value={general.defaultLanguage} onChange={(e) => setGeneral({ ...general, defaultLanguage: e.target.value })}>{LANGS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <div className="flex flex-wrap gap-2">
              {LANGS.map(([k, v]) => {
                const on = general.languages.includes(k);
                return <button key={k} type="button" className={cn('chip', on && 'border-cyan/50 bg-cyan/10 text-cyan')} onClick={() => setGeneral({ ...general, languages: on ? general.languages.filter((x) => x !== k) : [...general.languages, k] })}>{v}</button>;
              })}
            </div>
            <label className="flex items-center justify-between text-sm">New user sign-ups <Toggle checked={general.registrations} onChange={(v) => setGeneral({ ...general, registrations: v })} label="Sign-ups" /></label>
            <label className="flex items-center justify-between text-sm">Shop owner applications <Toggle checked={general.merchantSignups} onChange={(v) => setGeneral({ ...general, merchantSignups: v })} label="Merchant sign-ups" /></label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Minimum app version"><input className="input font-mono" value={general.minAppVersion} onChange={(e) => setGeneral({ ...general, minAppVersion: e.target.value })} /></Field>
              <Field label="Support email"><input className="input" value={general.supportEmail} onChange={(e) => setGeneral({ ...general, supportEmail: e.target.value })} /></Field>
            </div>
          </div>
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><Flag className="h-4 w-4 text-violet-soft" /> Feature flags</span>} sample className="lg:col-span-2">
          <ul className="grid gap-3 md:grid-cols-2">
            {flags.map((f) => (
              <li key={f.key} className="rounded-xl border border-line bg-surface/50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-sm font-semibold">{f.label}</p><p className="text-xs text-ink-dim">{f.desc}</p><p className="mt-1 font-mono text-[10px] text-cyan">{f.key}</p></div>
                  <Toggle checked={f.on} onChange={(v) => setFlags((l) => l.map((x) => (x.key === f.key ? { ...x, on: v, rollout: v && !x.rollout ? 10 : x.rollout } : x)))} label={f.label} />
                </div>
                <div className={cn('mt-3', !f.on && 'opacity-40')}>
                  <div className="mb-1 flex justify-between text-xs text-ink-dim"><span>Rollout</span><span className="font-mono">{f.rollout}%</span></div>
                  <input type="range" min={0} max={100} step={5} disabled={!f.on} value={f.rollout} onChange={(e) => setFlags((l) => l.map((x) => (x.key === f.key ? { ...x, rollout: +e.target.value } : x)))} className="w-full accent-violet" />
                  <Progress value={f.rollout} accent="violet" />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}

const IP_RULE = /^(\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?|[0-9a-fA-F:]*:[0-9a-fA-F:.]*)$/;
const looksInternal = (ip: string) => /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:)/i.test(ip);

function IpAllowlistPanel() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi(adminApi.ipAllowlist);
  const [draft, setDraft] = useState<{ value: string; label: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (loading) return <Loading />;
  if (error || !data) return <ErrorBox message={error ?? 'Could not load the IP allow-list.'} onRetry={reload} />;

  const saved = data.items.map((i) => ({ value: i.value, label: i.label ?? '' }));
  const rows = draft ?? saved;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (next: { value: string; label: string }[]) => setDraft(next);
  const you = data.yourIp;
  const youListed = !!you && rows.some((r) => r.value.trim() === you);
  // Empty rows are just skipped when saving.
  const filled = rows.filter((r) => r.value.trim());
  const bad = rows.findIndex((r) => r.value.trim() && !IP_RULE.test(r.value.trim()));

  const save = async (list: { value: string; label: string }[]) => {
    setBusy(true);
    setErr(null);
    try {
      await adminApi.setIpAllowlist(list.map((r) => ({ value: r.value.trim(), label: r.label.trim() || null })));
      setDraft(null);
      await reload();
      toast(list.length ? `Saved. The admin dashboard now only works from ${list.length} IP ${list.length === 1 ? 'address' : 'entries'}.` : 'Saved. The admin dashboard works from any IP again.');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={<span className="flex items-center gap-2"><Network className="h-4 w-4 text-cyan" /> Allowed IP addresses</span>}
      subtitle="When this list has entries, the admin dashboard (sign-in and every admin action) only works from these IP addresses. Leave it empty to allow any IP."
    >
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-line/60 bg-white/[0.02] p-3 text-sm">
        <span className="text-ink-dim">Your IP right now:</span>
        <span className="font-mono text-ink">{you ?? 'unknown'}</span>
        <StatusBadge status={data.items.length ? 'ON' : 'OFF'} />
        {you && !youListed && (
          <button className="btn-ghost btn-sm" onClick={() => set([...rows, { value: you, label: 'This computer' }])}>
            <Plus className="h-4 w-4" /> Add my IP
          </button>
        )}
      </div>

      {data.switchedOff && (
        <p className="mb-4 rounded-xl border border-amber/40 bg-amber/[0.06] p-3 text-sm text-amber">
          ADMIN_IP_ALLOWLIST_OFF is set on the backend, so this list is saved but not enforced. Remove that variable to turn the list back on.
        </p>
      )}
      {you && looksInternal(you) && (
        <div className="mb-4 rounded-xl border border-amber/40 bg-amber/[0.06] p-3 text-sm text-amber">
          <p>
            {you} is an internal address, not your real internet IP. The backend is behind a proxy: set TRUST_PROXY=1 in the backend's environment variables and redeploy before you rely on this list.
          </p>
          {data.network && (
            <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 font-mono text-xs text-ink-muted sm:grid-cols-[auto_1fr]">
              <dt className="text-ink-dim">TRUST_PROXY (as the backend reads it)</dt>
              <dd className="break-all">{JSON.stringify(data.network.trustProxy)}</dd>
              <dt className="text-ink-dim">connection from</dt>
              <dd className="break-all">{data.network.socketIp ?? '—'}</dd>
              {Object.entries(data.network.headers).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-ink-dim">{k}</dt>
                  <dd className="break-all">{v ?? '— (not sent)'}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="mb-4 text-sm text-ink-muted">No addresses yet. The admin dashboard works from any IP.</p>
      ) : (
        <ul className="mb-4 space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                className={cn('input font-mono', !IP_RULE.test(r.value.trim()) && r.value && 'border-rose/60')}
                value={r.value}
                placeholder="41.33.12.7 or 41.33.12.0/24"
                aria-label="IP address"
                onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
              />
              <input
                className="input"
                value={r.label}
                placeholder="Label (optional), e.g. Office"
                aria-label="Label"
                maxLength={80}
                onChange={(e) => set(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              />
              <button className="btn-ghost btn-sm justify-center" aria-label="Remove" onClick={() => set(rows.filter((_, j) => j !== i))}>
                <Trash2 className="h-4 w-4" />
              </button>
              {r.value.trim() === you && <span className="-mt-1 text-xs text-mint sm:col-span-3">This is your current IP.</span>}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-ghost btn-sm" onClick={() => set([...rows, { value: '', label: '' }])}>
          <Plus className="h-4 w-4" /> Add IP address
        </button>
        <button className="btn-primary btn-sm" disabled={busy || !dirty || bad !== -1} onClick={() => void save(filled)}>
          {busy && <Spinner />} Save list
        </button>
        {dirty && <button className="btn-ghost btn-sm" disabled={busy} onClick={() => { setDraft(null); setErr(null); }}>Undo changes</button>}
        {data.items.length > 0 && (
          <ConfirmButton
            danger
            label="Allow any IP"
            confirm="Remove every address, so the admin dashboard works from any IP again?"
            onConfirm={() => save([])}
          />
        )}
      </div>
      {filled.length > 0 && you && !youListed && (
        <p className="mt-3 text-sm text-amber">Your current IP ({you}) is not in the list. Saving would lock you out, so Mangawy will refuse it until you add your IP.</p>
      )}
      {bad !== -1 && <p className="mt-3 text-sm text-rose">Row {bad + 1} is not an IP address. Use e.g. 41.33.12.7, 41.33.12.0/24 or an IPv6 address.</p>}
      {err && <p role="alert" className="mt-3 text-sm text-rose">{err}</p>}
      <p className="mt-4 text-xs text-ink-dim">
        Locked out? Set ADMIN_IP_ALLOWLIST_OFF=true in the backend's environment variables and redeploy, sign in, fix the list, then remove the variable.
      </p>
    </Panel>
  );
}

export default function Settings() {
  const [tab, setTab] = useState<'account' | 'access' | 'platform'>('account');
  return (
    <>
      <PageHeader kicker="System" title="Settings" description="Your admin account security (turn on two-factor authentication here) and platform-wide settings." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'account', label: 'My account & 2FA' }, { id: 'access', label: 'Admin IP access' }, { id: 'platform', label: 'Platform' }]} />
      {tab === 'access' ? (
        <IpAllowlistPanel />
      ) : tab === 'account' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="lg:col-span-2"><TwoFactor /></div>
          <Password />
          <Sessions />
        </div>
      ) : (
        <Platform />
      )}
    </>
  );
}
