import path from 'path';
import { ensureOutputDir } from './config.js';
import { scrapeLinkedInJobs } from './scraper.js';
import { writeCsv } from './fileWriter.js';
import { sendResults } from './mailer.js';
import { loadSeenJobs, markJobsAsSeen, filterNewJobs } from './deduplicator.js';
import { appendRunRecord, detectTrigger, newRunId, writeJobDetails } from './dashboard/runLog.js';

/**
 * Run one scrape session.
 * `hooks` is optional and only used for observability (dashboard):
 *   - runId, trigger, campaign: labels stored in data/runs.jsonl
 *   - onProgress(event): live progress events from the scraper
 *   - stats: optional object that receives live counters
 */
export async function runSession(config, hooks = {}) {
  const { keywords, location, resultsPerSession, outputDir, email, linkedInCookie, usePublicSearch, headless } =
    config;

  const runId = hooks.runId || newRunId();
  const startedAt = new Date();
  // Shared with the caller (run manager) so live counters are visible mid-run
  const stats = hooks.stats || {};
  const record = {
    id: runId,
    trigger: hooks.trigger || detectTrigger(),
    campaign: hooks.campaign || null,
    params: {
      keywords,
      keywordVariants: Array.isArray(config.keywordVariants) ? config.keywordVariants : [],
      location,
      resultsPerSession,
      timePosted: config.timePosted,
      enrichJobDetails: !!config.enrichJobDetails
    },
    startedAt: startedAt.toISOString()
  };

  const finish = (extra) => {
    const endedAt = new Date();
    const full = {
      ...record,
      ...extra,
      stats,
      endedAt: endedAt.toISOString(),
      durationMs: endedAt - startedAt
    };
    if (config.recordRuns !== false) appendRunRecord(full);
    return full;
  };

  try {
    // Load cross-session history so we only return NEW jobs across days
    const seenData = loadSeenJobs();

    // Scrape jobs (session-level + cross-session dedup)
    const scraped = await scrapeLinkedInJobs(
      {
        keywords,
        keywordVariants: config.keywordVariants,
        location,
        resultsPerSession,
        linkedInCookie,
        usePublicSearch,
        headless,
        includeKeywords: config.includeKeywords,
        excludeKeywords: config.excludeKeywords,
        timePosted: config.timePosted,
        enrichJobDetails: config.enrichJobDetails,
        captureDescriptions: config.saveJobDetails !== false,
        stats,
        onProgress: hooks.onProgress
      },
      seenData
    );

    // Extra safety: filter again at pipeline level (covers any scraper edge cases)
    const jobs = filterNewJobs(scraped, seenData);
    stats.filteredByPipeline = scraped.length - jobs.length;

    // Only save if we got jobs
    if (jobs.length > 0) {
      // Write CSV
      const targetDir = ensureOutputDir(outputDir);
      const csvPath = await writeCsv(jobs, targetDir);

      // Optional sidecar with full descriptions (never written to the CSV)
      if (config.saveJobDetails !== false) {
        writeJobDetails(csvPath, jobs, { runId, campaign: record.campaign, keywords, location });
      }

      // Persist history AFTER a successful export so future sessions stay unique
      markJobsAsSeen(jobs, seenData);

      // Send email if configured (skip placeholder/example values)
      const hasPlaceholder = (str) => {
        if (!str) return true;
        const lower = str.toLowerCase();
        return lower.includes('example.com') || lower.includes('example_') || str === '';
      };

      const hasValidEmail = email?.to && email?.from && email?.smtpHost &&
        !hasPlaceholder(email.smtpHost) &&
        !hasPlaceholder(email.to) &&
        !hasPlaceholder(email.from);

      if (hasValidEmail) {
        try {
          await sendResults(email, csvPath, {
            keywords,
            location,
            count: jobs.length
          });
          console.log('[pipeline] Email sent successfully');
        } catch (err) {
          console.warn('[pipeline] Failed to send email:', err.message);
          console.log('[pipeline] Continuing despite email failure...');
        }
      } else if (email?.smtpHost) {
        console.log('[pipeline] Skipping email (placeholder config detected)');
      }

      const run = finish({ status: 'completed', newJobs: jobs.length, csvFile: path.basename(csvPath) });
      return { csvPath, jobs, run };
    } else {
      console.log(`[pipeline] No new unique jobs found this session`);
      const run = finish({ status: 'completed', newJobs: 0, csvFile: null });
      return { csvPath: null, jobs: [], run };
    }
  } catch (err) {
    finish({ status: 'failed', newJobs: 0, csvFile: null, error: String(err?.message || err).slice(0, 500) });
    throw err;
  }
}
