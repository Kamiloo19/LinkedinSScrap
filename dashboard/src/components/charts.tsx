import { useId, useMemo, useState, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import type { Bucket } from '../lib/analytics';
import { cx } from './ui';

// Categorical series palette, validated for dark surfaces (lightness band,
// CVD separation, contrast). Brand neon stays reserved for UI accents.
export const SERIES = ['#009DB8', '#9B5DE5', '#5FA82A', '#E0609A', '#5B8CFF'];
export const MAG = '#00C8E0'; // single-series magnitude

function shortDay(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}
function longDay(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}

function TipBox({ title, rows }: { title: ReactNode; rows: { label: ReactNode; value: ReactNode; color?: string }[] }) {
  return (
    <div className="rounded-[4px] border border-line-2 bg-ink-900/95 px-3 py-2 shadow-xl backdrop-blur text-[12px] min-w-[140px]">
      <div className="text-tx-2 mb-1">{title}</div>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          {r.color && <span className="w-2.5 h-[2px] rounded" style={{ background: r.color }} />}
          <span className="text-tx-3">{r.label}</span>
          <span className="ml-auto num font-medium text-tx">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function TimeSeries({ data, height = 240, unit = 'jobs', weekly }: { data: Bucket[]; height?: number; unit?: string; weekly?: boolean }) {
  const gid = useId().replace(/:/g, '');
  const ticks = Math.min(8, data.length);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00E5FF" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#00E5FF" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="key" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={24} interval="preserveStartEnd" tickCount={ticks} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            cursor={{ stroke: 'rgba(0,229,255,0.35)', strokeWidth: 1 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TipBox
                  title={weekly ? `Week of ${longDay(String(payload[0].payload.key))}` : longDay(String(payload[0].payload.key))}
                  rows={[{ label: unit, value: Number(payload[0].value).toLocaleString(), color: MAG }]}
                />
              ) : null
            }
          />
          <Area type="linear" dataKey="value" stroke="#00E5FF" strokeWidth={2} fill={`url(#${gid})`} activeDot={{ r: 4, stroke: '#090B10', strokeWidth: 2, fill: '#00E5FF' }} isAnimationActive animationDuration={700} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Columns({ data, height = 200, unit = 'jobs', labelFormat, color = MAG }: { data: Bucket[]; height?: number; unit?: string; labelFormat?: (k: string) => string; color?: string }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap={data.length > 30 ? 1 : '18%'}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="key" tickFormatter={labelFormat || ((k) => k)} tickLine={false} axisLine={false} minTickGap={16} interval="preserveStartEnd" />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} />
          <Tooltip
            content={({ active, payload }) =>
              active && payload?.length ? (
                <TipBox title={labelFormat ? labelFormat(String(payload[0].payload.key)) : String(payload[0].payload.label)} rows={[{ label: unit, value: Number(payload[0].value).toLocaleString(), color }]} />
              ) : null
            }
          />
          <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} isAnimationActive animationDuration={600} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export { shortDay, longDay };

export function MultiLine({
  data,
  series,
  height = 260,
  valueFormat = (v: number) => v.toLocaleString(),
  xFormat
}: {
  data: Record<string, number | string>[];
  series: { key: string; label: string }[];
  height?: number;
  valueFormat?: (v: number) => string;
  xFormat?: (k: string) => string;
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2" role="list" aria-label="Legend">
        {series.map((s, i) => (
          <button
            key={s.key}
            type="button"
            role="listitem"
            onClick={() => setHidden((h) => {
              const n = new Set(h);
              if (n.has(s.key)) n.delete(s.key);
              else n.add(s.key);
              return n;
            })}
            className={cx('flex items-center gap-1.5 text-[12px] cursor-pointer', hidden.has(s.key) ? 'text-tx-3 line-through' : 'text-tx-2 hover:text-tx')}
          >
            <span className="w-3.5 h-[2px] rounded" style={{ background: SERIES[i % SERIES.length] }} />
            {s.label}
          </button>
        ))}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="x" tickLine={false} axisLine={false} tickFormatter={xFormat} minTickGap={20} />
            <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v) => valueFormat(Number(v))} />
            <Tooltip
              cursor={{ stroke: 'rgba(0,229,255,0.3)' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TipBox
                    title={xFormat ? xFormat(String(label)) : String(label)}
                    rows={payload.map((p) => ({ label: series.find((s) => s.key === p.dataKey)?.label, value: valueFormat(Number(p.value)), color: String(p.color) }))}
                  />
                ) : null
              }
            />
            {series.map((s, i) =>
              hidden.has(s.key) ? null : (
                <Line key={s.key} type="monotone" dataKey={s.key} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: '#090B10', strokeWidth: 2 }} isAnimationActive animationDuration={700} />
              )
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Ranked horizontal bars in HTML: readable labels, clickable rows, exact values. */
export function BarList({
  data,
  total,
  onSelect,
  max = 10,
  format = (v: number) => v.toLocaleString(),
  labelFormat,
  color = MAG,
  emptyLabel = 'No data',
  selected,
  muted
}: {
  data: Bucket[];
  total?: number;
  onSelect?: (b: Bucket) => void;
  max?: number;
  format?: (v: number) => string;
  labelFormat?: (k: string) => ReactNode;
  color?: string;
  emptyLabel?: string;
  selected?: string | null;
  muted?: (b: Bucket) => boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = expanded ? data.slice(0, 40) : data.slice(0, max);
  const top = useMemo(() => Math.max(1, ...data.map((d) => d.value)), [data]);
  if (!data.length) return <div className="text-[12px] text-tx-3 py-6 text-center">{emptyLabel}</div>;
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col gap-0.5">
        {rows.map((b) => {
          const pct = (b.value / top) * 100;
          const share = total ? b.value / total : null;
          const isMuted = muted?.(b);
          const Inner = (
            <>
              <span className="relative z-10 flex-1 min-w-0 truncate text-[12.5px] text-tx">{labelFormat ? labelFormat(b.label) : b.label}</span>
              <span className="relative z-10 num text-[12px] text-tx-2 tabular-nums">{format(b.value)}</span>
              {share !== null && <span className="relative z-10 num text-[11px] text-tx-3 w-11 text-right">{(share * 100).toFixed(share < 0.01 ? 1 : 0)}%</span>}
              <span
                className="absolute left-0 top-[3px] bottom-[3px] rounded-[3px] transition-[width] duration-700"
                style={{ width: `${Math.max(pct, 0.8)}%`, background: isMuted ? 'rgba(100,113,132,0.18)' : `${color}26`, boxShadow: isMuted ? undefined : `inset 2px 0 0 ${color}` }}
              />
            </>
          );
          return (
            <li key={b.key}>
              {onSelect ? (
                <button
                  type="button"
                  onClick={() => onSelect(b)}
                  title={`${b.label}: ${format(b.value)}${share !== null ? ` (${(share * 100).toFixed(1)}%)` : ''}`}
                  className={cx(
                    'relative w-full flex items-center gap-3 h-7.5 px-2 rounded-[3px] text-left cursor-pointer hover:bg-white/4',
                    selected === b.key && 'bg-cyan/6 ring-1 ring-cyan/40'
                  )}
                >
                  {Inner}
                </button>
              ) : (
                <div className="relative flex items-center gap-3 h-7.5 px-2" title={`${b.label}: ${format(b.value)}`}>
                  {Inner}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {data.length > max && (
        <button type="button" onClick={() => setExpanded((e) => !e)} className="mt-1.5 self-start text-[12px] text-tx-3 hover:text-cyan cursor-pointer px-2">
          {expanded ? 'Show fewer' : `Show ${Math.min(40, data.length) - max} more`}
        </button>
      )}
    </div>
  );
}

export function Sparkline({ values, width = 96, height = 28, color = '#00E5FF' }: { values: number[]; width?: number; height?: number; color?: string }) {
  const gid = useId().replace(/:/g, '');
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const step = width / (values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 2 - (v / max) * (height - 4)]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="overflow-visible">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.25} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={2.2} fill={color} />
    </svg>
  );
}
