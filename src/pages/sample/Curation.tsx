import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { SAMPLE } from '@/lib/sample';
import { useLocal } from '@/lib/hooks';
import { PageHeader, Panel, SampleNotice, Toggle, cn, useToast } from '@/components/ui';

type Section = (typeof SAMPLE.curation)[number];

export default function Curation() {
  const toast = useToast();
  const [sections, setSections] = useLocal<Section[]>('curation', SAMPLE.curation);
  const [adding, setAdding] = useState<Record<string, string>>({});
  const move = (i: number, d: -1 | 1) => setSections((l) => { const c = [...l]; [c[i], c[i + d]] = [c[i + d], c[i]]; return c; });
  const all = [...SAMPLE.anime, ...SAMPLE.manga].map((t) => t.title);
  return (
    <>
      <PageHeader kicker="Content" title="Homepage & Curation" description="What the app and website home screens show, in this order." actions={<button className="btn-primary" onClick={() => toast('Homepage published (sample).')}>Publish</button>} />
      <SampleNotice module="Homepage curation" />
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-3">
          {sections.map((s, i) => (
            <Panel key={s.id} title={<span className="flex items-center gap-2"><GripVertical className="h-4 w-4 text-ink-dim" />{s.name}</span>} actions={<>
              <button className="btn-ghost btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></button>
              <button className="btn-ghost btn-sm" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></button>
              <Toggle checked={s.visible} onChange={(v) => setSections((l) => l.map((x) => (x.id === s.id ? { ...x, visible: v } : x)))} label="Visible" />
            </>} className={cn(!s.visible && 'opacity-50')}>
              <div className="flex flex-wrap gap-2">
                {s.items.map((it) => (
                  <span key={it} className="chip">{it}<button aria-label={`Remove ${it}`} className="hover:text-rose" onClick={() => setSections((l) => l.map((x) => (x.id === s.id ? { ...x, items: x.items.filter((y) => y !== it) } : x)))}><X className="h-3 w-3" /></button></span>
                ))}
                <select className="input h-8 w-auto py-0 text-xs" value={adding[s.id] ?? ''} onChange={(e) => { const v = e.target.value; if (v) setSections((l) => l.map((x) => (x.id === s.id && !x.items.includes(v) ? { ...x, items: [...x.items, v] } : x))); setAdding({ ...adding, [s.id]: '' }); }}>
                  <option value="">+ Add title</option>{all.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
            </Panel>
          ))}
          <button className="btn-ghost w-full" onClick={() => setSections((l) => [...l, { id: `s-${Date.now()}`, name: 'New collection', items: [], visible: false }])}><Plus className="h-4 w-4" /> Add section</button>
        </div>
        <Panel title="Phone preview" className="h-fit xl:sticky xl:top-24">
          <div className="mx-auto w-[260px] rounded-[2rem] border-4 border-raised bg-void p-3">
            <div className="mb-3 h-28 rounded-2xl bg-gradient-to-br from-orange/60 via-violet/50 to-cyan/40 p-3"><p className="font-display text-sm font-bold">{sections.find((s) => s.id === 'hero')?.items[0] ?? 'Hero'}</p></div>
            {sections.filter((s) => s.visible && s.id !== 'hero').map((s) => (
              <div key={s.id} className="mb-3">
                <p className="mb-1.5 text-[11px] font-semibold">{s.name}</p>
                <div className="flex gap-1.5 overflow-hidden">{s.items.slice(0, 4).map((it, j) => <div key={it} className="h-14 w-11 shrink-0 rounded-md" style={{ background: `hsl(${(j * 70 + s.name.length * 20) % 360} 70% 45%)` }} title={it} />)}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-ink-dim">{sections.filter((s) => s.visible).length} visible <Eye className="h-3 w-3" /> · {sections.filter((s) => !s.visible).length} hidden <EyeOff className="h-3 w-3" /></p>
        </Panel>
      </div>
    </>
  );
}
