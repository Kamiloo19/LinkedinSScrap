export const DAY = 86_400_000;

export function fmtNum(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('en-US');
}

export function fmtPct(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(digits)}%`;
}

export function fmtDate(ms: number | string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }): string {
  if (ms === null || ms === undefined || ms === '') return '—';
  const d = typeof ms === 'number' ? new Date(ms) : new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', opts);
}

// ListedAt is a calendar date without time zone — render it as-is.
export function fmtListed(s: string | null): string {
  if (!s) return '—';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Compact ListedAt for tables: omits the year when it's the current year. */
export function fmtListedShort(s: string | null): string {
  if (!s) return '—';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return s;
  const sameYear = +m[1] === new Date().getFullYear();
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', ...(sameYear ? {} : { year: '2-digit' }), timeZone: 'UTC' });
}

export function fmtDateTime(ms: number | string | null | undefined): string {
  if (ms === null || ms === undefined || ms === '') return '—';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtTime(ms: number | string): string {
  const d = new Date(ms);
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function fmtRelative(ms: number | string | null | undefined, now = Date.now()): string {
  if (ms === null || ms === undefined) return '—';
  const t = typeof ms === 'number' ? ms : Date.parse(ms);
  if (!Number.isFinite(t)) return '—';
  const diff = now - t;
  const abs = Math.abs(diff);
  const fut = diff < 0;
  const f = (v: number, u: string) => (fut ? `in ${v}${u}` : `${v}${u} ago`);
  if (abs < 60_000) return fut ? 'in <1m' : 'just now';
  if (abs < 3_600_000) return f(Math.round(abs / 60_000), 'm');
  if (abs < DAY) return f(Math.round(abs / 3_600_000), 'h');
  if (abs < 30 * DAY) return f(Math.round(abs / DAY), 'd');
  return fmtDate(t);
}

export function fmtDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export function localDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function startOfLocalDay(ms = Date.now()): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function titleCase(s: string): string {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

// Pretty label for a lowercase tech-stack token.
const SKILL_LABELS: Record<string, string> = {
  aws: 'AWS', gcp: 'GCP', sql: 'SQL', dbt: 'dbt', 'ci/cd': 'CI/CD', s3: 'S3', emr: 'EMR', ecs: 'ECS', eks: 'EKS',
  pyspark: 'PySpark', bigquery: 'BigQuery', postgresql: 'PostgreSQL', postgres: 'Postgres', mysql: 'MySQL',
  mongodb: 'MongoDB', dynamodb: 'DynamoDB', javascript: 'JavaScript', typescript: 'TypeScript', 'github actions': 'GitHub Actions',
  pubsub: 'Pub/Sub', eventhub: 'Event Hub', 'delta lake': 'Delta Lake', golang: 'Golang', go: 'Go',
  // finance, economics and accounting
  r: 'R', vba: 'VBA', sap: 'SAP', sas: 'SAS', spss: 'SPSS', matlab: 'MATLAB', eviews: 'EViews', 'power bi': 'Power BI',
  netsuite: 'NetSuite', quickbooks: 'QuickBooks', 'capital iq': 'Capital IQ', factset: 'FactSet', 'oracle financials': 'Oracle Financials',
  dcf: 'DCF', lbo: 'LBO', 'm&a': 'M&A', 'fp&a': 'FP&A', 'p&l': 'P&L', ifrs: 'IFRS', gaap: 'GAAP', aml: 'AML', kyc: 'KYC', esg: 'ESG',
  cfa: 'CFA', acca: 'ACCA', cpa: 'CPA', cima: 'CIMA', frm: 'FRM', 'month-end close': 'Month-end close'
};
export function skillLabel(s: string): string {
  return SKILL_LABELS[s] || titleCase(s);
}
