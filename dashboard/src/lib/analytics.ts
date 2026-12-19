import { DAY, localDayKey, startOfLocalDay } from './format';
import type { Dataset, Job, RunRecord, Seniority } from './types';

export interface Bucket {
  key: string;
  label: string;
  value: number;
  ms?: number;
}

export function countBy<T>(items: T[], fn: (x: T) => string | null | undefined, limit?: number): Bucket[] {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = fn(it);
    if (!k) continue;
    m.set(k, (m.get(k) || 0) + 1);
  }
  const out = [...m].map(([key, value]) => ({ key, label: key, value })).sort((a, b) => b.value - a.value || a.key.localeCompare(b.key));
  return limit ? out.slice(0, limit) : out;
}

export function countMany<T>(items: T[], fn: (x: T) => string[], limit?: number): Bucket[] {
  const m = new Map<string, number>();
  for (const it of items) for (const k of fn(it)) m.set(k, (m.get(k) || 0) + 1);
  const out = [...m].map(([key, value]) => ({ key, label: key, value })).sort((a, b) => b.value - a.value);
  return limit ? out.slice(0, limit) : out;
}

/** Daily counts of jobs by collection day (local time), zero-filled. */
export function dailySeries(jobs: Job[], days: number | 'all', now = Date.now()): Bucket[] {
  const counts = new Map<string, number>();
  let minMs = Infinity;
  for (const j of jobs) {
    if (j.scrapedAtMs === null) continue;
    const k = localDayKey(j.scrapedAtMs);
    counts.set(k, (counts.get(k) || 0) + 1);
    if (j.scrapedAtMs < minMs) minMs = j.scrapedAtMs;
  }
  const end = startOfLocalDay(now);
  const start = days === 'all' ? (Number.isFinite(minMs) ? startOfLocalDay(minMs) : end) : end - (days - 1) * DAY;
  const out: Bucket[] = [];
  // step by calendar day (DST-safe by re-normalising)
  for (let t = start; t <= end + 1000; ) {
    const k = localDayKey(t);
    out.push({ key: k, label: k, value: counts.get(k) || 0, ms: t });
    const d = new Date(t);
    d.setDate(d.getDate() + 1);
    t = d.getTime();
  }
  return out;
}

/** ISO-week-ish buckets (weeks starting Monday, local time). */
export function weekStart(ms: number): number {
  const d = new Date(startOfLocalDay(ms));
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return d.getTime();
}

export function weeklySeries<T>(items: T[], getMs: (x: T) => number | null, valueFn?: (group: T[]) => number): Bucket[] {
  const groups = new Map<number, T[]>();
  let min = Infinity;
  let max = -Infinity;
  for (const it of items) {
    const ms = getMs(it);
    if (ms === null) continue;
    const w = weekStart(ms);
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w)!.push(it);
    min = Math.min(min, w);
    max = Math.max(max, w);
  }
  if (!Number.isFinite(min)) return [];
  const out: Bucket[] = [];
  for (let t = min; t <= max + 1000; ) {
    const g = groups.get(t) || [];
    out.push({ key: localDayKey(t), label: localDayKey(t), value: valueFn ? valueFn(g) : g.length, ms: t });
    const d = new Date(t);
    d.setDate(d.getDate() + 7);
    t = d.getTime();
  }
  return out;
}

export function monthKey(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const SENIORITY_ORDER: Seniority[] = ['Intern', 'Entry-level', 'Associate', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Director', 'Not stated'];

/** Compare two equal windows ending now. Returns null when the previous window has no data. */
export function windowTrend(jobs: Job[], windowDays: number, now = Date.now()) {
  const end = now;
  const mid = now - windowDays * DAY;
  const start = now - 2 * windowDays * DAY;
  let cur = 0;
  let prev = 0;
  for (const j of jobs) {
    const t = j.scrapedAtMs;
    if (t === null) continue;
    if (t > mid && t <= end) cur++;
    else if (t > start && t <= mid) prev++;
  }
  return { cur, prev, change: prev > 0 ? (cur - prev) / prev : null };
}

// Role categories now live in lib/domains.ts (shared with filters and the job panel).
export { jobDomain as roleCategory } from './domains';

export function freshnessBuckets(jobs: Job[]): Bucket[] {
  const edges: [string, number, number][] = [
    ['Same day', 0, 0],
    ['1 day', 1, 1],
    ['2 days', 2, 2],
    ['3–7 days', 3, 7],
    ['8–14 days', 8, 14],
    ['15–30 days', 15, 30],
    ['30+ days', 31, Infinity]
  ];
  const counts = edges.map(() => 0);
  let considered = 0;
  for (const j of jobs) {
    if (j.listedAtMs === null || j.scrapedAtMs === null) continue;
    // ListedAt is a UTC calendar date; compare against the UTC date of collection
    const collectedDay = Date.UTC(new Date(j.scrapedAtMs).getUTCFullYear(), new Date(j.scrapedAtMs).getUTCMonth(), new Date(j.scrapedAtMs).getUTCDate());
    const d = Math.round((collectedDay - j.listedAtMs) / DAY);
    if (d < 0) continue;
    considered++;
    const i = edges.findIndex(([, lo, hi]) => d >= lo && d <= hi);
    if (i >= 0) counts[i]++;
  }
  return edges.map(([label], i) => ({ key: label, label, value: counts[i], ms: considered }));
}

export interface ExecutionRow {
  id: string;
  kind: 'run' | 'export';
  campaign: string | null;
  campaignId: string | null;
  query: string;
  location: string;
  startedAt: string | null;
  durationMs: number | null;
  status: 'running' | 'completed' | 'failed' | 'export';
  jobs: number | null;
  errors: number | null;
  csvFile: string | null;
  trigger: string | null;
  record?: RunRecord;
}

/**
 * Execution history = recorded runs (data/runs.jsonl) plus export files that pre-date
 * run recording. Exports without a run record are shown as such — we only know
 * their timestamp and row count, not their duration or outcome.
 */
export function executionHistory(ds: Dataset): ExecutionRow[] {
  const rows: ExecutionRow[] = [];
  const recordedFiles = new Set<string>();
  for (const r of ds.runs) {
    if (r.csvFile) recordedFiles.add(r.csvFile);
    rows.push({
      id: r.id,
      kind: 'run',
      campaign: r.campaign?.name || null,
      campaignId: r.campaign?.id || null,
      query: r.params?.keywords || '',
      location: r.params?.location || '',
      startedAt: r.startedAt,
      durationMs: r.durationMs ?? null,
      status: r.status,
      jobs: r.newJobs ?? null,
      errors: (r.stats?.errors || 0) + (r.stats?.enrichFailed || 0) + (r.status === 'failed' ? 1 : 0),
      csvFile: r.csvFile || null,
      trigger: r.trigger,
      record: r
    });
  }
  for (const f of ds.files) {
    if (recordedFiles.has(f.name)) continue;
    rows.push({
      id: f.name.replace(/\.csv$/, ''),
      kind: 'export',
      campaign: null,
      campaignId: null,
      query: '',
      location: '',
      startedAt: f.timestamp,
      durationMs: null,
      status: 'export',
      jobs: f.rows,
      errors: f.malformedRows || 0,
      csvFile: f.name,
      trigger: f.imported ? 'import' : null
    });
  }
  return rows.sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
}

export function latestExportMs(ds: Dataset | null): number | null {
  if (!ds) return null;
  let max: number | null = null;
  for (const f of ds.files) {
    if (!f.timestamp) continue;
    const t = Date.parse(f.timestamp);
    if (max === null || t > max) max = t;
  }
  return max;
}
