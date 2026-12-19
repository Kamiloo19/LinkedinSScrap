import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bell,
  Bookmark,
  ChartColumn,
  CheckCircle2,
  ChevronsLeft,
  ChevronsRight,
  Crosshair,
  Database,
  LayoutDashboard,
  Menu,
  RefreshCw,
  ScanSearch,
  Search,
  Settings as SettingsIcon,
  SquareKanban,
  Sparkles,
  TriangleAlert,
  X,
  CircleAlert,
  Info,
  CalendarClock,
  Github,
  Server
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useApp, useRun, useToast, type Route } from '../store';
import { latestExportMs } from '../lib/analytics';
import { fmtDateTime, fmtRelative } from '../lib/format';
import { cx, IconButton, Popover } from './ui';

type Icon = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
export const NAV: { id: Route; label: string; icon: Icon }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'explorer', label: 'Job Explorer', icon: ScanSearch },
  { id: 'campaigns', label: 'Search Campaigns', icon: Crosshair },
  { id: 'saved', label: 'Saved Jobs', icon: Bookmark },
  { id: 'tracker', label: 'Application Tracker', icon: SquareKanban },
  { id: 'analytics', label: 'Analytics', icon: ChartColumn },
  { id: 'scraper', label: 'Scraper Activity', icon: Activity },
  { id: 'data', label: 'Data Management', icon: Database },
  { id: 'settings', label: 'Settings', icon: SettingsIcon }
];

export function Sigil({ size = 30 }: { size?: number }) {
  // Original geometric mark: a hex housing, a rotating ring of six vanes and a charged core.
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="flex-none">
      <path d="M20 2.5l15.2 8.75v17.5L20 37.5 4.8 28.75v-17.5z" fill="#0D1117" stroke="#B8925A" strokeWidth="1.2" />
      <path d="M20 7.5l10.8 6.25v12.5L20 32.5 9.2 26.25v-12.5z" fill="none" stroke="rgba(0,229,255,0.45)" strokeWidth="0.9" />
      <g stroke="#00E5FF" strokeWidth="1.3" strokeLinecap="round" className="origin-center">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <line key={a} x1="20" y1="13" x2="20" y2="15.5" transform={`rotate(${a} 20 20)`} />
        ))}
      </g>
      <circle cx="20" cy="20" r="3.6" fill="#A8FF60" />
      <circle cx="20" cy="20" r="6.5" fill="none" stroke="rgba(168,255,96,0.35)" strokeWidth="0.8" />
    </svg>
  );
}

