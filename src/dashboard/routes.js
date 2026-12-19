import express from 'express';
import fs from 'fs';
import path from 'path';
import { CONFIG_PATH } from '../config.js';
import { getSeenJobsStats } from '../deduplicator.js';
import { writeCsv } from '../fileWriter.js';
import { DATA_DIR, DETAILS_DIR, readRunRecords } from './runLog.js';

const STATE_FILE = path.join(DATA_DIR, 'dashboard-state.json');
const CONFIG_FILE = CONFIG_PATH;
const MAX_RESULTS = 100;
const TIME_POSTED = ['past24h', 'pastWeek', 'any'];

// Only these keys may be read/written from the dashboard. Secrets (LinkedIn
// cookie, SMTP credentials) are never sent to the browser.
const EDITABLE_CONFIG = {
  keywords: 'string',
  keywordVariants: 'string[]',
  location: 'string',
  resultsPerSession: 'int',
  timePosted: 'enum',
  enrichJobDetails: 'bool',
  saveJobDetails: 'bool',
  headless: 'bool',
  usePublicSearch: 'bool',
  includeKeywords: 'string[]',
  excludeKeywords: 'string[]',
  sessionsPerDay: 'int',
  minGapHours: 'number',
  maxGapHours: 'number',
  scheduleMode: 'mode',
  dailyIstTime: 'time',
  minManualRunGapMinutes: 'number'
};

function cleanString(v, max = 200) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '';
}
function cleanList(v, maxItems = 40, maxLen = 120) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => cleanString(x, maxLen)).filter(Boolean).slice(0, maxItems);
}

function validateField(key, type, value) {
  switch (type) {
    case 'string':
      return cleanString(value);
    case 'string[]':
      return cleanList(value);
    case 'int': {
      const n = parseInt(value, 10);
      if (!Number.isFinite(n) || n < 1) throw new Error(`${key} must be a positive integer`);
      if (key === 'resultsPerSession' && n > MAX_RESULTS) throw new Error(`resultsPerSession is capped at ${MAX_RESULTS}`);
      return n;
    }
    case 'number': {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0) throw new Error(`${key} must be a non-negative number`);
      return n;
    }
    case 'bool':
      return value === true || value === 'true';
    case 'enum':
      if (!TIME_POSTED.includes(value)) throw new Error(`timePosted must be one of ${TIME_POSTED.join(', ')}`);
      return value;
    case 'mode':
      if (!['gap', 'daily_ist'].includes(value)) throw new Error('scheduleMode must be gap or daily_ist');
      return value;
    case 'time':
      if (!/^\d{1,2}:\d{2}$/.test(String(value))) throw new Error('dailyIstTime must be HH:MM');
      return String(value);
    default:
      throw new Error(`Unsupported field ${key}`);
  }
}

function safeConfigView(config) {
  const out = {};
  for (const key of Object.keys(EDITABLE_CONFIG)) out[key] = config[key];
  out.outputDir = config.outputDir;
  return {
    config: out,
    secrets: {
      linkedInCookieConfigured: !!config.linkedInCookie,
      smtpConfigured: !!(config.email?.smtpHost && config.email?.to),
      githubTokenConfigured: !!process.env.GITHUB_TOKEN
    },
    configFileExists: fs.existsSync(CONFIG_FILE)
  };
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
}

function sanitizeRunOverride(body = {}) {
  const override = {};
  if (body.keywords !== undefined) override.keywords = cleanString(body.keywords);
  if (!override.keywords) throw new Error('keywords are required');
  override.keywordVariants = cleanList(body.keywordVariants, 30);
  override.location = cleanString(body.location, 120);
  if (body.resultsPerSession !== undefined) override.resultsPerSession = validateField('resultsPerSession', 'int', body.resultsPerSession);
  if (body.timePosted !== undefined) override.timePosted = validateField('timePosted', 'enum', body.timePosted);
  if (body.enrichJobDetails !== undefined) override.enrichJobDetails = !!body.enrichJobDetails;
  if (body.includeKeywords !== undefined) override.includeKeywords = cleanList(body.includeKeywords);
  if (body.excludeKeywords !== undefined) override.excludeKeywords = cleanList(body.excludeKeywords);
  return override;
}

