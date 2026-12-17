import { useEffect, useRef, useState, useSyncExternalStore, type DragEvent, type FormEvent } from 'react';
import {
  AlertTriangle, CheckCircle2, Clapperboard, CloudUpload, Database, FileVideo, Film, FolderUp, HardDrive, Layers, ListChecks, RefreshCw, RotateCcw, Search, ShieldCheck, Sparkles, Wand2, X,
} from 'lucide-react';
import { errorText, importApi, type EpisodeState, type JobDto, type TitleHit, type UploadDto } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { filesFromDrop, filesFromInput, uploader, type UploadItem } from '@/lib/uploader';
import { Drawer, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Panel, Progress, StatCard, StatusBadge, Tabs, Toggle, cn, fmt, useToast } from '@/components/ui';

type Tab = 'overview' | 'upload' | 'review' | 'sync' | 'missing' | 'jobs';

const bytes = (n: number) => {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(u.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};

/** 20 → "0:20", 1500 → "25:00", 5400 → "1:30:00" */
const clockTime = (sec: number) => {
  const t = Math.round(sec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

const REASONS: Record<string, string> = {
  NO_TITLE_IN_NAME: 'No title in the file or folder name',
  NO_EPISODE_NUMBER: 'No episode number in the name',
  TITLE_NOT_IN_CATALOGUE: 'Title not found in the catalogue',
  SEVERAL_TITLES_MATCH: 'Several titles match',
  SEASON_NOT_FOUND: 'That season was not found',
  EPISODE_NOT_IN_CATALOGUE: 'Episode number not in the catalogue',
  LOW_CONFIDENCE: 'Low confidence',
  CONFIRM_MATCH: 'Confirm the suggested match',
  ANOTHER_UPLOAD_FOR_THIS_EPISODE: 'Another upload is for the same episode',
  EPISODE_ALREADY_HAS_VIDEO: 'The episode already has a video',
  NO_EPISODE: 'Not matched to an episode',
};

function usePoll(reload: () => void, ms: number, on = true) {
  useEffect(() => {
    if (!on) return;
    const t = setInterval(reload, ms);
    return () => clearInterval(t);
  }, [reload, ms, on]);
}

export default function AnimeImport() {
  const [tab, setTab] = useState<Tab>('overview');
  const overview = useApi(() => importApi.overview(), []);
  usePoll(overview.reload, 10_000);
  const o = overview.data;
  return (
    <>
      <PageHeader
        kicker="Content"
        title="Anime Import & Upload"
        description="Mangawy builds the catalogue from AniList automatically. You upload the episode videos; each file is matched to its episode, processed into HLS and goes live only when processing succeeds."
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'upload', label: 'Upload center' },
          { id: 'review', label: 'Review', count: o?.uploads.needsReview || undefined },
          { id: 'sync', label: 'Synchronisation' },
          { id: 'missing', label: 'Missing videos' },
          { id: 'jobs', label: 'Jobs', count: o?.jobs.byStatus.FAILED || undefined },
        ]}
      />
      <div className="mt-5">
        {tab === 'overview' && <Overview data={overview} goto={setTab} />}
        {tab === 'upload' && <UploadCenter onChange={overview.reload} />}
        {tab === 'review' && <Review onChange={overview.reload} />}
        {tab === 'sync' && <Sync />}
        {tab === 'missing' && <Missing />}
        {tab === 'jobs' && <Jobs />}
      </div>
    </>
  );
}

// ── Overview ─────────────────────────────────────────────────────────────

