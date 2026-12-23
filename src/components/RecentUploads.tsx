// "What happened to my uploads?" on the Anime page. Always visible: whether
// uploaded videos may play, whether the server is processing, and the latest
// uploads with their result, read from the server (so it survives a refresh).
import { useEffect, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { importApi, type ImportOverview, type UploadDto } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { DeleteVideoButton } from '@/components/DeleteVideoButton';
import { ErrorBox, Panel, StatusBadge, cn, fmt } from '@/components/ui';

const space = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.floor(n / 1024 ** 2)} MB`);

const WORKING: UploadDto['status'][] = ['UPLOADING', 'UPLOADED', 'INSPECTING', 'QUEUED', 'PROCESSING'];

/** "1 h 12 min", "6 min", "40 s" between two times. */
function span(from: string | null | undefined, to: string | null | undefined) {
  if (!from || !to) return null;
  const s = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** How long each step took, so a slow one can be spotted. */
function timings(u: UploadDto) {
  const sent = span(u.createdAt, u.uploadedAt);
  const sending = u.source === 'MEGA' ? 'Download from MEGA' : u.source === 'MP4' ? 'Download' : 'Upload';
  if (u.status === 'READY') {
    const parts = [sent && `${sending} ${sent}`, span(u.uploadedAt, u.processingStartedAt) && `checks ${span(u.uploadedAt, u.processingStartedAt)}`, span(u.processingStartedAt, u.completedAt) && `conversion ${span(u.processingStartedAt, u.completedAt)}`];
    return parts.filter(Boolean).join(' · ') || null;
  }
  if (u.status === 'PROCESSING' && u.processingStartedAt) return `${sent ? `${sending} took ${sent} · ` : ''}converting for ${span(u.processingStartedAt, new Date().toISOString())}`;
  return null;
}

/** `refreshKey` changes when an upload on this page moves on. */
export function RecentUploads({ overview, refreshKey, onOpen, onDeleted }: { overview: ReturnType<typeof useApi<ImportOverview>>; refreshKey: string; onOpen: (animeId: string) => void; onDeleted: () => void }) {
  const list = useApi(() => importApi.uploads({ limit: 5 }), [refreshKey]);
  const items = list.data?.items ?? [];
  const working = items.some((u) => WORKING.includes(u.status));
  useEffect(() => {
    if (!working) return;
    const t = setInterval(list.reload, 10_000);
    return () => clearInterval(t);
  }, [working, list.reload]);

  // The counters follow the list: refresh them when an upload appears or changes state.
  const states = list.data ? items.map((u) => `${u.id}:${u.status}`).join('|') : null;
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (states === null) return;
    if (seen.current !== null && seen.current !== states) overview.reload();
    seen.current = states;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [states]);

  const o = overview.data;
  const error = overview.error ?? list.error;
  const reload = () => {
    overview.reload();
    list.reload();
  };
  return (
    <Panel
      className="mb-5"
      title="Your uploads"
      subtitle="The latest videos sent to the server and what happened to them."
      actions={
        <button type="button" className="btn-ghost btn-sm" onClick={reload} aria-label="Refresh uploads">
          <RefreshCw className={cn('h-3.5 w-3.5', (list.loading || overview.loading) && 'animate-spin')} />
        </button>
      }
    >
      {error && <ErrorBox message={`Could not check your uploads: ${error}`} onRetry={reload} />}
      {o && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className={cn('chip', o.rights.active ? 'border-mint/40 text-mint' : 'border-amber/40 text-amber')}>{o.rights.active ? 'Streaming rights confirmed' : 'Streaming rights not confirmed'}</span>
          <span className={cn('chip', o.jobs.worker.running ? 'border-mint/40 text-mint' : 'border-rose/40 text-rose')}>{o.jobs.worker.running ? 'Video processing running' : 'Video processing stopped: uploads will wait'}</span>
          {o.storage && <span className={cn('chip', o.storage.ok ? 'border-mint/40 text-mint' : 'border-rose/40 text-rose')}>{!o.storage.ok ? 'The server cannot store videos' : o.storage.bucket ? 'Videos kept in object storage' : 'Videos kept on the server’s disk'}</span>}
          <span className="chip">{fmt.num(o.uploads.ready)} ready</span>
          <span className="chip">{fmt.num(o.uploads.pending)} in progress</span>
          <span className={cn('chip', o.uploads.failed > 0 && 'border-rose/40 text-rose')}>{fmt.num(o.uploads.failed)} failed</span>
          {o.uploads.needsReview > 0 && <span className="chip border-amber/40 text-amber">{fmt.num(o.uploads.needsReview)} waiting for review</span>}
        </div>
      )}
      {o?.storage?.ok && o.storage.freeBytes !== undefined && (
        <p className={cn('mt-3 break-words text-xs', !o.storage.bucket && o.storage.freeBytes < 2 * 1024 ** 3 ? 'text-amber' : 'text-ink-dim')}>
          Server disk: {space(o.storage.freeBytes)} free in {o.storage.path}.
          {o.storage.bucket
            ? ' Videos that do not fit there are kept in your storage while they are converted, so any size works.'
            : o.storage.freeBytes < 2 * 1024 ** 3 && ' Videos are converted there, so a video needs about twice its size free. Connect a storage bucket (STORAGE_* settings) or give the backend more disk.'}
        </p>
      )}
      {o?.storage && !o.storage.ok && <p className="mt-3 break-words text-sm text-rose">{o.storage.message}</p>}
      {o?.storage?.ok && o.storage.usingFallback && <p className="mt-3 break-words text-sm text-amber">Uploads work, but in a temporary folder: {o.storage.message}.{!o.storage.bucket && ' Uploaded videos are lost when the server restarts. Set up object storage (STORAGE_…) or a volume at MEDIA_ROOT.'}</p>}
      {list.data && !items.length && <p className="mt-3 text-sm text-ink-muted">No video has reached the server yet. Open a title below and press “Upload video”.</p>}
      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-line/60">
          {items.map((u) => (
            <li key={u.id} className="py-2 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StatusBadge status={u.status} />
                {u.match.animeId ? (
                  <button type="button" className="min-w-0 max-w-full truncate text-left text-ink hover:text-cyan" onClick={() => onOpen(u.match.animeId!)}>
                    {u.animeTitle ?? u.fileName}
                    {u.match.episodeNumber != null && <span className="text-ink-dim"> · EP {u.match.episodeNumber}</span>}
                  </button>
                ) : (
                  <span className="text-ink-muted">No matching title</span>
                )}
                <span className="min-w-0 max-w-[18rem] truncate text-xs text-ink-dim" title={u.fileName}>{u.fileName}</span>
                {(u.source === 'MEGA' || u.source === 'MP4') && <span className="chip border-violet/40 text-violet-soft">{u.source === 'MP4' ? 'MP4 link' : 'MEGA'}</span>}
                {u.status === 'UPLOADING' && <span className="text-xs text-ink-dim">{Math.round((u.bytesReceived / Math.max(1, u.sizeBytes)) * 100)}% {u.source === 'MEGA' ? 'downloaded from MEGA' : u.source === 'MP4' ? 'downloaded' : 'received'}</span>}
                <span className="ml-auto font-mono text-[11px] text-ink-dim">{fmt.ago(u.createdAt)}</span>
                {u.status === 'READY' && u.match.episodeId && (
                  <DeleteVideoButton
                    episodeId={u.match.episodeId}
                    name={`${u.animeTitle ?? u.fileName}${u.match.episodeNumber != null ? ` · EP ${u.match.episodeNumber}` : ''}`}
                    onDone={() => {
                      reload();
                      onDeleted();
                    }}
                  />
                )}
              </div>
              {timings(u) && <p className="mt-1 text-xs text-ink-dim">{timings(u)}</p>}
              {u.error && <p className={cn('mt-1 break-words text-xs', u.status === 'FAILED' ? 'text-rose' : 'text-amber')}>{u.error.slice(0, 400)}</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-ink-dim">
        Retry, match or cancel uploads in <Link to="/import" className="text-cyan hover:underline">Import &amp; Upload</Link>.
      </p>
    </Panel>
  );
}
