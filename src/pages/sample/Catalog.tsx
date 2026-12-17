import { useMemo, useState } from 'react';
import { Eye, Heart, Pencil, Plus, Search, Star, Trash2, UploadCloud } from 'lucide-react';
import { useLocal } from '@/lib/hooks';
import { GENRES, SAMPLE, type Title } from '@/lib/sample';
import { BarsGlow } from '@/components/charts';
import { ConfirmButton, Field, Modal, PageHeader, Panel, SampleNotice, StatCard, StatusBadge, Toggle, cn, fmt, useToast } from '@/components/ui';

const STATUSES: Title['status'][] = ['ONGOING', 'COMPLETED', 'SCHEDULED', 'DRAFT'];

function Editor({ kind, value, onSave, onClose }: { kind: Title['kind']; value: Title | null; onSave: (t: Title) => void; onClose: () => void }) {
  const [t, setT] = useState<Title>(
    value ?? { id: `${kind}-${Date.now()}`, kind, title: '', titleAr: '', studio: '', genres: [], year: new Date().getFullYear(), episodes: 0, status: 'DRAFT', rating: 0, views: 0, favorites: 0, featured: false, ageRating: 'PG-13', updatedAt: new Date().toISOString() },
  );
  const unit = kind === 'anime' ? 'Episodes' : 'Chapters';
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={value ? `Edit ${value.title}` : `New ${kind}`}
      footer={<><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={!t.title} onClick={() => onSave({ ...t, updatedAt: new Date().toISOString() })}>Save</button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title (English)"><input className="input" value={t.title} onChange={(e) => setT({ ...t, title: e.target.value })} /></Field>
        <Field label="Title (Arabic)"><input className="input" dir="rtl" value={t.titleAr} onChange={(e) => setT({ ...t, titleAr: e.target.value })} /></Field>
        <Field label={kind === 'anime' ? 'Studio' : 'Publisher'}><input className="input" value={t.studio} onChange={(e) => setT({ ...t, studio: e.target.value })} /></Field>
        <Field label="Year"><input className="input" type="number" value={t.year} onChange={(e) => setT({ ...t, year: Number(e.target.value) })} /></Field>
        <Field label={unit}><input className="input" type="number" value={t.episodes} onChange={(e) => setT({ ...t, episodes: Number(e.target.value) })} /></Field>
        <Field label="Status">
          <select className="input" value={t.status} onChange={(e) => setT({ ...t, status: e.target.value as Title['status'] })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Age rating">
          <select className="input" value={t.ageRating} onChange={(e) => setT({ ...t, ageRating: e.target.value as Title['ageRating'] })}>{['G', 'PG-13', 'R-17'].map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <label className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5 text-sm">Featured on the homepage <Toggle checked={t.featured} onChange={(v) => setT({ ...t, featured: v })} label="Featured" /></label>
      </div>
      <p className="label mb-2 mt-5">Genres</p>
      <div className="flex flex-wrap gap-2">
        {GENRES.map((g) => {
          const on = t.genres.includes(g);
          return <button key={g} type="button" onClick={() => setT({ ...t, genres: on ? t.genres.filter((x) => x !== g) : [...t.genres, g] })} className={cn('chip', on && 'border-cyan/50 bg-cyan/10 text-cyan')}>{g}</button>;
        })}
      </div>
    </Modal>
  );
}

export default function Catalog({ kind }: { kind: Title['kind'] }) {
  const toast = useToast();
  const [items, setItems] = useLocal<Title[]>(`catalog:${kind}`, () => (kind === 'anime' ? SAMPLE.anime : SAMPLE.manga));
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [genre, setGenre] = useState('');
  const [editing, setEditing] = useState<Title | null | 'new'>(null);
  const label = kind === 'anime' ? 'Anime' : 'Manga';
  const unit = kind === 'anime' ? 'episodes' : 'chapters';

  const shown = useMemo(() => items.filter((t) =>
    (!q || `${t.title} ${t.titleAr} ${t.studio}`.toLowerCase().includes(q.toLowerCase())) && (!status || t.status === status) && (!genre || t.genres.includes(genre)),
  ), [items, q, status, genre]);
  const top = [...items].sort((a, b) => b.views - a.views).slice(0, 6).map((t) => ({ title: t.title.length > 16 ? `${t.title.slice(0, 15)}…` : t.title, views: t.views }));
  const save = (t: Title) => {
    setItems((l) => (l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? t : x)) : [t, ...l]));
    setEditing(null);
    toast(`${t.title} saved.`);
  };

  return (
    <>
      <PageHeader kicker="Content" title={`${label} Management`} description={`Titles, ${unit}, genres, age ratings and what gets featured.`} actions={<button className="btn-primary" onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add {kind}</button>} />
      <SampleNotice module={`${label} management`} />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard sample label="Titles" value={items.length} icon={<Star className="h-5 w-5" />} accent="cyan" hint={`${items.filter((t) => t.status === 'ONGOING').length} ongoing`} />
          <StatCard sample label={unit} value={fmt.num(items.reduce((s, t) => s + t.episodes, 0))} icon={<UploadCloud className="h-5 w-5" />} accent="violet" />
          <StatCard sample label="Total views" value={fmt.compact(items.reduce((s, t) => s + t.views, 0))} icon={<Eye className="h-5 w-5" />} accent="orange" />
          <StatCard sample label="Favorites" value={fmt.compact(items.reduce((s, t) => s + t.favorites, 0))} icon={<Heart className="h-5 w-5" />} accent="rose" />
        </div>
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel title="Most viewed" sample><BarsGlow data={top} x="title" y="views" name="Views" horizontal colorful format={fmt.compact} /></Panel>
          <Panel title={`Upload ${unit}`} sample className="xl:col-span-2">
            <label className="flex h-full min-h-[200px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line bg-surface/40 text-center transition hover:border-cyan/50 hover:bg-cyan/[0.03]">
              <UploadCloud className="h-10 w-10 text-cyan" />
              <span className="text-sm">Drop {kind === 'anime' ? 'video files (MP4/MKV) and subtitles' : 'page images (JPG/PNG/WEBP) or a ZIP'} here</span>
              <span className="text-xs text-ink-dim">Uploading needs the media service; files are not sent anywhere yet.</span>
              <input type="file" multiple className="hidden" onChange={(e) => e.target.files?.length && toast(`${e.target.files.length} file(s) selected. Uploads need the media API.`, 'info')} />
            </label>
          </Panel>
        </div>
        <Panel bodyClass="p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
              <input className="input pl-9" placeholder="Search titles…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            <select className="input w-auto" value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Genre"><option value="">All genres</option>{GENRES.map((g) => <option key={g}>{g}</option>)}</select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="table-head"><th className="px-4 py-3">Title</th><th className="px-4 py-3">Genres</th><th className="px-4 py-3">{unit}</th><th className="px-4 py-3">Rating</th><th className="px-4 py-3">Views</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Featured</th><th /></tr></thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={t.id} className="table-row">
                    <td className="px-4 py-3"><p className="font-medium">{t.title}</p><p className="text-xs text-ink-dim" dir="rtl">{t.titleAr}</p><p className="font-mono text-[11px] text-ink-dim">{t.studio} · {t.year} · {t.ageRating}</p></td>
                    <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{t.genres.map((g) => <span key={g} className="chip py-0.5 text-[11px]">{g}</span>)}</div></td>
                    <td className="px-4 py-3 font-mono">{t.episodes}</td>
                    <td className="px-4 py-3 font-mono text-amber">★ {t.rating}</td>
                    <td className="px-4 py-3 font-mono text-ink-muted">{fmt.compact(t.views)}</td>
                    <td className="px-4 py-3"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-3"><Toggle checked={t.featured} onChange={(v) => setItems((l) => l.map((x) => (x.id === t.id ? { ...x, featured: v } : x)))} label="Featured" /></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button className="btn-ghost btn-sm" onClick={() => setEditing(t)} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                        <ConfirmButton danger label={<Trash2 className="h-3.5 w-3.5" />} confirm={`Delete ${t.title}?`} onConfirm={() => { setItems((l) => l.filter((x) => x.id !== t.id)); toast('Deleted.', 'info'); }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
      {editing && <Editor kind={kind} value={editing === 'new' ? null : editing} onSave={save} onClose={() => setEditing(null)} />}
    </>
  );
}
