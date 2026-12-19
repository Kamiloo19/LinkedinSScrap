import { Activity, CircleAlert, ExternalLink, FileSpreadsheet, Github, History, Play, RefreshCw, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useApp, useRun } from '../store';
import { PageFrame } from '../components/Page';
import { LogViewer } from '../components/LogViewer';
import { Badge, Button, cx, EmptyState, Field, IconButton, Modal, Panel, Stat, Tabs, Unavailable } from '../components/ui';
import { executionHistory, type ExecutionRow } from '../lib/analytics';
import { fmtDateTime, fmtDuration, fmtNum, fmtRelative } from '../lib/format';
import { campaignParams, useStartRun, type RunParams } from '../lib/useStartRun';
import type { LiveRun, RunStats } from '../lib/types';

export default function Scraper() {
  const { mode } = useApp();
  return mode === 'github' ? <GithubActivity /> : <ServerActivity />;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, ['cyan' | 'toxic' | 'crimson' | 'neutral' | 'brass', string]> = {
    running: ['cyan', 'Running'],
    completed: ['toxic', 'Completed'],
    failed: ['crimson', 'Failed'],
    export: ['brass', 'Export only'],
    idle: ['neutral', 'Idle']
  };
  const [tone, label] = map[status] || ['neutral', status];
  return (
    <Badge tone={tone}>
      {status === 'running' && <span className="beacon live bg-cyan text-cyan !w-1.5 !h-1.5" />}
      {label}
    </Badge>
  );
}

function dupes(s?: RunStats) {
  return s ? (s.duplicatesInSession || 0) + (s.duplicatesFromHistory || 0) + (s.filteredByPipeline || 0) : null;
}

