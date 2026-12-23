// The admin Anime page: every title in the catalogue (built from AniList),
// its metadata and cast, and for each episode or movie: upload the video or
// add a direct link, or an embed player page (its own player).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { DeleteVideoButton } from '@/components/DeleteVideoButton';
import { RecentUploads } from '@/components/RecentUploads';
import { RightsBanner } from '@/components/RightsBanner';
import { catalogApi, errorText, importApi, type CatalogDetail, type CatalogEpisode, type CatalogQuery, type CatalogRow, type EpisodeAsset, type TitleKind } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { SUB_EXT, VIDEO_EXT, uploader, type UploadItem } from '@/lib/uploader';
import { ConfirmButton, Drawer, Empty, ErrorBox, Field, Loading, Modal, PageHeader, Panel, Progress, StatCard, StatusBadge, Tabs, Toggle, cn, fmt, useToast } from '@/components/ui';

/////////////////////////////------------------------------New Feature { Reset } ---------------------------
// Old Version import { CheckCircle2, ChevronLeft, ChevronRight, Clapperboard, ExternalLink, Film, Link2, MonitorPlay, Search, Sparkles, Trash2, Tv, Upload, Users, X } from 'lucide-react';
import { CheckCircle2, ChevronLeft, ChevronRight, Clapperboard, CloudDownload, ExternalLink, FileVideo, Film, Link2, ListChecks, MonitorPlay, RotateCcw, Search, Sparkles, Trash2, Tv, Upload, Users, X } from 'lucide-react';
//----------------------------------------------------------------------------------------------------------------------


const KIND_LABEL: Record<string, string> = { series: 'Series', movie: 'Movie', music: 'Music', other: 'Music' };
const STATE_LABEL: Record<CatalogEpisode['videoState'], string> = { READY: 'Ready', PROCESSING: 'Processing', FAILED: 'Failed', NEEDS_REVIEW: 'Needs review', MISSING_VIDEO: 'No video' };
const STATE_STYLE: Record<CatalogEpisode['videoState'], string> = {
  READY: 'border-mint/40 bg-mint/10 text-mint',
  PROCESSING: 'border-cyan/40 bg-cyan/10 text-cyan',
  FAILED: 'border-rose/40 bg-rose/10 text-rose',
  NEEDS_REVIEW: 'border-amber/40 bg-amber/10 text-amber',
  MISSING_VIDEO: 'border-line bg-white/5 text-ink-dim',
};
const LANGS = [
  ['ja', 'Japanese'],
  ['ar', 'Arabic'],
  ['en', 'English'],
] as const;

const stripHtml = (s: string | null) => (s ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim();
const ext = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '');

/** The same rule the backend uses to count a video: embeds are never checked, links only fail once checked. */
const plays = (a: EpisodeAsset) => a.is_active && a.providerActive && (a.source === 'EMBED' || a.availability !== 'UNAVAILABLE');

function useUploads() {
  useSyncExternalStore(uploader.subscribe, uploader.snapshot);
  return uploader;
}

