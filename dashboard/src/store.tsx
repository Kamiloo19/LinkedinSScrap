import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ApiError,
  detectMode,
  loadActionsRuns,
  loadGithubDataset,
  loadServerDataset,
  serverApi,
  type ActionsRun,
  type Mode,
  type ServerConfigView
} from './lib/api';
import { defaultState, mergeState } from './lib/defaults';
import { EMPTY_FILTERS } from './lib/filters';
import { profileIsEmpty, scoreJob, type MatchResult } from './lib/match';
import type { Application, Dataset, Filters, Job, LiveRun, Stage, UserState } from './lib/types';
import { uid } from './lib/format';

export type Route =
  | 'overview'
  | 'explorer'
  | 'campaigns'
  | 'saved'
  | 'tracker'
  | 'analytics'
  | 'scraper'
  | 'data'
  | 'settings';
export const ROUTES: Route[] = ['overview', 'explorer', 'campaigns', 'saved', 'tracker', 'analytics', 'scraper', 'data', 'settings'];

const LS_KEY = 'arcane-job-intel:state';

export interface ToastMsg {
  id: string;
  tone: 'info' | 'success' | 'warn' | 'error';
  title: string;
  body?: string;
}

export type SortKey = 'title' | 'company' | 'location' | 'employmentType' | 'seniority' | 'listedAt' | 'scrapedAt' | 'source' | 'match' | 'status';

interface LoadState {
  phase: 'loading' | 'ready' | 'error';
  message?: string;
  progress?: [number, number];
}

interface AppCtx {
  mode: Mode | null;
  dataset: Dataset | null;
  load: LoadState;
  reload: () => Promise<void>;
  state: UserState;
  update: (fn: (s: UserState) => UserState) => void;
  persist: 'idle' | 'saving' | 'saved' | 'local' | 'error';
  route: Route;
  navigate: (r: Route) => void;
  jobsByKey: Map<string, Job>;
  appsByJob: Map<string, Application>;
  scores: Map<string, MatchResult> | null;
  filters: Filters;
  setFilters: (f: Filters | ((f: Filters) => Filters)) => void;
  sort: { key: SortKey; dir: 'asc' | 'desc' };
  setSort: (s: { key: SortKey; dir: 'asc' | 'desc' }) => void;
  page: number;
  setPage: (n: number) => void;
  openJobKey: string | null;
  openJob: (key: string | null) => void;
  serverConfig: ServerConfigView | null;
  refreshConfig: () => Promise<void>;
  actionsRuns: { runs: ActionsRun[]; error: string | null; loaded: boolean };
  refreshActions: () => Promise<void>;
  // job actions
  toggleSave: (job: Job) => void;
  setNote: (key: string, text: string) => void;
  upsertApplication: (job: Job | null, patch: Partial<Application>) => Application;
  moveApplication: (id: string, status: Stage) => void;
}

const Ctx = createContext<AppCtx | null>(null);
const RunCtx = createContext<{ live: LiveRun | null; lastFinished: LiveRun | null; poll: () => void } | null>(null);
const ToastCtx = createContext<{ toasts: ToastMsg[]; toast: (t: Omit<ToastMsg, 'id'>) => void; dismiss: (id: string) => void } | null>(null);

export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};
export const useRun = () => {
  const c = useContext(RunCtx);
  if (!c) throw new Error('useRun outside provider');
  return c;
};
export const useToast = () => {
  const c = useContext(ToastCtx);
  if (!c) throw new Error('useToast outside provider');
  return c;
};

function readHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'overview';
}

function readLocal(): UserState | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? mergeState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
function writeLocal(s: UserState) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    // storage full or blocked — server copy (if any) still applies
  }
}