export function createDashboardRouter({ getConfig, updateConfig, outputDir, runManager }) {
  const router = express.Router();
  let lastManualRunAt = 0;

  router.get('/health', (_req, res) => {
    res.json({ ok: true, mode: 'server', running: runManager.isRunning(), time: new Date().toISOString() });
  });

  // Raw dataset: every CSV export plus optional detail sidecars and run records.
  // Parsing happens in the browser so the static (GitHub) mode uses the exact same code.
  router.get('/dataset', (_req, res) => {
    try {
      const files = fs.existsSync(outputDir)
        ? fs
            .readdirSync(outputDir)
            .filter((f) => f.endsWith('.csv'))
            .map((name) => {
              const full = path.join(outputDir, name);
              const stat = fs.statSync(full);
              return { name, size: stat.size, modified: stat.mtime.toISOString(), content: fs.readFileSync(full, 'utf-8') };
            })
        : [];
      const details = fs.existsSync(DETAILS_DIR)
        ? fs
            .readdirSync(DETAILS_DIR)
            .filter((f) => f.endsWith('.json'))
            .map((name) => {
              try {
                return JSON.parse(fs.readFileSync(path.join(DETAILS_DIR, name), 'utf-8'));
              } catch {
                return null;
              }
            })
            .filter(Boolean)
        : [];
      res.json({
        source: 'server',
        outputDir,
        generatedAt: new Date().toISOString(),
        files,
        details,
        runs: readRunRecords(),
        seenJobs: getSeenJobsStats()
      });
    } catch (err) {
      res.status(500).json({ error: `Could not read dataset: ${err.message}` });
    }
  });

  router.get('/state', (_req, res) => {
    if (!fs.existsSync(STATE_FILE)) return res.json({ state: null });
    try {
      res.json({ state: JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) });
    } catch (err) {
      res.status(500).json({ error: `State file is unreadable: ${err.message}` });
    }
  });

  router.put('/state', (req, res) => {
    const state = req.body?.state;
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      return res.status(400).json({ error: 'Body must be { state: {...} }' });
    }
    try {
      writeJsonAtomic(STATE_FILE, { ...state, savedAt: new Date().toISOString() });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: `Could not save state: ${err.message}` });
    }
  });

  router.get('/config', (_req, res) => res.json(safeConfigView(getConfig())));

  router.put('/config', (req, res) => {
    const patch = req.body?.config || {};
    const clean = {};
    try {
      for (const [key, value] of Object.entries(patch)) {
        if (!EDITABLE_CONFIG[key]) continue; // silently ignore non-editable keys
        clean[key] = validateField(key, EDITABLE_CONFIG[key], value);
      }
      let fileConfig = {};
      if (fs.existsSync(CONFIG_FILE)) fileConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      writeJsonAtomic(CONFIG_FILE, { ...fileConfig, ...clean });
      updateConfig(clean);
      res.json({ ok: true, ...safeConfigView(getConfig()), note: 'Saved to config.json. Scheduler timing changes apply after a server restart.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/runs', (_req, res) => {
    res.json({ current: runManager.current(), records: readRunRecords() });
  });

  router.get('/runs/:id', (req, res) => {
    const sinceSeq = parseInt(req.query.since || '0', 10) || 0;
    const run = runManager.getRun(req.params.id, { sinceSeq });
    if (!run) return res.status(404).json({ error: 'Run not found' });
    res.json(run);
  });

  /**
   * Shared by POST /api/dashboard/runs and the legacy UI's POST /api/trigger:
   * one run at a time, a cooldown between manual runs, validated parameters.
   * Returns { status, body } for the caller to send.
   */
  function startManualRun(body, trigger) {
    if (runManager.isRunning()) {
      return { status: 409, body: { error: 'A scrape is already running. One run at a time.', current: runManager.current() } };
    }
    const gapMin = Number(getConfig().minManualRunGapMinutes ?? 3);
    const waitMs = lastManualRunAt + gapMin * 60_000 - Date.now();
    if (waitMs > 0) {
      return { status: 429, body: { error: `Please wait ${Math.ceil(waitMs / 1000)}s between manual runs (minManualRunGapMinutes=${gapMin}).` } };
    }
    let override;
    try {
      override = sanitizeRunOverride(body);
    } catch (err) {
      return { status: 400, body: { error: err.message } };
    }
    const campaign = body?.campaign
      ? { id: cleanString(body.campaign.id, 80), name: cleanString(body.campaign.name, 120) }
      : null;
    lastManualRunAt = Date.now();
    // Fire and forget — clients poll GET /runs/:id for progress and logs.
    runManager.run(override, { trigger, campaign });
    return { status: 202, body: { ok: true, current: runManager.current() } };
  }

  router.post('/runs', (req, res) => {
    const result = startManualRun(req.body, 'dashboard');
    setImmediate(() => res.status(result.status).json(result.body));
  });

  router.startManualRun = startManualRun;

  // Import previously exported CSV rows (already parsed + validated in the browser).
  router.post('/import', async (req, res) => {
    const rows = req.body?.records;
    if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: 'No records to import' });
    if (rows.length > 20000) return res.status(400).json({ error: 'Too many rows (max 20000 per import)' });
    const records = [];
    for (const r of rows) {
      const link = cleanString(r?.link, 600);
      if (!link || !/^https?:\/\//.test(link)) continue;
      records.push({
        title: cleanString(r.title, 300),
        company: cleanString(r.company, 200),
        location: cleanString(r.location, 200),
        link,
        techStack: cleanString(r.techStack, 600),
        listedAt: cleanString(r.listedAt, 40),
        scrapedAt: cleanString(r.scrapedAt, 40) || new Date().toISOString(),
        seniority: cleanString(r.seniority, 40),
        isEntryLevel: r.isEntryLevel === true || r.isEntryLevel === 'true'
      });
    }
    if (!records.length) return res.status(400).json({ error: 'No valid rows (each row needs an http(s) Link)' });
    try {
      const target = await writeCsv(records, outputDir, { suffix: 'imported' });
      res.json({ ok: true, file: path.basename(target), imported: records.length, skipped: rows.length - records.length });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
