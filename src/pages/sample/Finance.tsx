import { useState } from 'react';
import { CreditCard, Crown, Percent, Plus, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { SAMPLE } from '@/lib/sample';
import { useLocal } from '@/lib/hooks';
import { AreaGlow, Donut } from '@/components/charts';
import { Field, Modal, PageHeader, Panel, Progress, SampleNotice, StatCard, StatusBadge, Tabs, Toggle, fmt, useToast } from '@/components/ui';

type Coupon = { code: string; discount: number; uses: number; limit: number; expires: string | null; active: boolean };

export default function Finance() {
  const toast = useToast();
  const [tab, setTab] = useState<'overview' | 'plans' | 'payments' | 'coupons'>('overview');
  const [plans, setPlans] = useLocal('plans', SAMPLE.plans);
  const [coupons, setCoupons] = useLocal<Coupon[]>('coupons', SAMPLE.coupons);
  const [newCoupon, setNewCoupon] = useState<{ code: string; discount: number; limit: number } | null>(null);
  const mrr = plans.reduce((s, p) => s + p.price * p.subscribers, 0);
  const paying = plans.filter((p) => p.price > 0).reduce((s, p) => s + p.subscribers, 0);
  const rev30 = SAMPLE.revenue.reduce((s, r) => s + r.revenue, 0);

  return (
    <>
      <PageHeader kicker="Growth" title="Subscriptions & Finance" description="Plans, revenue, payments (cards, Fawry, wallets) and coupons. Prices in EGP." />
      <SampleNotice module="Subscriptions & finance" />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'plans', label: 'Plans', count: plans.length },
          { id: 'payments', label: 'Payments' },
          { id: 'coupons', label: 'Coupons', count: coupons.length },
        ]}
      />
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard sample label="MRR" value={fmt.money(mrr)} icon={<Wallet className="h-5 w-5" />} accent="mint" delta={{ value: '8.2%', up: true }} />
            <StatCard sample label="Revenue (30d)" value={fmt.money(rev30)} icon={<TrendingUp className="h-5 w-5" />} accent="cyan" trend={SAMPLE.revenue.map((r) => r.revenue)} />
            <StatCard sample label="Paying subscribers" value={fmt.num(paying)} icon={<Crown className="h-5 w-5" />} accent="orange" hint={`ARPU ${fmt.money(mrr / Math.max(1, paying))}`} />
            <StatCard sample label="Churn (30d)" value="3.1%" icon={<TrendingDown className="h-5 w-5" />} accent="rose" delta={{ value: '0.4 pt', up: false }} />
          </div>
          <div className="grid gap-6 xl:grid-cols-3">
            <Panel title="Daily revenue (EGP)" sample className="xl:col-span-2">
              <AreaGlow data={SAMPLE.revenue} x="date" series={[{ key: 'revenue', name: 'EGP', color: '#2EF2A0' }]} format={fmt.compact} />
            </Panel>
            <Panel title="Subscribers by plan" sample>
              <Donut data={plans.filter((p) => p.price > 0).map((p) => ({ name: p.name, value: p.subscribers }))} center={{ value: fmt.compact(paying), label: 'paying' }} />
            </Panel>
          </div>
        </div>
      )}
      {tab === 'plans' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((p) => (
            <article key={p.id} className="panel corner animate-rise p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-display text-lg font-bold">{p.name}</p>
                  <p className="text-xs text-ink-dim" dir="rtl">{p.nameAr}</p>
                </div>
                <Toggle checked={p.active} onChange={(v) => setPlans((l) => l.map((x) => (x.id === p.id ? { ...x, active: v } : x)))} label="Active" />
              </div>
              <p className="mt-4 font-display text-3xl font-black text-cyan">
                {p.price}
                <span className="ml-1 text-sm font-normal text-ink-dim">EGP/mo</span>
              </p>
              <ul className="mt-4 space-y-1.5 text-sm text-ink-muted">
                {p.features.map((f) => <li key={f}>✦ {f}</li>)}
              </ul>
              <div className="mt-4 border-t border-line pt-3">
                <Field label="Price (EGP)">
                  <input className="input" type="number" value={p.price} onChange={(e) => setPlans((l) => l.map((x) => (x.id === p.id ? { ...x, price: +e.target.value } : x)))} />
                </Field>
                <p className="mt-2 font-mono text-xs text-ink-dim">{fmt.num(p.subscribers)} subscribers</p>
              </div>
            </article>
          ))}
        </div>
      )}
      {tab === 'payments' && (
        <Panel bodyClass="p-0" sample title="Recent payments">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-4 py-3">ID</th><th className="px-4 py-3">User</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Time</th><th />
                </tr>
              </thead>
              <tbody>
                {SAMPLE.transactions.map((t) => (
                  <tr key={t.id} className="table-row">
                    <td className="px-4 py-2.5 font-mono text-xs">{t.id}</td>
                    <td className="px-4 py-2.5">@{t.user}</td>
                    <td className="px-4 py-2.5">{t.plan}</td>
                    <td className="px-4 py-2.5 text-ink-muted"><CreditCard className="mr-1.5 inline h-3.5 w-3.5" />{t.method}</td>
                    <td className="px-4 py-2.5 font-mono">{fmt.money(t.amount)}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={t.status} /></td>
                    <td className="px-4 py-2.5 text-ink-muted">{fmt.ago(t.at)}</td>
                    <td className="px-4 py-2.5 text-right">
                      {t.status === 'PAID' && <button className="btn-ghost btn-sm" onClick={() => toast('Refunds need the payments API.', 'info')}>Refund</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {tab === 'coupons' && (
        <Panel title="Coupons" sample actions={<button className="btn-primary btn-sm" onClick={() => setNewCoupon({ code: '', discount: 20, limit: 1000 })}><Plus className="h-3.5 w-3.5" /> New coupon</button>}>
          <ul className="grid gap-3 md:grid-cols-2">
            {coupons.map((c) => (
              <li key={c.code} className="rounded-xl border border-line bg-surface/50 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-lg font-bold text-orange">{c.code}</span>
                  <Toggle checked={c.active} onChange={(v) => setCoupons((l) => l.map((x) => (x.code === c.code ? { ...x, active: v } : x)))} label="Active" />
                </div>
                <p className="mt-1 text-sm"><Percent className="mr-1 inline h-3.5 w-3.5 text-cyan" />{c.discount}% off · expires {c.expires ? fmt.date(c.expires) : 'never'}</p>
                <div className="mt-3"><Progress value={c.limit ? (c.uses / c.limit) * 100 : 30} accent="orange" /></div>
                <p className="mt-1 font-mono text-[11px] text-ink-dim">{fmt.num(c.uses)} / {c.limit ? fmt.num(c.limit) : '∞'} used</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {newCoupon && (
        <Modal
          open
          onClose={() => setNewCoupon(null)}
          title="New coupon"
          footer={
            <>
              <button className="btn-ghost" onClick={() => setNewCoupon(null)}>Cancel</button>
              <button
                className="btn-primary"
                disabled={!newCoupon.code || coupons.some((c) => c.code === newCoupon.code)}
                onClick={() => {
                  setCoupons((l) => [{ ...newCoupon, uses: 0, expires: null, active: true }, ...l]);
                  setNewCoupon(null);
                  toast('Coupon created.');
                }}
              >
                Create
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <Field label="Code"><input className="input font-mono uppercase" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} /></Field>
            <Field label="Discount %"><input className="input" type="number" min={1} max={100} value={newCoupon.discount} onChange={(e) => setNewCoupon({ ...newCoupon, discount: +e.target.value })} /></Field>
            <Field label="Usage limit (0 = unlimited)"><input className="input" type="number" value={newCoupon.limit} onChange={(e) => setNewCoupon({ ...newCoupon, limit: +e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
