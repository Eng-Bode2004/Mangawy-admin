// Anime shops: approve the ones that sign up, see what they sell and how much.
import { useState, type ReactNode } from 'react';
import { BadgeCheck, Ban, Banknote, ChevronLeft, ChevronRight, Clock, Package, PackageCheck, Search, ShoppingCart, Store } from 'lucide-react';
import { ORDER_STATUSES, SHOP_STATUSES, errorText, shopsApi, type OrderDto, type OrderStatus, type SalesStats, type ShopRow, type ShopStatus } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { AreaGlow, BarsGlow } from '@/components/charts';
import { Drawer, Empty, ErrorBox, Field, KeyValue, Loading, Modal, PageHeader, Panel, Progress, Spinner, StatCard, StatusBadge, Tabs, fmt, useToast } from '@/components/ui';

const PERIODS = [7, 30, 90, 365];
const iso = (ms: number | undefined) => (ms ? new Date(ms).toISOString() : null);
const dayLabel = (d: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

function PeriodSelect({ days, onChange }: { days: number; onChange: (d: number) => void }) {
  return (
    <select className="input w-auto" value={days} onChange={(e) => onChange(Number(e.target.value))} aria-label="Period">
      {PERIODS.map((d) => (
        <option key={d} value={d}>
          {d === 365 ? 'Last year' : `Last ${d} days`}
        </option>
      ))}
    </select>
  );
}

export function Pager({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-dim">
      <span>
        Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        <button className="btn-ghost btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button className="btn-ghost btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative min-w-[220px] flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-dim" />
      <input className="input pl-9" placeholder={placeholder} aria-label={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Logo({ url, size = 40 }: { url?: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white/[0.03] text-ink-dim" style={{ width: size, height: size }}>
      {url ? <img src={url} alt="" className="h-full w-full object-contain" loading="lazy" /> : <Store className="h-4 w-4" />}
    </span>
  );
}

// ── Sales ───────────────────────────────────────────────────────────────

function SalesCards({ stats }: { stats: SalesStats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Sales" value={fmt.money(stats.period.revenue)} icon={<Banknote className="h-5 w-5" />} accent="mint" hint={`${fmt.money(stats.allTime.revenue)} all time`} />
      <StatCard label="Delivered orders" value={fmt.num(stats.period.delivered)} icon={<PackageCheck className="h-5 w-5" />} accent="cyan" hint={`${fmt.num(stats.allTime.delivered)} all time`} />
      <StatCard label="Average order" value={fmt.money(stats.period.averageOrder)} icon={<ShoppingCart className="h-5 w-5" />} accent="violet" hint={`${fmt.num(stats.period.orders)} orders placed`} />
      <StatCard label="Open orders" value={fmt.num(stats.open.orders)} icon={<Clock className="h-5 w-5" />} accent="amber" hint={`worth ${fmt.money(stats.open.value)}${stats.cancelRate === null ? '' : ` · ${stats.cancelRate}% cancelled`}`} />
    </div>
  );
}

function SalesCharts({ stats }: { stats: SalesStats }) {
  const data = stats.series.map((d) => ({ ...d, day: dayLabel(d.date) }));
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Sales per day" subtitle="Delivered orders, in EGP">
        {stats.period.revenue ? <AreaGlow data={data} x="day" series={[{ key: 'revenue', name: 'Sales', color: '#2EF2A0' }]} height={220} format={fmt.money} tickFormat={fmt.compact} /> : <Empty title="No sales in this period" hint="An order counts as a sale when the shop marks it as delivered." />}
      </Panel>
      <Panel title="Orders per day" subtitle="Every order placed, cancelled ones too">
        {stats.period.orders ? <BarsGlow data={data} x="day" y="orders" name="Orders" height={220} /> : <Empty title="No orders in this period" />}
      </Panel>
    </div>
  );
}

function TopProducts({ stats, onShop }: { stats: SalesStats; onShop?: (id: string) => void }) {
  return (
    <Panel title="Best-selling products" bodyClass="p-0">
      {stats.topProducts.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-4 py-3">Product</th>
                {onShop && <th className="px-4 py-3">Shop</th>}
                <th className="px-4 py-3 text-right">Sold</th>
                <th className="px-4 py-3 text-right">Sales</th>
              </tr>
            </thead>
            <tbody>
              {stats.topProducts.map((p) => (
                <tr key={p.itemId} className="table-row">
                  <td className="px-4 py-3 font-medium">{p.name}</td>
                  {onShop && (
                    <td className="px-4 py-3">
                      <button type="button" className="text-cyan hover:underline" onClick={() => onShop(p.shopId)}>
                        {p.shopName}
                      </button>
                    </td>
                  )}
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.num(p.quantity)}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.money(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Nothing sold in this period" />
      )}
    </Panel>
  );
}

function Categories({ stats }: { stats: SalesStats }) {
  const max = Math.max(1, ...stats.categories.map((c) => c.revenue));
  return (
    <Panel title="Sales by category">
      {stats.categories.length ? (
        <ul className="space-y-3">
          {stats.categories.map((c) => (
            <li key={c.category}>
              <p className="mb-1.5 flex justify-between gap-3 text-sm">
                <span className="capitalize text-ink">{c.category}</span>
                <span className="font-mono text-xs text-ink-muted">
                  {fmt.num(c.quantity)} sold · {fmt.money(c.revenue)}
                </span>
              </p>
              <Progress value={(c.revenue / max) * 100} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="Nothing sold in this period" />
      )}
    </Panel>
  );
}

function OverviewTab({ onShop, onPending }: { onShop: (id: string) => void; onPending: () => void }) {
  const [days, setDays] = useState(30);
  const { data: s, error, reload } = useApi(() => shopsApi.stats(days), [days]);
  if (error && !s) return <ErrorBox message={error} onRetry={reload} />;
  if (!s) return <Loading />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <PeriodSelect days={days} onChange={setDays} />
        {s.shops.pending > 0 && (
          <button type="button" className="btn-primary btn-sm" onClick={onPending}>
            <Clock className="h-3.5 w-3.5" /> {s.shops.pending} {s.shops.pending === 1 ? 'shop is' : 'shops are'} waiting for approval
          </button>
        )}
      </div>
      <SalesCards stats={s} />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Open shops" value={fmt.num(s.shops.verified)} icon={<BadgeCheck className="h-5 w-5" />} accent="mint" hint={`${fmt.num(s.shops.pending)} waiting · ${fmt.num(s.shops.rejected)} rejected · ${fmt.num(s.shops.suspended)} suspended`} />
        <StatCard label="Products" value={fmt.num(s.products.total)} icon={<Package className="h-5 w-5" />} accent="violet" hint={`${fmt.num(s.products.active)} shown to customers`} />
        <StatCard label="Sold out" value={fmt.num(s.products.soldOut)} icon={<Ban className="h-5 w-5" />} accent="rose" hint="products with no stock" />
      </div>
      <SalesCharts stats={s} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Top shops" bodyClass="p-0">
          {s.topShops.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head">
                  <th className="px-4 py-3">Shop</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Sales</th>
                </tr>
              </thead>
              <tbody>
                {s.topShops.map((t) => (
                  <tr key={t.shopId} className="table-row">
                    <td className="px-4 py-3">
                      <button type="button" className="font-medium text-cyan hover:underline" onClick={() => onShop(t.shopId)}>
                        {t.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.num(t.orders)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.money(t.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="Nothing sold in this period" />
          )}
        </Panel>
        <Categories stats={s} />
      </div>
      <TopProducts stats={s} onShop={onShop} />
    </div>
  );
}

// ── One shop ────────────────────────────────────────────────────────────

/** Rejecting or suspending needs a reason: the owner reads it. */
export function ReasonButton({ label, title, copy, presets, onSend }: { label: ReactNode; title: string; copy: string; presets: string[]; onSend: (reason: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    if (await onSend(reason.trim())) setOpen(false);
    setBusy(false);
  };
  return (
    <>
      <button type="button" className="btn-danger btn-sm" onClick={() => setOpen(true)}>
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn-danger" disabled={busy || reason.trim().length < 5} onClick={() => void send()}>
              {busy && <Spinner />} {title}
            </button>
          </>
        }
      >
        <p className="mb-4 text-sm text-ink-muted">{copy}</p>
        <Field label="Reason (the owner sees it and gets it by email)">
          <textarea className="input min-h-[90px]" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((p) => (
            <button key={p} type="button" className="chip" onClick={() => setReason(p)}>
              {p}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}

function ShopDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<'details' | 'products' | 'sales' | 'orders'>('details');
  const [busy, setBusy] = useState(false);
  const { data, error, reload } = useApi(() => shopsApi.shop(id, days), [id, days]);

  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await run();
      toast(done);
      await reload();
      onChanged();
      return true;
    } catch (e) {
      toast(errorText(e), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const s = data?.shop;
  return (
    <Drawer
      open
      wide
      onClose={onClose}
      title={
        s ? (
          <span className="flex items-center gap-3">
            <Logo url={s.logo} />
            <span className="min-w-0">
              <span className="block truncate">{s.name}</span>
              <span className="block truncate text-xs font-normal text-ink-dim">{s.tagline || s.city}</span>
            </span>
          </span>
        ) : (
          'Shop'
        )
      }
    >
      {error && !data ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : !data || !s ? (
        <Loading />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={s.status.toUpperCase()} />
            <span className="ml-auto flex flex-wrap gap-2">
              {s.status !== 'verified' && (
                <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => void act(() => shopsApi.approve(id), `${s.name} is open. The owner gets an email.`)}>
                  {busy ? <Spinner /> : <BadgeCheck className="h-3.5 w-3.5" />} {s.status === 'suspended' ? 'Reopen shop' : 'Approve shop'}
                </button>
              )}
              {s.status === 'pending' && (
                <ReasonButton
                  label="Reject"
                  title="Reject shop"
                  copy="The owner can fix the details and send the shop for review again."
                  presets={['The registration number could not be confirmed', 'The phone number does not work', 'The description is unclear', 'Please add a clear logo']}
                  onSend={(r) => act(() => shopsApi.reject(id, r), 'Rejected. The owner gets your reason by email.')}
                />
              )}
              {s.status === 'verified' && (
                <ReasonButton
                  label={<><Ban className="h-3.5 w-3.5" /> Suspend</>}
                  title="Suspend shop"
                  copy="Its products disappear and it can’t receive new orders. The owner can still finish the orders already placed. You can reopen it later."
                  presets={['Customer complaints', 'Selling counterfeit products', 'Orders are not being delivered']}
                  onSend={(r) => act(() => shopsApi.suspend(id, r), 'Suspended. The owner gets your reason by email.')}
                />
              )}
            </span>
          </div>
          {s.rejectionReason && <p className="rounded-xl border border-rose/30 bg-rose/10 px-4 py-3 text-sm text-rose">Reason given to the owner: {s.rejectionReason}</p>}

          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'details', label: 'Details' },
              { id: 'products', label: 'Products', count: s.totals.products },
              { id: 'sales', label: 'Sales' },
              { id: 'orders', label: 'Orders', count: s.totals.orders },
            ]}
          />

          {tab === 'details' && (
            <>
              {s.banner && <img src={s.banner} alt="" className="h-36 w-full rounded-xl object-cover" />}
              <Panel title="Shop">
                <KeyValue
                  items={[
                    ['Registration number', s.registration],
                    ['Phone', s.phone],
                    ['City', s.city],
                    ['Address', s.address || '—'],
                    ['Sells', s.categories.join(', ')],
                    ['Instagram', s.instagram ? `@${s.instagram}` : '—'],
                    ['Sent for review', fmt.dateTime(iso(s.submittedAt))],
                    ['Last reviewed', fmt.dateTime(iso(s.reviewedAt))],
                  ]}
                />
                <p className="mt-4 whitespace-pre-line text-sm text-ink-muted">{s.description}</p>
              </Panel>
              <Panel title="Owner">
                {s.owner ? (
                  <KeyValue
                    items={[
                      ['Name', s.owner.name],
                      ['Username', `@${s.owner.username}`],
                      ['Email', s.owner.email ?? '—'],
                      ['Account', s.owner.accountStatus],
                    ]}
                  />
                ) : (
                  <p className="text-sm text-ink-dim">The owner’s account no longer exists.</p>
                )}
              </Panel>
            </>
          )}

          {tab === 'products' && (
            <Panel bodyClass="p-0">
              {data.items.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="table-head">
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3 text-right">Price</th>
                        <th className="px-4 py-3 text-right">Stock</th>
                        <th className="px-4 py-3 text-right">Sold</th>
                        <th className="px-4 py-3 text-right">Sales</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((i) => (
                        <tr key={i.id} className="table-row">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <Logo url={i.images[0]} />
                              <div className="min-w-0">
                                <p className="font-medium">{i.name}</p>
                                <p className="text-[11px] capitalize text-ink-dim">
                                  {i.category}
                                  {!i.active && ' · hidden by the owner'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.money(i.price)}</td>
                          <td className={`px-4 py-3 whitespace-nowrap text-right font-mono ${i.stock ? '' : 'text-rose'}`}>{i.stock ? fmt.num(i.stock) : 'Sold out'}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.num(i.sold)}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.money(i.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty icon={<Package className="h-5 w-5" />} title="No products yet" hint={s.status === 'pending' ? 'The owner can add products once you approve the shop.' : undefined} />
              )}
            </Panel>
          )}

          {tab === 'sales' && (
            <div className="space-y-4">
              <PeriodSelect days={days} onChange={setDays} />
              <SalesCards stats={data.stats} />
              <SalesCharts stats={data.stats} />
              <TopProducts stats={data.stats} />
              <Categories stats={data.stats} />
            </div>
          )}

          {tab === 'orders' && <OrdersTable shopId={id} />}
        </div>
      )}
    </Drawer>
  );
}

// ── Lists ───────────────────────────────────────────────────────────────

function ShopsTab({ status, setStatus, onShop, version }: { status: ShopStatus | ''; setStatus: (s: ShopStatus | '') => void; onShop: (id: string) => void; version: number }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search, 300);
  const list = useApi(() => shopsApi.list({ page, limit: 20, search: q || undefined, status: status || undefined }), [page, q, status, version]);
  return (
    <Panel bodyClass="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search shop, city, phone or registration…" />
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value as ShopStatus | ''); setPage(1); }} aria-label="Status">
          <option value="">All shops</option>
          {SHOP_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s === 'pending' ? 'Waiting for approval' : s[0]!.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {list.error ? (
        <div className="p-4">
          <ErrorBox message={list.error} onRetry={list.reload} />
        </div>
      ) : !list.data ? (
        <Loading />
      ) : !list.data.items.length ? (
        <Empty icon={<Store className="h-5 w-5" />} title={q || status ? 'No shops match' : 'No shops yet'} hint={q || status ? 'Try another search or filter.' : 'When a shop owner signs up on the website and sends their shop, it shows here for you to approve.'} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-4 py-3">Shop</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Products</th>
                <th className="px-4 py-3 text-right">Orders</th>
                <th className="px-4 py-3 text-right">Sales</th>
                <th className="px-4 py-3">Sent</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((s: ShopRow) => (
                <tr key={s.id} className="table-row cursor-pointer" onClick={() => onShop(s.id)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Logo url={s.logo} />
                      <div className="min-w-0">
                        <button type="button" className="block truncate text-left font-medium hover:text-cyan">{s.name}</button>
                        <p className="truncate text-[11px] text-ink-dim">{s.city}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">
                    <p className="truncate">{s.owner?.name ?? '—'}</p>
                    <p className="truncate text-[11px] text-ink-dim">{s.owner?.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.status.toUpperCase()} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.num(s.totals.products)}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.num(s.totals.orders)}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.money(s.totals.revenue)}</td>
                  <td className="px-4 py-3 text-ink-muted">{fmt.ago(iso(s.submittedAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pager page={page} total={list.data.total} limit={list.data.limit} onPage={setPage} />}
    </Panel>
  );
}

function OrdersTable({ shopId, onShop }: { shopId?: string; onShop?: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<OrderStatus | ''>('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search, 300);
  const list = useApi(() => shopsApi.orders({ shopId, page, limit: 20, search: q || undefined, status: status || undefined }), [shopId, page, q, status]);
  return (
    <Panel bodyClass="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <SearchBox value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search order number, customer or product…" />
        <select className="input w-auto" value={status} onChange={(e) => { setStatus(e.target.value as OrderStatus | ''); setPage(1); }} aria-label="Order status">
          <option value="">All orders</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0]!.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </div>
      {list.error ? (
        <div className="p-4">
          <ErrorBox message={list.error} onRetry={list.reload} />
        </div>
      ) : !list.data ? (
        <Loading />
      ) : !list.data.items.length ? (
        <Empty icon={<ShoppingCart className="h-5 w-5" />} title={q || status ? 'No orders match' : 'No orders yet'} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="table-head">
                <th className="px-4 py-3">Order</th>
                {onShop && <th className="px-4 py-3">Shop</th>}
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Products</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((o: OrderDto) => (
                <tr key={o.id} className="table-row align-top">
                  <td className="px-4 py-3">
                    <p className="font-mono">{o.number}</p>
                    <p className="text-[11px] text-ink-dim">{fmt.dateTime(iso(o.createdAt))}</p>
                  </td>
                  {onShop && (
                    <td className="px-4 py-3">
                      <button type="button" className="text-cyan hover:underline" onClick={() => onShop(o.shopId)}>
                        {o.shopName}
                      </button>
                    </td>
                  )}
                  <td className="px-4 py-3 text-ink-muted">
                    <p>{o.customer.name || 'Deleted account'}</p>
                    <p className="text-[11px] text-ink-dim">{[o.customer.phone, o.customer.city].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">
                    {o.items.map((i) => (
                      <p key={i.itemId}>
                        {i.quantity} × <bdi>{i.name}</bdi>
                      </p>
                    ))}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={o.status.toUpperCase()} />
                    {o.status === 'cancelled' && (
                      <p className="mt-1 max-w-[200px] text-[11px] text-ink-dim">
                        by the {o.cancelledBy}
                        {o.cancelReason && `: ${o.cancelReason}`}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right font-mono">{fmt.money(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pager page={page} total={list.data.total} limit={list.data.limit} onPage={setPage} />}
    </Panel>
  );
}

export default function Shops() {
  const [tab, setTab] = useState<'shops' | 'sales' | 'orders'>('shops');
  const [status, setStatus] = useState<ShopStatus | ''>('');
  const [open, setOpen] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  return (
    <>
      <PageHeader kicker="Shops" title="Anime shops" description="Approve new shops, see what they sell, and follow orders and sales. Customers pay the shop in cash on delivery." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'shops', label: 'Shops' },
          { id: 'sales', label: 'Sales' },
          { id: 'orders', label: 'Orders' },
        ]}
      />
      {tab === 'shops' && <ShopsTab status={status} setStatus={setStatus} onShop={setOpen} version={version} />}
      {tab === 'sales' && <OverviewTab onShop={setOpen} onPending={() => { setStatus('pending'); setTab('shops'); }} />}
      {tab === 'orders' && <OrdersTable onShop={setOpen} />}
      {open && <ShopDrawer key={open} id={open} onClose={() => setOpen(null)} onChanged={() => setVersion((v) => v + 1)} />}
    </>
  );
}
