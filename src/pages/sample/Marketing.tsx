import { useState } from 'react';
import { Bell, Mail, Megaphone, Send, Smartphone } from 'lucide-react';
import { SAMPLE } from '@/lib/sample';
import { useLocal } from '@/lib/hooks';
import { Field, PageHeader, Panel, SampleNotice, StatCard, StatusBadge, cn, fmt, useToast } from '@/components/ui';

type Campaign = { id: string; name: string; channel: string; audience: string; reach: number; openRate: number; status: 'SENT' | 'SCHEDULED' | 'DRAFT'; at: string };
const AUDIENCES = ['All users', 'Free users', 'Subscribers', 'Inactive 14d', 'Watched S1', 'All readers', 'Shop owners'];
const CHANNELS = [
  { id: 'Push', icon: Smartphone },
  { id: 'Email', icon: Mail },
  { id: 'In-app', icon: Bell },
];
const EMPTY = { name: '', title: '', body: '', channel: 'Push', audience: 'All users', lang: 'ar', when: '' };

export default function Marketing() {
  const toast = useToast();
  const [campaigns, setCampaigns] = useLocal<Campaign[]>('campaigns', SAMPLE.campaigns);
  const [d, setD] = useState(EMPTY);
  const rtl = d.lang === 'ar';

  const save = (draft: boolean) => {
    const status: Campaign['status'] = draft ? 'DRAFT' : d.when ? 'SCHEDULED' : 'SENT';
    setCampaigns((l) => [
      { id: `c-${Date.now()}`, name: d.name || d.title, channel: d.channel, audience: d.audience, reach: status === 'SENT' ? 50000 : 0, openRate: 0, status, at: d.when ? new Date(d.when).toISOString() : new Date().toISOString() },
      ...l,
    ]);
    toast(draft ? 'Saved as draft.' : `Campaign ${status === 'SCHEDULED' ? 'scheduled' : 'marked as sent'} (sample: nothing is actually sent).`);
    setD({ ...EMPTY, channel: d.channel, lang: d.lang });
  };

  return (
    <>
      <PageHeader kicker="Growth" title="Notifications & Marketing" description="Push, email and in-app campaigns, targeted by audience and language." />
      <SampleNotice module="Notifications & marketing" />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard sample label="Sent" value={campaigns.filter((c) => c.status === 'SENT').length} icon={<Send className="h-5 w-5" />} accent="cyan" />
        <StatCard sample label="Scheduled" value={campaigns.filter((c) => c.status === 'SCHEDULED').length} icon={<Megaphone className="h-5 w-5" />} accent="violet" />
        <StatCard sample label="Avg open rate" value="26%" icon={<Mail className="h-5 w-5" />} accent="mint" delta={{ value: '3 pt', up: true }} />
        <StatCard sample label="Push opt-in" value="71%" icon={<Smartphone className="h-5 w-5" />} accent="orange" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
        <Panel title="Compose" sample>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {CHANNELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setD({ ...d, channel: c.id })}
                  className={cn('flex flex-col items-center gap-1 rounded-xl border py-3 text-xs', d.channel === c.id ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-line text-ink-muted')}
                >
                  <c.icon className="h-4 w-4" />
                  {c.id}
                </button>
              ))}
            </div>
            <Field label="Campaign name"><input className="input" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <Field label="Title">
              <input className="input" dir={rtl ? 'rtl' : 'ltr'} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder={rtl ? 'حلقة جديدة نزلت! 🔥' : 'New episode is out! 🔥'} />
            </Field>
            <Field label="Message"><textarea className="input min-h-[90px]" dir={rtl ? 'rtl' : 'ltr'} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Audience">
                <select className="input" value={d.audience} onChange={(e) => setD({ ...d, audience: e.target.value })}>{AUDIENCES.map((a) => <option key={a}>{a}</option>)}</select>
              </Field>
              <Field label="Language">
                <select className="input" value={d.lang} onChange={(e) => setD({ ...d, lang: e.target.value })}>
                  <option value="ar">العربية</option><option value="en">English</option><option value="fr">Français</option><option value="ja">日本語</option><option value="es">Español</option>
                </select>
              </Field>
            </div>
            <Field label="Schedule (empty = now)"><input className="input" type="datetime-local" value={d.when} onChange={(e) => setD({ ...d, when: e.target.value })} /></Field>
            <div className="rounded-2xl border border-line bg-surface p-3">
              <p className="label mb-2">Preview</p>
              <div className="flex gap-3 rounded-xl bg-white/[0.05] p-3" dir={rtl ? 'rtl' : 'ltr'}>
                <img src="/logo.png" alt="" className="h-9 w-9 rounded-lg" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{d.title || 'Title'}</p>
                  <p className="line-clamp-2 text-xs text-ink-muted">{d.body || 'Message text'}</p>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost flex-1" disabled={!d.title} onClick={() => save(true)}>Save draft</button>
              <button className="btn-primary flex-1" disabled={!d.title || !d.body} onClick={() => save(false)}><Send className="h-4 w-4" /> {d.when ? 'Schedule' : 'Send'}</button>
            </div>
          </div>
        </Panel>
        <Panel title="Campaigns" sample bodyClass="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-4 py-3">Campaign</th><th className="px-4 py-3">Channel</th><th className="px-4 py-3">Audience</th>
                  <th className="px-4 py-3">Reach</th><th className="px-4 py-3">Open</th><th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id} className="table-row">
                    <td className="px-4 py-3"><p className="font-medium">{c.name}</p><p className="text-[11px] text-ink-dim">{fmt.dateTime(c.at)}</p></td>
                    <td className="px-4 py-3 text-ink-muted">{c.channel}</td>
                    <td className="px-4 py-3 text-ink-muted">{c.audience}</td>
                    <td className="px-4 py-3 font-mono">{c.reach ? fmt.compact(c.reach) : '—'}</td>
                    <td className="px-4 py-3 font-mono">{c.openRate ? `${c.openRate}%` : '—'}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