function NavList({ collapsed, onPick }: { collapsed: boolean; onPick?: () => void }) {
  const { route, navigate, state } = useApp();
  const { live } = useRun();
  const counts: Partial<Record<Route, number>> = {
    saved: Object.keys(state.saved).length,
    tracker: Object.values(state.applications).filter((a) => a.status !== 'Archived' && a.status !== 'Rejected').length
  };
  return (
    <nav className="flex flex-col gap-0.5 px-2" aria-label="Main">
      {NAV.map((n) => {
        const active = route === n.id;
        const I = n.icon;
        return (
          <a
            key={n.id}
            href={`#/${n.id}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(n.id);
              onPick?.();
            }}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'group relative flex items-center gap-3 h-9.5 rounded-[4px] transition-colors',
              collapsed ? 'justify-center px-0' : 'px-3',
              active ? 'text-tx bg-cyan/[0.07]' : 'text-tx-2 hover:text-tx hover:bg-white/[0.035]'
            )}
          >
            {active && (
              <motion.span
                layoutId="nav-active"
                className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded bg-cyan shadow-[0_0_10px_rgba(0,229,255,0.9)]"
                transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
              />
            )}
            <I size={17} strokeWidth={1.7} className={cx('flex-none', active && 'text-cyan drop-shadow-[0_0_6px_rgba(0,229,255,0.6)]')} />
            {!collapsed && <span className="text-[13px] truncate">{n.label}</span>}
            {!collapsed && n.id === 'scraper' && live && <span className="ml-auto beacon live bg-cyan text-cyan" />}
            {!collapsed && counts[n.id] ? <span className="ml-auto num text-[11px] text-tx-3">{counts[n.id]}</span> : null}
            {collapsed && (
              <span className="pointer-events-none absolute left-full ml-3 px-2 py-1 rounded-[3px] bg-ink-900 border border-line-2 text-[12px] text-tx whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 transition-all z-50 shadow-xl">
                {n.label}
              </span>
            )}
          </a>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={cx('flex items-center gap-3 h-16 flex-none', collapsed ? 'justify-center' : 'px-4')}>
      <Sigil size={collapsed ? 30 : 32} />
      {!collapsed && (
        <div className="leading-none min-w-0">
          <div className="font-display text-[17px] font-bold tracking-[0.18em] text-tx">ARCANE</div>
          <div className="mt-1 text-[11px] text-brass tracking-[0.06em]">Job Intelligence</div>
        </div>
      )}
    </div>
  );
}

function SourceCard({ collapsed }: { collapsed: boolean }) {
  const { mode, dataset, persist } = useApp();
  if (collapsed) return null;
  const persistLabel = { idle: '', saving: 'Saving…', saved: 'Saved to server', local: 'Saved in this browser', error: 'Server save failed — kept locally' }[persist];
  return (
    <div className="mx-3 mb-3 plate-flat px-3 py-2.5 text-[11.5px] leading-relaxed">
      <div className="flex items-center gap-2 text-tx-2">
        {mode === 'server' ? <Server size={13} className="text-toxic" /> : <Github size={13} className="text-violet" />}
        <span className="text-tx">{mode === 'server' ? 'Local server' : mode === 'github' ? 'GitHub mirror' : 'Connecting…'}</span>
      </div>
      {dataset && (
        <div className="font-mono text-[10.5px] text-tx-3 mt-1">
          {dataset.files.length} exports / {dataset.jobs.length.toLocaleString()} jobs
        </div>
      )}
      {persistLabel && <div className={cx('mt-0.5', persist === 'error' ? 'text-amber' : 'text-tx-3')}>{persistLabel}</div>}
    </div>
  );
}

export function Sidebar({ mobileOpen, onMobileClose }: { mobileOpen: boolean; onMobileClose: () => void }) {
  const { state, update } = useApp();
  const collapsed = state.sidebarCollapsed;
  return (
    <>
      <aside
        className={cx(
          'hidden lg:flex flex-col flex-none relative z-20 border-r border-line bg-ink-900/70 backdrop-blur-md transition-[width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]',
          collapsed ? 'w-[68px]' : 'w-[244px]'
        )}
      >
        <Brand collapsed={collapsed} />
        <div className="h-px mx-4 bg-gradient-to-r from-transparent via-brass/40 to-transparent mb-3" />
        <div className="flex-1 overflow-y-auto overflow-x-visible">
          <NavList collapsed={collapsed} />
        </div>
        <SourceCard collapsed={collapsed} />
        <div className={cx('flex border-t border-line h-11 items-center', collapsed ? 'justify-center' : 'px-3')}>
          <IconButton
            icon={collapsed ? ChevronsRight : ChevronsLeft}
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            size="sm"
            onClick={() => update((s) => ({ ...s, sidebarCollapsed: !s.sidebarCollapsed }))}
          />
        </div>
      </aside>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div key="nav-backdrop" className="lg:hidden fixed inset-0 z-40 bg-ink-950/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onMobileClose} />
        )}
        {mobileOpen && (
          <motion.aside
            key="nav-panel"
            className="lg:hidden fixed left-0 top-0 bottom-0 z-50 w-[270px] flex flex-col bg-ink-900 border-r border-line-2"
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div className="flex items-center pr-2">
              <Brand collapsed={false} />
              <IconButton icon={X} label="Close menu" className="ml-auto" onClick={onMobileClose} />
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavList collapsed={false} onPick={onMobileClose} />
            </div>
            <SourceCard collapsed={false} />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}

function StatusPill() {
  const { mode, actionsRuns, navigate } = useApp();
  const { live } = useRun();
  let tone = 'text-tx-3 bg-tx-3';
  let label = 'Connecting';
  let isLive = false;
  if (mode === 'server') {
    if (live) {
      tone = 'text-cyan bg-cyan';
      label = `Running ${Math.round((live.progress?.value || 0) * 100)}%`;
      isLive = true;
    } else {
      tone = 'text-toxic bg-toxic';
      label = 'Scraper idle';
    }
  } else if (mode === 'github') {
    const last = actionsRuns.runs[0];
    if (!actionsRuns.loaded) label = 'Checking Actions';
    else if (!last) label = actionsRuns.error ? 'Actions unavailable' : 'No workflow runs';
    else if (last.status !== 'completed') {
      tone = 'text-cyan bg-cyan';
      label = 'Running on GitHub';
      isLive = true;
    } else if (last.conclusion === 'success') {
      tone = 'text-toxic bg-toxic';
      label = 'Last run succeeded';
    } else {
      tone = 'text-crimson bg-crimson';
      label = `Last run ${last.conclusion || 'ended'}`;
    }
  }
  return (
    <button
      type="button"
      onClick={() => navigate('scraper')}
      className="hidden md:inline-flex items-center gap-2 h-8 px-3 rounded-full border border-line bg-ink-900/60 hover:border-line-2 cursor-pointer"
      title="Open Scraper Activity"
    >
      <span className={cx('beacon', tone, isLive && 'live')} />
      <span className="font-mono text-[11px] text-tx-2">{label}</span>
    </button>
  );
}

interface Note {
  id: string;
  tone: 'info' | 'warn' | 'error' | 'success';
  title: string;
  body: string;
  action?: () => void;
}

function Notifications() {
  const { state, update, dataset, navigate, setFilters, load } = useApp();
  const { lastFinished } = useRun();
  const notes = useMemo(() => {
    const out: Note[] = [];
    const now = Date.now();
    if (load.phase === 'error') out.push({ id: `load:${load.message}`, tone: 'error', title: 'Data could not be loaded', body: load.message || '' });
    if (state.settings.notifyFollowUps) {
      for (const a of Object.values(state.applications)) {
        if (!a.followUpAt || ['Rejected', 'Archived', 'Offer'].includes(a.status)) continue;
        const t = Date.parse(a.followUpAt);
        if (t <= now + 86_400_000)
          out.push({
            id: `followup:${a.id}:${a.followUpAt}`,
            tone: t < now ? 'warn' : 'info',
            title: t < now ? 'Follow-up overdue' : 'Follow-up due soon',
            body: `${a.title || 'Untitled'} at ${a.company || 'unknown company'}, ${fmtRelative(t)}`,
            action: () => navigate('tracker')
          });
      }
    }
    if (state.settings.notifyNewJobs && dataset && state.previousVisitAt) {
      const since = Date.parse(state.previousVisitAt);
      const n = dataset.jobs.filter((j) => (j.scrapedAtMs || 0) > since).length;
      if (n > 0)
        out.push({
          id: `newjobs:${state.previousVisitAt}`,
          tone: 'success',
          title: `${n.toLocaleString()} jobs collected since your last visit`,
          body: `Last visit ${fmtDateTime(since)}`,
          action: () => {
            setFilters((f) => ({ ...f, collectedFrom: new Date(since).toISOString().slice(0, 10) }));
            navigate('explorer');
          }
        });
    }
    if (state.settings.notifyRuns && lastFinished)
      out.push({
        id: `run:${lastFinished.id}`,
        tone: lastFinished.status === 'failed' ? 'error' : 'success',
        title: lastFinished.status === 'failed' ? 'Scrape failed' : 'Scrape finished',
        body: lastFinished.status === 'failed' ? lastFinished.error || 'See logs' : `${lastFinished.result?.newJobs ?? 0} new jobs`,
        action: () => navigate('scraper')
      });
    return out.filter((n) => !state.dismissedNotifications.includes(n.id));
  }, [state.applications, state.settings, state.previousVisitAt, state.dismissedNotifications, dataset, lastFinished, load, navigate, setFilters]);

  const dismiss = (id: string) => update((s) => ({ ...s, dismissedNotifications: [...s.dismissedNotifications, id].slice(-300) }));
  const ICONS = { info: Info, warn: TriangleAlert, error: CircleAlert, success: CheckCircle2 };
  const COLORS = { info: 'text-cyan', warn: 'text-amber', error: 'text-crimson', success: 'text-toxic' };

  return (
    <Popover
      align="right"
      width={340}
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Notifications${notes.length ? ` (${notes.length})` : ''}`}
          aria-expanded={open}
          className="relative w-8.5 h-8.5 grid place-items-center rounded-[4px] text-tx-2 hover:text-tx hover:bg-white/5 cursor-pointer"
        >
          <Bell size={16} strokeWidth={1.8} />
          {notes.length > 0 && (
            <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-violet text-[10px] font-semibold text-white grid place-items-center num">{notes.length}</span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center px-2 py-1.5">
            <span className="font-display text-[13px] font-semibold">Notifications</span>
            {notes.length > 0 && (
              <button type="button" className="ml-auto text-[11.5px] text-tx-3 hover:text-cyan cursor-pointer" onClick={() => notes.forEach((n) => dismiss(n.id))}>
                Dismiss all
              </button>
            )}
          </div>
          {notes.length === 0 ? (
            <div className="px-2 py-6 text-center text-[12px] text-tx-3">
              <CalendarClock size={18} className="mx-auto mb-2 text-tx-3" />
              Nothing needs your attention. Follow-up reminders and new collections appear here.
            </div>
          ) : (
            <ul className="flex flex-col gap-1 max-h-[360px] overflow-y-auto">
              {notes.map((n) => {
                const I = ICONS[n.tone];
                return (
                  <li key={n.id} className="group flex gap-2.5 p-2 rounded-[3px] hover:bg-white/4">
                    <I size={15} className={cx('mt-0.5 flex-none', COLORS[n.tone])} />
                    <button
                      type="button"
                      className="flex-1 min-w-0 text-left cursor-pointer"
                      onClick={() => {
                        n.action?.();
                        close();
                      }}
                    >
                      <div className="text-[12.5px] text-tx">{n.title}</div>
                      <div className="text-[11.5px] text-tx-3 truncate">{n.body}</div>
                    </button>
                    <IconButton icon={X} label="Dismiss" size="sm" className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => dismiss(n.id)} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Popover>
  );
}

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { route, dataset, reload, load, setFilters, navigate, filters, state, update, mode } = useApp();
  const title = NAV.find((n) => n.id === route)?.label || '';
  const [q, setQ] = useState(filters.q);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = latestExportMs(dataset);
  useEffect(() => setQ(filters.q), [filters.q]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/input|textarea|select/i.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return (
    <header className="relative z-10 flex items-center gap-3 h-14 px-3 sm:px-5 border-b border-line bg-ink-900/55 backdrop-blur-md flex-none">
      <IconButton icon={Menu} label="Open menu" className="lg:hidden" onClick={onMenu} />
      <h1 className="font-display text-[17px] font-semibold tracking-tight truncate min-w-0">{title}</h1>
      <form
        className="relative ml-2 sm:ml-6 flex-1 max-w-[420px]"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters((f) => ({ ...f, q }));
          navigate('explorer');
          inputRef.current?.blur();
        }}
      >
        <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-tx-3 pointer-events-none" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search jobs, companies, skills"
          aria-label="Search all jobs"
          className="field !h-8.5 !pl-8 !pr-9 !bg-ink-950/70"
        />
        <kbd className="hidden sm:block absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-tx-3 border border-line-2 rounded px-1.5 py-px">/</kbd>
      </form>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
        <StatusPill />
        <div className="hidden xl:flex flex-col items-end leading-tight" title={latest ? `Newest export file: ${fmtDateTime(latest)}${dataset ? `\nLoaded ${fmtDateTime(dataset.loadedAt)}` : ''}` : undefined}>
          <span className="text-[10.5px] text-tx-3">Latest export</span>
          <span className="font-mono text-[11px] text-tx-2">{latest ? fmtRelative(latest) : '—'}</span>
        </div>
        <IconButton icon={RefreshCw} label="Reload data" onClick={() => reload()} className={load.phase === 'loading' ? 'animate-spin' : ''} disabled={load.phase === 'loading'} />
        <IconButton
          icon={Sparkles}
          label={state.settings.ambient ? 'Turn ambient effects off' : 'Turn ambient effects on'}
          active={state.settings.ambient}
          tone="toxic"
          className="hidden sm:inline-grid"
          onClick={() => update((s) => ({ ...s, settings: { ...s.settings, ambient: !s.settings.ambient } }))}
        />
        <Notifications />
        <button
          type="button"
          onClick={() => navigate('settings')}
          className="hidden sm:flex items-center gap-2 h-8.5 pl-1 pr-2.5 rounded-full border border-line hover:border-line-2 cursor-pointer"
          title="Settings and profile"
        >
          <span className="w-6.5 h-6.5 rounded-full grid place-items-center bg-gradient-to-br from-violet/50 to-cyan/30 border border-white/10">
            <Sigil size={16} />
          </span>
          <span className="text-[12px] text-tx-2">{mode === 'server' ? 'Local' : 'Mirror'}</span>
        </button>
      </div>
    </header>
  );
}

export function Atmosphere() {
  const motes = useMemo(
    () => Array.from({ length: 14 }, (_, i) => ({ left: `${(i * 7.3 + 3) % 100}%`, dur: 24 + ((i * 7) % 18), delay: -((i * 5.7) % 30) })),
    []
  );
  return (
    <div className="atmosphere" aria-hidden>
      <div className="fog" />
      {motes.map((m, i) => (
        <span key={i} className="mote" style={{ left: m.left, animationDuration: `${m.dur}s`, animationDelay: `${m.delay}s` }} />
      ))}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismiss } = useToast();
  const ICONS = { info: Info, warn: TriangleAlert, error: CircleAlert, success: CheckCircle2 };
  const COLORS = { info: 'text-cyan', warn: 'text-amber', error: 'text-crimson', success: 'text-toxic' };
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)]" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const I = ICONS[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.2 }}
              className="plate !bg-plate flex gap-3 p-3"
            >
              <I size={16} className={cx('flex-none mt-0.5', COLORS[t.tone])} />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] text-tx">{t.title}</div>
                {t.body && <div className="text-[12px] text-tx-2 mt-0.5 break-words">{t.body}</div>}
              </div>
              <IconButton icon={X} label="Dismiss" size="sm" onClick={() => dismiss(t.id)} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