export function snapshotOf(job: Job) {
  return { title: job.title, company: job.company, location: job.location, link: job.link, listedAt: job.listedAt, scrapedAt: job.scrapedAt };
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const dismiss = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t: Omit<ToastMsg, 'id'>) => {
      const id = uid('t');
      setToasts((cur) => [...cur.slice(-3), { ...t, id }]);
      setTimeout(() => dismiss(id), t.tone === 'error' ? 8000 : 4500);
    },
    [dismiss]
  );
  const value = useMemo(() => ({ toasts, toast, dismiss }), [toasts, toast, dismiss]);
  return <ToastCtx.Provider value={value}>{children}</ToastCtx.Provider>;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [mode, setMode] = useState<Mode | null>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [load, setLoad] = useState<LoadState>({ phase: 'loading', message: 'Locating data source' });
  const [state, setState] = useState<UserState>(() => readLocal() || defaultState());
  const [stateReady, setStateReady] = useState(false);
  const [persist, setPersist] = useState<AppCtx['persist']>('idle');
  const [route, setRoute] = useState<Route>(readHash);
  const [filters, setFiltersRaw] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<AppCtx['sort']>({ key: 'scrapedAt', dir: 'desc' });
  const [page, setPage] = useState(0);
  const [openJobKey, setOpenJobKey] = useState<string | null>(null);
  const [serverConfig, setServerConfig] = useState<ServerConfigView | null>(null);
  const [actionsRuns, setActionsRuns] = useState<AppCtx['actionsRuns']>({ runs: [], error: null, loaded: false });
  const stateRef = useRef(state);
  stateRef.current = state;

  // ---------- routing ----------
  useEffect(() => {
    const on = () => setRoute(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const navigate = useCallback((r: Route) => {
    if (window.location.hash !== `#/${r}`) window.location.hash = `#/${r}`;
    setRoute(r);
  }, []);

  // ---------- dataset ----------
  const loadDataset = useCallback(
    async (m: Mode) => {
      setLoad({ phase: 'loading', message: m === 'server' ? 'Reading export files from the local server' : 'Fetching exports from GitHub' });
      try {
        const ds =
          m === 'server'
            ? await loadServerDataset()
            : await loadGithubDataset(stateRef.current.settings.github, (done, total) =>
                setLoad({ phase: 'loading', message: 'Fetching exports from GitHub', progress: [done, total] })
              );
        setDataset(ds);
        setLoad({ phase: 'ready' });
      } catch (err) {
        setLoad({ phase: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    },
    []
  );

  const refreshConfig = useCallback(async () => {
    try {
      setServerConfig(await serverApi.getConfig());
    } catch {
      setServerConfig(null);
    }
  }, []);

  const refreshActions = useCallback(async () => {
    try {
      const runs = await loadActionsRuns(stateRef.current.settings.github);
      setActionsRuns({ runs, error: null, loaded: true });
    } catch (err) {
      setActionsRuns({ runs: [], error: err instanceof ApiError || err instanceof Error ? err.message : String(err), loaded: true });
    }
  }, []);

  // ---------- boot ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = await detectMode();
      if (cancelled) return;
      setMode(m);
      if (m === 'server') {
        try {
          const { state: remote } = await serverApi.getState();
          // Prefer the server copy; fall back to whatever this browser had (first run / migration).
          if (remote) setState(mergeState(remote));
        } catch (err) {
          toast({ tone: 'warn', title: 'Personal data could not be loaded from the server', body: `${err instanceof Error ? err.message : err}. Using this browser's copy.` });
        }
        refreshConfig();
      }
      setStateReady(true);
      await loadDataset(m);
      if (m === 'github') refreshActions();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadDataset, refreshConfig, refreshActions, toast]);

  // Record visits once state is ready (used for "new since last visit").
  const visitMarked = useRef(false);
  useEffect(() => {
    if (!stateReady || visitMarked.current) return;
    visitMarked.current = true;
    setState((s) => ({ ...s, previousVisitAt: s.lastVisitAt, lastVisitAt: new Date().toISOString() }));
  }, [stateReady]);

  // ---------- persistence ----------
  const saveTimer = useRef<number | null>(null);
  useEffect(() => {
    if (!stateReady) return;
    writeLocal(state);
    if (mode !== 'server') {
      setPersist('local');
      return;
    }
    setPersist('saving');
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        await serverApi.putState(state);
        setPersist('saved');
      } catch {
        setPersist('error');
      }
    }, 600);
  }, [state, stateReady, mode]);

  const update = useCallback((fn: (s: UserState) => UserState) => setState((s) => fn(s)), []);

  const reload = useCallback(async () => {
    if (mode) await loadDataset(mode);
    if (mode === 'github') refreshActions();
    if (mode === 'server') refreshConfig();
  }, [mode, loadDataset, refreshActions, refreshConfig]);

  // ---------- derived ----------
  const jobsByKey = useMemo(() => new Map((dataset?.jobs || []).map((j) => [j.key, j])), [dataset]);
  const appsByJob = useMemo(() => {
    const m = new Map<string, Application>();
    for (const a of Object.values(state.applications)) if (a.jobKey) m.set(a.jobKey, a);
    return m;
  }, [state.applications]);
  const scores = useMemo(() => {
    if (!dataset || profileIsEmpty(state.profile)) return null;
    const m = new Map<string, MatchResult>();
    for (const j of dataset.jobs) m.set(j.key, scoreJob(j, state.profile));
    return m;
  }, [dataset, state.profile]);

  const setFilters = useCallback((f: Filters | ((f: Filters) => Filters)) => {
    setFiltersRaw(f);
    setPage(0);
  }, []);

  // ---------- job actions ----------
  const toggleSave = useCallback(
    (job: Job) => {
      const wasSaved = !!stateRef.current.saved[job.key];
      setState((s) => {
        const saved = { ...s.saved };
        if (saved[job.key]) delete saved[job.key];
        else saved[job.key] = { savedAt: new Date().toISOString(), tags: [], priority: 'medium', snapshot: snapshotOf(job) };
        return { ...s, saved };
      });
      toast({ tone: 'success', title: wasSaved ? 'Removed from saved jobs' : 'Saved', body: `${job.title} at ${job.company}` });
    },
    [toast]
  );

  const setNote = useCallback((key: string, text: string) => {
    setState((s) => {
      const notes = { ...s.notes };
      if (text.trim()) notes[key] = text;
      else delete notes[key];
      return { ...s, notes };
    });
  }, []);

  const upsertApplication = useCallback((job: Job | null, patch: Partial<Application>): Application => {
    const now = new Date().toISOString();
    const s = stateRef.current;
    const existing = patch.id ? s.applications[patch.id] : job ? Object.values(s.applications).find((a) => a.jobKey === job.key) : undefined;
    let app: Application;
    if (existing) {
      const statusChanged = patch.status && patch.status !== existing.status;
      app = {
        ...existing,
        ...patch,
        updatedAt: now,
        appliedAt: patch.status === 'Applied' && !existing.appliedAt ? now : patch.appliedAt !== undefined ? patch.appliedAt : existing.appliedAt,
        history: statusChanged ? [...existing.history, { status: patch.status as Stage, at: now }] : existing.history
      };
    } else {
      const status = patch.status || 'Discovered';
      app = {
        id: uid('app'),
        jobKey: job?.key || null,
        title: job?.title || '',
        company: job?.company || '',
        location: job?.location || '',
        link: job?.link || '',
        status,
        createdAt: now,
        updatedAt: now,
        appliedAt: status === 'Applied' ? now : null,
        followUpAt: null,
        notes: '',
        interviewNotes: '',
        companyInfo: '',
        history: [{ status, at: now }],
        ...patch
      } as Application;
    }
    setState((cur) => ({ ...cur, applications: { ...cur.applications, [app.id]: app } }));
    return app;
  }, []);

  const moveApplication = useCallback((id: string, status: Stage) => {
    setState((s) => {
      const a = s.applications[id];
      if (!a || a.status === status) return s;
      const now = new Date().toISOString();
      return {
        ...s,
        applications: {
          ...s.applications,
          [id]: { ...a, status, updatedAt: now, appliedAt: status === 'Applied' && !a.appliedAt ? now : a.appliedAt, history: [...a.history, { status, at: now }] }
        }
      };
    });
  }, []);

  const value: AppCtx = {
    mode,
    dataset,
    load,
    reload,
    state,
    update,
    persist,
    route,
    navigate,
    jobsByKey,
    appsByJob,
    scores,
    filters,
    setFilters,
    sort,
    setSort,
    page,
    setPage,
    openJobKey,
    openJob: setOpenJobKey,
    serverConfig,
    refreshConfig,
    actionsRuns,
    refreshActions,
    toggleSave,
    setNote,
    upsertApplication,
    moveApplication
  };

  return (
    <Ctx.Provider value={value}>
      <RunProvider mode={mode} onFinished={reload}>
        {children}
      </RunProvider>
    </Ctx.Provider>
  );
}