export default function Anime() {
  const [kind, setKind] = useState<'all' | TitleKind>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 350);
  const [video, setVideo] = useState<'' | 'none' | 'some' | 'complete'>('');
  const [status, setStatus] = useState('');
  const [year, setYear] = useState('');
  const [sort, setSort] = useState<NonNullable<CatalogQuery['sort']>>('popular');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => setPage(1), [kind, q, video, status, year, sort]);

  const query: CatalogQuery = {
    q: q || undefined,
    kind: kind === 'all' ? undefined : kind,
    video: video || undefined,
    status: status || undefined,
    year: /^\d{4}$/.test(year) ? Number(year) : undefined,
    sort,
    page,
    limit: 30,
  };
  const list = useApi(() => catalogApi.list(query), [JSON.stringify(query)]);
  const d = list.data;
  const c = d?.counts;
  // Uploaded videos stay off until the streaming rights are confirmed (once).
  const overview = useApi(() => importApi.overview(), []);
  const uploadsOff = overview.data?.rights.active === false;
  const uploads = useUploads();
  const uploadsKey = uploads.items.map((u) => `${u.key}=${u.state}:${u.upload?.status ?? ''}`).join('|');
  // Deleting a video changes the uploads box and the numbers, wherever it was done.
  const [deletions, setDeletions] = useState(0);
  const onDeleted = () => {
    setDeletions((n) => n + 1);
    overview.reload();
    list.reload();
  };
  const music = c ? (c.music ?? c.other ?? 0) : undefined;

  return (
      <>
        <PageHeader
            kicker="Content"
            title="Anime"
            description="Every series and movie Mangawy knows about, kept up to date from AniList. Open a title to see its details and cast, then upload a video or add a link for each episode or movie."
        />

        {uploadsOff && (
            <div className="mb-5">
              <RightsBanner onDone={() => {
                overview.reload();
                list.reload();
              }} />
            </div>
        )}

        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Titles" value={c ? fmt.num(c.all) : '—'} icon={<Clapperboard className="h-4 w-4" />} accent="cyan" hint="In the catalogue" />
          <StatCard label="Series" value={c ? fmt.num(c.series) : '—'} icon={<Tv className="h-4 w-4" />} accent="violet" hint="TV, OVA, ONA and specials" />
          <StatCard label="Movies" value={c ? fmt.num(c.movie) : '—'} icon={<Film className="h-4 w-4" />} accent="orange" hint={music ? `${fmt.num(music)} music videos are under Music` : undefined} />
          <StatCard label="Watchable now" value={c ? fmt.num(c.withVideo) : '—'} icon={<CheckCircle2 className="h-4 w-4" />} accent="mint" hint={c ? `${fmt.num(c.episodesWithVideo)} episodes with video` : undefined} />
        </div>

        <RecentUploads overview={overview} refreshKey={`${uploadsKey}#${deletions}`} onOpen={setOpenId} onDeleted={onDeleted} />

        <Tabs
            value={kind}
            onChange={setKind}
            tabs={[
              { id: 'all', label: 'All', count: c?.all },
              { id: 'series', label: 'Series', count: c?.series },
              { id: 'movie', label: 'Movies', count: c?.movie },
              { id: 'music', label: 'Music', count: music },
            ]}
        />

        <Panel bodyClass="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-line/70 p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
              <input className="input pl-9" placeholder="Search titles (English, Japanese, alternative names)" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search titles" />
            </div>
            <select className="input w-auto" value={video} onChange={(e) => setVideo(e.target.value as typeof video)} aria-label="Video">
              <option value="">Any video state</option>
              <option value="none">No video yet</option>
              <option value="some">Has video</option>
              <option value="complete">All episodes ready</option>
            </select>
            <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
              <option value="">Any status</option>
              <option value="RELEASING">Airing</option>
              <option value="FINISHED">Finished</option>
              <option value="NOT_YET_RELEASED">Upcoming</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <input className="input w-24" placeholder="Year" inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))} aria-label="Year" />
            <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
              <option value="popular">Most popular</option>
              <option value="year">Newest year</option>
              <option value="title">Title A–Z</option>
              <option value="newest">Recently added</option>
              <option value="updated">Recently updated</option>
            </select>
          </div>

          {list.error ? (
              <div className="p-5">
                <ErrorBox message={list.error} onRetry={list.reload} />
              </div>
          ) : !d ? (
              <Loading label="Loading titles" />
          ) : !d.items.length ? (
              <Empty icon={<Clapperboard className="h-5 w-5" />} title="No titles match" hint="Try fewer filters, or another spelling." />
          ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="table-head">
                    <tr>
                      <th className="px-4 py-3">Title</th>
                      <th className="px-3 py-3">Type</th>
                      <th className="px-3 py-3">Year</th>
                      <th className="px-3 py-3">Studio</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="min-w-[160px] px-3 py-3">Video</th>
                      <th className="px-4 py-3" />
                    </tr>
                    </thead>
                    <tbody className={cn(list.loading && 'opacity-60')}>
                    {d.items.map((r) => (
                        <TitleRow key={r.id} r={r} onOpen={() => setOpenId(r.id)} />
                    ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line/70 px-4 py-3 text-xs text-ink-dim">
              <span>
                {fmt.num((page - 1) * 30 + 1)}–{fmt.num(Math.min(page * 30, d.total))} of {fmt.num(d.total)}
              </span>
                  <div className="flex items-center gap-2">
                    <button type="button" className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="font-mono">
                  {page} / {fmt.num(Math.max(1, d.pages))}
                </span>
                    <button type="button" className="btn-ghost btn-sm" disabled={page >= d.pages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
          )}
        </Panel>

        {openId && <TitleDrawer id={openId} uploadsOff={uploadsOff} onRights={overview.reload} onClose={() => setOpenId(null)} onChanged={list.reload} onDeleted={onDeleted} />}
      </>
  );
}

function Cover({ url, title, className }: { url: string | null; title: string; className?: string }) {
  return url ? (
      <img src={url} alt="" loading="lazy" className={cn('rounded-lg border border-line object-cover', className)} />
  ) : (
      <div aria-hidden className={cn('grid place-items-center rounded-lg border border-line bg-white/[0.03] font-display text-xs text-ink-dim', className)}>
        {title.slice(0, 2).toUpperCase()}
      </div>
  );
}

function TitleRow({ r, onOpen }: { r: CatalogRow; onOpen: () => void }) {
  const pct = r.episodes ? (r.episodesWithVideo / r.episodes) * 100 : 0;
  return (
      <tr className="table-row cursor-pointer" onClick={onOpen}>
        <td className="px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Cover url={r.coverUrl} title={r.title} className="h-12 w-9 shrink-0" />
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{r.title}</p>
              {r.originalTitle && r.originalTitle !== r.title && <p className="truncate text-xs text-ink-dim">{r.originalTitle}</p>}
            </div>
          </div>
        </td>
        <td className="px-3 py-2.5">
        <span className={cn('chip', r.kind === 'movie' ? 'border-orange/40 text-orange' : r.kind === 'series' ? 'border-violet/40 text-violet-soft' : 'border-mint/40 text-mint')}>
          {KIND_LABEL[r.kind]} · {r.format}
        </span>
        </td>
        <td className="px-3 py-2.5 font-mono text-xs text-ink-muted">{r.seasonYear ?? '—'}</td>
        <td className="max-w-[160px] truncate px-3 py-2.5 text-xs text-ink-muted">{r.studios.join(', ') || '—'}</td>
        <td className="px-3 py-2.5">
          <StatusBadge status={r.status} />
          {!r.isPublished && <span className="ml-1.5 chip border-amber/40 text-amber">Hidden</span>}
        </td>
        <td className="px-3 py-2.5">
          <div className="mb-1 flex justify-between font-mono text-[11px] text-ink-dim">
          <span>
            {r.episodesWithVideo}/{r.episodes} {r.kind === 'movie' ? 'film' : 'eps'}
          </span>
            <span>{Math.round(pct)}%</span>
          </div>
          <Progress value={pct} accent={pct >= 100 ? 'mint' : pct > 0 ? 'cyan' : 'violet'} />
        </td>
        <td className="px-4 py-2.5 text-right">
          <button type="button" className="btn-ghost btn-sm" onClick={onOpen}>
            Open
          </button>
        </td>
      </tr>
  );
}

// ── One title ──────────────────────────────────────────────────────────

function TitleDrawer({ id, uploadsOff, onRights, onClose, onChanged, onDeleted }: { id: string; uploadsOff: boolean; onRights: () => void; onClose: () => void; onChanged: () => void; onDeleted: () => void }) {
  const detail = useApi(() => catalogApi.detail(id), [id]);
  const d = detail.data;
  const toast = useToast();
  const uploads = useUploads();
  // Re-read while anything for this title is uploading or processing.
  const busy = d?.seasons.some((s) => s.episodes.some((e) => ((e.videoState === 'PROCESSING' || IMPORTING.includes(e.upload?.status ?? '')) && !e.upload?.resumeAt) || uploads.forEpisode(e._id).some((u) => ['starting', 'uploading', 'finishing'].includes(u.state))));
  // Waiting for MEGA takes hours: once a minute is enough.
  const waiting = d?.seasons.some((s) => s.episodes.some((e) => e.upload?.resumeAt));
  useEffect(() => {
    if (!busy && !waiting) return;
    const t = setInterval(detail.reload, busy ? 5000 : 60_000);
    return () => clearInterval(t);
  }, [busy, waiting, detail.reload]);

  const refresh = () => {
    detail.reload();
    onChanged();
  };

  // An upload moving on (sent, ready, failed…) changes what the server says about its episode.
  const uploadStates = d?.seasons.flatMap((s) => s.episodes.flatMap((e) => uploads.forEpisode(e._id).map((u) => `${u.key}=${u.state}:${u.upload?.status ?? ''}`))).join('|');
  const seenStates = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (uploadStates === undefined) return;
    if (seenStates.current !== undefined && seenStates.current !== uploadStates) refresh();
    seenStates.current = uploadStates;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadStates]);

  return (
      <Drawer open onClose={onClose} wide title={d ? d.anime.title : 'Loading…'}>
        {!d ? (
            detail.error ? <ErrorBox message={detail.error} onRetry={detail.reload} /> : <Loading />
        ) : (
            <div className="space-y-5">
              {/* A failed background refresh keeps the page (and any open form) in place. */}
              {detail.error && <ErrorBox message={detail.error} onRetry={detail.reload} />}
              <TitleHeader d={d} onPublished={async (v) => {
                try {
                  await catalogApi.setPublished(d.anime._id, v);
                  toast(v ? 'Visible to users' : 'Hidden from users');
                  refresh();
                } catch (e) {
                  toast(errorText(e), 'error');
                }
              }} />
              {uploadsOff && (
                  <RightsBanner onDone={() => {
                    onRights();
                    refresh();
                  }} />
              )}
              <Episodes d={d} onChanged={refresh} onDeleted={() => {
                detail.reload();
                onDeleted();
              }} />
              <Cast d={d} />
            </div>
        )}
      </Drawer>
  );
}

