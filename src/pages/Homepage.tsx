import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpToLine, BookOpen, Clapperboard, Compass, Film, GripVertical, Image as ImageIcon, Palette, PlayCircle, Plus, RotateCcw, Save, Search, Store, Tags, Trophy, Tv, Undo2, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError, catalogApi, errorText } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { addTitle, maxPlaced, moveSection, moveTitle, releaseAll, releaseTitle, sameLayout, shown, toRequest, type HomeKey, type HomeLayout, type HomeSection, type HomeTitle } from '@/lib/homeLayout';
import { ConfirmButton, Empty, ErrorBox, Loading, PageHeader, Panel, Spinner, Toggle, cn, useToast } from '@/components/ui';

const PARTS: Record<HomeKey, { name: string; about: string; icon: LucideIcon }> = {
  spotlight: { name: 'Big banner', about: 'The large rotating banner at the very top. Choose up to 10 titles; while you choose none, it shows the 5 most popular ones that can be watched.', icon: ImageIcon },
  ready: { name: 'Ready to watch', about: 'Titles that have video now. Titles without video cannot be placed here.', icon: PlayCircle },
  creators: { name: 'Mangawy creators', about: 'Creators and their newest titles. You can move or hide this row; it fills itself.', icon: Palette },
  series: { name: 'Series', about: 'The Series row on Home (first 14) and the whole Series page follow this order.', icon: Tv },
  movies: { name: 'Movies', about: 'The Movies row on Home (first 14) and the whole Movies page follow this order.', icon: Film },
  top: { name: 'Top rated', about: 'The Top rated row on Home (first 14). Usually by score.', icon: Trophy },
  discover: { name: 'Find an anime by…', about: 'Shortcuts to the discovery page. It has no titles to arrange.', icon: Compass },
  genres: { name: 'Genres', about: 'Shortcuts to each genre. It has no titles to arrange.', icon: Tags },
  manga: { name: 'Trending manga', about: 'You can move or hide this row; its titles are not arranged here.', icon: BookOpen },
  shops: { name: 'New in shops', about: 'You can move or hide this row; it shows the newest items from the shops.', icon: Store },
};

/** Changes not published yet, kept while the admin looks at another page. */
let draft: HomeLayout | null = null;

export default function Homepage() {
  const toast = useToast();
  const { data: saved, error, loading, reload, setData } = useApi(() => catalogApi.home(), []);
  const [page, setPage] = useState<HomeLayout | null>(draft);
  const [open, setOpen] = useState<HomeKey>('series');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  useEffect(() => {
    if (saved) setPage((p) => (p && p.version === saved.version ? p : saved));
  }, [saved]);
  const dirty = !!saved && !!page && !sameLayout(saved, page);
  useEffect(() => {
    draft = dirty ? page : null;
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, page]);

  if (error) return <><Head /><ErrorBox message={error} onRetry={reload} /></>;
  if (!page || !saved || (loading && page.version !== saved.version)) return <><Head /><Loading label="Loading the Home page" /></>;

  const change = (sections: HomeSection[]) => setPage({ ...page, sections });
  const edit = (key: HomeKey, fn: (s: HomeSection) => HomeSection) => change(page.sections.map((s) => (s.key === key ? fn(s) : s)));
  const current = page.sections.find((s) => s.key === open)!;

  const publish = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const next = await catalogApi.saveHome(toRequest(page));
      setPage(next);
      setData(next);
      toast('Published. The website and the app show it within a minute.');
    } catch (e) {
      setProblem(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head
        actions={
          <>
            {dirty && <span className="chip border-amber/40 text-amber" data-testid="unsaved">Not published yet</span>}
            <button type="button" className="btn-ghost" disabled={!dirty || busy} onClick={() => { setPage(saved); setProblem(null); }}><Undo2 className="h-4 w-4" /> Undo changes</button>
            <button type="button" className="btn-primary" disabled={!dirty || busy} onClick={publish}>{busy ? <Spinner /> : <Save className="h-4 w-4" />} Publish</button>
          </>
        }
      />
      {problem && <div className="mb-5"><ErrorBox message={problem} /></div>}

      <div className="grid items-start gap-6 xl:grid-cols-[340px_1fr]">
        <Panel title="Parts of the Home page" subtitle="Drag to change their order, switch off to hide." bodyClass="space-y-1.5 p-3">
          {page.sections.map((s, i) => {
            const P = PARTS[s.key];
            const fixed = s.key === 'spotlight';
            return (
              <div
                key={s.key}
                data-testid={`part-${s.key}`}
                draggable={!fixed}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.key); setDrag(i); }}
                onDragEnter={(e) => { if (drag === null || fixed) return; e.preventDefault(); setOver(i); }}
                onDragOver={(e) => { if (drag === null || fixed) return; e.preventDefault(); setOver(i); }}
                onDrop={(e) => { e.preventDefault(); if (drag !== null) change(moveSection(page.sections, drag, i)); }}
                onDragEnd={() => { setDrag(null); setOver(null); }}
                className={cn('flex items-center gap-2 rounded-xl border px-2.5 py-2 transition', open === s.key ? 'border-cyan/50 bg-cyan/10' : 'border-line hover:bg-white/[0.03]', drag !== null && over === i && drag !== i && 'border-orange', !fixed && 'cursor-grab')}
              >
                <GripVertical className={cn('h-4 w-4 shrink-0 text-ink-dim', fixed && 'invisible')} />
                <button type="button" onClick={() => setOpen(s.key)} aria-pressed={open === s.key} className={cn('flex min-w-0 flex-1 items-center gap-2 py-1 text-start text-sm font-semibold', !s.visible && 'opacity-45')}>
                  <P.icon className="h-4 w-4 shrink-0 text-cyan" />
                  <span className="leading-tight">{P.name}</span>
                  {s.placed.length > 0 && <span className="shrink-0 rounded-full bg-orange/15 px-1.5 font-mono text-[10px] text-orange" title="Titles you placed">{s.placed.length}</span>}
                </button>
                {!fixed && (
                  <>
                    <IconButton label={`Move ${P.name} up`} disabled={i <= 1} onClick={() => change(moveSection(page.sections, i, i - 1))} icon={ArrowUp} />
                    <IconButton label={`Move ${P.name} down`} disabled={i === page.sections.length - 1} onClick={() => change(moveSection(page.sections, i, i + 1))} icon={ArrowDown} />
                  </>
                )}
                <Toggle checked={s.visible} label={`Show ${P.name}`} onChange={(visible) => edit(s.key, (x) => ({ ...x, visible }))} />
              </div>
            );
          })}
        </Panel>

        <Panel
          title={PARTS[open].name}
          subtitle={PARTS[open].about}
          actions={current.placed.length > 0 && <ConfirmButton label={<><RotateCcw className="h-3.5 w-3.5" /> Usual order</>} confirm={`Put every title in "${PARTS[open].name}" back in the usual order? It is published only when you press Publish.`} onConfirm={() => edit(open, releaseAll)} />}
        >
          {current.arrangeable ? <Titles key={open} section={current} onChange={(fn) => edit(open, fn)} /> : <Empty icon={<Clapperboard className="h-5 w-5" />} title="Nothing to arrange here" hint="Move or hide this part from the list of parts." />}
        </Panel>
      </div>
    </>
  );
}

