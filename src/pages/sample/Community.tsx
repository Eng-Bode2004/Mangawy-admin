import { useState } from 'react';
import { Bot, Check, EyeOff, Flag, MessageSquareWarning, Trash2, UserX } from 'lucide-react';
import { SAMPLE } from '@/lib/sample';
import { useLocal } from '@/lib/hooks';
import { PageHeader, Panel, Progress, SampleNotice, StatCard, StatusBadge, Tabs, Toggle, cn, fmt, useToast } from '@/components/ui';

type Report = (typeof SAMPLE.reports)[number];
type Rules = { autoHide: boolean; spoilerGuard: boolean; linkFilter: boolean; slowMode: boolean; newAccountLimit: boolean };

const RULES: [keyof Rules, string, string][] = [
  ['autoHide', 'Auto-hide when AI score ≥ 0.85', 'The moderation agent hides likely-toxic content until reviewed.'],
  ['spoilerGuard', 'Spoiler guard', 'Blur comments that mention events past the reader’s progress.'],
  ['linkFilter', 'Block piracy and spam links', 'Comments with blocked domains are rejected.'],
  ['newAccountLimit', 'Limit new accounts', 'Accounts younger than 24 h can post 5 comments an hour.'],
  ['slowMode', 'Slow mode everywhere', 'One comment per minute per user (use during big premieres).'],
];

export default function Community() {
  const toast = useToast();
  const [reports, setReports] = useLocal<Report[]>('reports', SAMPLE.reports);
  const [tab, setTab] = useState<'OPEN' | 'REVIEW' | 'RESOLVED'>('OPEN');
  const [rules, setRules] = useLocal<Rules>('community-rules', { autoHide: true, spoilerGuard: true, linkFilter: true, slowMode: false, newAccountLimit: true });
  const resolve = (id: string, text: string) => {
    setReports((l) => l.map((r) => (r.id === id ? { ...r, status: 'RESOLVED' as const } : r)));
    toast(text);
  };
  const shown = reports.filter((r) => r.status === tab);
  return (
    <>
      <PageHeader kicker="People" title="Community Moderation" description="Reports from users and the AI moderation agent: comments, reviews, posts, profiles and clubs." />
      <SampleNotice module="Community management" />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard sample label="Open reports" value={reports.filter((r) => r.status === 'OPEN').length} icon={<Flag className="h-5 w-5" />} accent="rose" />
        <StatCard sample label="In review" value={reports.filter((r) => r.status === 'REVIEW').length} icon={<MessageSquareWarning className="h-5 w-5" />} accent="amber" />
        <StatCard sample label="Resolved" value={reports.filter((r) => r.status === 'RESOLVED').length} icon={<Check className="h-5 w-5" />} accent="mint" />
        <StatCard sample label="AI auto-hidden (24h)" value={37} icon={<Bot className="h-5 w-5" />} accent="violet" hint="2 restored by moderators" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div>
          <Tabs value={tab} onChange={setTab} tabs={(['OPEN', 'REVIEW', 'RESOLVED'] as const).map((s) => ({ id: s, label: s[0] + s.slice(1).toLowerCase(), count: reports.filter((r) => r.status === s).length }))} />
          <div className="space-y-3">
            {shown.map((r) => (
              <article key={r.id} className="panel animate-rise p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-ink-dim">{r.id}</span>
                  <span className="chip">{r.kind}</span>
                  <span className="text-rose">{r.reason}</span>
                  <span className="ml-auto text-ink-dim">{r.reports} reports · {fmt.ago(r.at)}</span>
                </div>
                <blockquote className="my-3 rounded-xl border-l-2 border-rose/60 bg-white/[0.03] px-3 py-2 text-sm">“{r.excerpt}”</blockquote>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-ink-muted">by <b>@{r.author}</b> · reported by @{r.reporter}</span>
                  <div className="flex w-40 items-center gap-2">
                    <span className="label">AI</span>
                    <div className="flex-1"><Progress value={r.aiScore * 100} accent={r.aiScore > 0.7 ? 'rose' : r.aiScore > 0.4 ? 'amber' : 'mint'} /></div>
                    <span className="font-mono text-xs">{r.aiScore.toFixed(2)}</span>
                  </div>
                  {r.status !== 'RESOLVED' ? (
                    <div className="ml-auto flex flex-wrap gap-1.5">
                      <button className="btn-ghost btn-sm" onClick={() => resolve(r.id, 'Report dismissed.')}><Check className="h-3.5 w-3.5" /> Keep</button>
                      <button className="btn-ghost btn-sm" onClick={() => resolve(r.id, 'Content hidden.')}><EyeOff className="h-3.5 w-3.5" /> Hide</button>
                      <button className="btn-danger btn-sm" onClick={() => resolve(r.id, 'Content removed.')}><Trash2 className="h-3.5 w-3.5" /> Remove</button>
                      <button className="btn-danger btn-sm" onClick={() => resolve(r.id, `@${r.author} muted for 7 days.`)}><UserX className="h-3.5 w-3.5" /> Mute 7d</button>
                    </div>
                  ) : (
                    <span className="ml-auto"><StatusBadge status="RESOLVED" /></span>
                  )}
                </div>
              </article>
            ))}
            {!shown.length && <p className="panel py-10 text-center text-sm text-ink-dim">Queue is clear.</p>}
          </div>
        </div>
        <Panel title="Automatic rules" sample className="h-fit">
          <ul className="space-y-4">
            {RULES.map(([k, title, desc]) => (
              <li key={k} className="flex items-start justify-between gap-3">
                <div>
                  <p className={cn('text-sm', rules[k] ? 'text-ink' : 'text-ink-muted')}>{title}</p>
                  <p className="text-xs text-ink-dim">{desc}</p>
                </div>
                <Toggle checked={rules[k]} onChange={(v) => setRules({ ...rules, [k]: v })} label={title} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