function TitleHeader({ d, onPublished }: { d: CatalogDetail; onPublished: (v: boolean) => void }) {
  const a = d.anime;
  const [more, setMore] = useState(false);
  const synopsis = stripHtml(a.synopsis);
  const arabic = d.translations.find((t) => t.language_code === 'ar');
  return (
      <section className="panel overflow-hidden">
        {d.bannerUrl && <img src={d.bannerUrl} alt="" className="h-28 w-full object-cover opacity-70" />}
        <div className="flex gap-4 p-4">
          <Cover url={d.coverUrl} title={a.title} className="h-40 w-28 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn('chip', d.kind === 'movie' ? 'border-orange/40 text-orange' : d.kind === 'series' ? 'border-violet/40 text-violet-soft' : 'border-mint/40 text-mint')}>{KIND_LABEL[d.kind] ?? d.kind}</span>
              <StatusBadge status={a.status} />
              {a.average_score != null && <span className="chip">★ {a.average_score}%</span>}
              {d.anilistId && (
                  <a className="chip hover:text-cyan" href={`https://anilist.co/anime/${d.anilistId}`} target="_blank" rel="noreferrer">
                    AniList <ExternalLink className="h-3 w-3" />
                  </a>
              )}
            </div>
            {a.original_title && <p className="text-sm text-ink-muted">{a.original_title}</p>}
            {arabic && <p dir="rtl" className="text-sm text-ink-muted">{arabic.title}</p>}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
              {(
                  [
                    ['Format', a.format],
                    ['Year', a.season ? `${a.season.toLowerCase()} ${a.season_year ?? ''}` : a.season_year],
                    ['Episodes', a.episode_count],
                    ['Length', a.episode_duration_minutes ? `${a.episode_duration_minutes} min` : null],
                    ['Source', a.source_material?.replace(/_/g, ' ').toLowerCase()],
                    ['Studio', a.studios.join(', ')],
                    ['Aired', a.start_date ? `${fmt.date(a.start_date)}${a.end_date ? ` – ${fmt.date(a.end_date)}` : ''}` : null],
                    ['Next episode', a.next_episode_number && a.next_episode_at ? `${a.next_episode_number} · ${fmt.dateTime(a.next_episode_at)}` : null],
                    ['Popularity', fmt.compact(a.popularity_score)],
                  ] as [string, unknown][]
              )
                  .filter(([, v]) => v !== null && v !== undefined && v !== '')
                  .map(([k, v]) => (
                      <div key={k} className="min-w-0">
                        <dt className="label">{k}</dt>
                        <dd className="truncate capitalize text-ink">{String(v)}</dd>
                      </div>
                  ))}
            </dl>
            <div className="flex items-center gap-2 pt-1">
              <Toggle checked={a.is_published} onChange={onPublished} label="Visible to users" />
              <span className="text-xs text-ink-muted">{a.is_published ? 'Visible to users' : 'Hidden from users'}</span>
            </div>
          </div>
        </div>
        <div className="space-y-3 border-t border-line/70 p-4">
          {d.genres.length + a.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {d.genres.map((g) => (
                    <span key={g} className="chip border-cyan/30 text-cyan">
                {g}
              </span>
                ))}
                {a.tags.map((t) => (
                    <span key={t} className="chip">
                {t}
              </span>
                ))}
              </div>
          )}
          {synopsis && (
              <p className={cn('whitespace-pre-line text-sm leading-relaxed text-ink-muted', !more && 'line-clamp-4')}>
                {synopsis}
              </p>
          )}
          {synopsis.length > 320 && (
              <button type="button" className="text-xs text-cyan hover:underline" onClick={() => setMore((m) => !m)}>
                {more ? 'Show less' : 'Read more'}
              </button>
          )}
          {a.alternative_titles.length > 0 && <p className="text-xs text-ink-dim">Also known as: {a.alternative_titles.slice(0, 8).join(' · ')}</p>}
          {!a.enriched_at && <p className="text-xs text-amber">Cast and themes are still being imported for this title.</p>}
        </div>
      </section>
  );
}

