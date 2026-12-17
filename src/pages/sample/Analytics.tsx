import { Clock, Globe2, MonitorSmartphone, Repeat } from 'lucide-react';
import { SAMPLE } from '@/lib/sample';
import { BarsGlow, Donut } from '@/components/charts';
import { PageHeader, Panel, SampleNotice, StatCard, fmt } from '@/components/ui';

const A = SAMPLE.analytics;
const FUNNEL_COLORS = ['#22E4FF', '#8B5CFF', '#B49BFF', '#FF7A1A', '#2EF2A0'];

export default function Analytics() {
  const maxFunnel = A.funnel[0].value;
  const maxHeat = Math.max(...A.heatmap.flatMap((d) => d.hours));
  return (
    <>
      <PageHeader kicker="Command" title="Analytics & Intelligence" description="Retention, conversion, what people watch and when. Account numbers on Overview are live; these need the events pipeline." />
      <SampleNotice module="Analytics" />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard sample label="Avg watch time" value="47 min" icon={<Clock className="h-5 w-5" />} accent="cyan" hint="per active user / day" />
          <StatCard sample label="D7 retention" value="43%" icon={<Repeat className="h-5 w-5" />} accent="violet" delta={{ value: '2 pt', up: true }} />
          <StatCard sample label="Top country" value="Egypt" icon={<Globe2 className="h-5 w-5" />} accent="orange" hint="68% of users" />
          <StatCard sample label="Mobile share" value="83%" icon={<MonitorSmartphone className="h-5 w-5" />} accent="mint" />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title="Conversion funnel" sample>
            <ul className="space-y-3">
              {A.funnel.map((f, i) => (
                <li key={f.step}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{f.step}</span>
                    <span className="font-mono text-xs text-ink-muted">{fmt.num(f.value)} · {Math.round((f.value / maxFunnel) * 100)}%</span>
                  </div>
                  <div className="h-7 rounded-lg bg-white/[0.04]">
                    <div className="h-full rounded-lg" style={{ width: `${(f.value / maxFunnel) * 100}%`, background: `linear-gradient(90deg, #22E4FF, ${FUNNEL_COLORS[i]})`, boxShadow: '0 0 14px rgba(34,228,255,.35)' }} />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Weekly retention cohorts" sample>
            <div className="overflow-x-auto">
              <table className="w-full text-center font-mono text-xs">
                <thead>
                  <tr className="text-ink-dim"><th className="py-1 text-left">Cohort</th>{Array.from({ length: 6 }, (_, i) => <th key={i}>W{i}</th>)}</tr>
                </thead>
                <tbody>
                  {A.retention.map((c) => (
                    <tr key={c.cohort}>
                      <td className="py-1 text-left text-ink-muted">{c.cohort}</td>
                      {Array.from({ length: 6 }, (_, i) => (
                        <td key={i} className="p-0.5">
                          {c.values[i] !== undefined && (
                            <div className="rounded-md py-1.5" style={{ background: `rgba(34,228,255,${c.values[i] / 110})`, color: c.values[i] > 55 ? '#04050B' : '#E8ECFF' }}>{c.values[i]}%</div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        <Panel title="When people watch (Cairo time)" sample>
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              {A.heatmap.map((d) => (
                <div key={d.day} className="flex items-center gap-1 py-0.5">
                  <span className="w-10 font-mono text-[11px] text-ink-dim">{d.day}</span>
                  {d.hours.map((v, h) => (
                    <div key={h} title={`${d.day} ${h}:00 · ${v}`} className="h-6 flex-1 rounded-sm" style={{ background: `rgba(139,92,255,${0.08 + (v / maxHeat) * 0.92})` }} />
                  ))}
                </div>
              ))}
              <div className="flex gap-1 pl-11 font-mono text-[10px] text-ink-dim">
                {Array.from({ length: 24 }, (_, h) => <span key={h} className="flex-1 text-center">{h % 3 === 0 ? h : ''}</span>)}
              </div>
            </div>
          </div>
        </Panel>
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel title="Watch minutes by genre" sample className="xl:col-span-2">
            <BarsGlow data={A.genres} x="genre" y="minutes" name="Minutes" format={fmt.compact} colorful />
          </Panel>
          <Panel title="Devices (%)" sample>
            <Donut data={A.devices} center={{ value: '83%', label: 'mobile' }} />
          </Panel>
        </div>
        <Panel title="Top countries" sample>
          <BarsGlow data={A.countries} x="country" y="users" name="Users" horizontal format={fmt.compact} height={220} />
        </Panel>
      </div>
    </>
  );
}
