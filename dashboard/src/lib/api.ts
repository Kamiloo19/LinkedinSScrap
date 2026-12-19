import { cacheGet, cacheSet } from './idb';
import { buildDataset } from './normalize';
import type { Dataset, DetailFile, LiveRun, RawFile, RunRecord, UserState } from './types';

export type Mode = 'server' | 'github';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) } });
  const type = res.headers.get('content-type') || '';
  const body = type.includes('application/json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(body?.error || body?.message || `${res.status} ${res.statusText}`, res.status);
  if (body === null) throw new ApiError('Unexpected non-JSON response', res.status);
  return body as T;
}

// Resolve API paths relative to the site root (dashboard lives at /dashboard/).
export const apiBase = (() => {
  const p = window.location.pathname;
  const i = p.indexOf('/dashboard');
  return i >= 0 ? p.slice(0, i) : '';
})();

export async function detectMode(): Promise<Mode> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${apiBase}/api/dashboard/health`, { signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      const body = await res.json();
      if (body?.mode === 'server') return 'server';
    }
  } catch {
    // fall through
  }
  return 'github';
}

// ---------- Server mode ----------
export async function loadServerDataset(): Promise<Dataset> {
  const raw = await json<{
    files: RawFile[];
    details: DetailFile[];
    runs: RunRecord[];
    seenJobs: Dataset['seenJobs'];
    outputDir: string;
  }>(`${apiBase}/api/dashboard/dataset`);
  return buildDataset({ source: 'server', ...raw });
}

export const serverApi = {
  getState: () => json<{ state: UserState | null }>(`${apiBase}/api/dashboard/state`),
  putState: (state: UserState) => json<{ ok: true }>(`${apiBase}/api/dashboard/state`, { method: 'PUT', body: JSON.stringify({ state }) }),
  getRuns: () => json<{ current: LiveRun | null; records: RunRecord[] }>(`${apiBase}/api/dashboard/runs`),
  getRun: (id: string, since = 0) => json<LiveRun>(`${apiBase}/api/dashboard/runs/${encodeURIComponent(id)}?since=${since}`),
  startRun: (body: unknown) => json<{ ok: true; current: LiveRun | null }>(`${apiBase}/api/dashboard/runs`, { method: 'POST', body: JSON.stringify(body) }),
  getConfig: () => json<ServerConfigView>(`${apiBase}/api/dashboard/config`),
  putConfig: (config: Record<string, unknown>) =>
    json<ServerConfigView & { note: string }>(`${apiBase}/api/dashboard/config`, { method: 'PUT', body: JSON.stringify({ config }) }),
  importRecords: (records: unknown[]) =>
    json<{ ok: true; file: string; imported: number; skipped: number }>(`${apiBase}/api/dashboard/import`, {
      method: 'POST',
      body: JSON.stringify({ records })
    })
};

export interface ServerConfigView {
  config: Record<string, unknown>;
  secrets: { linkedInCookieConfigured: boolean; smtpConfigured: boolean; githubTokenConfigured: boolean };
  configFileExists: boolean;
}

// ---------- GitHub (static / Vercel) mode ----------
interface TreeEntry {
  path: string;
  type: string;
  sha: string;
  size?: number;
}

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>, onTick?: () => void): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
      onTick?.();
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

export async function loadGithubDataset(
  repo: { owner: string; repo: string; branch: string },
  onProgress?: (done: number, total: number) => void
): Promise<Dataset> {
  const base = `https://api.github.com/repos/${repo.owner}/${repo.repo}`;
  const tree = await json<{ tree: TreeEntry[]; truncated: boolean }>(`${base}/git/trees/${encodeURIComponent(repo.branch)}?recursive=1`, {
    headers: { Accept: 'application/vnd.github+json' }
  }).catch((err: ApiError) => {
    if (err.status === 403) throw new ApiError('GitHub API rate limit reached (60 requests/hour without auth). Try again later.', 403);
    if (err.status === 404) throw new ApiError(`Repository ${repo.owner}/${repo.repo}@${repo.branch} not found or not public.`, 404);
    throw err;
  });
  const raw = (path: string) => `https://raw.githubusercontent.com/${repo.owner}/${repo.repo}/${encodeURIComponent(repo.branch)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const csvEntries = tree.tree.filter((e) => e.type === 'blob' && /^out\/[^/]+\.csv$/.test(e.path));
  const detailEntries = tree.tree.filter((e) => e.type === 'blob' && /^data\/details\/[^/]+\.json$/.test(e.path));
  const runsEntry = tree.tree.find((e) => e.path === 'data/runs.jsonl');
  const total = csvEntries.length + detailEntries.length + (runsEntry ? 1 : 0);
  let done = 0;
  const tick = () => onProgress?.(++done, total);

  const fetchText = async (e: TreeEntry) => {
    const cacheKey = `${repo.owner}/${repo.repo}:${e.sha}`;
    const cached = await cacheGet<string>(cacheKey);
    if (cached !== undefined) return cached;
    const res = await fetch(raw(e.path));
    if (!res.ok) throw new Error(`Could not download ${e.path} (${res.status})`);
    const text = await res.text();
    await cacheSet(cacheKey, text);
    return text;
  };

  const files: RawFile[] = await pool(csvEntries, 8, async (e) => ({ name: e.path.slice(4), size: e.size, content: await fetchText(e) }), tick);
  const details: DetailFile[] = (
    await pool(detailEntries, 6, async (e) => {
      try {
        return JSON.parse(await fetchText(e)) as DetailFile;
      } catch {
        return null;
      }
    }, tick)
  ).filter(Boolean) as DetailFile[];
  let runs: RunRecord[] = [];
  if (runsEntry) {
    const text = await fetchText(runsEntry);
    tick();
    runs = text
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        try {
          return JSON.parse(l) as RunRecord;
        } catch {
          return null;
        }
      })
      .filter(Boolean) as RunRecord[];
  }
  return buildDataset({ source: 'github', files, details, runs });
}

export interface ActionsRun {
  id: number;
  status: string;
  conclusion: string | null;
  event: string;
  created_at: string;
  updated_at: string;
  run_started_at?: string;
  html_url: string;
  display_title?: string;
  run_number: number;
}

export async function loadActionsRuns(repo: { owner: string; repo: string }): Promise<ActionsRun[]> {
  const body = await json<{ workflow_runs: ActionsRun[] }>(
    `https://api.github.com/repos/${repo.owner}/${repo.repo}/actions/workflows/scrape.yml/runs?per_page=50`,
    { headers: { Accept: 'application/vnd.github+json' } }
  );
  return body.workflow_runs || [];
}

// Static mode: trigger the existing GitHub Actions workflow via the Vercel function.
export async function triggerWorkflow(body: {
  keywords: string;
  location: string;
  results: number;
  timePosted: string;
  campaignId?: string;
  campaignName?: string;
  keywordVariants?: string[];
}) {
  return json<{ success: boolean; message?: string; error?: string }>(`${apiBase}/api/trigger`, {
    method: 'POST',
    body: JSON.stringify(body)
  });
}