//-------------------------------------------New Feature { Reset }-------------------------------------
function Episodes({ d, onChanged, onDeleted }: { d: CatalogDetail; onChanged: () => void; onDeleted: () => void }) {
  const [linkFor, setLinkFor] = useState<{ episode: CatalogEpisode | null; mode: 'link' | 'embed' | 'many' } | null>(null);
  const [season, setSeason] = useState(0);
  const seasons = d.seasons.filter((s) => s.episodes.length);
  const all = seasons.flatMap((s) => s.episodes);
  // One link may serve many episodes, in a series only.
  const canShare = d.kind === 'series' && all.length > 1;
  const uses = new Map<string, number>();
  for (const a of all.flatMap((e) => e.assets)) if (a.is_active && a.url) uses.set(a.url, (uses.get(a.url) ?? 0) + 1);
  const ready = all.filter((e) => e.videoState === 'READY').length;
  const current = seasons[Math.min(season, seasons.length - 1)];
  const linkCount = all.reduce((n, e) => n + e.assets.filter((a) => a.source !== 'UPLOAD').length, 0);
  const toast = useToast();

  const reset = async () => {
    try {
      const out = await catalogApi.resetLinks(d.anime._id);
      toast(`Removed ${out.removedAssets} link(s) across ${out.episodes} episode(s).`);
      onChanged();
    } catch (e) {
      toast(errorText(e), 'error');
    }
  };

  return (
      <Panel
          title={d.kind === 'movie' ? 'Movie video' : 'Episodes'}
          subtitle={`${ready} of ${all.length} ${d.kind === 'movie' ? 'ready' : 'episodes ready'} · upload a video file, add a direct link (HLS .m3u8, DASH .mpd or .mp4) or an embed player page`}
          bodyClass="p-0"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2">
          <span className="me-auto text-xs text-ink-dim">
            {linkCount > 0 ? `${linkCount} link/embed source(s) attached` : 'No links or embeds attached'}
          </span>
          {canShare && (
              <button type="button" className="btn-ghost btn-sm" onClick={() => setLinkFor({ episode: null, mode: 'many' })}>
                <ListChecks className="h-3.5 w-3.5" /> One link for many episodes
              </button>
          )}
          {linkCount > 0 && (
              <ConfirmButton
                  label={
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCcw className="h-3.5 w-3.5" /> Reset all links
                    </span>
                  }
                  danger
                  className="btn-ghost btn-sm text-rose hover:text-rose"
                  confirm="This permanently deletes every link and embed added to this title, so you can re-add them from scratch. Uploaded video files are kept. Continue?"
                  onConfirm={reset}
              />
          )}
        </div>
        {seasons.length > 1 && (
            <div className="flex gap-1 overflow-x-auto border-b border-line/70 px-4 py-2">
              {seasons.map((s, i) => (
                  <button key={s._id} type="button" onClick={() => setSeason(i)} className={cn('chip', i === season && 'border-cyan/50 text-cyan')}>
                    {s.title || `Season ${s.season_number}`}
                  </button>
              ))}
            </div>
        )}
        {!current ? (
            <Empty icon={<Tv className="h-5 w-5" />} title="No episodes yet" hint="AniList has not listed episodes for this title yet. They are added automatically as they are announced." />
        ) : (
            <ul className="divide-y divide-line/60">
              {current.episodes.map((e) => (
                  <EpisodeRow key={e._id} e={e} uses={uses} movie={d.kind === 'movie'} onLink={(mode) => setLinkFor({ episode: e, mode })} onChanged={onChanged} onDeleted={onDeleted} name={`${d.anime.title}${d.kind === 'movie' ? '' : ` · EP ${e.episode_number}`}`} />
              ))}
            </ul>
        )}
        {linkFor && <LinkModal episode={linkFor.episode} mode={linkFor.mode} title={d.anime.title} seasons={canShare ? seasons : undefined} onClose={() => setLinkFor(null)} onDone={onChanged} />}
      </Panel>
  );
}


//                                  Old Version
// function Episodes({ d, onChanged }: { d: CatalogDetail; onChanged: () => void }) {
//   const [linkFor, setLinkFor] = useState<{ episode: CatalogEpisode; mode: 'link' | 'embed' } | null>(null);
//   const [season, setSeason] = useState(0);
//   const seasons = d.seasons.filter((s) => s.episodes.length);
//   const all = seasons.flatMap((s) => s.episodes);
//   const ready = all.filter((e) => e.videoState === 'READY').length;
//   const current = seasons[Math.min(season, seasons.length - 1)];
//   return (
//       <Panel
//           title={d.kind === 'movie' ? 'Movie video' : 'Episodes'}
//           subtitle={`${ready} of ${all.length} ${d.kind === 'movie' ? 'ready' : 'episodes ready'} · upload a video file, add a direct link (HLS .m3u8, DASH .mpd or .mp4) or an embed player page`}
//           bodyClass="p-0"
//       >
//         {seasons.length > 1 && (
//             <div className="flex gap-1 overflow-x-auto border-b border-line/70 px-4 py-2">
//               {seasons.map((s, i) => (
//                   <button key={s._id} type="button" onClick={() => setSeason(i)} className={cn('chip', i === season && 'border-cyan/50 text-cyan')}>
//                     {s.title || `Season ${s.season_number}`}
//                   </button>
//               ))}
//             </div>
//         )}
//         {!current ? (
//             <Empty icon={<Tv className="h-5 w-5" />} title="No episodes yet" hint="AniList has not listed episodes for this title yet. They are added automatically as they are announced." />
//         ) : (
//             <ul className="divide-y divide-line/60">
//               {current.episodes.map((e) => (
//                   <EpisodeRow key={e._id} e={e} movie={d.kind === 'movie'} onLink={(mode) => setLinkFor({ episode: e, mode })} onChanged={onChanged} />
//               ))}
//             </ul>
//         )}
//         {linkFor && <LinkModal episode={linkFor.episode} mode={linkFor.mode} title={d.anime.title} onClose={() => setLinkFor(null)} onDone={onChanged} />}
//       </Panel>
//   );
// }

