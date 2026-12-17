import { useState } from 'react';
import { Bot, Coins, Gauge, MessageCircle, Save, Smile } from 'lucide-react';
import { SAMPLE } from '@/lib/sample';
import { useLocal } from '@/lib/hooks';
import { AreaGlow, BarsGlow } from '@/components/charts';
import { Field, Modal, PageHeader, Panel, Progress, SampleNotice, StatCard, Toggle, cn, fmt, useToast } from '@/components/ui';

type Agent = (typeof SAMPLE.aiAgents)[number];
const DEFAULT_PROMPT = `You are Mawy (ماوي), the Mangawy companion: a cheerful, witty anime fan who speaks Egyptian Arabic by default and switches to the user's language.
- Never spoil anything past the user's watch/read progress.
- Recommend titles from the Mangawy catalog only.
- Keep answers short and playful; use at most one emoji.`;

export default function AI() {
  const toast = useToast();
  const [agents, setAgents] = useLocal<Agent[]>('ai-agents', SAMPLE.aiAgents);
  const [prompt, setPrompt] = useLocal('ai-prompt', DEFAULT_PROMPT);
  const [limits, setLimits] = useLocal('ai-limits', { freeDaily: 20, paidDaily: 500, maxTokens: 800, temperature: 0.7, budget: 6000 });
  const [editing, setEditing] = useState<Agent | null>(null);
  const totalCalls = agents.reduce((s, a) => s + a.calls, 0);
  const spend = SAMPLE.aiUsage.reduce((s, d) => s + d.cost, 0);

  return (
    <>
      <PageHeader kicker="Growth" title="Mangawy AI" description="Mawy and the 12 AI agents behind recommendations, search, translation, moderation and more." />
      <SampleNotice module="Mangawy AI management" />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard sample label="Requests (30d)" value={fmt.compact(totalCalls)} icon={<MessageCircle className="h-5 w-5" />} accent="cyan" trend={SAMPLE.aiUsage.map((d) => d.requests)} />
          <StatCard sample label="Spend (14d)" value={`$${fmt.num(spend)}`} icon={<Coins className="h-5 w-5" />} accent="orange" hint={`budget $${fmt.num(limits.budget)}/mo`} />
          <StatCard sample label="Avg latency" value={`${Math.round(agents.reduce((s, a) => s + a.latency, 0) / agents.length)} ms`} icon={<Gauge className="h-5 w-5" />} accent="violet" />
          <StatCard sample label="Satisfaction" value={`${Math.round(agents.reduce((s, a) => s + a.satisfaction, 0) / agents.length)}%`} icon={<Smile className="h-5 w-5" />} accent="mint" hint="thumbs up / all ratings" />
        </div>
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel title="Daily requests" sample className="xl:col-span-2">
            <AreaGlow data={SAMPLE.aiUsage} x="date" series={[{ key: 'requests', name: 'Requests' }]} format={fmt.compact} />
          </Panel>
          <Panel title="Cost per day (USD)" sample>
            <BarsGlow data={SAMPLE.aiUsage} x="date" y="cost" name="USD" height={260} />
          </Panel>
        </div>
        <Panel title="Agents" sample bodyClass="p-0">
          <ul className="grid md:grid-cols-2 xl:grid-cols-3">
            {agents.map((a) => (
              <li key={a.id} className={cn('border-b border-r border-line/60 p-4', !a.enabled && 'opacity-55')}>
                <div className="flex items-start gap-3">
                  <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', a.enabled ? 'bg-violet/15 text-violet-soft' : 'bg-white/5 text-ink-dim')}>
                    <Bot className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{a.name}</p>
                    <p className="text-xs text-ink-dim">{a.desc}</p>
                  </div>
                  <Toggle
                    checked={a.enabled}
                    onChange={(v) => {
                      setAgents((l) => l.map((x) => (x.id === a.id ? { ...x, enabled: v } : x)));
                      toast(`${a.name} ${v ? 'on' : 'off'}.`, 'info');
                    }}
                    label={a.name}
                  />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] text-ink-muted">
                  <span>{fmt.compact(a.calls)} calls</span>
                  <span>{a.latency} ms</span>
                  <span className="text-mint">{a.satisfaction}% 👍</span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] text-cyan">{a.model}</span>
                  <button className="text-xs text-cyan hover:underline" onClick={() => setEditing(a)}>Configure</button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <Panel
            title="Mawy personality (system prompt)"
            sample
            actions={<button className="btn-primary btn-sm" onClick={() => toast('Prompt saved as a new version (sample).')}><Save className="h-3.5 w-3.5" /> Save version</button>}
          >
            <textarea className="input min-h-[220px] font-mono text-xs leading-relaxed" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            <p className="mt-2 text-xs text-ink-dim">{prompt.length} characters · changes apply to new conversations.</p>
          </Panel>
          <Panel title="Limits & safety" sample>
            <div className="space-y-4">
              <Field label={`Free users: messages / day (${limits.freeDaily})`}>
                <input type="range" min={0} max={100} value={limits.freeDaily} onChange={(e) => setLimits({ ...limits, freeDaily: +e.target.value })} className="w-full accent-cyan" />
              </Field>
              <Field label={`Subscribers: messages / day (${limits.paidDaily})`}>
                <input type="range" min={50} max={2000} step={50} value={limits.paidDaily} onChange={(e) => setLimits({ ...limits, paidDaily: +e.target.value })} className="w-full accent-violet" />
              </Field>
              <Field label={`Max reply tokens (${limits.maxTokens})`}>
                <input type="range" min={100} max={4000} step={100} value={limits.maxTokens} onChange={(e) => setLimits({ ...limits, maxTokens: +e.target.value })} className="w-full accent-cyan" />
              </Field>
              <Field label={`Temperature (${limits.temperature})`}>
                <input type="range" min={0} max={1} step={0.1} value={limits.temperature} onChange={(e) => setLimits({ ...limits, temperature: +e.target.value })} className="w-full accent-orange" />
              </Field>
              <Field label="Monthly budget (USD)">
                <input className="input" type="number" value={limits.budget} onChange={(e) => setLimits({ ...limits, budget: +e.target.value })} />
              </Field>
              <div>
                <p className="label mb-1.5">Budget used</p>
                <Progress value={(spend / Math.max(1, limits.budget)) * 100} accent={spend / limits.budget > 0.8 ? 'rose' : 'mint'} />
              </div>
            </div>
          </Panel>
        </div>
      </div>
      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={editing.name}
          footer={
            <>
              <button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
              <button
                className="btn-primary"
                onClick={() => {
                  setAgents((l) => l.map((x) => (x.id === editing.id ? editing : x)));
                  setEditing(null);
                  toast('Agent saved.');
                }}
              >
                Save
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <Field label="Model">
              <select className="input" value={editing.model} onChange={(e) => setEditing({ ...editing, model: e.target.value })}>
                {['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'].map((m) => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Description">
              <input className="input" value={editing.desc} onChange={(e) => setEditing({ ...editing, desc: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}
