// App updates: upload the Android app's APK, choose optional or forced, publish it.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, Copy, Download, ExternalLink, Pencil, Rocket, ShieldAlert, Smartphone, Trash2, UploadCloud, X } from 'lucide-react';
import { appApi, errorText, type AppRelease } from '@/lib/api';
import { apkUploader, type ApkUpload } from '@/lib/apkUploader';
import { useApi } from '@/lib/hooks';
import { ConfirmButton, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Panel, Progress, Spinner, cn, fmt, useToast } from '@/components/ui';

const mb = (bytes: number) => `${(bytes / 1024 ** 2).toFixed(1)} MB`;
const FORCED_WARNING = 'Everyone with an older version will have to install it before they can use the app again.';

type Details = { forced: boolean; notes: string; notesAr: string };
const detailsOf = (r?: AppRelease | null): Details => ({ forced: r?.forced ?? false, notes: r?.notes ?? '', notesAr: r?.notesAr ?? '' });

function KindBadge({ forced }: { forced: boolean }) {
  return forced ? <span className="chip border-rose/40 text-rose"><ShieldAlert className="h-3 w-3" /> Forced</span> : <span className="chip border-mint/40 text-mint"><CheckCircle2 className="h-3 w-3" /> Optional</span>;
}

/** Optional or forced, and what is new. */
function DetailsFields({ v, onChange }: { v: Details; onChange: (change: Partial<Details>) => void }) {
  const kinds = [
    { forced: false, icon: CheckCircle2, title: 'Optional', text: 'People see that there is an update and can install it later.', on: 'border-mint/60 bg-mint/10', ink: 'text-mint' },
    { forced: true, icon: ShieldAlert, title: 'Forced', text: 'The app stays closed until they install this update.', on: 'border-rose/60 bg-rose/10', ink: 'text-rose' },
  ];
  return (
    <div className="space-y-5">
      <div role="radiogroup" aria-label="Kind of update" className="grid gap-3 sm:grid-cols-2">
        {kinds.map((k) => (
          <button key={k.title} type="button" role="radio" aria-checked={v.forced === k.forced} onClick={() => onChange({ forced: k.forced })} className={cn('flex gap-3 rounded-2xl border p-4 text-start transition', v.forced === k.forced ? k.on : 'border-line hover:border-cyan/40')}>
            <k.icon className={cn('mt-0.5 h-5 w-5 shrink-0', v.forced === k.forced ? k.ink : 'text-ink-dim')} />
            <span>
              <span className="block text-sm font-semibold text-ink">{k.title}</span>
              <span className="mt-0.5 block text-xs text-ink-muted">{k.text}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What’s new (Arabic)">
          <textarea dir="rtl" rows={4} maxLength={2000} className="input resize-y" placeholder="مثال: تشغيل أسرع للحلقات" value={v.notesAr} onChange={(e) => onChange({ notesAr: e.target.value })} />
        </Field>
        <Field label="What’s new (other languages)">
          <textarea rows={4} maxLength={2000} className="input resize-y" placeholder="For example: episodes start faster" value={v.notes} onChange={(e) => onChange({ notes: e.target.value })} />
        </Field>
      </div>
    </div>
  );
}

function DropApk({ onFile }: { onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      className={cn('flex w-full flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center transition', over ? 'border-cyan bg-cyan/10' : 'border-line hover:border-cyan/50 hover:bg-white/[0.02]')}
    >
      <UploadCloud className="h-8 w-8 text-cyan" />
      <span className="text-sm font-semibold text-ink">Drop the APK here, or click to choose it</span>
      <span className="max-w-md text-xs text-ink-dim">It is in the “release” folder of the mobile app. Every update needs a higher build number than the one before.</span>
      <input ref={input} type="file" accept=".apk,application/vnd.android.package-archive" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </button>
  );
}

/** The next update, from the moment its file is chosen until it is published. */
function NextUpdate({ upload, ready, onChanged }: { upload: ApkUpload | null; ready: AppRelease | null; onChanged: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<Details>(() => detailsOf(ready));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publish = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await appApi.update(ready.id, { ...v, publish: true });
      toast(`Version ${ready.version} is out.`);
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const label = <><Rocket className="h-4 w-4" /> Publish {v.forced ? 'forced' : 'optional'} update</>;
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-white/[0.02] p-4">
        {ready ? (
          <div className="flex flex-wrap items-center gap-3">
            <Smartphone className="h-5 w-5 text-cyan" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">Version {ready.version} <span className="font-normal text-ink-dim">(build {ready.build})</span></span>
              <span className="block truncate text-xs text-ink-dim">{ready.fileName} · {mb(ready.sizeBytes)} · uploaded, not published yet</span>
            </span>
            {ready.url && <a href={ready.url} className="btn-ghost btn-sm"><Download className="h-3.5 w-3.5" /> Try it first</a>}
            <ConfirmButton danger label={<><Trash2 className="h-3.5 w-3.5" /> Delete</>} confirm={`Delete the uploaded version ${ready.version}? It was never published.`} onConfirm={() => appApi.remove(ready.id).then(onChanged, (e) => setError(errorText(e)))} />
          </div>
        ) : upload ? (
          <>
            <div className="mb-3 flex items-center gap-3">
              {upload.state === 'error' ? <UploadCloud className="h-5 w-5 text-rose" /> : <Spinner className="text-cyan" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{upload.file.name}</span>
                <span className="block text-xs text-ink-dim">
                  {upload.state === 'checking' ? 'Reading the version…' : `${mb(upload.sent)} of ${mb(upload.file.size)}`}
                </span>
              </span>
              <button type="button" className="btn-ghost btn-sm" onClick={() => void apkUploader.cancel()}><X className="h-3.5 w-3.5" /> {upload.refused ? 'Choose another file' : upload.state === 'error' ? 'Close' : 'Cancel'}</button>
            </div>
            <Progress value={(upload.sent / upload.file.size) * 100} accent={upload.state === 'error' ? 'rose' : 'cyan'} />
          </>
        ) : null}
      </div>
      {upload?.error && <ErrorBox message={upload.error} onRetry={upload.refused ? undefined : () => apkUploader.retry()} />}
      <DetailsFields v={v} onChange={(c) => setV((old) => ({ ...old, ...c }))} />
      {error && <ErrorBox message={error} />}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {!ready && upload && upload.state !== 'error' && <span className="text-xs text-ink-dim">You can publish as soon as the file has arrived.</span>}
        {v.forced ? (
          <ConfirmButton className="btn-primary" disabled={!ready || busy} label={label} confirm={`Publish version ${ready?.version} as a forced update? ${FORCED_WARNING}`} onConfirm={publish} />
        ) : (
          <button type="button" className="btn-primary" disabled={!ready || busy} onClick={() => void publish()}>{busy ? <Spinner /> : null}{label}</button>
        )}
      </div>
    </div>
  );
}

function EditRelease({ release, onClose, onSaved }: { release: AppRelease; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(() => detailsOf(release));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    try {
      await appApi.update(release.id, v);
      onSaved();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Modal open wide onClose={onClose} title={`Version ${release.version}`} footer={<><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}>{busy && <Spinner />} Save</button></>}>
      <DetailsFields v={v} onChange={(c) => setV((old) => ({ ...old, ...c }))} />
      {v.forced && !release.forced && <p className="mt-4 text-xs text-rose">{FORCED_WARNING}</p>}
      {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    </Modal>
  );
}

function ReleaseRow({ r, newest, onEdit, onChanged }: { r: AppRelease; newest: boolean; onEdit: () => void; onChanged: () => void }) {
  const toast = useToast();
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl border', newest ? 'border-cyan/50 bg-cyan/10 text-cyan' : 'border-line text-ink-dim')}><Smartphone className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
          Version {r.version} <span className="font-normal text-ink-dim">build {r.build}</span>
          <KindBadge forced={r.forced} />
          {newest && <span className="chip border-cyan/40 text-cyan">Newest</span>}
        </p>
        <p className="mt-1 text-xs text-ink-dim">{fmt.date(r.publishedAt)} · {mb(r.sizeBytes)} · {fmt.num(r.downloads)} downloads</p>
        {(r.notesAr || r.notes) && <p dir="auto" className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-ink-muted">{r.notesAr || r.notes}</p>}
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost btn-sm" onClick={onEdit}><Pencil className="h-3.5 w-3.5" /> Edit</button>
        <ConfirmButton
          danger
          label={<><Trash2 className="h-3.5 w-3.5" /> Delete</>}
          confirm={`Delete version ${r.version} and its file? Phones will no longer be offered it. People who already installed it keep it.`}
          onConfirm={() => appApi.remove(r.id).then(() => { toast(`Version ${r.version} deleted.`); onChanged(); }, (e) => toast(errorText(e), 'error'))}
        />
      </div>
    </li>
  );
}

export default function AppUpdates() {
  const toast = useToast();
  useSyncExternalStore(apkUploader.subscribe, apkUploader.snapshot);
  const { data, error, reload } = useApi(() => appApi.list());
  const [editing, setEditing] = useState<AppRelease | null>(null);
  const upload = apkUploader.current;
  // The file arrived: show it as ready.
  const finished = apkUploader.finished?.id;
  useEffect(() => {
    if (finished) void reload();
  }, [finished, reload]);

  if (error && !data) return <ErrorBox message={error} onRetry={() => void reload()} />;
  if (!data) return <Loading />;
  const arrived = apkUploader.finished && !data.items.some((r) => r.id === finished) && !upload ? apkUploader.finished : null;
  const ready = upload ? null : (arrived ?? data.items.find((r) => r.status === 'READY') ?? null);
  const published = data.items.filter((r) => r.status === 'PUBLISHED').sort((a, b) => b.build! - a.build!);
  const changed = () => {
    apkUploader.finished = null;
    void reload();
  };
  const copy = () => navigator.clipboard.writeText(data.downloadUrl).then(() => toast('Link copied.'), () => toast('Copy it by hand.', 'error'));

  return (
    <div>
      <PageHeader kicker="Growth" title="App updates" description="Put out a new version of the Android app. Phones show it in the profile page, and a forced update has to be installed before the app opens." />
      <div className="space-y-6">
        <Panel title={upload || ready ? 'Next update' : 'Upload a new version'}>
          {upload || ready ? <NextUpdate upload={upload} ready={ready} onChanged={changed} /> : <DropApk onFile={(f) => apkUploader.start(f)} />}
        </Panel>
        {published.length > 0 && (
          <Panel title="Link to share" subtitle="Always downloads the newest version, for people who do not have the app yet.">
            <div className="flex flex-wrap items-center gap-2">
              <code dir="ltr" className="min-w-0 flex-1 basis-60 truncate rounded-xl border border-line bg-white/[0.03] px-3 py-2 font-mono text-xs text-ink-muted">{data.downloadUrl}</code>
              <button type="button" className="btn-ghost btn-sm" onClick={() => void copy()}><Copy className="h-3.5 w-3.5" /> Copy</button>
              <a className="btn-ghost btn-sm" href={data.downloadUrl}><ExternalLink className="h-3.5 w-3.5" /> Open</a>
            </div>
          </Panel>
        )}
        <Panel title="Published versions" bodyClass={published.length ? 'px-5 py-1' : undefined}>
          {published.length ? (
            <ul className="divide-y divide-line/70">{published.map((r, i) => <ReleaseRow key={r.id} r={r} newest={i === 0} onEdit={() => setEditing(r)} onChanged={() => void reload()} />)}</ul>
          ) : (
            <Empty icon={<Smartphone className="h-5 w-5" />} title="Nothing published yet" hint="Phones show “You have the latest version” until you publish one." />
          )}
        </Panel>
      </div>
      {editing && <EditRelease release={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast('Saved.'); void reload(); }} />}
    </div>
  );
}