function EpisodeRow({ e, uses, movie, name, onLink, onChanged, onDeleted }: { e: CatalogEpisode; /** How many episodes use each link. */ uses: Map<string, number>; movie: boolean; name: string; onLink: (mode: 'link' | 'embed') => void; onChanged: () => void; onDeleted: () => void }) {
  const uploads = useUploads();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const mine = uploads.forEpisode(e._id).filter((u) => u.state !== 'cancelled');
  const live = mine.at(-1);
  const hasVideo = e.assets.some((a) => a.is_active);
  const [remote, setRemote] = useState<RemoteKind | null>(null);
  // An import from a link runs on the server: its progress comes from there, not from this page.
  const importing = !live && (e.upload?.source === 'MEGA' || e.upload?.source === 'MP4') && IMPORTING.includes(e.upload.status) ? e.upload : null;

  const pick = (files: FileList | null) => {
    const list = [...(files ?? [])];
    const video = list.find((f) => VIDEO_EXT.includes(ext(f.name)));
    if (!video) {
      toast(`Choose a video file (${VIDEO_EXT.slice(0, 5).join(', ')}…).`, 'error');
      return;
    }
    try {
      uploader.addForEpisode(e._id, video, list.filter((f) => SUB_EXT.includes(ext(f.name))), hasVideo);
      toast(`Uploading ${video.name}`, 'info');
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  return (
      <li className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="w-12 shrink-0 font-mono text-xs text-ink-dim">{movie ? 'Film' : `EP ${e.episode_number}`}</span>
          <div className="min-w-[9rem] flex-1">
            <p className="truncate text-sm text-ink">{e.title || (movie ? 'Full movie' : `Episode ${e.episode_number}`)}</p>
            <p className="text-xs text-ink-dim">
              {e.duration_seconds ? `${Math.round(e.duration_seconds / 60)} min` : ''}
              {e.subtitles.length > 0 && ` · subtitles: ${e.subtitles.join(', ')}`}
              {e.air_date && ` · ${fmt.date(e.air_date)}`}
            </p>
          </div>
          <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]', STATE_STYLE[e.videoState])}>{STATE_LABEL[e.videoState]}</span>
          <input ref={input} type="file" hidden multiple accept={[...VIDEO_EXT, ...SUB_EXT].map((x) => `.${x}`).join(',')} onChange={(ev) => {
            pick(ev.target.files);
            ev.target.value = '';
          }} />
          <button type="button" className="btn-ghost btn-sm" onClick={() => input.current?.click()} disabled={!!live && ['waiting', 'starting', 'uploading', 'finishing'].includes(live.state)}>
            <Upload className="h-3.5 w-3.5" /> {hasVideo ? 'Replace video' : 'Upload video'}
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => onLink('link')}>
            <Link2 className="h-3.5 w-3.5" /> Add link
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => onLink('embed')} title="Show a partner's own player for this episode">
            <MonitorPlay className="h-3.5 w-3.5" /> Official embed
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setRemote('MP4')} disabled={!!importing} title="The server downloads the video from a direct .mp4 link">
            <FileVideo className="h-3.5 w-3.5" /> Upload MP4
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setRemote('MEGA')} disabled={!!importing} title="The server downloads the video from a MEGA link">
            <CloudDownload className="h-3.5 w-3.5" /> From MEGA
          </button>
          {e.assets.some((a) => a.source === 'UPLOAD') && <DeleteVideoButton episodeId={e._id} name={name} onDone={onDeleted} />}
        </div>

        {importing && (
            <div className="mt-2 pl-[3.75rem]">
              <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate text-ink-muted">{importing.fileName}</span>
                <span className="shrink-0 text-ink-dim">{importing.resumeAt ? `Waiting for MEGA · ${importing.percent}%` : importing.status === 'UPLOADING' ? `${importing.source === 'MP4' ? 'Downloading the MP4' : 'Downloading from MEGA'} · ${importing.percent}%` : `Processing (${importing.status.toLowerCase()})`}</span>
              </div>
              {importing.status === 'UPLOADING' && <Progress value={importing.percent} />}
              {importing.status === 'UPLOADING' && e.uploadId && (
                  <div className="mt-1.5 flex gap-4 text-xs">
                    {importing.source === 'MP4' && (
                        <button type="button" className="text-cyan hover:underline" onClick={() => setRemote('MP4')}>
                          Change link
                        </button>
                    )}
                    <ConfirmButton
                        label="Cancel import"
                        danger
                        className="text-ink-dim hover:text-rose"
                        confirm="Stop this import? What was already downloaded is deleted."
                        onConfirm={async () => {
                          try {
                            await importApi.cancel(e.uploadId!);
                            toast('Import cancelled');
                          } catch (err) {
                            toast(errorText(err), 'error');
                          }
                          onChanged();
                        }}
                    />
                  </div>
              )}
              {e.uploadError && <p className="break-words text-[11px] text-amber">{e.uploadError}{importing.resumeAt && ` Expected: ${fmt.dateTime(importing.resumeAt)}.`}</p>}
            </div>
        )}
        {remote && <RemoteModal kind={remote} episode={e} title={name} replace={hasVideo} change={remote === 'MP4' && importing?.source === 'MP4'} onClose={() => setRemote(null)} onDone={onChanged} />}
        {live && <UploadLine item={live} off={e.assets.some((a) => a.source === 'UPLOAD' && a.is_active && !a.providerActive)} />}
        {/* Also when a link already plays: the failed upload must not go unnoticed. */}
        {e.uploadError && !live && !importing && <p className="mt-2 break-words pl-[3.75rem] text-xs text-rose">Last upload: {e.uploadError}</p>}
        {e.videoState === 'NEEDS_REVIEW' && <p className="mt-2 text-xs text-amber">An upload for this episode is waiting in Import &amp; Upload → Review.</p>}

        {e.assets.length > 0 && (
            <ul className="mt-2 space-y-1.5 pl-[3.75rem]">
              {e.assets.map((a) => (
                  <li key={a._id} className="flex flex-wrap items-center gap-2 text-xs">
              <span className={cn('chip', a.source === 'LINK' ? 'border-violet/40 text-violet-soft' : a.source === 'EMBED' ? 'border-amber/40 text-amber' : 'border-cyan/40 text-cyan')}>
                {a.source === 'LINK' ? `Link · ${a.protocol}` : a.source === 'EMBED' ? 'Official embed' : `Uploaded · ${a.protocol}`}
              </span>
                    <span className={cn('font-mono text-[10px] uppercase', !a.is_active ? 'text-ink-dim' : plays(a) ? 'text-mint' : 'text-amber')}>{!a.is_active ? 'removed' : plays(a) ? 'available' : a.providerActive ? 'file not found' : 'off'}</span>
                    {a.url && <span className="min-w-0 max-w-[340px] truncate text-ink-dim" title={a.url}>{a.url}</span>}
                    {a.is_active && a.url && uses.get(a.url)! > 1 && (
                        <ConfirmButton
                            label={`Shared by ${uses.get(a.url)} episodes · remove from all`}
                            danger
                            className="chip text-cyan hover:text-rose"
                            confirm={`Remove this link from all ${uses.get(a.url)} episodes that share it? Users will no longer be able to watch it on any of them.`}
                            onConfirm={async () => {
                              try {
                                const out = await catalogApi.removeLink(a._id, true);
                                toast(`Link removed from ${out.episodes ?? 1} episode(s)`);
                                onChanged();
                              } catch (err) {
                                toast(errorText(err), 'error');
                              }
                            }}
                        />
                    )}
                    {!a.providerActive && a.is_active && <span className="text-amber">{a.source === 'UPLOAD' ? 'waiting for the streaming rights confirmation' : 'source switched off'}</span>}
                    {a.source !== 'UPLOAD' && a.is_active && (
                        <ConfirmButton
                            label={<Trash2 className="h-3.5 w-3.5" />}
                            danger
                            className="ml-auto rounded-lg p-1 text-ink-dim hover:text-rose"
                            confirm={a.source === 'EMBED' ? 'Remove this embedded player? Users will no longer be able to watch it here.' : 'Remove this link? Users will no longer be able to play it.'}
                            onConfirm={async () => {
                              try {
                                await catalogApi.removeLink(a._id);
                                toast(a.source === 'EMBED' ? 'Embed removed' : 'Link removed');
                                onChanged();
                              } catch (err) {
                                toast(errorText(err), 'error');
                              }
                            }}
                        />
                    )}
                  </li>
              ))}
            </ul>
        )}
      </li>
  );
}

