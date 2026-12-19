import { loadConfig } from './config.js';
import { runSession } from './pipeline.js';

const config = loadConfig();

// Optional campaign attribution (set by the dashboard via GitHub Actions inputs)
const campaignId = (process.env.SCRAPE_CAMPAIGN_ID || '').trim().slice(0, 80);
const campaignName = (process.env.SCRAPE_CAMPAIGN_NAME || '').trim().slice(0, 120);
const hooks = campaignId ? { campaign: { id: campaignId, name: campaignName || campaignId } } : {};

runSession(config, hooks)
  .then(({ csvPath, jobs }) => {
    console.log(`[manual] scraped ${jobs.length} jobs -> ${csvPath}`);
  })
  .catch((err) => {
    console.error('[manual] failed', err);
    process.exitCode = 1;
  });
