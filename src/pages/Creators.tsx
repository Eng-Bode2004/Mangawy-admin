// Content creators: approve new studios, review what they made, and look after what is public.
import { useEffect, useState, type ReactNode } from 'react';
import { BadgeCheck, Ban, Check, Clapperboard, Clock, Eye, MessageSquare, Palette, Play, RotateCcw, Trash2, Users } from 'lucide-react';
import { CREATOR_STATUSES, creatorsApi, errorText, type CreatorEpisodeDto, type CreatorStatus, type CreatorTitleDetails, type CreatorTitleRow } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { AreaGlow } from '@/components/charts';
import { RightsBanner } from '@/components/RightsBanner';
import { ConfirmButton, Drawer, Empty, ErrorBox, KeyValue, Loading, PageHeader, Panel, Progress, Spinner, StatCard, StatusBadge, Tabs, Toggle, fmt, useToast } from '@/components/ui';
import { Pager, ReasonButton, SearchBox } from './Shops';

const KINDS = { series: 'Series', movie: 'Film', short: 'Short' };
const RIGHTS = { original: 'Made it themselves', licensed: 'Has permission', public_domain: 'Free to use' };
const STATUS_LABEL: Record<CreatorStatus, string> = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended' };
const VIDEO = { READY: '', PROCESSING: 'Video is being prepared', FAILED: 'The video failed', NEEDS_REVIEW: 'The video needs a look in Import & Upload', MISSING_VIDEO: 'No video' };
const GB = 1024 ** 3;
const hours = (n: number) => new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(n);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const day = (d: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

/** Runs one action, says how it went, and loads again. */
function useAct(reload: () => Promise<unknown> | void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await run();
      toast(done);
      await reload();
      return true;
    } catch (e) {
      toast(errorText(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { act, busy };
}

const Picture = ({ url, className, icon }: { url: string | null; className: string; icon?: ReactNode }) => (
  <span className={`grid shrink-0 place-items-center overflow-hidden border border-line bg-white/[0.03] text-ink-dim ${className}`}>{url ? <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" /> : icon ?? <Clapperboard className="h-4 w-4" />}</span>
);

// ── One title ───────────────────────────────────────────────────────────

function Player({ episode }: { episode: CreatorEpisodeDto }) {
  const { data, error, reload } = useApi(() => creatorsApi.video(episode.id), [episode.id]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <div className="grid aspect-video place-items-center rounded-xl bg-black"><Spinner /></div>;
  return (
    <video key={data.url} src={data.url} controls autoPlay className="aspect-video w-full rounded-xl bg-black" data-testid="review-player">
      {data.subtitles.map((s) => <track key={s.id} kind="subtitles" src={s.url} srcLang={s.language} label={s.label} />)}
    </video>
  );
}

function TitleDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data: t, error, reload } = useApi(() => creatorsApi.title(id), [id]);
  return (
    <Drawer open wide onClose={onClose} title={t ? <span className="min-w-0"><span className="block truncate" dir="auto">{t.title}</span><span className="block truncate text-xs font-normal text-ink-dim">{KINDS[t.kind]} by {t.creator.name}</span></span> : 'Title'}>
      {error && !t ? <ErrorBox message={error} onRetry={reload} /> : !t ? <Loading /> : <TitleReview title={t} reload={async () => { await reload(); onChanged(); }} onClose={onClose} />}
    </Drawer>
  );
}

function TitleReview({ title: t, reload, onClose }: { title: CreatorTitleDetails; reload: () => Promise<void>; onClose: () => void }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const { act, busy } = useAct(async () => { await reload(); setSkipped([]); });
  const all = t.seasons.flatMap((s) => s.episodes.map((e) => ({ ...e, season: s.number })));
  const waiting = all.filter((e) => e.status === 'review');
  const [playing, setPlaying] = useState<string | null>(null);
  const chosen = waiting.filter((e) => !skipped.includes(e.id)).map((e) => e.id);
  const some = chosen.length < waiting.length ? chosen : undefined;
  const current = all.find((e) => e.id === playing);
  const isSeries = t.kind === 'series';
  const count = isSeries ? ` ${chosen.length} episode${chosen.length === 1 ? '' : 's'}` : '';
  return (
    <div className="space-y-5" data-testid="title-review">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={t.status === 'removed' ? 'REMOVED' : t.live ? 'LIVE' : t.status.toUpperCase()} />
        {t.paused && <span className="text-xs text-ink-dim">Hidden by the creator</span>}
        <span className="ml-auto flex flex-wrap gap-2">
          {!!waiting.length && t.status !== 'removed' && (
            <>
              <button type="button" className="btn-primary btn-sm" disabled={busy || !chosen.length} onClick={() => void act(() => creatorsApi.approveTitle(t.id, some), 'Approved. The creator gets an email.')}>
                {busy ? <Spinner /> : <Check className="h-3.5 w-3.5" />} Approve{count}
              </button>
              <ReasonButton label={`Send back${count}`} title="Ask for changes" copy="The creator reads this, fixes it and sends it again." presets={['The sound is missing or unclear', 'The cover does not fit the title', 'The age rating does not match the content', 'The rights are not clear']} onSend={(r) => act(() => creatorsApi.rejectTitle(t.id, r, some), 'Sent back. The creator gets your reason by email.')} />
            </>
          )}
          {t.status === 'removed' ? (
            <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => void act(() => creatorsApi.restoreTitle(t.id), 'Restored')}><RotateCcw className="h-3.5 w-3.5" /> Restore</button>
          ) : (
            <ReasonButton label={<><Ban className="h-3.5 w-3.5" /> Take down</>} title="Take down" copy="It disappears from the website and the app at once. You can restore it later." presets={['We received a rights complaint', 'The content breaks Mangawy’s rules']} onSend={(r) => act(() => creatorsApi.removeTitle(t.id, r), 'Taken down. The creator gets your reason by email.')} />
          )}
        </span>
      </div>
      {t.reason && <p className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-3 text-sm text-rose">Reason given to the creator: {t.reason}</p>}
      {t.changedSinceReview && <p className="rounded-xl border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">The creator changed the name, story or pictures after the last review.</p>}

      {current && <div className="space-y-2"><Player episode={current} /><p className="text-sm text-ink-muted">{isSeries ? `Season ${current.season}, episode ${current.number}` : t.title}{current.title && ` · ${current.title}`}</p></div>}

      <Panel title={isSeries ? `Episodes (${all.length})` : 'Video'} bodyClass="p-0">
        {all.length ? (
          <ul>
            {all.map((e) => (
              <li key={e.id} className="flex border-t border-line first:border-t-0 hover:bg-white/[0.02] flex-wrap items-center gap-3 px-4 py-3">
                {isSeries && (e.status === 'review' ? <input type="checkbox" className="h-4 w-4 accent-cyan" checked={!skipped.includes(e.id)} aria-label={`Include episode ${e.number}`} onChange={(x) => setSkipped(x.target.checked ? skipped.filter((s) => s !== e.id) : [...skipped, e.id])} /> : <span className="w-4" />)}
                <Picture url={e.thumbnailUrl} className="aspect-video w-24 rounded-lg" />
                <div className="min-w-[9rem] flex-1 text-sm">
                  <p className="font-medium">{isSeries ? `S${e.season} · E${e.number}` : t.title}{e.title && <> · <bdi>{e.title}</bdi></>}</p>
                  <p className="text-xs text-ink-dim">{[e.durationSeconds && clock(e.durationSeconds), VIDEO[e.video], e.publishAt && new Date(e.publishAt) > new Date() && `Premieres ${fmt.dateTime(e.publishAt)}`].filter(Boolean).join(' · ')}</p>
                  {e.reason && <p className="text-xs text-rose">{e.reason}</p>}
                </div>
                <StatusBadge status={e.live ? 'LIVE' : e.status.toUpperCase()} />
                {e.video === 'READY' && <button type="button" className="btn-ghost btn-sm" onClick={() => setPlaying(e.id)}><Play className="h-3.5 w-3.5" /> Watch</button>}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No episodes yet" />
        )}
      </Panel>

      <Panel title="About">
        <div className="mb-4 flex gap-4">
          <Picture url={t.coverUrl} className="aspect-[2/3] w-24 rounded-xl" />
          {t.bannerUrl && <Picture url={t.bannerUrl} className="h-36 min-w-0 flex-1 !shrink rounded-xl" />}
        </div>
        <KeyValue
          items={[
            ['Rights', t.rights ? `${RIGHTS[t.rights.kind]}, confirmed ${fmt.date(t.rights.confirmedAt)}` : 'Not confirmed yet'],
            ...(t.rights?.note ? [['About the rights', t.rights.note] as [ReactNode, ReactNode]] : []),
            ['Arabic name', t.titleAr ?? '—'],
            ['Genres', t.genres.join(', ')],
            ['Tags', t.tags.join(', ') || '—'],
            ['For', t.ageRating === 'ALL' ? 'Everyone' : t.ageRating],
            ['Sent for review', fmt.dateTime(t.submittedAt)],
          ]}
        />
        <p dir="auto" className="mt-4 whitespace-pre-line text-sm text-ink-muted">{t.synopsis}</p>
        {t.synopsisAr && <p dir="rtl" className="mt-3 whitespace-pre-line text-sm text-ink-muted">{t.synopsisAr}</p>}
      </Panel>
      <CommentsPanel titleId={t.id} count={t.comments} />
      <div className="flex justify-end"><button type="button" className="btn-ghost" onClick={onClose}>Close</button></div>
    </div>
  );
}

function CommentsPanel({ titleId, count }: { titleId: string; count: number }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useApi(() => creatorsApi.comments(titleId, page), [titleId, page]);
  const { act } = useAct(reload);
  return (
    <Panel title={`Comments (${fmt.num(data?.total ?? count)})`} bodyClass="p-0">
      {error ? <div className="p-4"><ErrorBox message={error} onRetry={reload} /></div> : !data ? <Loading /> : !data.items.length ? <Empty icon={<MessageSquare className="h-5 w-5" />} title="No comments" /> : (
        <>
          <ul>
            {data.items.map((c) => (
              <li key={c.id} className="flex border-t border-line first:border-t-0 hover:bg-white/[0.02] items-start gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-dim"><bdi className="font-semibold text-ink-muted">{c.author.name}</bdi> · {fmt.ago(c.createdAt)}{c.pinned && ' · pinned'}</p>
                  <p dir="auto" className="mt-0.5 whitespace-pre-line break-words">{c.text}</p>
                </div>
                <ConfirmButton danger label={<Trash2 className="h-3.5 w-3.5" aria-label="Delete comment" />} confirm="Delete this comment?" onConfirm={() => act(() => creatorsApi.deleteComment(c.id), 'Comment deleted').then(() => undefined)} />
              </li>
            ))}
          </ul>
          {data.total > data.limit && <Pager page={page} total={data.total} limit={data.limit} onPage={setPage} />}
        </>
      )}
    </Panel>
  );
}

// ── One creator ─────────────────────────────────────────────────────────

function CreatorDrawer({ id, onClose, onChanged, onTitle }: { id: string; onClose: () => void; onChanged: () => void; onTitle: (id: string) => void }) {
  const { data, error, reload } = useApi(() => creatorsApi.creator(id), [id]);
  const { act, busy } = useAct(async () => { await reload(); onChanged(); });
  const [quota, setQuota] = useState('');
  const c = data?.creator;
  useEffect(() => { if (c) setQuota(String(Math.round((c.quotaBytes / GB) * 10) / 10)); }, [c]);
  return (
    <Drawer open wide onClose={onClose} title={c ? <span className="flex items-center gap-3"><Picture url={c.avatarUrl} className="h-10 w-10 rounded-full" icon={<Palette className="h-4 w-4" />} /><span className="min-w-0"><span className="flex items-center gap-1.5"><bdi className="truncate">{c.name}</bdi>{c.verified && <BadgeCheck className="h-4 w-4 text-cyan" />}</span><span className="block truncate text-xs font-normal text-ink-dim">@{c.handle}</span></span></span> : 'Creator'}>
      {error && !data ? <ErrorBox message={error} onRetry={reload} /> : !data || !c ? <Loading /> : (
        <div className="space-y-5" data-testid="creator-drawer">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={c.status.toUpperCase()} />
            <span className="ml-auto flex flex-wrap gap-2">
              {c.status !== 'approved' && <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => void act(() => creatorsApi.approve(id), `${c.name} can publish now. They get an email.`)}>{busy ? <Spinner /> : <BadgeCheck className="h-3.5 w-3.5" />} {c.status === 'suspended' ? 'Reopen studio' : 'Approve creator'}</button>}
              {c.status === 'pending' && <ReasonButton label="Reject" title="Reject creator" copy="They can fix the profile and send it again." presets={['Tell us more about what you make', 'The studio name belongs to someone else', 'Please add a clear picture']} onSend={(r) => act(() => creatorsApi.reject(id, r), 'Rejected. They get your reason by email.')} />}
              {c.status === 'approved' && <ReasonButton label={<><Ban className="h-3.5 w-3.5" /> Suspend</>} title="Suspend creator" copy="Their page and every title disappear from the website and the app. You can reopen the studio later." presets={['Uploading work they do not own', 'Breaking Mangawy’s rules more than once']} onSend={(r) => act(() => creatorsApi.suspend(id, r), 'Suspended. They get your reason by email.')} />}
            </span>
          </div>
          {c.reason && <p className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-3 text-sm text-rose">Reason given to the creator: {c.reason}</p>}
          {c.bannerUrl && <img src={c.bannerUrl} alt="" className="h-36 w-full rounded-xl object-cover" />}

          <Panel title="Studio">
            {c.tagline && <p dir="auto" className="font-medium">{c.tagline}</p>}
            <p dir="auto" className="mb-4 mt-1 whitespace-pre-line text-sm text-ink-muted">{c.bio}</p>
            <KeyValue
              items={[
                ['Account', c.owner ? `@${c.owner.username}${c.owner.accountStatus === 'SUSPENDED' || c.owner.accountStatus === 'BANNED' ? ` · ${c.owner.accountStatus.toLowerCase()}` : ''}` : 'The account no longer exists'],
                ['Email', c.owner?.email ?? '—'],
                ['Links', Object.values(c.links).length ? <span className="flex flex-col items-start">{Object.values(c.links).map((l) => <a key={l} href={l} target="_blank" rel="noreferrer noopener" className="break-all text-cyan hover:underline">{l.replace('https://', '')}</a>)}</span> : '—'],
                ['Sent for review', fmt.dateTime(c.submittedAt)],
                ['Last reviewed', fmt.dateTime(c.reviewedAt)],
              ]}
            />
          </Panel>

          {c.status === 'approved' && (
            <Panel title="Privileges">
              <div className="space-y-4 text-sm">
                <div className="flex items-start justify-between gap-4"><div><p className="font-medium">Verified</p><p className="text-xs text-ink-dim">A blue badge beside the name: Mangawy knows who this is.</p></div><Toggle label="Verified" checked={c.verified} disabled={busy} onChange={(v) => void act(() => creatorsApi.privileges(id, { verified: v }), v ? 'Verified' : 'Badge taken off')} /></div>
                <div className="flex items-start justify-between gap-4"><div><p className="font-medium">Trusted</p><p className="text-xs text-ink-dim">New titles and episodes go out without waiting for a review.</p></div><Toggle label="Trusted" checked={c.trusted} disabled={busy} onChange={(v) => void act(() => creatorsApi.privileges(id, { trusted: v }), v ? 'Publishes without review now' : 'Their work is reviewed again')} /></div>
                <div>
                  <p className="font-medium">Storage</p>
                  <p className="mb-2 text-xs text-ink-dim">{hours(data.stats.storage.usedBytes / GB)} of {hours(data.stats.storage.quotaBytes / GB)} GB used</p>
                  <Progress value={Math.min(100, (data.stats.storage.usedBytes / data.stats.storage.quotaBytes) * 100)} />
                  <form className="mt-3 flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => creatorsApi.privileges(id, { quotaGb: Number(quota) }), 'Storage changed'); }}>
                    <input className="input w-28" type="number" min={1} max={1000} step="any" value={quota} onChange={(e) => setQuota(e.target.value)} aria-label="Storage in GB" /> GB
                    <button type="submit" className="btn-ghost btn-sm" disabled={busy || !(Number(quota) > 0)}>Save</button>
                  </form>
                </div>
              </div>
            </Panel>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            {[['Followers', fmt.num(data.stats.allTime.followers)], ['Views', fmt.num(data.stats.allTime.views)], ['Hours watched', hours(data.stats.allTime.watchHours)], ['Likes', fmt.num(data.stats.allTime.likes)]].map(([label, v]) => <div key={label} className="panel p-3"><p className="text-xs text-ink-dim">{label}</p><p className="mt-1 font-display text-xl font-semibold">{v}</p></div>)}
          </div>
          {!!data.stats.period.views && <Panel title="Views per day" subtitle="Last 30 days"><AreaGlow data={data.stats.series.map((d) => ({ ...d, day: day(d.date) }))} x="day" series={[{ key: 'views', name: 'Views', color: '#8B5CF6' }]} height={200} format={fmt.num} tickFormat={fmt.compact} /></Panel>}

          <Panel title={`Titles (${data.titles.length})`} bodyClass="p-0">{data.titles.length ? <ul>{data.titles.map((t) => <TitleLine key={t.id} title={t} onOpen={() => onTitle(t.id)} />)}</ul> : <Empty title="No titles yet" />}</Panel>
        </div>
      )}
    </Drawer>
  );
}

function TitleLine({ title: t, onOpen }: { title: CreatorTitleRow; onOpen: () => void }) {
  return (
    <li className="border-t border-line first:border-t-0 hover:bg-white/[0.02]">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm">
        <Picture url={t.coverUrl} className="aspect-[2/3] w-10 rounded-lg" />
        <span className="min-w-0 flex-1"><bdi className="block truncate font-medium">{t.title}</bdi><span className="block text-xs text-ink-dim">{KINDS[t.kind]}{t.kind === 'series' && ` · ${t.liveEpisodes} of ${t.episodeCount} episodes live`} · {fmt.num(t.views)} views{!!t.waitingEpisodes && ` · ${t.waitingEpisodes} to review`}</span></span>
        <StatusBadge status={t.live ? 'LIVE' : t.status.toUpperCase()} />
      </button>
    </li>
  );
}

// ── The page ────────────────────────────────────────────────────────────

function Queue({ version, onOpen }: { version: number; onOpen: (id: string) => void }) {
  const { data, error, reload } = useApi(() => creatorsApi.queue(), [version]);
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!data.items.length) return <Panel><Empty icon={<Check className="h-5 w-5" />} title="Nothing to review" hint="Titles and new episodes that creators send show here." /></Panel>;
  return (
    <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      {data.items.map((t) => {
        const waiting = t.seasons.flatMap((s) => s.episodes).filter((e) => e.status === 'review');
        return (
          <button key={t.id} type="button" onClick={() => onOpen(t.id)} data-testid="review-card" className="panel flex gap-4 p-4 text-left text-ink transition hover:border-cyan/50">
            <Picture url={t.coverUrl} className="aspect-[2/3] w-20 rounded-xl" />
            <span className="min-w-0 flex-1 text-sm">
              <bdi className="block truncate text-base font-semibold">{t.title}</bdi>
              <span className="block truncate text-ink-muted">{KINDS[t.kind]} by <bdi>{t.creator.name}</bdi></span>
              <span className="mt-2 block text-cyan">{t.kind === 'series' ? `${waiting.length} episode${waiting.length === 1 ? '' : 's'} to review` : 'Video to review'}</span>
              <span className="mt-1 block text-xs text-ink-dim">{t.status === 'approved' ? 'Already public · ' : ''}sent {fmt.ago(t.submittedAt)}</span>
              {waiting.some((e) => e.video === 'PROCESSING') && <span className="block text-xs text-amber">A video is still being prepared</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function List({ status, setStatus, version, onOpen }: { status: CreatorStatus | ''; setStatus: (s: CreatorStatus | '') => void; version: number; onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search, 300);
  const list = useApi(() => creatorsApi.list({ page, limit: 20, search: q || undefined, status: status || undefined }), [page, q, status, version]);
  return (
    <Panel bodyClass="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search studio, handle or email…" />
        <select className="input w-auto" value={status} aria-label="Status" onChange={(e) => { setStatus(e.target.value as CreatorStatus | ''); setPage(1); }}>
          <option value="">All creators</option>
          {CREATOR_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
      {list.error ? <div className="p-4"><ErrorBox message={list.error} onRetry={list.reload} /></div> : !list.data ? <Loading /> : !list.data.items.length ? (
        <Empty icon={<Palette className="h-5 w-5" />} title={q || status ? 'No creators match' : 'No creators yet'} hint={q || status ? 'Try another search or filter.' : 'When someone signs up as a creator and sends their studio, it shows here for you to approve.'} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="table-head">{['Creator', 'Account', 'Status'].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}{['Titles', 'Followers'].map((h) => <th key={h} className="px-4 py-3 text-right">{h}</th>)}<th className="px-4 py-3">Sent</th></tr></thead>
              <tbody>
                {list.data.items.map((c) => (
                  <tr key={c.id} className="table-row cursor-pointer" onClick={() => onOpen(c.id)}>
                    <td className="px-4 py-3"><button type="button" className="flex items-center gap-3 text-left"><Picture url={c.avatarUrl} className="h-10 w-10 rounded-full" icon={<Palette className="h-4 w-4" />} /><span className="min-w-0"><span className="flex items-center gap-1.5 font-medium"><bdi>{c.name}</bdi>{c.verified && <BadgeCheck className="h-4 w-4 text-cyan" aria-label="Verified" />}</span><span className="block text-xs text-ink-dim">@{c.handle}{c.trusted && ' · trusted'}</span></span></button></td>
                    <td className="px-4 py-3 text-ink-muted">{c.owner?.email ?? c.owner?.username ?? '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.status.toUpperCase()} /></td>
                    <td className="px-4 py-3 text-right font-mono">{c.liveTitles}/{c.titles}</td>
                    <td className="px-4 py-3 text-right font-mono">{fmt.num(c.followers)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-dim">{fmt.ago(c.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} total={list.data.total} limit={list.data.limit} onPage={setPage} />
        </>
      )}
    </Panel>
  );
}

export default function Creators() {
  const [tab, setTab] = useState<'queue' | 'creators'>('creators');
  const [status, setStatus] = useState<CreatorStatus | ''>('');
  const [creator, setCreator] = useState<string | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const changed = () => setVersion((v) => v + 1);
  const { data: s, reload } = useApi(() => creatorsApi.stats(), [version]);
  return (
    <>
      <PageHeader kicker="Creators" title="Content creators" description="Approve new studios, watch what they send before it goes public, and look after what is out." />
      {s && !s.uploadsActive && <div className="mb-6"><RightsBanner onDone={() => void reload()} /></div>}
      {s && (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Waiting creators" value={fmt.num(s.creators.pending)} icon={<Clock className="h-5 w-5" />} accent="amber" hint={`${fmt.num(s.creators.approved)} approved · ${fmt.num(s.creators.suspended)} suspended`} />
          <StatCard label="Titles to review" value={fmt.num(s.waitingTitles)} icon={<Clapperboard className="h-5 w-5" />} accent="cyan" hint={`${fmt.num(s.liveTitles)} of ${fmt.num(s.titles)} titles are public`} />
          <StatCard label="Views" value={fmt.num(s.views)} icon={<Eye className="h-5 w-5" />} accent="violet" hint={`${hours(s.watchHours)} hours watched`} />
          <StatCard label="Follows" value={fmt.num(s.followers)} icon={<Users className="h-5 w-5" />} accent="mint" hint="people following creators" />
        </div>
      )}
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'creators', label: 'Creators', count: s?.creators.pending || undefined }, { id: 'queue', label: 'Titles to review', count: s?.waitingTitles || undefined }]} />
      {tab === 'queue' ? <Queue version={version} onOpen={setTitle} /> : <List status={status} setStatus={setStatus} version={version} onOpen={setCreator} />}
      {creator && !title && <CreatorDrawer key={creator} id={creator} onClose={() => setCreator(null)} onChanged={changed} onTitle={setTitle} />}
      {title && <TitleDrawer key={title} id={title} onClose={() => setTitle(null)} onChanged={changed} />}
    </>
  );
}