function UploadLine({ item, off }: { item: UploadItem; off: boolean }) {
  const pct = item.file.size ? (item.sentBytes / item.file.size) * 100 : 0;
  const server = item.upload?.status;
  // A retry is coming: say what went wrong the last time.
  const retrying = item.state === 'sent' && item.upload?.error && ['QUEUED', 'UPLOADED', 'INSPECTING'].includes(server ?? '');
  const label =
      item.state === 'error'
          ? item.error ?? 'Failed'
          : item.state === 'sent'
              ? server === 'READY'
                  ? off ? 'Processed, waiting for your streaming rights confirmation' : 'Ready to watch'
                  : server === 'FAILED'
                      ? item.upload?.error ?? 'Processing failed'
                      : server === 'NEEDS_REVIEW'
                          ? 'Needs review in Import & Upload'
                          : server === 'DUPLICATE'
                              ? item.upload?.error ?? 'This file was already uploaded'
                              : server === 'CANCELLED' || server === 'EXPIRED'
                                  ? `Upload ${server.toLowerCase()}`
                          : `Processing (${(server ?? 'queued').toLowerCase()})`
              : item.state === 'uploading'
                  ? `${Math.round(pct)}%${item.bytesPerSecond ? ` · ${(item.bytesPerSecond / 1024 / 1024).toFixed(1)} MB/s` : ''}${item.resumed ? ' · resumed' : ''}`
                  : item.state;
  return (
      <div className="mt-2 pl-[3.75rem]">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate text-ink-muted">{item.file.name}</span>
          <span className={cn('shrink-0', item.state === 'error' || server === 'FAILED' ? 'text-rose' : server === 'READY' ? (off ? 'text-amber' : 'text-mint') : 'text-ink-dim')}>{label}</span>
          {['waiting', 'starting', 'uploading'].includes(item.state) && (
              <button type="button" className="text-ink-dim hover:text-rose" aria-label="Cancel upload" onClick={() => uploader.cancel(item.key)}>
                <X className="h-3.5 w-3.5" />
              </button>
          )}
          {item.state === 'error' && (
              <button type="button" className="text-cyan hover:underline" onClick={() => uploader.retry(item.key)}>
                Retry
              </button>
          )}
        </div>
        {item.state !== 'sent' && item.state !== 'error' && <Progress value={pct} />}
        {retrying && <p className="break-words text-[11px] text-amber">It failed and will be tried again: {item.upload?.error?.split('\n')[0]}</p>}
        {item.error && item.state !== 'error' && <p className="text-[11px] text-rose">{item.error}</p>}
      </div>
  );
}