function ServerActivity() {
  const { dataset, state, serverConfig } = useApp();
  const { live, lastFinished } = useRun();
  const { start, busy } = useStartRun();
  const now = useNow(!!live);
  const [selectedRun, setSelectedRun] = useState<string | null>(null);
  const [detail, setDetail] = useState<ExecutionRow | null>(null);
  const [view, setView] = useState<'all' | 'run' | 'export'>('all');
  const [source, setSource] = useState<string>('config');

  const rows = useMemo(() => (dataset ? executionHistory(dataset) : []), [dataset]);
  const filteredRows = rows.filter((r) => view === 'all' || r.kind === view);
  const latestRecorded = rows.find((r) => r.kind === 'run');
  const logRun = selectedRun || live?.id || lastFinished?.id || latestRecorded?.id || null;
  const shown: LiveRun | null = live || lastFinished || null;
  const st = shown?.stats || {};
  const status = live ? 'running' : shown ? shown.status : 'idle';
  const startedMs = shown ? Date.parse(shown.startedAt) : null;
  const endedMs = shown?.endedAt ? Date.parse(shown.endedAt) : null;
  const cfg = serverConfig?.config as Record<string, unknown> | undefined;
  const active = state.campaigns.filter((c) => c.status === 'active');

  const runFromSource = () => {
    if (source === 'config') {
      if (!cfg) return;
      const p: RunParams = {
        keywords: String(cfg.keywords || ''),
        keywordVariants: (cfg.keywordVariants as string[]) || [],
        location: String(cfg.location || ''),
        resultsPerSession: Number(cfg.resultsPerSession) || 40,
        timePosted: (cfg.timePosted as RunParams['timePosted']) || 'past24h',
        enrichJobDetails: !!cfg.enrichJobDetails,
        includeKeywords: (cfg.includeKeywords as string[]) || [],
        excludeKeywords: (cfg.excludeKeywords as string[]) || []
      };
      start(p);
    } else {
      const c = state.campaigns.find((x) => x.id === source);
      if (c) start(campaignParams(c), c);
    }
  };

  return (
    <PageFrame intro="Everything here comes from the real pipeline: progress events from the scraper, its console output and the run records it writes to data/runs.jsonl.">
      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-4">
        <Panel
          title="Scraper status"
          icon={Activity}
          live={!!live}
          actions={<StatusBadge status={status} />}
          note={!shown && 'No run in this server session yet. Values appear as soon as a run starts, including scheduled ones.'}
        >
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Stat label="Campaign" value={<span className="text-[15px] font-sans">{shown?.campaign?.name || (shown ? 'None (direct run)' : '—')}</span>} />
              <Stat label="Current query" value={<span className="text-[15px] font-sans truncate block">{live?.progress?.query || shown?.params?.keywords || '—'}</span>} sub={shown?.params?.location} />
              <Stat label="Trigger" value={<span className="text-[15px] font-sans">{shown?.trigger || '—'}</span>} />
            </div>
            <div>
              <div className="flex items-center justify-between text-[12px] mb-1.5">
                <span className="text-tx-2">
                  {live ? `Phase: ${live.progress?.phase}${live.progress?.enrichTotal ? `, details ${live.progress.enrichIndex}/${live.progress.enrichTotal}` : ''}` : shown ? `Finished ${fmtRelative(endedMs)}` : 'Waiting for a run'}
                </span>
                <span className="num text-tx">{shown ? `${Math.round((live?.progress?.value ?? (shown.status === 'completed' ? 1 : 0)) * 100)}%` : '—'}</span>
              </div>
              <div className={cx('conduit', live && 'flowing')}>
                <span style={{ width: `${(live?.progress?.value ?? (shown?.status === 'completed' ? 1 : 0)) * 100}%` }} />
              </div>
              {live?.progress?.target ? (
                <div className="mt-1.5 text-[11.5px] text-tx-3 num">
                  {fmtNum(live.progress.collected || 0)} of {fmtNum(live.progress.target)} target jobs collected
                </div>
              ) : null}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-line">
              <Stat label="Cards processed" value={fmtNum(st.cardsSeen ?? null)} sub={st.pagesVisited !== undefined ? `${st.pagesVisited} pages` : undefined} />
              <Stat label="Discovered" value={fmtNum(st.accepted ?? null)} tone="cyan" />
              <Stat label="New records" value={fmtNum(live ? null : shown?.result?.newJobs ?? null)} sub={live ? 'when the run ends' : undefined} tone="toxic" />
              <Stat label="Duplicates" value={fmtNum(dupes(shown?.stats))} />
              <Stat label="Filtered out" value={fmtNum(shown?.stats ? (st.filteredByLocation || 0) + (st.filteredByKeyword || 0) : null)} sub="location or keyword" />
              <Stat label="Errors" value={fmtNum(shown ? (st.enrichFailed || 0) + (st.errors || 0) + (shown.status === 'failed' ? 1 : 0) : null)} tone={(st.enrichFailed || 0) + (st.errors || 0) > 0 || shown?.status === 'failed' ? 'crimson' : undefined} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Started" value={<span className="font-mono text-[13px]">{shown ? fmtDateTime(startedMs) : '—'}</span>} />
              <Stat label="Ended" value={<span className="font-mono text-[13px]">{endedMs ? fmtDateTime(endedMs) : live ? 'running' : '—'}</span>} />
              <Stat label="Duration" value={<span className="font-mono text-[13px]">{startedMs ? fmtDuration((endedMs || now) - startedMs) : '—'}</span>} />
            </div>
            {shown?.status === 'failed' && shown.error && (
              <div className="flex gap-2 rounded-[4px] border border-crimson/40 bg-crimson/8 px-3 py-2 text-[12.5px] text-[#f3a6ad]">
                <CircleAlert size={15} className="flex-none mt-0.5 text-crimson" />
                {shown.error}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Start a run" icon={Play}>
          <div className="flex flex-col gap-3.5">
            <Field label="Search to run">
              <select className="field" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="config">Scraper config ({String(cfg?.keywords || '…')} in {String(cfg?.location || '…')})</option>
                {active.map((c) => (
                  <option key={c.id} value={c.id}>
                    Campaign: {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {source === 'config' && cfg && (
              <div className="text-[12px] text-tx-2 leading-relaxed">
                {(cfg.keywordVariants as string[])?.length ? `${(cfg.keywordVariants as string[]).length} keyword variants` : 'Main keywords only'}, up to {String(cfg.resultsPerSession)} jobs, posted {String(cfg.timePosted)}
                {cfg.enrichJobDetails ? ', fetching job details' : ''}.
              </div>
            )}
            <Button variant="primary" icon={Play} disabled={!!live || busy || (source === 'config' && !cfg)} onClick={runFromSource}>
              {live ? 'A run is in progress' : 'Start run'}
            </Button>
            <Unavailable>
              One run at a time, with a cooldown between manual runs (minManualRunGapMinutes, default 3). The scraper keeps its randomised delays; nothing here bypasses LinkedIn limits.
            </Unavailable>
            <div className="text-[11.5px] text-tx-3">
              From a terminal: <code className="font-mono text-cyan">npm run scrape:once</code>. Those runs are recorded too, but their live log is only in the terminal.
            </div>
          </div>
        </Panel>
      </div>

      <Panel
        title="Execution log"
        className="mt-4"
        live={!!live && logRun === live.id}
        actions={logRun && <span className="font-mono text-[11px] text-tx-3">{logRun}</span>}
      >
        <LogViewer runId={logRun} running={!!live && logRun === live.id} />
      </Panel>

      <Panel
        title="Execution history"
        icon={History}
        className="mt-4"
        actions={<Tabs value={view} onChange={setView} items={[{ id: 'all', label: 'All' }, { id: 'run', label: 'Recorded runs' }, { id: 'export', label: 'Exports only' }]} />}
        note="Exports only: CSV files written before run recording existed (or by tools that don't record runs). Their timestamp and row count are known; duration and outcome are not."
      >
        <HistoryTable rows={filteredRows} selected={logRun} onSelect={(r) => (r.kind === 'run' ? setSelectedRun(r.id) : setDetail(r))} onDetail={setDetail} />
      </Panel>

      <RunDetail row={detail} onClose={() => setDetail(null)} onLogs={(id) => { setSelectedRun(id); setDetail(null); }} />
    </PageFrame>
  );
}

function HistoryTable({ rows, selected, onSelect, onDetail }: { rows: ExecutionRow[]; selected?: string | null; onSelect: (r: ExecutionRow) => void; onDetail: (r: ExecutionRow) => void }) {
  const [limit, setLimit] = useState(25);
  if (!rows.length) return <EmptyState compact icon={History} title="No executions yet" body="Runs and export files will be listed here." />;
  return (
    <div className="-mx-4 overflow-x-auto">
      <table className="jt min-w-[860px]">
        <thead>
          <tr>
            <th className="pl-4 pr-2">Execution ID</th>
            <th className="px-2">Campaign</th>
            <th className="px-2">Started</th>
            <th className="px-2">Duration</th>
            <th className="px-2">Status</th>
            <th className="px-2 text-right">Jobs collected</th>
            <th className="px-2 text-right">Errors</th>
            <th className="pr-4 text-right">Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((r) => (
            <tr key={r.id} data-active={selected === r.id ? 'true' : undefined} onClick={() => onSelect(r)} className="cursor-pointer">
              <td className="pl-4 pr-2 font-mono text-[11px] text-tx-2 max-w-[260px] truncate" title={r.id}>{r.id}</td>
              <td className="px-2 text-tx-2">{r.campaign || <span className="text-tx-3">{r.kind === 'run' ? r.query || 'direct' : '—'}</span>}</td>
              <td className="px-2 font-mono text-[11.5px] text-tx-2 whitespace-nowrap">{fmtDateTime(r.startedAt)}</td>
              <td className="px-2 num text-tx-2">{fmtDuration(r.durationMs)}</td>
              <td className="px-2"><StatusBadge status={r.status} /></td>
              <td className="px-2 num text-right">{fmtNum(r.jobs)}</td>
              <td className={cx('px-2 num text-right', r.errors ? 'text-crimson' : 'text-tx-3')}>{fmtNum(r.errors)}</td>
              <td className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                <Button size="sm" variant="ghost" onClick={() => onDetail(r)}>View</Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <div className="px-4 pt-3">
          <Button size="sm" onClick={() => setLimit((l) => l + 50)}>Show 50 more of {fmtNum(rows.length - limit)}</Button>
        </div>
      )}
    </div>
  );
}

function RunDetail({ row, onClose, onLogs }: { row: ExecutionRow | null; onClose: () => void; onLogs: (id: string) => void }) {
  const { mode, setFilters, navigate } = useApp();
  const r = row?.record;
  const s = r?.stats;
  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title={row?.kind === 'export' ? 'Export file' : 'Execution details'}
      width={640}
      footer={
        <>
          {row?.csvFile && (
            <Button
              icon={FileSpreadsheet}
              onClick={() => {
                const day = row.startedAt?.slice(0, 10) || '';
                setFilters((f) => ({ ...f, collectedFrom: day, collectedTo: day }));
                navigate('explorer');
                onClose();
              }}
            >
              Jobs collected that day
            </Button>
          )}
          {row?.csvFile && mode === 'server' && (
            <a href={`../files/${encodeURIComponent(row.csvFile)}`} className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-[4px] border border-line-2 bg-plate-2 text-[13px] hover:border-tx-3" download>
              Download CSV
            </a>
          )}
          {row?.kind === 'run' && mode === 'server' && (
            <Button variant="primary" onClick={() => onLogs(row.id)}>Show log</Button>
          )}
        </>
      }
    >
      {row && (
        <div className="flex flex-col gap-4 text-[13px]">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <Stat label="Status" value={<StatusBadge status={row.status} />} />
            <Stat label="Started" value={<span className="font-mono text-[12.5px]">{fmtDateTime(row.startedAt)}</span>} />
            <Stat label="Duration" value={<span className="font-mono text-[12.5px]">{fmtDuration(row.durationMs)}</span>} />
            <Stat label={row.kind === 'export' ? 'Rows in file' : 'New jobs'} value={fmtNum(row.jobs)} tone="toxic" />
            <Stat label="Trigger" value={<span className="text-[14px] font-sans">{row.trigger || 'unknown'}</span>} />
            <Stat label="Campaign" value={<span className="text-[14px] font-sans">{row.campaign || '—'}</span>} />
          </div>
          {r ? (
            <>
              <div className="plate-flat p-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Stat label="Queries run" value={fmtNum(s?.queriesRun ?? null)} sub={s?.queriesPlanned ? `of ${s.queriesPlanned}` : undefined} />
                <Stat label="Pages visited" value={fmtNum(s?.pagesVisited ?? null)} />
                <Stat label="Cards seen" value={fmtNum(s?.cardsSeen ?? null)} />
                <Stat label="Accepted" value={fmtNum(s?.accepted ?? null)} />
                <Stat label="Location filtered" value={fmtNum(s?.filteredByLocation ?? null)} />
                <Stat label="Keyword filtered" value={fmtNum(s?.filteredByKeyword ?? null)} />
                <Stat label="Dupes in run" value={fmtNum(s?.duplicatesInSession ?? null)} />
                <Stat label="Seen before" value={fmtNum(s?.duplicatesFromHistory ?? null)} />
                <Stat label="Detail pages" value={fmtNum(s?.enrichAttempted ?? null)} />
                <Stat label="Detail failures" value={fmtNum(s?.enrichFailed ?? null)} tone={s?.enrichFailed ? 'crimson' : undefined} />
              </div>
              <div className="text-[12.5px] text-tx-2">
                Query <span className="text-tx">{r.params?.keywords}</span>
                {r.params?.keywordVariants?.length ? ` (+${r.params.keywordVariants.length} variants)` : ''} in <span className="text-tx">{r.params?.location || 'any location'}</span>, posted {r.params?.timePosted}, target {r.params?.resultsPerSession}.
              </div>
              {r.error && <div className="rounded-[4px] border border-crimson/40 bg-crimson/8 px-3 py-2 text-[#f3a6ad] font-mono text-[12px]">{r.error}</div>}
            </>
          ) : (
            <Unavailable>
              This export has no run record, so only its file name, timestamp and row count are known. {row.errors ? `${row.errors} rows didn't match the expected column count.` : ''}
            </Unavailable>
          )}
          {row.csvFile && <div className="font-mono text-[11.5px] text-tx-3 break-all">{row.csvFile}</div>}
        </div>
      )}
    </Modal>
  );
}

function GithubActivity() {
  const { actionsRuns, refreshActions, dataset, state } = useApp();
  const { start, busy } = useStartRun();
  const [detail, setDetail] = useState<ExecutionRow | null>(null);
  const rows = useMemo(() => (dataset ? executionHistory(dataset) : []), [dataset]);
  const gh = state.settings.github;
  const running = actionsRuns.runs.filter((r) => r.status !== 'completed');
  const active = state.campaigns.filter((c) => c.status === 'active');
  const [source, setSource] = useState('');

  return (
    <PageFrame intro="Static mode: this dashboard is served without the local server, so scrapes run in GitHub Actions. Status comes from the public Actions API; collected data from the committed exports.">
      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-4">
        <Panel
          title="GitHub Actions runs"
          icon={Github}
          live={running.length > 0}
          actions={<IconButton size="sm" icon={RefreshCw} label="Refresh workflow runs" onClick={refreshActions} />}
        >
          {actionsRuns.error ? (
            <Unavailable>Workflow runs couldn't be loaded: {actionsRuns.error}</Unavailable>
          ) : !actionsRuns.loaded ? (
            <div className="text-[12px] text-tx-3 py-6 text-center">Loading workflow runs…</div>
          ) : actionsRuns.runs.length === 0 ? (
            <EmptyState compact icon={Github} title="No workflow runs" body={`No runs of scrape.yml in ${gh.owner}/${gh.repo}.`} />
          ) : (
            <div className="-mx-4 overflow-x-auto">
              <table className="jt min-w-[640px]">
                <thead>
                  <tr>
                    <th className="pl-4 px-2">Run</th>
                    <th className="px-2">Started</th>
                    <th className="px-2">Duration</th>
                    <th className="px-2">Trigger</th>
                    <th className="px-2">Status</th>
                    <th className="pr-4 text-right">Logs</th>
                  </tr>
                </thead>
                <tbody>
                  {actionsRuns.runs.slice(0, 30).map((r) => {
                    const startMs = Date.parse(r.run_started_at || r.created_at);
                    const st = r.status !== 'completed' ? 'running' : r.conclusion === 'success' ? 'completed' : 'failed';
                    return (
                      <tr key={r.id}>
                        <td className="pl-4 px-2 font-mono text-[11.5px] text-tx-2">#{r.run_number}</td>
                        <td className="px-2 font-mono text-[11.5px] text-tx-2">{fmtDateTime(startMs)}</td>
                        <td className="px-2 num text-tx-2">{r.status === 'completed' ? fmtDuration(Date.parse(r.updated_at) - startMs) : fmtRelative(startMs)}</td>
                        <td className="px-2 text-tx-2">{r.event === 'workflow_dispatch' ? 'manual' : r.event}</td>
                        <td className="px-2">
                          <StatusBadge status={st} />
                          {r.conclusion && r.conclusion !== 'success' && <span className="ml-1.5 text-[11px] text-tx-3">{r.conclusion}</span>}
                        </td>
                        <td className="pr-4 text-right">
                          <a href={r.html_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12px] text-cyan hover:underline">
                            GitHub <ExternalLink size={12} />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Start a run" icon={Play}>
          <div className="flex flex-col gap-3.5">
            <Field label="Campaign">
              <select className="field" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Choose a campaign</option>
                {active.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button
              variant="primary"
              icon={Play}
              disabled={!source || busy}
              onClick={() => {
                const c = state.campaigns.find((x) => x.id === source);
                if (c) start(campaignParams(c), c);
              }}
            >
              Dispatch workflow
            </Button>
            <Unavailable>
              Needs the Vercel function <code className="font-mono">/api/trigger</code> with <code className="font-mono">GITHUB_TOKEN</code> set. Live logs are on GitHub; they need authentication, so they can't be shown here.
            </Unavailable>
            <div className="flex items-center gap-2 text-[11.5px] text-tx-3">
              <Timer size={13} /> The daily schedule in scrape.yml runs at 06:00 UTC.
            </div>
          </div>
        </Panel>
      </div>
      <Panel title="Export history" icon={History} className="mt-4" note="Each committed CSV in out/. Recorded runs from data/runs.jsonl appear with their full statistics.">
        <HistoryTable rows={rows} onSelect={setDetail} onDetail={setDetail} />
      </Panel>
      <RunDetail row={detail} onClose={() => setDetail(null)} onLogs={() => setDetail(null)} />
    </PageFrame>
  );
}