function Overview({ data, goto }: { data: ReturnType<typeof useApi<Awaited<ReturnType<typeof importApi.overview>>>>; goto: (t: Tab) => void }) {
  const storage = useApi(() => importApi.storage(), []);
  const sync = useApi(() => importApi.sync(), []);
  if (data.error) return <ErrorBox message={data.error} onRetry={data.reload} />;
  if (!data.data) return <Loading />;
  const { catalogue: c, uploads: u, jobs, rights } = data.data;
  const pct = c.episodes ? (c.episodesReady / c.episodes) * 100 : 0;
  return (
    <div className="space-y-5">
      {!rights.active && <RightsBanner onDone={data.reload} />}
      <div>
        <p className="label mb-2">Catalogue</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Anime discovered" value={fmt.num(c.anime)} icon={<Clapperboard className="h-4 w-4" />} hint={`${fmt.num(c.fromAniList)} from AniList · ${fmt.num(c.published)} listed`} />
          <StatCard label="Seasons" value={fmt.num(c.seasons)} icon={<Layers className="h-4 w-4" />} accent="violet" />
          <StatCard label="Episodes" value={fmt.num(c.episodes)} icon={<Film className="h-4 w-4" />} accent="orange" />
          <StatCard label="New in 7 days" value={fmt.num(c.discoveredLast7Days)} icon={<Sparkles className="h-4 w-4" />} accent="mint" />
        </div>
      </div>
      <div>
        <p className="label mb-2">Video</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard label="Ready to stream" value={fmt.num(c.episodesReady)} icon={<CheckCircle2 className="h-4 w-4" />} accent="mint" hint={`${pct.toFixed(pct < 1 ? 2 : 1)}% of episodes`} />
          <StatCard label="Missing video" value={fmt.num(c.episodesMissingVideo)} icon={<FileVideo className="h-4 w-4" />} accent="rose" />
          <StatCard label="Pending uploads" value={fmt.num(u.pending)} icon={<CloudUpload className="h-4 w-4" />} accent="cyan" hint="uploading, checking or processing" />
          <StatCard label="Needs review" value={fmt.num(u.needsReview)} icon={<ListChecks className="h-4 w-4" />} accent="amber" />
          <StatCard label="Failed jobs" value={fmt.num(jobs.byStatus.FAILED ?? 0)} icon={<AlertTriangle className="h-4 w-4" />} accent="rose" hint={`${fmt.num(u.failed)} failed uploads`} />
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Recently discovered" subtitle="Newest titles added by the AniList sync" actions={<button className="btn-ghost btn-sm" onClick={() => goto('sync')}>Synchronisation</button>}>
          {sync.data?.newestTitles.length ? (
            <ul className="divide-y divide-line">
              {sync.data.newestTitles.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{t.title}</span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-dim">{[t.format, t.seasonYear].filter(Boolean).join(' · ')} · {fmt.ago(t.discoveredAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No titles yet" hint="Run a discovery or the full crawl from Synchronisation." />
          )}
        </Panel>
        <Panel title="Storage" subtitle={storage.data ? `Media root: ${storage.data.mediaRoot}` : undefined} actions={<button className="btn-ghost btn-sm" onClick={storage.reload}><RefreshCw className="h-3.5 w-3.5" /></button>}>
          {storage.data ? (
            <div className="space-y-3 text-sm">
              {storage.data.providers.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3">
                  <span><HardDrive className="mr-1.5 inline h-4 w-4 text-ink-dim" />{p.name} <span className="font-mono text-[11px] text-ink-dim">{p.type}</span></span>
                  <span className="font-mono">{bytes(p.bytes)} <span className="text-ink-dim">· {fmt.num(p.assets)} files</span></span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">Unfinished uploads (temporary)</span>
                <span className="font-mono">{bytes(storage.data.tempUploads.bytes)}</span>
              </div>
              {storage.data.disk && (
                <div>
                  <div className="mb-1 flex justify-between text-xs text-ink-muted">
                    <span>Disk</span>
                    <span>{bytes(storage.data.disk.freeBytes)} free of {bytes(storage.data.disk.totalBytes)}</span>
                  </div>
                  <Progress value={100 - (storage.data.disk.freeBytes / storage.data.disk.totalBytes) * 100} accent={storage.data.disk.freeBytes / storage.data.disk.totalBytes < 0.1 ? 'rose' : 'cyan'} />
                </div>
              )}
            </div>
          ) : (
            <Loading />
          )}
        </Panel>
      </div>
    </div>
  );
}

function RightsBanner({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState('MANGAWY-OWN-UPLOADS');
  const [expires, setExpires] = useState(() => new Date(Date.now() + 5 * 365 * 86400_000).toISOString().slice(0, 10));
  const [territories, setTerritories] = useState('WW');
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await importApi.confirmRights({ reference, territories: territories.split(/[\s,]+/).filter(Boolean).map((t) => t.toUpperCase()), expiresAt: new Date(expires).toISOString() });
      toast('Streaming enabled for uploaded videos');
      setOpen(false);
      onDone();
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-3 border-amber/40 p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-amber" />
        <div>
          <p className="font-semibold">Uploaded videos won’t play yet</p>
          <p className="text-sm text-ink-muted">Confirm once that you hold the streaming rights for the videos you upload, and where. Processed episodes go live straight after.</p>
        </div>
      </div>
      <button className="btn-primary btn-sm" onClick={() => setOpen(true)}>Confirm streaming rights</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Streaming rights for uploaded videos" footer={<button form="rights" className="btn-primary btn-sm" disabled={busy}>Confirm</button>}>
        <form id="rights" onSubmit={save} className="space-y-3">
          <p className="text-sm text-ink-muted">This is recorded in the audit log as your confirmation. Only upload videos you are allowed to stream.</p>
          <Field label="Reference (contract or internal note)"><input className="input" value={reference} onChange={(e) => setReference(e.target.value)} required minLength={3} /></Field>
          <Field label="Countries" hint="WW for worldwide, or country codes: EG, SA, AE"><input className="input" value={territories} onChange={(e) => setTerritories(e.target.value)} /></Field>
          <Field label="Valid until"><input className="input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} required /></Field>
        </form>
      </Modal>
    </div>
  );
}

// ── Upload center ───────────────────────────────────────────────────────

function useUploader() {
  useSyncExternalStore(uploader.subscribe, uploader.snapshot);
  return uploader.items;
}

function MatchCell({ u }: { u: UploadDto | null }) {
  if (!u) return <span className="text-ink-dim">matching…</span>;
  const m = u.match;
  if (!m.animeId) return <span className="text-rose">No match{m.parsed.title ? ` for “${m.parsed.title}”` : ''}</span>;
  return (
    <span className="min-w-0">
      <span className="block truncate">{u.animeTitle ?? '—'}</span>
      <span className="font-mono text-[11px] text-ink-dim">
        {m.seasonNumber && m.seasonNumber !== 1 ? `S${m.seasonNumber} ` : ''}EP {m.episodeNumber ?? '?'}
        {u.episodeTitle ? ` · ${u.episodeTitle}` : ''} · {Math.round(m.confidence * 100)}%
      </span>
    </span>
  );
}

function itemStatus(i: UploadItem) {
  if (i.state === 'error') return 'FAILED';
  if (i.state === 'cancelled') return 'CANCELLED';
  if (i.state === 'waiting') return 'WAITING';
  if (i.state !== 'sent') return 'UPLOADING';
  return i.upload?.status ?? 'UPLOADED';
}

function UploadCenter({ onChange }: { onChange: () => void }) {
  const toast = useToast();
  const items = useUploader();
  const [drag, setDrag] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [assigning, setAssigning] = useState<UploadDto | null>(null);
  const history = useApi(() => importApi.uploads({ limit: 50 }), []);
  usePoll(history.reload, 5000, items.some((i) => i.state !== 'cancelled'));

  const add = (entries: { file: File; path: string }[]) => {
    const r = uploader.add(entries);
    const notes = [`${r.videos} video${r.videos === 1 ? '' : 's'}`, r.subtitles ? `${r.subtitles} subtitle file(s)` : '', r.skipped.length ? `${r.skipped.length} other file(s) skipped` : ''].filter(Boolean);
    toast(`Added ${notes.join(', ')}`);
    if (r.unmatchedSubtitles.length) toast(`No video found for: ${r.unmatchedSubtitles.slice(0, 3).join(', ')}${r.unmatchedSubtitles.length > 3 ? '…' : ''}`);
    onChange();
  };
  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    add(await filesFromDrop(e.dataTransfer));
  };
  const total = items.reduce((s, i) => s + i.file.size, 0);
  const sent = items.reduce((s, i) => s + (i.state === 'sent' ? i.file.size : i.sentBytes), 0);
  const speed = items.reduce((s, i) => s + (i.state === 'uploading' ? i.bytesPerSecond : 0), 0);

  return (
    <div className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        className={cn('panel grid place-items-center gap-3 border-dashed p-10 text-center transition', drag ? 'border-cyan bg-cyan/5' : 'border-line')}
      >
        <FolderUp className="h-10 w-10 text-cyan" />
        <div>
          <p className="font-display text-lg font-bold">Drop a folder of episodes here</p>
          <p className="text-sm text-ink-muted">Folders like “Frieren/Season 1/01.mkv” or names like “[Group] Title - 05 [1080p].mkv” are matched automatically. Subtitle files with the same name (“05.ar.srt”) are attached.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-primary btn-sm" onClick={() => folderInput.current?.click()}><FolderUp className="h-4 w-4" /> Choose folder</button>
          <button className="btn-ghost btn-sm" onClick={() => fileInput.current?.click()}><FileVideo className="h-4 w-4" /> Choose files</button>
        </div>
        <input ref={folderInput} type="file" className="hidden" multiple {...({ webkitdirectory: '', directory: '' } as object)} onChange={(e) => (add(filesFromInput(e.target.files)), (e.target.value = ''))} />
        <input ref={fileInput} type="file" className="hidden" multiple accept="video/*,.mkv,.ts,.m2ts,.srt,.vtt,.ass,.ssa" onChange={(e) => (add(filesFromInput(e.target.files)), (e.target.value = ''))} />
      </div>

      {items.length > 0 && (
        <Panel
          title={`This session · ${items.length} file${items.length === 1 ? '' : 's'}`}
          subtitle={`${bytes(sent)} of ${bytes(total)}${speed ? ` · ${bytes(speed)}/s` : ''}`}
          actions={<button className="btn-ghost btn-sm" onClick={() => uploader.clearFinished()}>Clear finished</button>}
        >
          <div className="mb-3"><Progress value={total ? (sent / total) * 100 : 0} /></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="label text-left"><tr><th className="py-2 pr-3">File</th><th className="pr-3">Matched to</th><th className="pr-3">Progress</th><th className="pr-3">Status</th><th /></tr></thead>
              <tbody className="divide-y divide-line">
                {items.map((i) => {
                  const st = itemStatus(i);
                  const pct = i.state === 'sent' ? 100 : (i.sentBytes / i.file.size) * 100;
                  return (
                    <tr key={i.key} className="align-top">
                      <td className="max-w-[18rem] py-2 pr-3">
                        <span className="block truncate" title={i.path}>{i.path}</span>
                        <span className="font-mono text-[11px] text-ink-dim">{bytes(i.file.size)}{i.subtitles.length ? ` · +${i.subtitles.length} subtitle` : ''}{i.resumed ? ' · resumed' : ''}</span>
                      </td>
                      <td className="max-w-[16rem] pr-3"><MatchCell u={i.upload} /></td>
                      <td className="w-40 pr-3 pt-3">
                        <Progress value={pct} accent={i.state === 'error' ? 'rose' : pct >= 100 ? 'mint' : 'cyan'} />
                        <span className="font-mono text-[11px] text-ink-dim">{pct.toFixed(0)}%{i.upload?.stage ? ` · ${i.upload.stage}` : ''}</span>
                      </td>
                      <td className="pr-3">
                        <StatusBadge status={st} />
                        {(i.error || i.upload?.error) && <p className="mt-1 max-w-[16rem] text-xs text-rose">{i.error ?? i.upload?.error}</p>}
                        {i.upload?.status === 'NEEDS_REVIEW' && <p className="mt-1 max-w-[16rem] text-xs text-amber">{i.upload.match.reasons.map((r) => REASONS[r] ?? r).join(' · ')}</p>}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        {i.state === 'error' && <button className="btn-ghost btn-sm" onClick={() => uploader.retry(i.key)}><RotateCcw className="h-3.5 w-3.5" /> Retry</button>}
                        {i.upload && ['NEEDS_REVIEW', 'UPLOADING'].includes(i.upload.status) && <button className="btn-ghost btn-sm" onClick={() => setAssigning(i.upload)}><Wand2 className="h-3.5 w-3.5" /> Match</button>}
                        {i.upload?.status === 'FAILED' && <button className="btn-ghost btn-sm" onClick={async () => (await importApi.retry(i.upload!.id).catch((e) => toast(errorText(e))), uploader.refresh(i.upload!.id))}><RotateCcw className="h-3.5 w-3.5" /> Retry</button>}
                        {['waiting', 'starting', 'uploading', 'error'].includes(i.state) && <button className="btn-ghost btn-sm" onClick={() => uploader.cancel(i.key)} aria-label="Cancel"><X className="h-3.5 w-3.5" /></button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <UploadHistory data={history} onAssign={setAssigning} />
      {assigning && (
        <AssignModal
          upload={assigning}
          onClose={() => setAssigning(null)}
          onDone={(u) => {
            setAssigning(null);
            void uploader.refresh(u.id);
            history.reload();
            onChange();
          }}
        />
      )}
    </div>
  );
}

function UploadHistory({ data, onAssign }: { data: ReturnType<typeof useApi<Awaited<ReturnType<typeof importApi.uploads>>>>; onAssign: (u: UploadDto) => void }) {
  const toast = useToast();
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
    } catch (e) {
      toast(errorText(e));
    }
    data.reload();
  };
  return (
    <Panel title="Upload history" subtitle="Every upload, newest first. Unfinished uploads resume when you drop the same file again." actions={<button className="btn-ghost btn-sm" onClick={data.reload}><RefreshCw className="h-3.5 w-3.5" /></button>}>
      {data.error && <ErrorBox message={data.error} onRetry={data.reload} />}
      {!data.data ? (
        <Loading />
      ) : !data.data.items.length ? (
        <Empty icon={<CloudUpload className="h-6 w-6" />} title="No uploads yet" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="label text-left"><tr><th className="py-2 pr-3">File</th><th className="pr-3">Episode</th><th className="pr-3">Video</th><th className="pr-3">Status</th><th className="pr-3">When</th><th /></tr></thead>
            <tbody className="divide-y divide-line">
              {data.data.items.map((u) => (
                <tr key={u.id} className="align-top">
                  <td className="max-w-[18rem] py-2 pr-3"><span className="block truncate" title={u.relativePath}>{u.relativePath}</span><span className="font-mono text-[11px] text-ink-dim">{bytes(u.sizeBytes)}{u.status === 'UPLOADING' ? ` · ${Math.round((u.bytesReceived / u.sizeBytes) * 100)}% received` : ''}</span></td>
                  <td className="max-w-[16rem] pr-3"><MatchCell u={u} /></td>
                  <td className="pr-3 font-mono text-[11px] text-ink-dim">
                    {u.probe ? `${u.probe.width}×${u.probe.height} ${u.probe.video_codec} · ${clockTime(u.probe.duration_seconds)}` : '—'}
                    {u.probe && <><br />audio {u.probe.audio.map((a) => a.language).join(', ') || 'none'}{u.subtitleLanguages.length ? ` · subs ${u.subtitleLanguages.join(', ')}` : ''}</>}
                  </td>
                  <td className="pr-3">
                    <StatusBadge status={u.status} />
                    {u.stage && <span className="ml-1 font-mono text-[11px] text-ink-dim">{u.stage}</span>}
                    {u.error && <p className="mt-1 max-w-[18rem] text-xs text-rose">{u.error}</p>}
                    {u.status === 'NEEDS_REVIEW' && <p className="mt-1 max-w-[18rem] text-xs text-amber">{u.match.reasons.map((r) => REASONS[r] ?? r).join(' · ')}</p>}
                  </td>
                  <td className="pr-3 font-mono text-[11px] text-ink-dim">{fmt.ago(u.createdAt)}</td>
                  <td className="whitespace-nowrap text-right">
                    {['NEEDS_REVIEW', 'FAILED', 'DUPLICATE', 'UPLOADING'].includes(u.status) && <button className="btn-ghost btn-sm" onClick={() => onAssign(u)}><Wand2 className="h-3.5 w-3.5" /> Match</button>}
                    {u.status === 'FAILED' && <button className="btn-ghost btn-sm" onClick={() => act(() => importApi.retry(u.id), 'Retrying')}><RotateCcw className="h-3.5 w-3.5" /> Retry</button>}
                    {['UPLOADING', 'NEEDS_REVIEW', 'FAILED', 'DUPLICATE'].includes(u.status) && <button className="btn-ghost btn-sm" onClick={() => act(() => importApi.cancel(u.id), 'Upload cancelled')} aria-label="Cancel"><X className="h-3.5 w-3.5" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-dim">{fmt.num(data.data.total)} uploads in total</p>
        </div>
      )}
    </Panel>
  );
}

// ── Manual matching ─────────────────────────────────────────────────────

function AssignModal({ upload, onClose, onDone }: { upload: UploadDto; onClose: () => void; onDone: (u: UploadDto) => void }) {
  const toast = useToast();
  const [q, setQ] = useState(upload.match.parsed.title ?? '');
  const [hits, setHits] = useState<TitleHit[]>([]);
  const [anime, setAnime] = useState<string | null>(upload.match.animeId ?? upload.match.candidates[0]?.animeId ?? null);
  const [episodes, setEpisodes] = useState<EpisodeState[] | null>(null);
  const [episodeId, setEpisodeId] = useState<string | null>(upload.match.episodeId);
  const [newNumber, setNewNumber] = useState<string>(upload.match.parsed.episode != null ? String(upload.match.parsed.episode) : '');
  const [replace, setReplace] = useState(upload.match.reasons.includes('EPISODE_ALREADY_HAS_VIDEO'));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    const t = setTimeout(() => importApi.titles(q.trim()).then((r) => setHits(r.items)).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    setEpisodes(null);
    if (anime) importApi.episodes(anime).then((r) => setEpisodes(r.episodes)).catch((e) => toast(errorText(e)));
  }, [anime, toast]);

  const chosen = episodes?.find((e) => e.id === episodeId);
  const save = async () => {
    setBusy(true);
    try {
      const body = episodeId ? { episodeId, replaceExisting: replace } : { animeId: anime!, episodeNumber: Number(newNumber), createEpisode: true, replaceExisting: replace };
      const u = await importApi.assign(upload.id, body);
      toast(u.status === 'QUEUED' ? 'Matched — processing will start shortly' : 'Matched');
      onDone(u);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const canSave = !!anime && (!!episodeId || (newNumber !== '' && Number(newNumber) >= 0));
  return (
    <Modal open onClose={onClose} wide title={`Match “${upload.fileName}”`} footer={<button className="btn-primary btn-sm" disabled={!canSave || busy} onClick={save}>Assign to episode</button>}>
      <div className="space-y-4">
        {upload.match.candidates.length > 0 && (
          <div>
            <p className="label mb-1.5">Suggestions</p>
            <div className="flex flex-wrap gap-2">
              {upload.match.candidates.map((c) => (
                <button key={c.animeId} className={cn('chip', anime === c.animeId && 'border-cyan text-cyan')} onClick={() => (setAnime(c.animeId), setEpisodeId(null))}>
                  {c.title} {c.seasonYear ? `(${c.seasonYear})` : ''} · {Math.round(c.score * 100)}%
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label="Find a title">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
            <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, romaji or Japanese" />
          </div>
        </Field>
        {hits.length > 0 && (
          <ul className="max-h-40 divide-y divide-line overflow-y-auto rounded-lg border border-line text-sm">
            {hits.map((h) => (
              <li key={h.id}>
                <button className={cn('flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-white/5', anime === h.id && 'bg-cyan/10')} onClick={() => (setAnime(h.id), setEpisodeId(null))}>
                  <span className="min-w-0 truncate">{h.title}<span className="ml-2 text-xs text-ink-dim">{h.alternativeTitles.filter((t) => t !== h.title).slice(0, 2).join(' · ')}</span></span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-dim">{[h.format, h.seasonYear, h.episodes ? `${h.episodes} ep` : null].filter(Boolean).join(' · ')}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {anime && (
          <div>
            <p className="label mb-1.5">Episode</p>
            {!episodes ? (
              <Loading />
            ) : (
              <div className="grid max-h-56 grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-8">
                {episodes.map((e) => (
                  <button
                    key={e.id}
                    title={[e.title, e.state].filter(Boolean).join(' · ')}
                    onClick={() => setEpisodeId(e.id)}
                    className={cn(
                      'rounded-md border px-2 py-1.5 font-mono text-xs',
                      episodeId === e.id ? 'border-cyan bg-cyan/15 text-cyan' : e.state === 'READY' ? 'border-mint/40 text-mint' : e.state === 'MISSING_VIDEO' ? 'border-line text-ink-muted' : 'border-amber/40 text-amber',
                    )}
                  >
                    {e.seasonNumber !== 1 ? `S${e.seasonNumber}·` : ''}{e.number}
                  </button>
                ))}
              </div>
            )}
            {chosen && <p className="mt-2 text-sm text-ink-muted">Episode {chosen.number}{chosen.title ? ` — ${chosen.title}` : ''} · <StatusBadge status={chosen.state} /></p>}
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Field label="…or a number the catalogue doesn’t have yet" hint="Creates the episode record">
                <input className="input w-32" inputMode="numeric" value={episodeId ? '' : newNumber} onChange={(e) => (setEpisodeId(null), setNewNumber(e.target.value.replace(/\D/g, '')))} placeholder="e.g. 13" />
              </Field>
            </div>
            <div className="mt-3"><Toggle checked={replace} onChange={setReplace} label="Replace the episode’s current video if it has one" /></div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Review ───────────────────────────────────────────────────────────────

function Review({ onChange }: { onChange: () => void }) {
  const toast = useToast();
  const list = useApi(() => importApi.uploads({ status: 'NEEDS_REVIEW', limit: 200 }), []);
  const [assigning, setAssigning] = useState<UploadDto | null>(null);
  const rematch = async () => {
    try {
      const r = await importApi.rematch();
      toast(`Checked ${r.checked}: ${r.changed} matched differently, ${r.queued} sent to processing`);
      list.reload();
      onChange();
    } catch (e) {
      toast(errorText(e));
    }
  };
  const accept = async (u: UploadDto) => {
    try {
      await importApi.assign(u.id, { episodeId: u.match.episodeId!, replaceExisting: u.match.reasons.includes('EPISODE_ALREADY_HAS_VIDEO') });
      toast('Accepted — processing');
      list.reload();
      onChange();
    } catch (e) {
      toast(errorText(e));
    }
  };
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  return (
    <Panel title="Uploads waiting for a decision" subtitle="Files whose episode wasn’t certain, or that would replace a video. Nothing is published until you decide." actions={<button className="btn-ghost btn-sm" onClick={rematch}><Wand2 className="h-3.5 w-3.5" /> Match again</button>}>
      {!list.data.items.length ? (
        <Empty icon={<CheckCircle2 className="h-6 w-6" />} title="Nothing to review" hint="Every uploaded file was matched." />
      ) : (
        <ul className="divide-y divide-line">
          {list.data.items.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium" title={u.relativePath}>{u.relativePath}</p>
                <p className="text-xs text-amber">{u.match.reasons.map((r) => REASONS[r] ?? r).join(' · ')}</p>
                <p className="text-sm text-ink-muted">{u.match.animeId ? <>Best guess: {u.animeTitle} · EP {u.match.episodeNumber ?? '?'} ({Math.round(u.match.confidence * 100)}%)</> : 'No guess'}</p>
              </div>
              <div className="flex gap-2">
                {u.match.episodeId && <button className="btn-primary btn-sm" onClick={() => accept(u)}><CheckCircle2 className="h-3.5 w-3.5" /> {u.match.reasons.includes('EPISODE_ALREADY_HAS_VIDEO') ? 'Replace video' : 'Accept'}</button>}
                <button className="btn-ghost btn-sm" onClick={() => setAssigning(u)}><Wand2 className="h-3.5 w-3.5" /> Choose episode</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {assigning && <AssignModal upload={assigning} onClose={() => setAssigning(null)} onDone={() => (setAssigning(null), list.reload(), onChange())} />}
    </Panel>
  );
}

// ── Synchronisation ─────────────────────────────────────────────────────

const KINDS = ['TRENDING', 'POPULAR', 'TOP_RATED', 'SEASONAL', 'AIRING', 'UPCOMING', 'GENRE', 'SEARCH'] as const;

function Sync() {
  const toast = useToast();
  const status = useApi(() => importApi.sync(), []);
  usePoll(status.reload, 5000);
  const [kind, setKind] = useState<(typeof KINDS)[number]>('TRENDING');
  const [pages, setPages] = useState(5);
  const [season, setSeason] = useState('WINTER');
  const [year, setYear] = useState(new Date().getFullYear());
  const [genre, setGenre] = useState('Action');
  const [search, setSearch] = useState('');
  const run = async (body: Record<string, unknown>) => {
    try {
      const r = await importApi.runSync(body);
      toast(r.created ? 'Sync started' : 'That sync is already running');
      status.reload();
    } catch (e) {
      toast(errorText(e));
    }
  };
  const discover = (e: FormEvent) => {
    e.preventDefault();
    void run({ type: 'discover', kind, pages, ...(kind === 'SEASONAL' ? { season, year } : {}), ...(kind === 'GENRE' ? { genre } : {}), ...(kind === 'SEARCH' ? { search } : {}) });
  };
  if (status.error) return <ErrorBox message={status.error} onRetry={status.reload} />;
  if (!status.data) return <Loading />;
  const s = status.data;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Discover from AniList" subtitle="Imports titles with their seasons and episode records (50 titles per page; AniList allows about 30 requests a minute).">
          <form onSubmit={discover} className="grid gap-3 sm:grid-cols-2">
            <Field label="List">
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])}>
                {KINDS.map((k) => <option key={k} value={k}>{k.replace('_', ' ').toLowerCase()}</option>)}
              </select>
            </Field>
            <Field label="Pages (max 100)"><input className="input" type="number" min={1} max={100} value={pages} onChange={(e) => setPages(Number(e.target.value))} /></Field>
            {kind === 'SEASONAL' && (
              <>
                <Field label="Season"><select className="input" value={season} onChange={(e) => setSeason(e.target.value)}>{['WINTER', 'SPRING', 'SUMMER', 'FALL'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                <Field label="Year"><input className="input" type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} /></Field>
              </>
            )}
            {kind === 'GENRE' && <Field label="Genre"><input className="input" value={genre} onChange={(e) => setGenre(e.target.value)} /></Field>}
            {kind === 'SEARCH' && <Field label="Search"><input className="input" value={search} onChange={(e) => setSearch(e.target.value)} required minLength={2} /></Field>}
            <div className="flex items-end"><button className="btn-primary btn-sm"><Sparkles className="h-4 w-4" /> Discover</button></div>
          </form>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
            <button className="btn-ghost btn-sm" onClick={() => run({ type: 'crawl' })}><Database className="h-4 w-4" /> Full catalogue crawl</button>
            <button className="btn-ghost btn-sm" onClick={() => run({ type: 'airing', hours: 72 })}><RefreshCw className="h-4 w-4" /> New episodes (72 h)</button>
            <button className="btn-ghost btn-sm" onClick={() => run({ type: 'refresh', limit: 1000, olderThanHours: 24 })}><RotateCcw className="h-4 w-4" /> Refresh metadata</button>
            <button className="btn-ghost btn-sm" onClick={() => run({ type: 'audit' })}><ListChecks className="h-4 w-4" /> Audit</button>
          </div>
        </Panel>
        <Panel title="Schedule" subtitle={s.scheduleEnabled ? 'Runs automatically on this server' : 'Not running on this server: it needs JOB_WORKER and SYNC_SCHEDULE on (local in-memory API: start it with --sync). You can still run each sync by hand.'}>
          <ul className="divide-y divide-line text-sm">
            {s.schedule.map((x) => {
              const last = x.syncType ? s.lastRuns.find((r) => r.syncType === x.syncType) : undefined;
              return (
                <li key={x.name} className="flex items-center justify-between gap-3 py-2">
                  <span><span className="font-medium">{x.description}</span><span className="ml-2 font-mono text-[11px] text-ink-dim">every {x.everyMinutes >= 1440 ? `${x.everyMinutes / 1440}d` : x.everyMinutes >= 60 ? `${x.everyMinutes / 60}h` : `${x.everyMinutes}m`}</span></span>
                  <span className="shrink-0 font-mono text-[11px] text-ink-dim">{last ? <>{fmt.ago(last.at)} <StatusBadge status={last.status} /></> : 'not run yet'}</span>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
      {s.running.length > 0 && (
        <Panel title="Running now">
          {s.running.map((j) => (
            <div key={j.id} className="mb-3">
              <div className="mb-1 flex justify-between text-sm"><span className="font-mono">{j.type}</span><span className="text-ink-muted">{j.progress.message}</span></div>
              <Progress value={j.progress.total ? (j.progress.current / j.progress.total) * 100 : 5} />
            </div>
          ))}
        </Panel>
      )}
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Sync history">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="label text-left"><tr><th className="py-2 pr-3">Sync</th><th className="pr-3">Status</th><th className="pr-3">Titles</th><th className="pr-3">Failed</th><th>Started</th></tr></thead>
              <tbody className="divide-y divide-line">
                {s.recent.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-mono text-xs">{r.syncType}</td>
                    <td className="pr-3"><StatusBadge status={r.status} />{r.error && <p className="max-w-[14rem] truncate text-xs text-rose" title={r.error}>{r.error}</p>}</td>
                    <td className="pr-3 font-mono">{fmt.num(r.processed)}</td>
                    <td className="pr-3 font-mono">{r.failed}</td>
                    <td className="font-mono text-[11px] text-ink-dim">{fmt.dateTime(r.startedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!s.recent.length && <Empty title="No sync has run yet" />}
          </div>
        </Panel>
        <Panel title="Sync errors">
          {s.errors.length ? (
            <ul className="divide-y divide-line text-sm">
              {s.errors.map((e) => (
                <li key={e.id} className="py-2">
                  <div className="flex justify-between gap-2"><span className="font-mono text-xs">{e.type}</span><span className="font-mono text-[11px] text-ink-dim">{fmt.ago(e.at)} · {e.attempts} attempts</span></div>
                  <p className="text-xs text-rose">{e.error}</p>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon={<CheckCircle2 className="h-6 w-6" />} title="No sync errors" />
          )}
        </Panel>
      </div>
    </div>
  );
}

// ── Missing videos ──────────────────────────────────────────────────────

function Missing() {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [partial, setPartial] = useState(false);
  const [page, setPage] = useState(1);
  const list = useApi(() => importApi.missing({ search: q || undefined, onlyPartial: partial ? 'true' : undefined, page, limit: 50 }), [q, partial, page]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Panel
      title="Episodes waiting for video"
      subtitle="Titles with partly uploaded seasons come first."
      actions={
        <form onSubmit={(e) => (e.preventDefault(), setPage(1), setQ(search))} className="flex items-center gap-2">
          <Toggle checked={partial} onChange={(v) => (setPartial(v), setPage(1))} label="Only partly uploaded" />
          <input className="input h-8 w-48" placeholder="Search titles" value={search} onChange={(e) => setSearch(e.target.value)} />
        </form>
      }
    >
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {!list.data ? (
        <Loading />
      ) : !list.data.items.length ? (
        <Empty icon={<CheckCircle2 className="h-6 w-6" />} title="Nothing missing here" />
      ) : (
        <>
          <table className="w-full text-sm">
            <thead className="label text-left"><tr><th className="py-2 pr-3">Title</th><th className="pr-3">Ready</th><th className="pr-3">Missing episodes</th><th /></tr></thead>
            <tbody className="divide-y divide-line">
              {list.data.items.map((r) => (
                <tr key={r.animeId}>
                  <td className="py-2 pr-3"><span className="block">{r.title}</span><span className="font-mono text-[11px] text-ink-dim">{[r.format, r.seasonYear, r.status].filter(Boolean).join(' · ')}</span></td>
                  <td className="w-40 pr-3"><Progress value={(r.ready / r.episodes) * 100} accent="mint" /><span className="font-mono text-[11px] text-ink-dim">{r.ready}/{r.episodes}</span></td>
                  <td className="pr-3 font-mono text-xs text-ink-muted">{r.missingNumbers}</td>
                  <td className="text-right"><button className="btn-ghost btn-sm" onClick={() => setOpen(r.animeId)}>Episodes</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex items-center justify-between text-xs text-ink-dim">
            <span>{fmt.num(list.data.total)} titles with missing video</span>
            <span className="flex gap-2">
              <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button className="btn-ghost btn-sm" disabled={page * 50 >= list.data.total} onClick={() => setPage(page + 1)}>Next</button>
            </span>
          </div>
        </>
      )}
      <EpisodesDrawer animeId={open} onClose={() => setOpen(null)} />
    </Panel>
  );
}

function EpisodesDrawer({ animeId, onClose }: { animeId: string | null; onClose: () => void }) {
  const data = useApi(() => (animeId ? importApi.episodes(animeId) : Promise.resolve(null)), [animeId]);
  return (
    <Drawer open={!!animeId} onClose={onClose} title={data.data?.anime.title ?? 'Episodes'}>
      {!data.data ? (
        <Loading />
      ) : (
        <ul className="divide-y divide-line text-sm">
          {data.data.episodes.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate"><span className="font-mono text-ink-dim">{e.seasonNumber !== 1 ? `S${e.seasonNumber} ` : ''}EP {e.number}</span> {e.title}</span>
              <StatusBadge status={e.state} />
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  );
}

// ── Jobs ────────────────────────────────────────────────────────────────

function Jobs() {
  const toast = useToast();
  const [status, setStatus] = useState<string>('');
  const list = useApi(() => importApi.jobs({ status: status || undefined, limit: 100 }), [status]);
  usePoll(list.reload, 5000);
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
    } catch (e) {
      toast(errorText(e));
    }
    list.reload();
  };
  return (
    <Panel
      title="Background jobs"
      subtitle="Catalogue sync, upload inspection and video processing. Failed jobs retry automatically with back-off before they stop."
      actions={
        <select className="input h-8 w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'].map((s) => <option key={s}>{s}</option>)}
        </select>
      }
    >
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {!list.data ? (
        <Loading />
      ) : !list.data.items.length ? (
        <Empty title="No jobs" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="label text-left"><tr><th className="py-2 pr-3">Job</th><th className="pr-3">Status</th><th className="pr-3">Progress</th><th className="pr-3">Tries</th><th className="pr-3">Created</th><th /></tr></thead>
            <tbody className="divide-y divide-line">
              {list.data.items.map((j: JobDto) => (
                <tr key={j._id} className="align-top">
                  <td className="py-2 pr-3 font-mono text-xs">{j.type}</td>
                  <td className="pr-3"><StatusBadge status={j.status} />{j.error && <p className="mt-1 max-w-[20rem] text-xs text-rose">{j.error}</p>}</td>
                  <td className="w-56 pr-3">
                    {j.status === 'RUNNING' && <Progress value={j.progress.total ? (j.progress.current / j.progress.total) * 100 : 5} />}
                    <span className="text-xs text-ink-muted">{j.progress.message ?? (j.result ? Object.entries(j.result).filter(([, v]) => typeof v === 'number').slice(0, 4).map(([k, v]) => `${k} ${v}`).join(' · ') : '')}</span>
                  </td>
                  <td className="pr-3 font-mono text-xs">{j.attempts}/{j.max_attempts}</td>
                  <td className="pr-3 font-mono text-[11px] text-ink-dim">{fmt.dateTime(j.created_at)}</td>
                  <td className="whitespace-nowrap text-right">
                    {['FAILED', 'CANCELLED'].includes(j.status) && <button className="btn-ghost btn-sm" onClick={() => act(() => importApi.retryJob(j._id), 'Job queued again')}><RotateCcw className="h-3.5 w-3.5" /> Retry</button>}
                    {['QUEUED', 'RUNNING'].includes(j.status) && <button className="btn-ghost btn-sm" onClick={() => act(() => importApi.cancelJob(j._id), 'Cancelling')}><X className="h-3.5 w-3.5" /> Cancel</button>}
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