type RemoteKind = 'MEGA' | 'MP4';
/** An import from a link that has not finished. */
const IMPORTING = ['UPLOADING', 'UPLOADED', 'INSPECTING', 'QUEUED', 'PROCESSING'];
/** The MP4 link last sent per episode, so it can be corrected instead of typed again. Only until the page is reloaded: the server never gives it back. */
const sentLinks = new Map<string, string>();
/** The two kinds of link the server downloads a video from. */
const REMOTE = {
  MEGA: {
    title: 'Import from MEGA',
    label: 'MEGA link',
    placeholder: 'https://mega.nz/file/AbCdEfGh#…',
    ok: /mega\.(nz|co\.nz|io)\/.+#/i,
    hint: 'mega.nz/file/… or mega.nz/embed/…, with the key after #. One video file, not a folder.',
    wrong: 'Paste the whole link of one file, with the key after #.',
    send: importApi.mega,
    button: 'Import',
    started: (file: string) => `Downloading ${file} from MEGA on the server`,
  },
  MP4: {
    title: 'Upload MP4 from a link',
    label: 'MP4 link',
    placeholder: 'https://example.com/videos/episode-12.mp4',
    // The server checks what the link really holds: some direct links do not end in .mp4.
    ok: /^https?:\/\/[^/\s]+\/\S+$/i,
    hint: 'The direct link of one video file. It usually ends in .mp4.',
    wrong: 'Paste the whole link, starting with https://.',
    send: importApi.mp4,
    button: 'Upload',
    started: (file: string) => `Downloading ${file} on the server`,
  },
};