function Head({ actions }: { actions?: React.ReactNode }) {
  return <PageHeader kicker="Content" title="Homepage" description="Choose the order of series and movies, and of the parts of the Home page. The website and the mobile app follow it." actions={actions} />;
}

function IconButton({ label, icon: Icon, onClick, disabled }: { label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line text-ink-muted transition hover:border-cyan/50 hover:text-ink disabled:opacity-30">
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}

function Titles({ section: s, onChange }: { section: HomeSection; onChange: (fn: (s: HomeSection) => HomeSection) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const list = shown(s);
  const banner = s.key === 'spotlight';
  const full = s.placed.length >= maxPlaced(s.key);
  return (
    <>
      <AddTitle section={s} full={full} onAdd={(t) => onChange((x) => addTitle(x, t))} />
      <p className="mb-3 mt-4 text-xs text-ink-dim">
        Drag a cover, use the arrows, or type a number to move a title there.{' '}
        {banner ? (s.placed.length ? 'Only these titles show in the banner.' : 'Nothing chosen yet: this is what the banner shows by itself.') : <>Titles with an <b className="text-orange">orange</b> number stay where you put them; the others follow by themselves.</>}
      </p>
      {!list.length && <Empty icon={<Film className="h-5 w-5" />} title="No titles here yet" hint="Search above to add one." />}
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-7" data-testid="titles">
        {list.map((t, i) => {
          const held = i < s.placed.length;
          return (
            <li
              key={t.id}
              data-testid="title"
              draggable
              onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.id); setDrag(i); }}
              onDragEnter={(e) => { if (drag === null) return; e.preventDefault(); setOver(i); }}
              onDragOver={(e) => { if (drag === null) return; e.preventDefault(); setOver(i); }}
              onDrop={(e) => { e.preventDefault(); if (drag !== null) onChange((x) => moveTitle(x, drag, i)); }}
              onDragEnd={() => { setDrag(null); setOver(null); }}
              className={cn('flex cursor-grab flex-col overflow-hidden rounded-xl border bg-white/[0.02] transition', held ? 'border-orange/50' : 'border-line', drag === i && 'opacity-40', drag !== null && over === i && drag !== i && 'ring-2 ring-cyan')}
            >
              <div className="relative aspect-[2/3] bg-raised">
                {t.coverUrl ? <img src={t.coverUrl} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" /> : <Film className="absolute inset-0 m-auto h-6 w-6 text-ink-dim" />}
                <Place value={i + 1} max={list.length} held={held} title={t.title} onMove={(to) => onChange((x) => moveTitle(x, i, to - 1))} />
                {(held || banner) && (
                  <button type="button" aria-label={banner ? `Take ${t.title} out of the banner` : `Put ${t.title} back in the usual order`} title={banner ? 'Take out of the banner' : 'Back to the usual order'} onClick={() => onChange((x) => releaseTitle(x, t.id))} className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-lg bg-void/80 text-ink hover:text-rose">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {t.isPublished === false && <span className="absolute inset-x-1.5 bottom-1.5 rounded-md bg-void/85 px-1.5 py-0.5 text-center text-[10px] text-amber">Unpublished: hidden</span>}
              </div>
              <p className="line-clamp-2 min-h-[2.6em] px-2 pt-1.5 text-xs font-semibold leading-snug" title={t.title}>{t.title}</p>
              <div className="flex justify-between gap-1 p-2">
                <IconButton label={`Move ${t.title} earlier`} disabled={i === 0} onClick={() => onChange((x) => moveTitle(x, i, i - 1))} icon={ArrowLeft} />
                <IconButton label={`Make ${t.title} first`} disabled={i === 0} onClick={() => onChange((x) => moveTitle(x, i, 0))} icon={ArrowUpToLine} />
                <IconButton label={`Move ${t.title} later`} disabled={i === list.length - 1} onClick={() => onChange((x) => moveTitle(x, i, i + 1))} icon={ArrowRight} />
              </div>
            </li>
          );
        })}
      </ol>
      {!banner && list.length > 0 && <p className="mt-4 text-center text-xs text-ink-dim">All other titles follow, {s.key === 'top' ? 'best score' : 'most popular'} first. Search above to bring any of them here.</p>}
    </>
  );
}

/** The title's place; typing another number moves it there. */
function Place({ value, max, held, title, onMove }: { value: number; max: number; held: boolean; title: string; onMove: (to: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const done = () => {
    const n = Math.min(max, Math.max(1, Math.round(Number(text)) || value));
    setText(String(n === value ? value : n));
    if (n !== value) onMove(n);
  };
  return (
    <input
      aria-label={`Place of ${title}`}
      inputMode="numeric"
      value={text}
      onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 3))}
      onFocus={(e) => e.target.select()}
      onBlur={done}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className={cn('absolute start-1.5 top-1.5 h-7 w-9 rounded-lg border text-center font-mono text-xs font-bold outline-none focus:border-cyan', held ? 'border-orange bg-orange text-void' : 'border-line bg-void/80 text-ink')}
    />
  );
}

function AddTitle({ section, full, onAdd }: { section: HomeSection; full: boolean; onAdd: (t: HomeTitle) => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 300);
  const [found, setFound] = useState<HomeTitle[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const kind = section.key === 'movies' ? 'movie' : section.key === 'series' || section.key === 'top' ? 'series' : undefined;
  useEffect(() => {
    setError(null);
    if (q.length < 2) return setFound(null);
    let live = true;
    catalogApi.list({ q, kind, published: 'true', video: section.key === 'ready' ? 'some' : undefined, limit: 12 }).then(
      (r) => live && setFound(r.items),
      (e) => live && setError(e instanceof ApiError ? e.message : errorText(e)),
    );
    return () => { live = false; };
  }, [q, kind, section.key]);
  const held = new Set(section.placed.map((t) => t.id));
  return (
    <div>
      <label className="relative block">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
        <input ref={box} className="input ps-9" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'movie' ? 'Search any movie to put it first…' : kind ? 'Search any series to put it first…' : 'Search any title to put it first…'} aria-label="Search titles to add" />
      </label>
      {full && <p className="mt-2 text-xs text-amber">{section.key === 'spotlight' ? 'The banner is full (10 titles). Take one out to add another.' : 'You placed 100 titles here, the most possible. Let one go back to the usual order to add another.'}</p>}
      {error && <div className="mt-2"><ErrorBox message={error} /></div>}
      {found && q.length >= 2 && !error && (
        <ul className="mt-2 divide-y divide-line/60 overflow-hidden rounded-xl border border-line" data-testid="found">
          {!found.length && <li className="px-3 py-3 text-sm text-ink-dim">Nothing found{section.key === 'ready' ? ' among the titles that have video' : ''}.</li>}
          {found.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                disabled={full && !held.has(t.id)}
                onClick={() => { onAdd(t); toast(`"${t.title}" is now first.`, 'info'); setText(''); setFound(null); box.current?.focus(); }}
                className="flex w-full items-center gap-3 px-3 py-2 text-start text-sm transition hover:bg-white/[0.04] disabled:opacity-40"
              >
                {t.coverUrl ? <img src={t.coverUrl} alt="" className="h-12 w-8 rounded object-cover" /> : <span className="grid h-12 w-8 place-items-center rounded bg-raised"><Film className="h-4 w-4 text-ink-dim" /></span>}
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{t.title}</span><span className="text-xs text-ink-dim">{[t.kind === 'movie' ? 'Movie' : t.kind === 'series' ? 'Series' : 'Music', t.seasonYear].filter(Boolean).join(' · ')}</span></span>
                <span className="flex shrink-0 items-center gap-1 text-xs text-cyan"><Plus className="h-3.5 w-3.5" /> Put first</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
