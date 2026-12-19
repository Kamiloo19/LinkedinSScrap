import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { loadConfig, ensureOutputDir } from './config.js';
import { createAuth } from './auth.js';
import { buildScheduler, buildDailyIstScheduler } from './scheduler.js';
import { getSeenJobsStats } from './deduplicator.js';
import { createRunManager } from './dashboard/runManager.js';
import { createDashboardRouter } from './dashboard/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const config = loadConfig();
const outputDir = ensureOutputDir(config.outputDir);

const app = express();
app.use(createAuth());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/files', express.static(outputDir));

// All runs (scheduler, legacy /api/run, dashboard) go through one manager so
// they share the single-flight lock and show up in the dashboard with logs.
const runManager = createRunManager({ getConfig: () => config });
let lastRun = null;
const sessionHistory = []; // Track all sessions with timestamps

function getSessionsToday() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return sessionHistory.filter((s) => new Date(s.at) >= todayStart).length;
}

function getTotalJobsToday() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return sessionHistory
    .filter((s) => new Date(s.at) >= todayStart)
    .reduce((sum, s) => sum + (s.count || 0), 0);
}

async function runNow(override = {}, meta = { trigger: 'legacy-ui' }) {
  const result = await runManager.run(override, meta);
  if (result.status === 'ok') {
    lastRun = {
      at: result.at,
      count: result.count,
      csvPath: result.csvPath
    };
    // Track this session
    sessionHistory.push({ ...lastRun });
    return { status: 'ok', ...lastRun };
  }
  if (result.status === 'busy') return { status: 'busy' };
  return { status: 'error', message: result.message || 'unknown error' };
}

const dashboardRouter = createDashboardRouter({
  getConfig: () => config,
  updateConfig: (patch) => Object.assign(config, patch),
  outputDir,
  runManager
});
app.use('/api/dashboard', dashboardRouter);

// The classic UI (public/index.html) calls /api/trigger and /api/find-email, which only
// existed as Vercel functions, so they failed under `npm start` ("Cannot POST" HTML parsed
// as JSON). Locally, /api/trigger starts a real local run instead of dispatching GitHub Actions.
app.post('/api/trigger', (req, res) => {
  const { keywords, location, results, timePosted } = req.body || {};
  const kw = typeof keywords === 'string' && keywords.trim() ? keywords.trim() : config.keywords;
  // Keep the configured variants only when searching the configured keywords;
  // a different search should look for exactly what was typed.
  const sameAsConfig = kw.toLowerCase() === String(config.keywords || '').trim().toLowerCase();
  const body = {
    keywords: kw,
    keywordVariants: sameAsConfig ? config.keywordVariants || [] : [],
    location: typeof location === 'string' && location.trim() ? location.trim() : config.location
  };
  if (results !== undefined && results !== '') body.resultsPerSession = Number(results);
  if (timePosted) body.timePosted = timePosted;

  const result = dashboardRouter.startManualRun(body, 'classic-ui');
  setImmediate(() => {
    if (result.status === 202) {
      return res.json({ success: true, message: 'Scrape started on this computer. Follow it at /dashboard/#/scraper.' });
    }
    return res.status(result.status).json({ success: false, error: result.body.error });
  });
});

app.post('/api/find-email', async (req, res) => {
  try {
    const { default: findEmail } = await import('../api/find-email.js');
    await findEmail(req, res);
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/status', (_req, res) => {
  const dedupStats = getSeenJobsStats();
  const sessionsToday = getSessionsToday();
  const jobsToday = getTotalJobsToday();
  
  res.json({
    running: runManager.isRunning(),
    lastRun,
    sessionsToday,
    jobsToday,
    schedule: {
      sessionsPerDay: config.sessionsPerDay,
      minGapHours: config.minGapHours,
      maxGapHours: config.maxGapHours
    },
    scraping: {
      keywords: config.keywords,
      keywordVariants: config.keywordVariants || [],
      location: config.location,
      resultsPerSession: config.resultsPerSession,
      timePosted: config.timePosted,
      enrichJobDetails: config.enrichJobDetails
    },
    deduplication: {
      totalJobsSeen: (dedupStats.totalJobIds || 0) + (dedupStats.totalLinks || 0),
      message: `${dedupStats.totalJobIds || 0} jobIds + ${dedupStats.totalLinks || 0} links tracked globally - no duplicates across sessions`
    }
  });
});

app.get('/api/files', (_req, res) => {
  const files = fs
    .readdirSync(outputDir)
    .filter((f) => f.endsWith('.csv'))
    .map((name) => {
      const full = path.join(outputDir, name);
      const stat = fs.statSync(full);
      return {
        name,
        url: `/files/${name}`,
        size: stat.size,
        modified: stat.mtime.toISOString()
      };
    })
    .sort((a, b) => new Date(b.modified) - new Date(a.modified))
    .slice(0, 20);
  res.json({ files });
});

app.post('/api/run', async (req, res) => {
  const { keywords, location, resultsPerSession } = req.body || {};
  const override = {};
  if (keywords) override.keywords = keywords;
  if (location) override.location = location;
  if (resultsPerSession) override.resultsPerSession = resultsPerSession;

  if (runManager.isRunning()) {
    return res.status(409).json({ status: 'busy' });
  }

  const result = await runNow(override);
  if (result.status === 'error') {
    return res.status(500).json(result);
  }
  return res.json(result);
});

function createSchedulerFromConfig(runFn) {
  if (config.scheduleMode === 'daily_ist') {
    console.log(
      `[scheduler] using daily_ist mode at ${config.dailyIstTime || '10:00'} IST`
    );
    return buildDailyIstScheduler(
      {
        istTime: config.dailyIstTime
      },
      runFn
    );
  }

  console.log(
    `[scheduler] using gap mode: ${config.sessionsPerDay} sessions/day, gaps ${config.minGapHours}-${config.maxGapHours}h`
  );

  return buildScheduler(
    {
      sessionsPerDay: config.sessionsPerDay,
      minGapHours: config.minGapHours,
      maxGapHours: config.maxGapHours
    },
    runFn
  );
}

// Start scheduler for automatic sessions
if (process.env.SCHEDULER_ENABLED === 'false') {
  console.log('[scheduler] disabled (SCHEDULER_ENABLED=false)');
} else {
  const scheduler = createSchedulerFromConfig(() => runNow({}, { trigger: 'scheduler' }));
  scheduler.start();
}

const PORT = process.env.PORT || 4001;
app.listen(PORT, () => {
  console.log(`UI and API running at http://localhost:${PORT}`);
  console.log(`CSV downloads served from /files`);
  console.log(`Arcane Job Intelligence dashboard: http://localhost:${PORT}/dashboard/`);
});
