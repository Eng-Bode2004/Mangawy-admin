// One manga: its details, and its chapters, each uploaded as a PDF.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, BookOpen, Check, FileUp, Pencil, RotateCcw, Trash2, UploadCloud, X } from 'lucide-react';
import { errorText, mangaApi, type MangaChapterRow, type MangaDetail } from '@/lib/api';
import { byName, chapterNumberIn } from '@/lib/chapterFiles';
import { chapterUploader, type ChapterItem } from '@/lib/chapterUploader';
import { useApi } from '@/lib/hooks';
import { filesFromDrop } from '@/lib/uploader';
import { GENRES, MangaEditor } from '@/components/manga/MangaEditor';
import { ConfirmButton, ErrorBox, Field, Loading, Modal, Panel, Progress, Spinner, StatusBadge, Toggle, cn, fmt, useToast } from '@/components/ui';

const SHOWN = 100;
const isPdf = (f: File) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
interface Slot { number: number; row?: MangaChapterRow; item?: ChapterItem }

/** Chapters 1 to the number of chapters, and any others that exist (10.5, extras). */
function slotsOf(m: MangaDetail, items: ChapterItem[]): Slot[] {
  const numbers = new Set([...Array.from({ length: m.chapterCount }, (_, i) => i + 1), ...m.chapters.map((c) => c.number), ...items.filter((i) => i.state !== 'cancelled').map((i) => i.number)]);
  return [...numbers].sort((a, b) => a - b).map((number) => ({ number, row: m.chapters.find((c) => c.number === number), item: items.find((i) => i.number === number && i.state !== 'done' && i.state !== 'cancelled') }));
}

