import { useState } from 'react';
import { Mic, Plus, Search, TrendingUp } from 'lucide-react';
import { SAMPLE } from '@/lib/sample';
import { useLocal } from '@/lib/hooks';
import { Avatar, Field, Modal, PageHeader, SampleNotice, Sparkline, fmt, useToast } from '@/components/ui';

type Char = (typeof SAMPLE.characters)[number];

export default function Characters() {
  const toast = useToast();
  const [items, setItems] = useLocal<Char[]>('characters', SAMPLE.characters);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: '', title: '', role: 'Protagonist', voiceActor: '' });
  const shown = items.filter((c) => `${c.name} ${c.title}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.popularity - a.popularity);
  return (
    <>
      <PageHeader kicker="Content" title="Characters" description="The cast across every title: roles, voice actors and popularity (used by rankings and Mawy AI)." actions={<button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add character</button>} />
      <SampleNotice module="Character management" />
      <div className="relative mb-5 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
        <input className="input pl-9" placeholder="Search characters or titles…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {shown.map((c, i) => (
          <article key={c.id} className="panel corner animate-rise p-4">
            <div className="flex items-start gap-3">
              <Avatar name={c.name} size={48} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-bold">{c.name}</p>
                <p className="truncate text-xs text-ink-muted">{c.title}</p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-dim"><Mic className="h-3 w-3" /> {c.voiceActor}</p>
              </div>
              <span className="font-display text-lg font-black text-ink-dim">#{i + 1}</span>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="chip">{c.role}</span>
              <span className="flex items-center gap-1 font-mono text-xs text-mint"><TrendingUp className="h-3 w-3" /> {fmt.compact(c.popularity)}</span>
            </div>
            <div className="mt-2"><Sparkline values={c.trend} accent={i % 2 ? 'violet' : 'cyan'} /></div>
          </article>
        ))}
      </div>
      <Modal open={adding} onClose={() => setAdding(false)} title="New character" footer={<><button className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button><button className="btn-primary" disabled={!draft.name} onClick={() => { setItems((l) => [{ id: `char-${Date.now()}`, ...draft, role: draft.role as Char['role'], popularity: 0, trend: [0, 0] }, ...l]); setAdding(false); toast('Character added.'); }}>Add</button></>}>
        <div className="space-y-4">
          <Field label="Name"><input className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
          <Field label="Title"><select className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })}><option value="">Choose…</option>{[...SAMPLE.anime, ...SAMPLE.manga].map((t) => <option key={t.id}>{t.title}</option>)}</select></Field>
          <Field label="Role"><select className="input" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>{['Protagonist', 'Rival', 'Mentor', 'Villain', 'Support'].map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Voice actor"><input className="input" value={draft.voiceActor} onChange={(e) => setDraft({ ...draft, voiceActor: e.target.value })} /></Field>
        </div>
      </Modal>
    </>
  );
}