/** Polls the local server for the active run. Only real pipeline state is shown. */
function RunProvider({ mode, onFinished, children }: { mode: Mode | null; onFinished: () => void; children: ReactNode }) {
  const { toast } = useToast();
  const [live, setLive] = useState<LiveRun | null>(null);
  const [lastFinished, setLastFinished] = useState<LiveRun | null>(null);
  const liveRef = useRef<LiveRun | null>(null);
  const timer = useRef<number | null>(null);
  const finishedCb = useRef(onFinished);
  finishedCb.current = onFinished;

  const poll = useCallback(async () => {
    if (mode !== 'server') return;
    if (timer.current) window.clearTimeout(timer.current);
    let next = 6000;
    try {
      const { current } = await serverApi.getRuns();
      const prev = liveRef.current;
      if (current) {
        next = 1500;
        liveRef.current = current;
        setLive(current);
      } else if (prev) {
        liveRef.current = null;
        setLive(null);
        try {
          const done = await serverApi.getRun(prev.id, Number.MAX_SAFE_INTEGER);
          setLastFinished(done);
          if (done.status === 'failed') toast({ tone: 'error', title: 'Scrape failed', body: done.error || 'See the execution log for details.' });
          else toast({ tone: 'success', title: 'Scrape finished', body: `${done.newJobs ?? done.result?.newJobs ?? 0} new jobs collected` });
        } catch {
          // run details unavailable; still refresh data
        }
        finishedCb.current();
      }
    } catch {
      next = 15000;
    }
    timer.current = window.setTimeout(poll, next);
  }, [mode, toast]);

  useEffect(() => {
    poll();
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [poll]);

  const value = useMemo(() => ({ live, lastFinished, poll }), [live, lastFinished, poll]);
  return <RunCtx.Provider value={value}>{children}</RunCtx.Provider>;
}