function ChapterTile({ slot, onOpen }: { slot: Slot; onOpen: () => void }) {
  const { number, row, item } = slot;
  const state = item ? (item.state === 'error' ? 'error' : 'busy') : row?.unfinished ? 'partial' : row?.isReady ? 'ready' : 'empty';
  const note = item
    ? { waiting: 'Waiting', opening: 'Opening the PDF', sending: `${item.sent} of ${item.total} pages`, error: 'Failed', done: '', cancelled: '' }[item.state]
    : row?.unfinished ? `Stopped at ${row.unfinished.sent} of ${row.unfinished.pageCount}` : row?.isReady ? `${row.pageCount} pages` : 'Add PDF';
  const Icon = { error: AlertTriangle, partial: AlertTriangle, ready: Check, empty: FileUp, busy: Spinner }[state];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Chapter ${number}: ${note}`}
      className={cn('flex min-w-0 flex-col gap-2 rounded-xl border px-3 py-2.5 text-left transition hover:-translate-y-0.5', {
        ready: 'border-mint/30 bg-mint/[0.06] hover:border-mint/60', empty: 'border-dashed border-line hover:border-cyan/60', busy: 'border-cyan/50 bg-cyan/[0.06]', error: 'border-rose/50 bg-rose/10', partial: 'border-amber/50 bg-amber/10',
      }[state])}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-display text-lg font-bold text-ink">{number}</span>
        <Icon className={cn('h-4 w-4 shrink-0', { ready: 'text-mint', empty: 'text-ink-dim', busy: 'text-cyan', error: 'text-rose', partial: 'text-amber' }[state])} />
      </span>
      <span className="truncate text-[11px] text-ink-muted">{row?.title && state === 'ready' ? `${row.title} · ${note}` : note}</span>
      {item?.state === 'sending' && <Progress value={(item.sent / Math.max(1, item.total)) * 100} />}
    </button>
  );
}

/** Several PDFs at once: which chapter is each one? */
function PickNumbers({ manga, files, onClose }: { manga: MangaDetail; files: File[]; onClose: () => void }) {
  const [rows, setRows] = useState(() => [...files].sort(byName).map((file) => ({ file, number: chapterNumberIn(file.name)?.toString() ?? '' })));
  const valid = (n: string) => /^\d{1,4}(\.\d{1,2})?$/.test(n.trim());
  const twice = (n: string) => rows.filter((r) => valid(r.number) && Number(r.number) === Number(n)).length > 1;
  const ready = new Set(manga.chapters.filter((c) => c.isReady).map((c) => c.number));
  const ok = rows.length > 0 && rows.every((r) => valid(r.number) && !twice(r.number));
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={rows.length === 1 ? 'Which chapter is this?' : `Check ${rows.length} chapters`}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" disabled={!ok} onClick={() => { chapterUploader.add(manga, rows.map((r) => ({ file: r.file, number: Number(r.number) }))); onClose(); }}>
            <UploadCloud className="h-4 w-4" /> Upload
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-ink-muted">The numbers come from the file names. Fix any that are wrong.</p>
      <ul className="space-y-2">
        {rows.map((r, i) => {
          const problem = !valid(r.number) ? 'Write the chapter number' : twice(r.number) ? 'Two files have this number' : '';
          return (
            <li key={i} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
              <input className={cn('input w-24 text-center font-display', problem && 'border-rose/60')} inputMode="decimal" value={r.number} aria-label={`Chapter number for ${r.file.name}`} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, number: e.target.value } : x)))} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm" dir="auto">{r.file.name}</span>
                <span className={cn('text-xs', problem ? 'text-rose' : 'text-ink-dim')}>{problem || `${(r.file.size / 1048576).toFixed(1)} MB${ready.has(Number(r.number)) ? ' · replaces the pages this chapter has now' : ''}`}</span>
              </span>
              <button type="button" className="rounded-lg p-2 text-ink-dim hover:text-rose" aria-label={`Leave out ${r.file.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

function ChapterDialog({ manga, slot, onClose, onChanged }: { manga: MangaDetail; slot: Slot; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { row, item, number } = slot;
  const [title, setTitle] = useState(row?.title ?? '');
  const [n, setN] = useState(String(number));
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast(done);
      onChanged();
      onClose();
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  const pick = (f?: File) => {
    if (!f) return;
    if (!isPdf(f)) return toast('Choose a PDF file.', 'error');
    chapterUploader.add(manga, [{ number, file: f }]);
    onClose();
  };
  const sending = item && item.state !== 'error';
  return (
    <Modal open onClose={onClose} title={`Chapter ${number}`}>
      <input ref={file} type="file" accept="application/pdf,.pdf" className="hidden" aria-label={`PDF of chapter ${number}`} onChange={(e) => pick(e.target.files?.[0])} />
      {item && (
        <div className="mb-5 rounded-xl border border-line p-4 text-sm">
          <p className="truncate" dir="auto">{item.file.name}</p>
          {item.error ? <p className="mt-1 text-rose">{item.error}</p> : <p className="mt-1 text-ink-muted">{item.state === 'sending' ? `${item.sent} of ${item.total} pages sent` : 'Getting ready'}</p>}
          <div className="mt-3 flex gap-2">
            {item.error && <button type="button" className="btn-primary btn-sm" onClick={() => { chapterUploader.retry(item.key); onClose(); }}><RotateCcw className="h-3.5 w-3.5" /> Try again</button>}
            {sending && <button type="button" className="btn-ghost btn-sm" onClick={() => { chapterUploader.cancel(item.key); onClose(); setTimeout(onChanged, 800); }}>Stop this upload</button>}
          </div>
        </div>
      )}
      {!item && row?.unfinished && (
        <div className="mb-5 rounded-xl border border-amber/40 bg-amber/10 p-4 text-sm text-amber">
          The last upload stopped after {row.unfinished.sent} of {row.unfinished.pageCount} pages. Choose the same PDF again and it carries on from there.
          <button type="button" className="btn-ghost btn-sm mt-3" disabled={busy} onClick={() => void run(() => mangaApi.cancelChapter(row.id), 'The unfinished upload is gone')}>Discard it</button>
        </div>
      )}
      {!sending && (
        <button type="button" className="btn-primary w-full" onClick={() => file.current?.click()}>
          <FileUp className="h-4 w-4" /> {row?.isReady ? 'Replace the PDF' : 'Choose the PDF'}
        </button>
      )}
      {row?.isReady && (
        <>
          <p className="mt-2 text-center text-xs text-ink-dim">{row.pageCount} pages, since {fmt.date(row.publishedAt)}. People keep these pages until a new PDF is fully uploaded.</p>
          <form className="mt-6 grid grid-cols-[90px_1fr] gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => mangaApi.updateChapter(row.id, { number: Number(n), title: title.trim() || null }), 'Chapter saved'); }}>
            <Field label="Number"><input className="input" inputMode="decimal" value={n} onChange={(e) => setN(e.target.value)} /></Field>
            <Field label="Name (optional)"><input className="input" dir="auto" maxLength={255} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <div className="col-span-2 flex justify-between">
              <ConfirmButton danger label={<><Trash2 className="h-3.5 w-3.5" /> Delete chapter</>} confirm={`Delete chapter ${number} and its ${row.pageCount} pages from Mangawy and its storage? This cannot be undone.`} onConfirm={() => run(() => mangaApi.removeChapter(row.id), `Chapter ${number} deleted`)} />
              <button className="btn-ghost btn-sm" disabled={busy || !/^\d{1,4}(\.\d{1,2})?$/.test(n) || (Number(n) === row.number && title.trim() === (row.title ?? ''))}>Save</button>
            </div>
          </form>
        </>
      )}
    </Modal>
  );
}

export default function MangaBook() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: m, error, reload, setData } = useApi(() => mangaApi.detail(id), [id]);
  const version = useSyncExternalStore(chapterUploader.subscribe, chapterUploader.snapshot);
  const items = useMemo(() => chapterUploader.of(id), [id, version]);
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState<File[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [group, setGroup] = useState(0);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Show a chapter as ready as soon as its upload ends.
  const settled = items.filter((i) => i.state === 'done' || i.state === 'error').length;
  useEffect(() => {
    if (settled) void reload();
  }, [settled, reload]);

  if (error && !m) return <ErrorBox message={error} onRetry={() => void reload()} />;
  if (!m) return <Loading />;

  const slots = slotsOf(m, items);
  const groups = Math.ceil(slots.length / SHOWN);
  const shown = slots.slice(group * SHOWN, (group + 1) * SHOWN);
  const active = items.filter((i) => ['waiting', 'opening', 'sending'].includes(i.state));
  const failed = items.filter((i) => i.state === 'error');
  const current = slots.find((s) => s.number === open);
  const choose = (files: File[]) => {
    const pdfs = files.filter(isPdf);
    if (pdfs.length < files.length) toast(pdfs.length ? `${files.length - pdfs.length} files are not PDFs and were left out.` : 'Choose PDF files.', pdfs.length ? 'info' : 'error');
    if (pdfs.length) setPicked(pdfs);
  };
  const publish = async (isPublished: boolean) => {
    try {
      setData(await mangaApi.update(m.id, { isPublished }));
      toast(isPublished ? 'People can see it now' : 'Hidden from the website and the app');
    } catch (e) {
      toast(errorText(e), 'error');
    }
  };

  return (
    <div>
      <Link to="/manga" className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-cyan"><ArrowLeft className="h-4 w-4" /> All manga</Link>
      <section className="panel corner mb-6 flex flex-col gap-5 p-5 sm:flex-row">
        <span className="grid aspect-[3/4] w-36 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-white/[0.03] text-ink-dim shadow-glow">
          {m.coverUrl ? <img src={m.coverUrl} alt={`Cover of ${m.title}`} className="h-full w-full object-cover" /> : <BookOpen className="h-8 w-8" />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold tracking-wide" dir="auto">{m.title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{[m.titleAr, m.author, m.year].filter(Boolean).join(' · ')}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <StatusBadge status={m.status} />
            {m.genres.map((g) => <span key={g} className="chip">{GENRES[g] ?? g}</span>)}
          </div>
          {m.synopsis && <p className="mt-3 line-clamp-3 max-w-3xl text-sm text-ink-muted" dir="auto">{m.synopsis}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit details</button>
            <ConfirmButton
              danger
              label={<><Trash2 className="h-3.5 w-3.5" /> Delete manga</>}
              confirm={`Delete "${m.title}" with its cover and ${m.chapters.length} chapters from Mangawy and its storage? This cannot be undone.`}
              onConfirm={async () => {
                try {
                  chapterUploader.forget(m.id);
                  await mangaApi.remove(m.id);
                  toast('Manga deleted');
                  navigate('/manga');
                } catch (e) {
                  toast(errorText(e), 'error');
                }
              }}
            />
            <span className="ml-auto flex items-center gap-2 text-sm text-ink-muted">
              {m.isPublished ? 'Shown to everyone' : 'Hidden'} <Toggle checked={m.isPublished} onChange={(v) => void publish(v)} label="Show on the website and in the app" />
            </span>
          </div>
        </div>
      </section>

      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragEnter={(e) => { e.preventDefault(); setOver(true); }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void filesFromDrop(e.dataTransfer).then((l) => choose(l.map((x) => x.file))); }}
        className={cn('mb-6 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition', over ? 'border-cyan bg-cyan/10' : 'border-line bg-white/[0.02] hover:border-cyan/60')}
      >
        <UploadCloud className="h-8 w-8 text-cyan" />
        <span className="font-semibold">Drop chapter PDFs here, or click to choose them</span>
        <span className="text-xs text-ink-dim">One PDF for each chapter. Drop many at once: the chapter numbers come from the file names.</span>
      </button>
      <input ref={input} type="file" accept="application/pdf,.pdf" multiple className="hidden" aria-label="Chapter PDFs" onChange={(e) => { choose([...(e.target.files ?? [])]); e.target.value = ''; }} />

      {(!!active.length || !!failed.length) && (
        <div className="panel mb-6 flex items-center gap-4 px-5 py-4 text-sm" role="status">
          {active.length ? <Spinner className="h-5 w-5 shrink-0 text-cyan" /> : <AlertTriangle className="h-5 w-5 shrink-0 text-rose" />}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {active.length ? `Uploading chapter ${(active.find((i) => i.state !== 'waiting') ?? active[0]!).number}${active.length > 1 ? `, ${active.length - 1} more waiting` : ''}` : 'Uploads finished'}
              {!!failed.length && <span className="text-rose"> · {failed.length} failed</span>}
            </p>
            <p className="text-xs text-ink-dim">{active.length ? 'You can open other pages of the dashboard. Keep this tab open until it finishes.' : 'Open a red chapter to see why and try again.'}</p>
          </div>
        </div>
      )}

      <Panel
        title="Chapters"
        subtitle={`${fmt.num(m.readyChapters)} of ${fmt.num(Math.max(m.chapterCount, m.readyChapters))} can be read`}
        actions={
          groups > 1 && (
            <select className="input w-auto py-1.5" value={group} aria-label="Chapters shown" onChange={(e) => setGroup(Number(e.target.value))}>
              {Array.from({ length: groups }, (_, i) => <option key={i} value={i}>{slots[i * SHOWN]!.number} – {slots[Math.min(slots.length, (i + 1) * SHOWN) - 1]!.number}</option>)}
            </select>
          )
        }
      >
        {shown.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2.5 p-5">{shown.map((s) => <ChapterTile key={s.number} slot={s} onOpen={() => setOpen(s.number)} />)}</div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-ink-dim">Set the number of chapters in the details, or drop PDFs above.</p>
        )}
      </Panel>

      {editing && <MangaEditor manga={m} onClose={() => setEditing(false)} onSaved={(d) => { setData(d); setEditing(false); toast('Saved'); }} />}
      {picked && <PickNumbers manga={m} files={picked} onClose={() => setPicked(null)} />}
      {current && <ChapterDialog key={current.number} manga={m} slot={current} onClose={() => setOpen(null)} onChanged={() => void reload()} />}
    </div>
  );
}
