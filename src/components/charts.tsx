import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Neon chart wrappers (Recharts) with one look across the dashboard.

const AXIS = { stroke: '#4D5478', fontSize: 11, fontFamily: 'JetBrains Mono', tickLine: false, axisLine: false } as const;
export const SERIES = ['#22E4FF', '#8B5CFF', '#FF7A1A', '#2EF2A0', '#FF3D7F', '#FFC24B', '#7DF1FF', '#B49BFF'];

function TooltipBox({ active, payload, label, format }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string; format?: (v: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-base/95 px-3 py-2 text-xs shadow-panel backdrop-blur">
      {label && <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-ink-dim">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2 text-ink">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <b>{format ? format(p.value ?? 0) : p.value}</b>
        </p>
      ))}
    </div>
  );
}

export function AreaGlow({ data, x, series, height = 260, format, tickFormat = format }: {
  data: Record<string, any>[];
  x: string;
  series: { key: string; name: string; color?: string }[];
  height?: number;
  format?: (v: number) => string;
  /** Shorter numbers on the axis than in the tooltip. */
  tickFormat?: (v: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`ag-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color ?? SERIES[i]} stopOpacity={0.4} />
              <stop offset="100%" stopColor={s.color ?? SERIES[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="#1D2342" strokeDasharray="3 6" vertical={false} />
        <XAxis dataKey={x} {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} allowDecimals={false} tickFormatter={tickFormat} />
        <Tooltip content={<TooltipBox format={format} />} cursor={{ stroke: '#22E4FF', strokeOpacity: 0.3 }} />
        {series.map((s, i) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color ?? SERIES[i]}
            strokeWidth={2}
            fill={`url(#ag-${s.key})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
            style={{ filter: `drop-shadow(0 0 6px ${s.color ?? SERIES[i]})` }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function LinesGlow({ data, x, series, height = 260, format }: {
  data: Record<string, any>[];
  x: string;
  series: { key: string; name: string; color?: string }[];
  height?: number;
  format?: (v: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid stroke="#1D2342" strokeDasharray="3 6" vertical={false} />
        <XAxis dataKey={x} {...AXIS} minTickGap={24} />
        <YAxis {...AXIS} tickFormatter={format} />
        <Tooltip content={<TooltipBox format={format} />} />
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? SERIES[i]} strokeWidth={2} dot={false} style={{ filter: `drop-shadow(0 0 5px ${s.color ?? SERIES[i]})` }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function BarsGlow({ data, x, y, name, height = 260, horizontal, format, colorful }: {
  data: Record<string, any>[];
  x: string;
  y: string;
  name: string;
  height?: number;
  horizontal?: boolean;
  format?: (v: number) => string;
  colorful?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: horizontal ? 8 : -18, bottom: 0 }}>
        <CartesianGrid stroke="#1D2342" strokeDasharray="3 6" vertical={horizontal} horizontal={!horizontal} />
        {horizontal ? (
          <>
            <XAxis type="number" {...AXIS} tickFormatter={format} />
            <YAxis type="category" dataKey={x} {...AXIS} width={120} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} {...AXIS} />
            <YAxis {...AXIS} allowDecimals={false} tickFormatter={format} />
          </>
        )}
        <Tooltip content={<TooltipBox format={format} />} cursor={{ fill: 'rgba(34,228,255,0.05)' }} />
        <Bar dataKey={y} name={name} radius={horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} maxBarSize={28}>
          {data.map((_, i) => (
            <Cell key={i} fill={colorful ? SERIES[i % SERIES.length] : '#22E4FF'} fillOpacity={0.85} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, height = 220, center }: { data: { name: string; value: number }[]; height?: number; center?: { value: string; label: string } }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative w-full max-w-[220px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="92%" paddingAngle={2} stroke="none">
              {data.map((_, i) => (
                <Cell key={i} fill={SERIES[i % SERIES.length]} style={{ filter: `drop-shadow(0 0 6px ${SERIES[i % SERIES.length]}66)` }} />
              ))}
            </Pie>
            <Tooltip content={<TooltipBox />} />
          </PieChart>
        </ResponsiveContainer>
        {center && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-2xl font-bold">{center.value}</span>
            <span className="label">{center.label}</span>
          </div>
        )}
      </div>
      <ul className="w-full space-y-2 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-ink-muted">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} />
              {d.name}
            </span>
            <span className="font-mono text-xs text-ink">
              {d.value.toLocaleString('en')} <span className="text-ink-dim">{total ? `${Math.round((d.value / total) * 100)}%` : ''}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
