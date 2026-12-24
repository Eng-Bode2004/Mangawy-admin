// Manga: add titles and open one to upload its chapters.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, ChevronLeft, ChevronRight, EyeOff, Plus, Search } from 'lucide-react';
import { mangaApi, type MangaRow } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { MangaEditor } from '@/components/manga/MangaEditor';
import { Empty, ErrorBox, Loading, PageHeader, Progress, StatusBadge, fmt } from '@/components/ui';

const LIMIT = 24;

function Card({ m }: { m: MangaRow }) {
  const all = Math.max(m.chapterCount, m.readyChapters);
  return (
    <Link to={`/manga/${m.id}`} className="panel group flex animate-rise gap-4 p-3 transition hover:border-cyan/50">
      <span className="grid aspect-[3/4] w-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white/[0.03] text-ink-dim">
        {m.coverUrl ? <img src={m.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <BookOpen className="h-6 w-6" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col py-1">
        <span className="truncate font-semibold text-ink">{m.title}</span>
        <span className="truncate text-xs text-ink-dim">{[m.titleAr, m.author].filter(Boolean).join(' · ') || '—'}</span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          <StatusBadge status={m.status} />
          {!m.isPublished && <span className="chip text-amber"><EyeOff className="h-3 w-3" /> Hidden</span>}
        </span>
        <span className="mt-auto pt-3 text-xs text-ink-muted">
          <span className="mb-1.5 flex justify-between">
            <span>{all ? `${fmt.num(m.readyChapters)} of ${fmt.num(all)} chapters` : 'No chapters yet'}</span>
            {!!m.readers && <span className="text-ink-dim">{fmt.compact(m.readers)} readers</span>}
          </span>
          <Progress value={all ? (m.readyChapters / all) * 100 : 0} />
        </span>
      </span>
    </Link>
  );
}

export default function Manga() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim());
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const { data, error, loading, reload } = useApi(() => mangaApi.list({ q: query, page, limit: LIMIT }), [query, page]);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / LIMIT));
  const add = <button type="button" className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add manga</button>;

  return (
    <div>
      <PageHeader kicker="Content" title="Manga" description="Add a manga with its cover and details, then upload each chapter as a PDF. People read it as a book on the website and in the app." actions={add} />
      <div className="relative mb-5 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
        <input className="input pl-9" placeholder="Search by title or author" aria-label="Search by title or author" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
      {error ? (
        <ErrorBox message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <Loading />
      ) : data.items.length ? (
        <>
          <div className={`grid gap-4 md:grid-cols-2 2xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>{data.items.map((m) => <Card key={m.id} m={m} />)}</div>
          {pages > 1 && (
            <div className="mt-5 flex items-center justify-between text-xs text-ink-dim">
              <span>Page {page} of {pages}</span>
              <span className="flex gap-2">
                <button type="button" className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="panel">
          <Empty icon={<BookOpen className="h-5 w-5" />} title={query ? 'Nothing matches your search' : 'No manga yet'} hint={query ? undefined : 'Until you add one, the Manga page on the website and in the app stays empty.'} action={query ? undefined : add} />
        </div>
      )}
      {adding && <MangaEditor manga={null} onClose={() => setAdding(false)} onSaved={(m) => navigate(`/manga/${m.id}`)} />}
    </div>
  );
}
