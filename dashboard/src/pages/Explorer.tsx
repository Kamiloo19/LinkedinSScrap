import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BookmarkMinus,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Download,
  ExternalLink,
  FilterX,
  ListFilter,
  Save,
  SearchX,
  SlidersHorizontal,
  SquareKanban,
  Star,
  Trash2,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp, useToast, type SortKey } from '../store';
import { NoDataYet } from '../components/Page';
import { Badge, Button, Chip, cx, Drawer, EmptyState, Field, IconButton, MenuItem, Modal, Popover, TagInput, Unavailable } from '../components/ui';
import { ALL_COLUMNS, type ColumnId } from '../lib/defaults';
import { activeFilterCount, applyFilters, EMPTY_FILTERS } from '../lib/filters';
import { countBy, countMany, SENIORITY_ORDER } from '../lib/analytics';
import { DOMAINS, FINANCE_DOMAINS } from '../lib/domains';
import { download, jobsToLegacyCsv, jobToJson, stamp } from '../lib/exporters';
import { fmtDate, fmtListed, fmtListedShort, fmtNum, fmtRelative, skillLabel, uid } from '../lib/format';
import { STAGES, type EmploymentType, type Filters, type Job, type Seniority, type WorkMode } from '../lib/types';

const WORK_MODES: WorkMode[] = ['Remote', 'Hybrid', 'On-site', 'Not stated'];
const EMPLOYMENT: EmploymentType[] = ['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship', 'Not stated'];
const PAGE_SIZES = [25, 50, 100, 200];

