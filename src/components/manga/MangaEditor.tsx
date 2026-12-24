// The details of a manga: cover, titles, story, genres and number of chapters.
import { useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { errorText, mangaApi, type MangaDetail, type MangaInput, type MangaRow, type MangaStatus } from '@/lib/api';
import { coverPicture } from '@/lib/pdfPages';
import { ErrorBox, Field, Modal, Spinner, Toggle, cn } from '@/components/ui';

export const GENRES: Record<string, string> = {
  action: 'Action', adventure: 'Adventure', comedy: 'Comedy', drama: 'Drama', fantasy: 'Fantasy', historical: 'Historical', horror: 'Horror', mystery: 'Mystery',
  psychological: 'Psychological', romance: 'Romance', school: 'School', scifi: 'Sci-fi', sliceoflife: 'Slice of life', sports: 'Sports', supernatural: 'Supernatural',
};
const STATUS: Record<MangaStatus, string> = { ONGOING: 'Ongoing', COMPLETED: 'Completed', HIATUS: 'On a break' };

const blank: MangaInput = { title: '', titleAr: '', author: '', synopsis: '', synopsisAr: '', genres: [], status: 'ONGOING', year: null, chapterCount: 0, direction: 'RTL', coverId: null, isPublished: true };
const whole = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));

export function MangaEditor({ manga, onClose, onSaved }: { manga: MangaRow | null; onClose: () => void; onSaved: (m: MangaDetail) => void }) {
  const [v, setV] = useState<MangaInput>(() => (manga ? (Object.fromEntries(Object.keys(blank).map((k) => [k, manga[k as keyof MangaInput]])) as unknown as MangaInput) : blank));
  const [cover, setCover] = useState<string | null>(manga?.coverUrl ?? null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const set = <K extends keyof MangaInput>(k: K, x: MangaInput[K]) => setV((o) => ({ ...o, [k]: x }));

  const pick = async (file?: File) => {
    if (!file) return;
    setCoverBusy(true);
    setError(null);
    try {
      const saved = await mangaApi.uploadCover(await coverPicture(file));
      set('coverId', saved.id);
      setCover(saved.url);
    } catch (e) {
      setError(`Cover: ${errorText(e)}`);
    } finally {
      setCoverBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(manga ? await mangaApi.update(manga.id, v) : await mangaApi.create({ ...v, confirmRights: true }));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  const text = (k: 'title' | 'titleAr' | 'author', label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field label={label}>
      <input className="input" maxLength={255} value={v[k] ?? ''} onChange={(e) => set(k, e.target.value)} {...props} />
    </Field>
  );

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={manga ? `Edit ${manga.title}` : 'Add a manga'}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" disabled={busy || coverBusy || !v.title.trim() || (!manga && !rights)} onClick={() => void save()}>
            {busy && <Spinner />} {manga ? 'Save' : 'Add manga'}
          </button>
        </>
      }
    >
      <div className="grid gap-6 sm:grid-cols-[190px_1fr]">
        <div>
          <p className="label mb-1.5">Cover</p>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void pick(e.dataTransfer.files[0]); }}
            className={cn('group relative grid aspect-[3/4] w-full max-w-[220px] place-items-center overflow-hidden rounded-2xl border border-dashed bg-white/[0.02] transition', over ? 'border-cyan bg-cyan/10' : 'border-line hover:border-cyan/60')}
            aria-label={cover ? 'Change the cover' : 'Add a cover'}
          >
            {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
            <span className={cn('relative flex flex-col items-center gap-2 px-4 text-center text-xs text-ink-muted', cover && 'rounded-xl bg-void/80 py-3 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100')}>
              {coverBusy ? <Spinner className="h-6 w-6 text-cyan" /> : <ImagePlus className="h-6 w-6 text-cyan" />}
              {coverBusy ? 'Uploading…' : cover ? 'Change the cover' : 'Drop a picture here, or click to choose one'}
            </span>
          </button>
          <input ref={input} type="file" accept="image/*" className="hidden" aria-label="Cover picture" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          {text('title', 'Title', { autoFocus: !manga, required: true })}
          {text('titleAr', 'Title in Arabic', { dir: 'rtl' })}
          {text('author', 'Author')}
          <Field label="Number of chapters" hint="All of them, uploaded or not.">
            <input className="input" type="number" min={0} max={5000} value={v.chapterCount || ''} placeholder="0" onChange={(e) => set('chapterCount', whole(e.target.value, 5000))} />
          </Field>
          <Field label="Status">
            <select className="input" value={v.status} onChange={(e) => set('status', e.target.value as MangaStatus)}>
              {Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <Field label="Year">
            <input className="input" type="number" min={1900} max={2200} value={v.year ?? ''} onChange={(e) => set('year', e.target.value ? whole(e.target.value, 9999) : null)} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Pages turn" hint="Japanese manga and Arabic translations of it read from right to left.">
              <select className="input" value={v.direction} onChange={(e) => set('direction', e.target.value as MangaInput['direction'])}>
                <option value="RTL">Right to left (like a Japanese or Arabic book)</option>
                <option value="LTR">Left to right (like an English book)</option>
              </select>
            </Field>
          </div>
        </div>
      </div>
      <p className="label mb-2 mt-5">Genres</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(GENRES).map(([k, l]) => {
          const on = v.genres.includes(k);
          return <button key={k} type="button" aria-pressed={on} onClick={() => setV((o) => ({ ...o, genres: o.genres.includes(k) ? o.genres.filter((x) => x !== k) : [...o.genres, k] }))} className={cn('chip', on && 'border-cyan/50 bg-cyan/10 text-cyan')}>{l}</button>;
        })}
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Story"><textarea className="input min-h-[110px]" maxLength={20000} value={v.synopsis ?? ''} onChange={(e) => set('synopsis', e.target.value)} /></Field>
        <Field label="Story in Arabic"><textarea className="input min-h-[110px]" dir="rtl" maxLength={20000} value={v.synopsisAr ?? ''} onChange={(e) => set('synopsisAr', e.target.value)} /></Field>
      </div>
      <div className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3 text-sm">
        <span>
          Show on the website and in the app
          <span className="block text-xs text-ink-dim">Turn this off to prepare it before anyone sees it.</span>
        </span>
        <Toggle checked={v.isPublished} onChange={(x) => set('isPublished', x)} label="Show on the website and in the app" />
      </div>
      {!manga && (
        <label className="mt-3 flex items-start gap-3 rounded-xl border border-line px-4 py-3 text-sm">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-cyan" checked={rights} onChange={(e) => setRights(e.target.checked)} />
          <span>
            I have the right to publish this manga on Mangawy.
            <span className="block text-xs text-ink-dim">It is yours, licensed to you, or free to share. Your name and the date are kept with it.</span>
          </span>
        </label>
      )}
      {error && <div className="mt-4"><ErrorBox message={error} /></div>}
    </Modal>
  );
}