function RemoteModal({ kind, episode, title, replace, change, onClose, onDone }: { kind: RemoteKind; episode: CatalogEpisode; title: string; replace: boolean; /** Another MP4 link is downloading: the new one takes its place. */ change: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [url, setUrl] = useState(() => (kind === 'MP4' ? sentLinks.get(episode._id) ?? '' : ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const x = REMOTE[kind];
  const looksRight = x.ok.test(url.trim());

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const out = await x.send(episode._id, { url: url.trim(), replaceExisting: replace });
      if (kind === 'MP4') sentLinks.set(episode._id, url.trim());
      toast(x.started(out.upload.fileName), 'info');
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
      <Modal
          open
          onClose={onClose}
          title={`${change ? 'Change the MP4 link' : x.title} · ${title}`}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" form="remote-form" className="btn-primary" disabled={busy || !looksRight}>
                {busy ? 'Checking the link…' : change ? 'Use this link' : x.button}
              </button>
            </>
          }
      >
        <form id="remote-form" onSubmit={submit} className="space-y-4">
          <Field label={x.label} hint={url.trim() && !looksRight ? x.wrong : x.hint}>
            <input className="input font-mono text-xs" placeholder={x.placeholder} value={url} onChange={(e) => setUrl(e.target.value)} onFocus={(e) => e.target.select()} required autoFocus />
          </Field>
          {change && <p className="text-xs text-amber">The current download stops and this link is used instead.</p>}
          {replace && <p className="text-xs text-amber">This episode already has a video: the imported one replaces it when it is ready.</p>}
          {error && <ErrorBox message={error} />}
          <p className="flex items-center gap-1.5 text-xs text-ink-dim">
            <Sparkles className="h-3.5 w-3.5 text-cyan" /> The server downloads the file, then checks and processes it like an upload. You can close this window; progress shows under the episode.
          </p>
        </form>
      </Modal>
  );
}

/** Which episodes a link is for: tap episodes, or fill a range. */
function EpisodeChooser({ seasons, value, onChange }: { seasons: CatalogDetail['seasons']; value: Set<string>; onChange: (v: Set<string>) => void }) {
  const [at, setAt] = useState(() => Math.max(0, seasons.findIndex((s) => s.episodes.some((e) => value.has(e._id)))));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const all = seasons.flatMap((s) => s.episodes);
  const shown = seasons[at]!.episodes;
  const range = shown.filter((e) => from !== '' && to !== '' && e.episode_number >= Number(from) && e.episode_number <= Number(to));
  const toggle = (id: string) => {
    const next = new Set(value);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  };

  return (
      <div data-testid="episode-chooser">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="label">Episodes that use this link</span>
          <span className="text-xs text-cyan">{value.size} of {all.length} chosen</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(new Set(all.map((e) => e._id)))}>All episodes</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(new Set(all.filter((e) => e.videoState === 'MISSING_VIDEO').map((e) => e._id)))}>Without a video</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(new Set())} disabled={!value.size}>Clear</button>
        </div>
        {seasons.length > 1 && (
            <div className="mt-2 flex gap-1 overflow-x-auto">
              {seasons.map((s, i) => (
                  <button key={s._id} type="button" onClick={() => setAt(i)} className={cn('chip shrink-0', i === at && 'border-cyan/50 text-cyan')}>
                    {s.title || `Season ${s.season_number}`}
                  </button>
              ))}
            </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-dim">
          From
          <input type="number" min={0} className="input w-20 py-1" aria-label="From episode" value={from} onChange={(e) => setFrom(e.target.value)} />
          to
          <input type="number" min={0} className="input w-20 py-1" aria-label="To episode" value={to} onChange={(e) => setTo(e.target.value)} />
          <button type="button" className="btn-ghost btn-sm" disabled={!range.length} onClick={() => onChange(new Set([...value, ...range.map((e) => e._id)]))}>
            {range.length ? `Add ${range.length}` : 'Add'}
          </button>
        </div>
        <div className="mt-2 grid max-h-44 grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5 overflow-y-auto rounded-xl border border-line/70 p-2">
          {shown.map((e) => {
            const on = value.has(e._id);
            return (
                <button
                    key={e._id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Episode ${e.episode_number}`}
                    title={`${e.title || `Episode ${e.episode_number}`} · ${STATE_LABEL[e.videoState]}`}
                    onClick={() => toggle(e._id)}
                    className={cn('rounded-lg border py-1.5 font-mono text-xs transition', on ? 'border-cyan bg-cyan/20 text-cyan' : 'border-line text-ink-muted hover:border-cyan/50')}
                >
                  {e.episode_number}
                  <span className={cn('mx-auto mt-0.5 block h-1 w-1 rounded-full', e.videoState === 'READY' ? 'bg-mint' : 'bg-transparent')} />
                </button>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-ink-dim">A green dot means the episode already has a video; the link is added next to it.</p>
      </div>
  );
}

/**
 * Adds a link or an embed. For a series it can go on many episodes at once:
 * mode 'many' starts with none chosen and tells links and embeds apart itself.
 */
function LinkModal({ episode, mode, title, seasons, onClose, onDone }: { episode: CatalogEpisode | null; mode: 'link' | 'embed' | 'many'; title: string; /** Given for a series only. */ seasons?: CatalogDetail['seasons']; onClose: () => void; onDone: () => void }) {
  const many = mode === 'many';
  const toast = useToast();
  const [url, setUrl] = useState('');
  const [lang, setLang] = useState('ja');
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(episode ? [episode._id] : []));
  const [choosing, setChoosing] = useState(many);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kind = useMemo(() => {
    const p = url.split(/[?#]/)[0]!.toLowerCase();
    return p.endsWith('.m3u8') ? 'HLS' : p.endsWith('.mpd') ? 'DASH' : /\.(mp4|m4v)$/.test(p) ? 'MP4' : null;
  }, [url]);
  const embed = many ? !kind : mode === 'embed';
  const isUrl = /^https?:\/\/\S+$/i.test(url.trim());

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ids = [...chosen];
      const body = { url: url.trim(), languageCode: lang, ...(ids.length > 1 && { episodeIds: ids }) };
      const out = embed ? await catalogApi.addEmbed(ids[0]!, body) : await catalogApi.addLink(ids[0]!, body);
      if (ids.length > 1 && out.episodes !== ids.length) toast('Only one episode got the link: the backend needs to be redeployed first.', 'error');
      else if (ids.length > 1) toast(`${embed ? 'Embed' : 'Link'} added to ${ids.length} episodes`);
      else toast(embed ? "Embed added: users watch it in the partner's player" : 'Link added: users can watch it now');
      onDone();
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
      <Modal
          open
          onClose={onClose}
          title={many ? `One link for many episodes · ${title}` : `${embed ? 'Official embed' : 'Add a link'} · ${title}${episode?.episode_number ? ` · EP ${episode.episode_number}` : ''}`}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" form="link-form" className="btn-primary" disabled={busy || !chosen.size || (many ? !isUrl : embed ? !isUrl || !!kind : !kind)}>
                {busy ? 'Saving…' : `${embed && !many ? 'Add embed' : 'Add link'}${chosen.size > 1 ? ` to ${chosen.size} episodes` : ''}`}
              </button>
            </>
          }
      >
        <form id="link-form" onSubmit={submit} className="space-y-4">
          {many ? (
              <Field
                  label="Link"
                  hint={kind ? `Recognised as ${kind}. Mangawy plays it in its own player.` : "A player page, or a video file (.m3u8, .mpd or .mp4). A player page opens in the partner's own player."}
              >
                <input className="input font-mono text-xs" placeholder="https://partner.example.com/embed/season-1" value={url} onChange={(e) => setUrl(e.target.value)} required autoFocus />
              </Field>
          ) : embed ? (
              <Field
                  label="Embed link"
                  hint={
                    kind
                        ? 'This is a video file: use "Add link" instead.'
                        : "The player page URL. Mangawy shows it in an iframe; if the site forbids framing, viewers get an 'open in new tab' fallback."
                  }
              >
                <input className="input font-mono text-xs" placeholder="https://partner.example.com/embed/episode-id" value={url} onChange={(e) => setUrl(e.target.value)} required autoFocus />
              </Field>
          ) : (
              <Field label="Video link" hint={kind ? `Recognised as ${kind}. Mangawy plays it in its own player.` : 'A direct video file: .m3u8 (HLS), .mpd (DASH) or .mp4. For a player page, use "Official embed".'}>
                <input className="input font-mono text-xs" placeholder="https://cdn.example.com/show/ep01/master.m3u8" value={url} onChange={(e) => setUrl(e.target.value)} required autoFocus />
              </Field>
          )}
          {seasons && (choosing ? (
              <EpisodeChooser seasons={seasons} value={chosen} onChange={setChosen} />
          ) : (
              <button type="button" className="btn-ghost btn-sm" onClick={() => setChoosing(true)}>
                <ListChecks className="h-3.5 w-3.5" /> Use this link for more episodes
              </button>
          ))}
          <Field label="Audio language">
            <select className="input" value={lang} onChange={(e) => setLang(e.target.value)}>
              {LANGS.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
              ))}
            </select>
          </Field>
          {error && <ErrorBox message={error} />}
          <p className="flex items-center gap-1.5 text-xs text-ink-dim">
            <Sparkles className="h-3.5 w-3.5 text-cyan" />{' '}
            {embed ? 'The episode is published immediately. The browser enforces the site\'s framing rules; a blocked iframe shows an "open in new tab" fallback.' : 'The link is saved and the episode is published immediately.'}
          </p>
        </form>
      </Modal>
  );
}

function Cast({ d }: { d: CatalogDetail }) {
  if (!d.cast.length) return null;
  return (
      <Panel title={<span className="flex items-center gap-2"><Users className="h-4 w-4 text-cyan" /> Characters &amp; voice actors</span>} subtitle="From AniList. Users can search by these names.">
        <ul className="grid gap-3 sm:grid-cols-2">
          {d.cast.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line/70 p-2.5">
                <Cover url={c.imageUrl} title={c.name} className="h-14 w-10 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{c.name}</p>
                  <p className="truncate text-xs text-ink-dim">
                    {c.role.toLowerCase()}
                    {c.nativeName ? ` · ${c.nativeName}` : ''}
                  </p>
                  {c.voiceActors.length > 0 && <p className="truncate text-xs text-violet-soft">🎙 {c.voiceActors.map((v) => v.name).join(', ')}</p>}
                </div>
              </li>
          ))}
        </ul>
      </Panel>
  );
}