export default function Explorer() {
  const app = useApp();
  const { dataset, filters, setFilters, sort, setSort, page, setPage, state, update, appsByJob, scores, openJob, openJobKey, toggleSave, upsertApplication } = app;
  const { toast } = useToast();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [focusIdx, setFocusIdx] = useState(0);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [showFilters, setShowFilters] = useState(() => window.innerWidth >= 1700);
  const [tableFocused, setTableFocused] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);
  const pageSize = state.settings.pageSize;
  const visible = new Set(state.settings.visibleColumns);
  const cols = ALL_COLUMNS.filter((c) => (c.id === 'match' ? visible.has('match') && !!scores : visible.has(c.id) || ('required' in c && c.required)));

  const scoreOf = useMemo(() => (scores ? (j: Job) => scores.get(j.key)?.score ?? null : undefined), [scores]);
  const filtered = useMemo(
    () => (dataset ? applyFilters(dataset.jobs, filters, { saved: state.saved, appsByJob, score: scoreOf }) : []),
    [dataset, filters, state.saved, appsByJob, scoreOf]
  );
  const sorted = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    const statusRank = (j: Job) => {
      const a = appsByJob.get(j.key);
      return a ? STAGES.indexOf(a.status) : state.saved[j.key] ? -1 : -2;
    };
    const get: Record<SortKey, (j: Job) => string | number> = {
      title: (j) => j.title.toLowerCase(),
      company: (j) => j.company.toLowerCase(),
      location: (j) => j.location.toLowerCase(),
      employmentType: (j) => EMPLOYMENT.indexOf(j.employmentType),
      seniority: (j) => SENIORITY_ORDER.indexOf(j.seniority),
      listedAt: (j) => j.listedAtMs ?? -Infinity,
      scrapedAt: (j) => j.scrapedAtMs ?? -Infinity,
      source: (j) => j.source,
      match: (j) => scores?.get(j.key)?.score ?? -1,
      status: statusRank
    };
    const f = get[sort.key];
    return [...filtered].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      if (x < y) return -dir;
      if (x > y) return dir;
      return (b.scrapedAtMs || 0) - (a.scrapedAtMs || 0);
    });
  }, [filtered, sort, scores, appsByJob, state.saved]);

  const nActive = activeFilterCount(filters);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const rows = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);
  useEffect(() => setFocusIdx(0), [safePage, filters, sort]);
  useEffect(() => {
    tableRef.current?.querySelector(`[data-row="${focusIdx}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [focusIdx]);

  if (!dataset) return null;
  if (!dataset.jobs.length) return <NoDataYet />;

  const toggleSort = (key: SortKey) =>
    setSort(sort.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: ['title', 'company', 'location', 'source'].includes(key) ? 'asc' : 'desc' });
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.key));
  const someOnPage = rows.some((r) => selected.has(r.key));
  const selectedJobs = () => sorted.filter((j) => selected.has(j.key));

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox') return;
    const job = rows[focusIdx];
    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      setFocusIdx((i) => Math.min(rows.length - 1, i + 1));
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      setFocusIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && job) {
      e.preventDefault();
      openJob(job.key);
    } else if (e.key === 's' && job) {
      toggleSave(job);
    } else if (e.key === 'x' && job) {
      setSelected((s) => toggleSet(s, job.key));
    } else if (e.key === 'ArrowRight' && safePage < pages - 1) setPage(safePage + 1);
    else if (e.key === 'ArrowLeft' && safePage > 0) setPage(safePage - 1);
  };

  const exportRows = (jobs: Job[], fmt: 'csv' | 'json', label: string) => {
    if (fmt === 'csv') download(`linkedin-jobs-${label}-${stamp()}.csv`, jobsToLegacyCsv(jobs, state.settings.exportBom));
    else download(`linkedin-jobs-${label}-${stamp()}.json`, JSON.stringify(jobs.map((j) => jobToJson(j)), null, 2), 'application/json');
    toast({ tone: 'success', title: `Exported ${fmtNum(jobs.length)} jobs`, body: fmt === 'csv' ? 'Same columns as the scraper CSV.' : 'JSON with inferred fields.' });
  };

  const filterPanel = <FilterPanel />;

  return (
    <div className="flex h-full min-h-[calc(100vh-56px)]">
      {showFilters && <aside className="hidden xl:block w-[290px] flex-none border-r border-line bg-ink-900/35 overflow-y-auto">{filterPanel}</aside>}
      <Drawer open={mobileFilters} onClose={() => setMobileFilters(false)} side="left" width={340} label="Filters">
        <div className="flex items-center px-4 h-14 border-b border-line">
          <span className="font-display font-semibold">Filters</span>
          <IconButton icon={X} label="Close filters" className="ml-auto" onClick={() => setMobileFilters(false)} />
        </div>
        <div className="flex-1 overflow-y-auto">{filterPanel}</div>
      </Drawer>

      <div className="flex-1 min-w-0 flex flex-col px-3 sm:px-5 py-4 gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={SlidersHorizontal} className="xl:hidden" onClick={() => setMobileFilters(true)}>
            Filters{nActive ? ` (${nActive})` : ''}
          </Button>
          <Button
            icon={ListFilter}
            variant={showFilters ? 'primary' : 'secondary'}
            className="hidden xl:inline-flex"
            aria-pressed={showFilters}
            onClick={() => setShowFilters((s) => !s)}
          >
            Filters{nActive ? ` (${nActive})` : ''}
          </Button>
          <div className="relative flex-1 min-w-[200px] max-w-[460px]">
            <input
              className="field !h-8.5"
              placeholder="Search title, company, location or skill"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              aria-label="Search jobs"
            />
          </div>
          <div className="text-[12.5px] text-tx-2 num" aria-live="polite">
            <span className="text-tx font-medium">{fmtNum(sorted.length)}</span> of {fmtNum(dataset.jobs.length)} jobs
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <PresetsMenu />
            <ColumnsMenu />
            <Popover
              align="right"
              width={230}
              trigger={({ toggle }) => (
                <Button icon={Download} onClick={toggle}>
                  Export
                </Button>
              )}
            >
              {(close) => (
                <>
                  <div className="px-2.5 py-1.5 text-[11.5px] text-tx-3">{fmtNum(sorted.length)} filtered jobs</div>
                  <MenuItem onClick={() => { exportRows(sorted, 'csv', 'filtered'); close(); }}>Filtered results as CSV</MenuItem>
                  <MenuItem onClick={() => { exportRows(sorted, 'json', 'filtered'); close(); }}>Filtered results as JSON</MenuItem>
                  <MenuItem disabled={!selected.size} onClick={() => { exportRows(selectedJobs(), 'csv', 'selected'); close(); }}>
                    Selected ({selected.size}) as CSV
                  </MenuItem>
                </>
              )}
            </Popover>
          </div>
        </div>

        <ActiveFilterChips />

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-[4px] border border-violet/40 bg-violet/8">
            <span className="text-[12.5px] text-tx num">{selected.size} selected</span>
            <Button size="sm" icon={Bookmark} onClick={() => {
              const jobs = selectedJobs();
              update((s) => {
                const saved = { ...s.saved };
                for (const j of jobs) if (!saved[j.key]) saved[j.key] = { savedAt: new Date().toISOString(), tags: [], priority: 'medium', snapshot: { title: j.title, company: j.company, location: j.location, link: j.link, listedAt: j.listedAt, scrapedAt: j.scrapedAt } };
                return { ...s, saved };
              });
              toast({ tone: 'success', title: `Saved ${jobs.length} jobs` });
            }}>
              Save
            </Button>
            <Button size="sm" icon={BookmarkMinus} onClick={() => {
              update((s) => {
                const saved = { ...s.saved };
                for (const k of selected) delete saved[k];
                return { ...s, saved };
              });
              toast({ tone: 'success', title: 'Removed from saved jobs' });
            }}>
              Unsave
            </Button>
            <Button size="sm" icon={SquareKanban} onClick={() => {
              const jobs = selectedJobs().filter((j) => !appsByJob.has(j.key));
              jobs.forEach((j) => upsertApplication(j, { status: 'Discovered' }));
              toast({ tone: 'success', title: `Added ${jobs.length} jobs to the tracker`, body: jobs.length < selected.size ? 'Jobs already in the tracker were skipped.' : undefined });
            }}>
              Add to tracker
            </Button>
            <Button size="sm" icon={Download} onClick={() => exportRows(selectedJobs(), 'csv', 'selected')}>
              Export
            </Button>
            <Button size="sm" variant="ghost" icon={X} className="ml-auto" onClick={() => setSelected(new Set())}>
              Clear selection
            </Button>
          </div>
        )}

        {sorted.length === 0 ? (
          <div className="plate">
            <EmptyState
              icon={SearchX}
              title="No jobs match these filters"
              body="Remove a filter or broaden the search to see results."
              action={<Button icon={FilterX} onClick={() => setFilters(EMPTY_FILTERS)}>Clear all filters</Button>}
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div
              ref={tableRef}
              tabIndex={0}
              onKeyDown={onKey}
              onFocus={() => setTableFocused(true)}
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setTableFocused(false)}
              role="grid"
              aria-label="Jobs. Arrow keys or j and k to move, Enter to open, s to save, x to select."
              aria-rowcount={sorted.length}
              className="hidden md:block plate !p-0 overflow-auto flex-1 min-h-[360px] max-h-[calc(100vh-250px)] focus-visible:outline-offset-0"
            >
              <table className="jt">
                <thead>
                  <tr>
                    <th className="w-10 pl-3">
                      <input
                        type="checkbox"
                        className="check"
                        aria-label="Select all on this page"
                        checked={allOnPage}
                        ref={(el) => {
                          if (el) el.indeterminate = !allOnPage && someOnPage;
                        }}
                        onChange={() =>
                          setSelected((s) => {
                            const n = new Set(s);
                            rows.forEach((r) => (allOnPage ? n.delete(r.key) : n.add(r.key)));
                            return n;
                          })
                        }
                      />
                    </th>
                    {cols.map((c) => (
                      <th key={c.id} className="px-2.5" aria-sort={sort.key === c.id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" className="inline-flex items-center gap-1 hover:text-tx cursor-pointer" onClick={() => toggleSort(c.id as SortKey)}>
                          {c.label}
                          {sort.key === c.id ? (sort.dir === 'asc' ? <ArrowUp size={12} className="text-cyan" /> : <ArrowDown size={12} className="text-cyan" />) : <ArrowUpDown size={11} className="opacity-40" />}
                        </button>
                      </th>
                    ))}
                    <th className="pr-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((j, i) => (
                    <Row
                      key={j.key}
                      job={j}
                      index={i}
                      cols={cols.map((c) => c.id)}
                      focused={tableFocused && i === focusIdx}
                      active={openJobKey === j.key}
                      selected={selected.has(j.key)}
                      onSelect={() => setSelected((s) => toggleSet(s, j.key))}
                      onOpen={() => {
                        setFocusIdx(i);
                        openJob(j.key);
                      }}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="md:hidden flex flex-col gap-2">
              {rows.map((j) => (
                <MobileCard key={j.key} job={j} />
              ))}
            </ul>

            <Pagination total={sorted.length} page={safePage} pages={pages} pageSize={pageSize} setPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

function toggleSet(s: Set<string>, k: string) {
  const n = new Set(s);
  if (n.has(k)) n.delete(k);
  else n.add(k);
  return n;
}

function StatusCell({ job }: { job: Job }) {
  const { appsByJob, state } = useApp();
  const app = appsByJob.get(job.key);
  if (app) return <Badge tone={app.status === 'Rejected' ? 'crimson' : app.status === 'Offer' ? 'toxic' : app.status === 'Archived' ? 'neutral' : 'cyan'}>{app.status}</Badge>;
  if (state.saved[job.key]) return <Badge tone="violet">Saved</Badge>;
  return <span className="text-tx-3 text-[12px]">New</span>;
}

function MatchCell({ job }: { job: Job }) {
  const { scores } = useApp();
  const r = scores?.get(job.key);
  if (!r || r.score === null) return <span className="text-tx-3">—</span>;
  const tone = r.score >= 75 ? 'bg-toxic' : r.score >= 50 ? 'bg-cyan' : 'bg-tx-3';
  return (
    <span className="inline-flex items-center gap-2" title={r.components.map((c) => `${c.label}: ${c.reason}`).join('\n')}>
      <span className="w-10 h-1.5 rounded-full bg-white/6 overflow-hidden">
        <span className={cx('block h-full rounded-full', tone)} style={{ width: `${r.score}%` }} />
      </span>
      <span className="num text-[12px] text-tx-2 w-6">{r.score}</span>
    </span>
  );
}

function Row({ job, index, cols, focused, active, selected, onSelect, onOpen }: { job: Job; index: number; cols: ColumnId[]; focused: boolean; active: boolean; selected: boolean; onSelect: () => void; onOpen: () => void }) {
  const { state, toggleSave } = useApp();
  const saved = !!state.saved[job.key];
  const cell: Record<ColumnId, ReactNode> = {
    title: (
      <div className="min-w-0">
        <div className="truncate text-tx font-medium" title={job.title}>{job.title || 'Untitled'}</div>
        {state.settings.density === 'comfortable' && job.techStack.length > 0 && (
          <div className="truncate text-[11.5px] text-tx-3">{job.techStack.slice(0, 5).map(skillLabel).join(', ')}</div>
        )}
      </div>
    ),
    company: <div className="max-w-[160px] truncate text-tx-2" title={job.company}>{job.company}</div>,
    location: <div className="max-w-[170px] truncate text-tx-2" title={job.location}>{job.location}</div>,
    employmentType: job.employmentType === 'Not stated' ? <span className="text-tx-3" title="Not stated in the title">—</span> : <span className="text-tx-2 whitespace-nowrap">{job.employmentType}</span>,
    seniority: job.seniority === 'Not stated' ? <span className="text-tx-3" title="Not stated in the title">—</span> : <span className="text-tx-2 whitespace-nowrap">{job.seniority}</span>,
    listedAt: <span className="num text-tx-2 whitespace-nowrap" title={fmtListed(job.listedAt)}>{fmtListedShort(job.listedAt)}</span>,
    scrapedAt: <span className="num text-tx-2 whitespace-nowrap" title={job.scrapedAt || ''}>{fmtRelative(job.scrapedAtMs)}</span>,
    source: <span className="font-mono text-[11px] text-tx-3 whitespace-nowrap">{job.source}</span>,
    match: <MatchCell job={job} />,
    status: <StatusCell job={job} />
  };
  return (
    <tr
      data-row={index}
      data-active={active || focused ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      aria-selected={selected}
      onClick={onOpen}
      className="cursor-pointer"
    >
      <td className="pl-3" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" className="check" checked={selected} onChange={onSelect} aria-label={`Select ${job.title}`} tabIndex={-1} />
      </td>
      {cols.map((c) => (
        <td key={c} className={c === 'title' ? 'px-2.5 w-full max-w-0 min-w-[200px]' : 'px-2.5'}>
          {cell[c]}
        </td>
      ))}
      <td className="pr-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-end gap-0.5">
          <IconButton size="sm" icon={saved ? BookmarkCheck : Bookmark} label={saved ? 'Unsave' : 'Save'} active={saved} tone="toxic" onClick={() => toggleSave(job)} tabIndex={-1} />
          <a href={job.link} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-label="Open on LinkedIn" title="Open on LinkedIn" className="w-7 h-7 inline-grid place-items-center rounded-[4px] text-tx-2 hover:text-cyan hover:bg-white/5">
            <ExternalLink size={14} />
          </a>
        </div>
      </td>
    </tr>
  );
}

function MobileCard({ job }: { job: Job }) {
  const { openJob, state, toggleSave } = useApp();
  const saved = !!state.saved[job.key];
  return (
    <li className="plate p-3.5">
      <div className="flex gap-2">
        <button type="button" className="flex-1 min-w-0 text-left cursor-pointer" onClick={() => openJob(job.key)}>
          <div className="text-[14px] text-tx font-medium leading-snug">{job.title}</div>
          <div className="text-[12.5px] text-tx-2 mt-0.5">{job.company}</div>
          <div className="text-[12px] text-tx-3">{job.location}</div>
        </button>
        <IconButton icon={saved ? BookmarkCheck : Bookmark} label={saved ? 'Unsave' : 'Save'} active={saved} tone="toxic" onClick={() => toggleSave(job)} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
        <Badge mono>{fmtListed(job.listedAt)}</Badge>
        {job.seniority !== 'Not stated' && <Badge>{job.seniority}</Badge>}
        {job.workMode !== 'Not stated' && <Badge tone="cyan">{job.workMode}</Badge>}
        <StatusCell job={job} />
      </div>
    </li>
  );
}

function Pagination({ total, page, pages, pageSize, setPage }: { total: number; page: number; pages: number; pageSize: number; setPage: (n: number) => void }) {
  const { update } = useApp();
  return (
    <div className="flex flex-wrap items-center gap-3 text-[12.5px] text-tx-2">
      <span className="num">
        {fmtNum(page * pageSize + 1)}–{fmtNum(Math.min(total, (page + 1) * pageSize))} of {fmtNum(total)}
      </span>
      <label className="flex items-center gap-2">
        <span className="text-tx-3">Rows per page</span>
        <select
          className="field !w-auto !h-7.5 !py-0"
          value={pageSize}
          onChange={(e) => {
            update((s) => ({ ...s, settings: { ...s.settings, pageSize: Number(e.target.value) } }));
            setPage(0);
          }}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <div className="ml-auto flex items-center gap-1">
        <IconButton size="sm" icon={ChevronsLeft} label="First page" disabled={page === 0} onClick={() => setPage(0)} />
        <IconButton size="sm" icon={ChevronLeft} label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)} />
        <span className="num px-2">
          Page {page + 1} of {pages}
        </span>
        <IconButton size="sm" icon={ChevronRight} label="Next page" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} />
        <IconButton size="sm" icon={ChevronsRight} label="Last page" disabled={page >= pages - 1} onClick={() => setPage(pages - 1)} />
      </div>
    </div>
  );
}

function ColumnsMenu() {
  const { state, update, scores } = useApp();
  const visible = new Set(state.settings.visibleColumns);
  return (
    <Popover
      align="right"
      width={230}
      trigger={({ toggle }) => <IconButton icon={Columns3} label="Choose columns" onClick={toggle} />}
    >
      {() => (
        <div className="p-1">
          <div className="px-1.5 pb-1.5 text-[11.5px] text-tx-3">Visible columns</div>
          {ALL_COLUMNS.map((c) => {
            const required = 'required' in c && c.required;
            return (
              <label key={c.id} className={cx('flex items-center gap-2.5 h-8 px-1.5 rounded-[3px] text-[13px] hover:bg-white/4', required ? 'opacity-50' : 'cursor-pointer')}>
                <input
                  type="checkbox"
                  className="check"
                  disabled={required}
                  checked={required || visible.has(c.id)}
                  onChange={() =>
                    update((s) => {
                      const v = new Set(s.settings.visibleColumns);
                      if (v.has(c.id)) v.delete(c.id);
                      else v.add(c.id);
                      return { ...s, settings: { ...s.settings, visibleColumns: ALL_COLUMNS.map((x) => x.id).filter((id) => v.has(id)) } };
                    })
                  }
                />
                <span className="text-tx-2">{c.label}</span>
                {c.id === 'match' && !scores && <span className="ml-auto text-[10.5px] text-tx-3">needs profile</span>}
              </label>
            );
          })}
        </div>
      )}
    </Popover>
  );
}

function PresetsMenu() {
  const { state, update, filters, setFilters } = useApp();
  const { toast } = useToast();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const save = () => {
    if (!name.trim()) return;
    update((s) => ({ ...s, presets: [...s.presets, { id: uid('preset'), name: name.trim(), filters, createdAt: new Date().toISOString() }] }));
    toast({ tone: 'success', title: 'Filter preset saved', body: name.trim() });
    setNaming(false);
    setName('');
  };
  return (
    <>
      <Popover
        align="right"
        width={270}
        trigger={({ toggle }) => (
          <Button icon={Star} onClick={toggle}>
            Presets
          </Button>
        )}
      >
        {(close) => (
          <div>
            <MenuItem icon={Save} disabled={!activeFilterCount(filters)} onClick={() => { setNaming(true); close(); }}>
              Save current filters
            </MenuItem>
            <div className="h-px bg-line my-1" />
            {state.presets.length === 0 ? (
              <div className="px-2.5 py-3 text-[12px] text-tx-3">No presets yet. Set some filters, then save them here.</div>
            ) : (
              state.presets.map((p) => (
                <div key={p.id} className="group flex items-center">
                  <MenuItem onClick={() => { setFilters({ ...EMPTY_FILTERS, ...p.filters }); close(); }}>
                    <span className="truncate">{p.name}</span>
                    <span className="ml-auto text-[11px] text-tx-3 num">{activeFilterCount({ ...EMPTY_FILTERS, ...p.filters })} filters</span>
                  </MenuItem>
                  <IconButton size="sm" icon={Trash2} label={`Delete preset ${p.name}`} onClick={() => update((s) => ({ ...s, presets: s.presets.filter((x) => x.id !== p.id) }))} />
                </div>
              ))
            )}
          </div>
        )}
      </Popover>
      <Modal
        open={naming}
        onClose={() => setNaming(false)}
        title="Save filter preset"
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setNaming(false)}>Cancel</Button>
            <Button variant="primary" onClick={save} disabled={!name.trim()}>Save preset</Button>
          </>
        }
      >
        <Field label="Preset name" hint={`${activeFilterCount(filters)} active filters will be saved.`}>
          <input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="Remote data roles, posted this week" />
        </Field>
      </Modal>
    </>
  );
}

function ActiveFilterChips() {
  const { filters: f, setFilters, state } = useApp();
  const chips: { label: string; clear: (f: Filters) => Filters }[] = [];
  if (f.q) chips.push({ label: `Search: ${f.q}`, clear: (x) => ({ ...x, q: '' }) });
  if (f.title) chips.push({ label: `Title: ${f.title}`, clear: (x) => ({ ...x, title: '' }) });
  if (f.company) chips.push({ label: `Company: ${f.company}`, clear: (x) => ({ ...x, company: '' }) });
  if (f.location) chips.push({ label: `Location: ${f.location}`, clear: (x) => ({ ...x, location: '' }) });
  f.keywords.forEach((k) => chips.push({ label: `Skill: ${skillLabel(k)}`, clear: (x) => ({ ...x, keywords: x.keywords.filter((y) => y !== k) }) }));
  (f.domains || []).forEach((k) => chips.push({ label: `Domain: ${k}`, clear: (x) => ({ ...x, domains: x.domains.filter((y) => y !== k) }) }));
  f.countries.forEach((k) => chips.push({ label: k, clear: (x) => ({ ...x, countries: x.countries.filter((y) => y !== k) }) }));
  f.workModes.forEach((k) => chips.push({ label: k, clear: (x) => ({ ...x, workModes: x.workModes.filter((y) => y !== k) }) }));
  f.employmentTypes.forEach((k) => chips.push({ label: k, clear: (x) => ({ ...x, employmentTypes: x.employmentTypes.filter((y) => y !== k) }) }));
  f.seniorities.forEach((k) => chips.push({ label: k, clear: (x) => ({ ...x, seniorities: x.seniorities.filter((y) => y !== k) }) }));
  if (f.postedWithinDays) chips.push({ label: `Posted ≤ ${f.postedWithinDays}d`, clear: (x) => ({ ...x, postedWithinDays: null }) });
  if (f.collectedFrom || f.collectedTo) chips.push({ label: `Collected ${f.collectedFrom ? fmtDate(f.collectedFrom) : '…'} to ${f.collectedTo ? fmtDate(f.collectedTo) : 'now'}`, clear: (x) => ({ ...x, collectedFrom: '', collectedTo: '' }) });
  f.sources.forEach((k) => chips.push({ label: k, clear: (x) => ({ ...x, sources: x.sources.filter((y) => y !== k) }) }));
  if (f.campaign) chips.push({ label: `Campaign: ${f.campaign === '__none' ? 'none' : state.campaigns.find((c) => c.id === f.campaign)?.name || f.campaign}`, clear: (x) => ({ ...x, campaign: '' }) });
  if (f.saved !== 'any') chips.push({ label: f.saved === 'saved' ? 'Saved only' : 'Not saved', clear: (x) => ({ ...x, saved: 'any' }) });
  if (f.appStatus) chips.push({ label: f.appStatus === 'untracked' ? 'Not in tracker' : `Status: ${f.appStatus}`, clear: (x) => ({ ...x, appStatus: '' }) });
  if (f.minScore) chips.push({ label: `Match ≥ ${f.minScore}`, clear: (x) => ({ ...x, minScore: 0 }) });
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((c, i) => (
        <button
          key={i}
          type="button"
          onClick={() => setFilters(c.clear)}
          className="inline-flex items-center gap-1 h-6.5 pl-2.5 pr-1.5 rounded-full border border-cyan/35 bg-cyan/8 text-[12px] text-cyan hover:border-crimson/50 hover:text-crimson hover:bg-crimson/8 cursor-pointer"
          aria-label={`Remove filter ${c.label}`}
        >
          {c.label}
          <X size={12} />
        </button>
      ))}
      <button type="button" className="text-[12px] text-tx-3 hover:text-tx ml-1 cursor-pointer" onClick={() => setFilters(EMPTY_FILTERS)}>
        Clear all
      </button>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2 border-t border-line pt-3.5 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div className="text-[12px] font-medium text-tx-2" aria-hidden>{title}</div>
      {children}
    </fieldset>
  );
}

function FilterPanel() {
  const { dataset, filters: f, setFilters, state, scores } = useApp();
  const [countryQ, setCountryQ] = useState('');
  const facets = useMemo(() => {
    const jobs = dataset?.jobs || [];
    return {
      countries: countBy(jobs, (j) => j.country || 'Unknown'),
      modes: new Map(countBy(jobs, (j) => j.workMode).map((b) => [b.key, b.value])),
      emp: new Map(countBy(jobs, (j) => j.employmentType).map((b) => [b.key, b.value])),
      sen: new Map(countBy(jobs, (j) => j.seniority).map((b) => [b.key, b.value])),
      sources: countBy(jobs, (j) => j.source, 12),
      domains: new Map(countBy(jobs, (j) => j.domain).map((b) => [b.key, b.value])),
      skills: countMany(jobs, (j) => j.techStack).map((b) => b.key)
    };
  }, [dataset]);
  const set = (patch: Partial<Filters>) => setFilters((x) => ({ ...x, ...patch }));
  const toggle = <T extends string>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const countries = facets.countries.filter((c) => !countryQ || c.key.toLowerCase().includes(countryQ.toLowerCase()));

  return (
    <div className="p-4 flex flex-col gap-3.5">
      <div className="flex items-center">
        <span className="font-display text-[14px] font-semibold">Filters</span>
        {activeFilterCount(f) > 0 && (
          <button type="button" className="ml-auto text-[12px] text-tx-3 hover:text-cyan cursor-pointer" onClick={() => setFilters(EMPTY_FILTERS)}>
            Reset
          </button>
        )}
      </div>
      <Group title="Text">
        <input className="field" placeholder="Job title contains" value={f.title} onChange={(e) => set({ title: e.target.value })} aria-label="Job title contains" />
        <input className="field" placeholder="Company contains" value={f.company} onChange={(e) => set({ company: e.target.value })} aria-label="Company contains" />
        <input className="field" placeholder="Location contains" value={f.location} onChange={(e) => set({ location: e.target.value })} aria-label="Location contains" />
      </Group>
      <Group title="Skills and keywords (all must match)">
        <TagInput value={f.keywords} onChange={(v) => set({ keywords: v.map((x) => x.toLowerCase()) })} placeholder="python, airflow" suggestions={facets.skills} />
      </Group>
      <Group title="Domain">
        <div className="flex flex-wrap gap-1.5">
          {DOMAINS.filter((d) => facets.domains.get(d) || f.domains.includes(d)).map((d) => (
            <Chip key={d} active={f.domains.includes(d)} count={facets.domains.get(d) || 0} onClick={() => set({ domains: toggle(f.domains, d) })}>
              {d}
            </Chip>
          ))}
        </div>
        <button
          type="button"
          className="self-start text-[11.5px] text-tx-3 hover:text-cyan cursor-pointer"
          onClick={() => set({ domains: FINANCE_DOMAINS })}
        >
          All finance and economics domains
        </button>
      </Group>
      <Group title="Country">
        <input className="field !h-7.5" placeholder="Find a country" value={countryQ} onChange={(e) => setCountryQ(e.target.value)} aria-label="Find a country" />
        <div className="max-h-[168px] overflow-y-auto flex flex-col pr-1">
          {countries.slice(0, 80).map((c) => (
            <label key={c.key} className="flex items-center gap-2.5 h-7 text-[12.5px] cursor-pointer hover:text-tx text-tx-2">
              <input type="checkbox" className="check" checked={f.countries.includes(c.key)} onChange={() => set({ countries: toggle(f.countries, c.key) })} />
              <span className="truncate">{c.key}</span>
              <span className="ml-auto num text-[11px] text-tx-3">{c.value.toLocaleString()}</span>
            </label>
          ))}
        </div>
      </Group>
      <Group title="Work mode">
        <div className="flex flex-wrap gap-1.5">
          {WORK_MODES.map((m) => (
            <Chip key={m} active={f.workModes.includes(m)} count={facets.modes.get(m) || 0} onClick={() => set({ workModes: toggle(f.workModes, m) })}>
              {m}
            </Chip>
          ))}
        </div>
      </Group>
      <Group title="Employment type">
        <div className="flex flex-wrap gap-1.5">
          {EMPLOYMENT.map((m) => (
            <Chip key={m} active={f.employmentTypes.includes(m)} count={facets.emp.get(m) || 0} onClick={() => set({ employmentTypes: toggle(f.employmentTypes, m) })}>
              {m}
            </Chip>
          ))}
        </div>
      </Group>
      <Group title="Seniority">
        <div className="flex flex-wrap gap-1.5">
          {SENIORITY_ORDER.map((m) => (
            <Chip key={m} active={f.seniorities.includes(m)} count={facets.sen.get(m) || 0} onClick={() => set({ seniorities: toggle(f.seniorities, m as Seniority) })}>
              {m}
            </Chip>
          ))}
        </div>
      </Group>
      <Group title="Dates">
        <Field label="Posted within">
          <select className="field" value={f.postedWithinDays ?? ''} onChange={(e) => set({ postedWithinDays: e.target.value ? Number(e.target.value) : null })}>
            <option value="">Any time</option>
            <option value="1">1 day</option>
            <option value="3">3 days</option>
            <option value="7">7 days</option>
            <option value="14">14 days</option>
            <option value="30">30 days</option>
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Collected from">
            <input type="date" className="field" value={f.collectedFrom} onChange={(e) => set({ collectedFrom: e.target.value })} />
          </Field>
          <Field label="to">
            <input type="date" className="field" value={f.collectedTo} onChange={(e) => set({ collectedTo: e.target.value })} />
          </Field>
        </div>
      </Group>
      <Group title="Source">
        <div className="flex flex-wrap gap-1.5">
          {facets.sources.map((s) => (
            <Chip key={s.key} active={f.sources.includes(s.key)} count={s.value} onClick={() => set({ sources: toggle(f.sources, s.key) })}>
              {s.key.replace('LinkedIn · ', '')}
            </Chip>
          ))}
        </div>
      </Group>
      <Group title="Campaign, saved and tracker">
        <select className="field" value={f.campaign} onChange={(e) => set({ campaign: e.target.value })} aria-label="Search campaign">
          <option value="">Any campaign</option>
          <option value="__none">Not attributed to a campaign</option>
          {state.campaigns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select className="field" value={f.saved} onChange={(e) => set({ saved: e.target.value as Filters['saved'] })} aria-label="Saved status">
          <option value="any">Saved or not</option>
          <option value="saved">Saved only</option>
          <option value="unsaved">Not saved</option>
        </select>
        <select className="field" value={f.appStatus} onChange={(e) => set({ appStatus: e.target.value })} aria-label="Application status">
          <option value="">Any application status</option>
          <option value="untracked">Not in tracker</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Group>
      <Group title="Match score">
        {scores ? (
          <div className="flex items-center gap-3">
            <input type="range" className="range flex-1" min={0} max={100} step={5} value={f.minScore} onChange={(e) => set({ minScore: Number(e.target.value) })} aria-label="Minimum match score" />
            <span className="num text-[12px] text-tx-2 w-8 text-right">{f.minScore || 'any'}</span>
          </div>
        ) : (
          <Unavailable>Set up a match profile in Settings to filter by score.</Unavailable>
        )}
      </Group>
      <Group title="Salary">
        <Unavailable>The scraper doesn't collect salary, so there's nothing to filter on.</Unavailable>
      </Group>
    </div>
  );
}
