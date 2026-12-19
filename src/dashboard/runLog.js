import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// File-based run history. One JSON object per line, append-only, so it merges
// cleanly when GitHub Actions commits it alongside the CSV exports.
export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const RUNS_FILE = path.join(DATA_DIR, 'runs.jsonl');
export const DETAILS_DIR = path.join(DATA_DIR, 'details');
export const RUN_LOGS_DIR = path.join(DATA_DIR, 'run-logs');

export function newRunId() {
  const ts = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  return `run-${ts}-${crypto.randomBytes(3).toString('hex')}`;
}

export function detectTrigger() {
  if (process.env.GITHUB_ACTIONS === 'true') return 'github-actions';
  return 'cli';
}

export function appendRunRecord(record) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(RUNS_FILE, JSON.stringify(record) + '\n', 'utf-8');
  } catch (err) {
    console.warn('[runs] could not write run record:', err.message);
  }
}

export function readRunRecords() {
  if (!fs.existsSync(RUNS_FILE)) return [];
  return fs
    .readFileSync(RUNS_FILE, 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function writeJobDetails(csvPath, jobs, meta) {
  const withDetails = jobs.filter((j) => j.description);
  if (!withDetails.length) return null;
  try {
    fs.mkdirSync(DETAILS_DIR, { recursive: true });
    const base = path.basename(csvPath, '.csv');
    const target = path.join(DETAILS_DIR, `${base}.json`);
    const payload = {
      csvFile: path.basename(csvPath),
      runId: meta.runId,
      campaign: meta.campaign || null,
      query: { keywords: meta.keywords, location: meta.location },
      jobs: withDetails.map((j) => ({ jobId: j.jobId || null, link: j.link, description: j.description }))
    };
    fs.writeFileSync(target, JSON.stringify(payload), 'utf-8');
    return target;
  } catch (err) {
    console.warn('[runs] could not write job details:', err.message);
    return null;
  }
}

// Strip anything that looks like a credential before it reaches logs or the UI.
export function redact(text) {
  return String(text)
    .replace(/(li_at|JSESSIONID|li_rm|bcookie|bscookie)=([^;\s"']+)/gi, '$1=[redacted]')
    .replace(/(gh[pousr]_[A-Za-z0-9]{20,})/g, '[redacted-token]')
    .replace(/(authorization:\s*)(token|bearer)\s+\S+/gi, '$1$2 [redacted]')
    .replace(/(smtpPass|password|pass)(["']?\s*[:=]\s*["']?)[^"',\s}]+/gi, '$1$2[redacted]');
}
