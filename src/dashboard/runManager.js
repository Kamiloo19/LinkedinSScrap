import fs from 'fs';
import path from 'path';
import { runSession } from '../pipeline.js';
import { newRunId, readRunRecords, redact, RUN_LOGS_DIR } from './runLog.js';

const MAX_LOG_LINES = 3000;
const LEVELS = { log: 'info', info: 'info', warn: 'warn', error: 'error', debug: 'debug' };

/**
 * Single-flight run manager shared by the scheduler, the legacy /api/run
 * endpoint and the dashboard. Everything it reports comes from the real
 * pipeline: console output of the run and progress events from the scraper.
 */
export function createRunManager({ getConfig }) {
  let current = null;
  const recent = []; // finished runs kept in memory (with logs) for quick access

  function pushLog(run, level, message) {
    run.logSeq += 1;
    run.logs.push({ seq: run.logSeq, ts: new Date().toISOString(), level, message: redact(message) });
    if (run.logs.length > MAX_LOG_LINES) run.logs.splice(0, run.logs.length - MAX_LOG_LINES);
  }

  function captureConsole(run) {
    const originals = {};
    for (const method of Object.keys(LEVELS)) {
      originals[method] = console[method];
      console[method] = (...args) => {
        originals[method].apply(console, args);
        try {
          const text = args
            .map((a) => (a instanceof Error ? a.stack || a.message : typeof a === 'string' ? a : JSON.stringify(a)))
            .join(' ');
          pushLog(run, LEVELS[method], text);
        } catch {
          // never let logging break the run
        }
      };
    }
    return () => Object.assign(console, originals);
  }

  function computeProgress(run, event) {
    const target = Number(event.target) || Number(run.params.resultsPerSession) || 0;
    const enrich = !!run.params.enrichJobDetails;
    if (event.phase === 'enrich' && event.enrichTotal) {
      return Math.min(0.99, 0.6 + 0.4 * ((event.enrichIndex - 1) / event.enrichTotal));
    }
    if (event.phase === 'collected') return enrich ? 0.6 : 0.95;
    if (!target) return run.progress.value;
    const frac = Math.min(1, (event.collected || 0) / target);
    return Math.max(run.progress.value, frac * (enrich ? 0.6 : 0.95));
  }

  async function run(override = {}, meta = {}) {
    if (current) return { status: 'busy', runId: current.id };

    const config = { ...getConfig(), ...override };
    const id = newRunId();
    const runState = {
      id,
      status: 'running',
      trigger: meta.trigger || 'dashboard',
      campaign: meta.campaign || null,
      params: {
        keywords: config.keywords,
        keywordVariants: Array.isArray(config.keywordVariants) ? config.keywordVariants : [],
        location: config.location,
        resultsPerSession: config.resultsPerSession,
        timePosted: config.timePosted,
        enrichJobDetails: !!config.enrichJobDetails
      },
      startedAt: new Date().toISOString(),
      endedAt: null,
      progress: { value: 0, phase: 'starting', query: null, collected: 0, target: config.resultsPerSession },
      stats: {},
      logs: [],
      logSeq: 0,
      result: null,
      error: null
    };
    current = runState;
    const restoreConsole = captureConsole(runState);
    pushLog(runState, 'info', `Run ${id} started (${runState.trigger}) — "${config.keywords}" in "${config.location}", target ${config.resultsPerSession}`);

    try {
      const result = await runSession(config, {
        runId: id,
        trigger: runState.trigger,
        campaign: runState.campaign,
        stats: runState.stats,
        onProgress: (event) => {
          runState.progress = {
            value: computeProgress(runState, event),
            phase: event.phase,
            query: event.query || runState.progress.query,
            collected: event.collected ?? runState.progress.collected,
            target: event.target ?? runState.progress.target,
            enrichIndex: event.enrichIndex,
            enrichTotal: event.enrichTotal
          };
          if (event.message) pushLog(runState, event.level || 'info', `[progress] ${event.message}`);
        }
      });
      runState.status = 'completed';
      if (result.run?.stats) runState.stats = result.run.stats;
      runState.result = {
        newJobs: result.jobs.length,
        csvFile: result.csvPath ? path.basename(result.csvPath) : null,
        csvPath: result.csvPath
      };
      runState.progress = { ...runState.progress, value: 1, phase: 'done' };
      pushLog(runState, 'info', `Run finished: ${result.jobs.length} new jobs${result.csvPath ? ` -> ${path.basename(result.csvPath)}` : ''}`);
      return { status: 'ok', runId: id, at: new Date().toISOString(), count: result.jobs.length, csvPath: result.csvPath };
    } catch (err) {
      runState.status = 'failed';
      runState.error = String(redact(err?.message || err)).slice(0, 500);
      pushLog(runState, 'error', `Run failed: ${runState.error}`);
      return { status: 'error', runId: id, message: runState.error };
    } finally {
      restoreConsole();
      runState.endedAt = new Date().toISOString();
      persistLogs(runState);
      recent.unshift(runState);
      if (recent.length > 20) recent.pop();
      current = null;
    }
  }

  function persistLogs(runState) {
    try {
      fs.mkdirSync(RUN_LOGS_DIR, { recursive: true });
      const body = runState.logs.map((l) => JSON.stringify(l)).join('\n');
      fs.writeFileSync(path.join(RUN_LOGS_DIR, `${runState.id}.jsonl`), body + '\n', 'utf-8');
    } catch (err) {
      console.warn('[runs] could not persist logs:', err.message);
    }
  }

  function publicView(r, { sinceSeq = 0, includeLogs = true } = {}) {
    const { logs, logSeq, ...rest } = r;
    const view = { ...rest, result: r.result ? { newJobs: r.result.newJobs, csvFile: r.result.csvFile } : null };
    if (includeLogs) view.logs = logs.filter((l) => l.seq > sinceSeq);
    view.logSeq = logSeq;
    return view;
  }

  function getRun(id, opts) {
    if (current && current.id === id) return publicView(current, opts);
    const mem = recent.find((r) => r.id === id);
    if (mem) return publicView(mem, opts);
    // Fall back to the persisted record + log file
    const record = readRunRecords().find((r) => r.id === id);
    const logFile = path.join(RUN_LOGS_DIR, `${id}.jsonl`);
    let logs = [];
    if (fs.existsSync(logFile)) {
      logs = fs
        .readFileSync(logFile, 'utf-8')
        .split('\n')
        .filter(Boolean)
        .map((l) => {
          try {
            return JSON.parse(l);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    }
    if (!record && !logs.length) return null;
    return { ...(record || { id }), logs: logs.filter((l) => l.seq > (opts?.sinceSeq || 0)), logsAvailable: logs.length > 0 };
  }

  return {
    run,
    isRunning: () => !!current,
    current: () => (current ? publicView(current, { includeLogs: false }) : null),
    getRun
  };
}
