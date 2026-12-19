## LinkedIn Scraper (Personal Job Pipeline)

Automated LinkedIn job scraper built with **Node.js**, **Playwright**, and **Express**.  
It runs scripted LinkedIn searches, collects job cards into CSV files, and exposes a web UI to trigger runs and download recent exports.

This project is designed for **personal use** (your own job search), not for production or heavy multi-user traffic.

### Features

- **Playwright-based scraper** for LinkedIn job search pages (public search or logged-in with cookie).
- **Multi-keyword search** with configurable job title variants (data engineer, ETL developer, Spark engineer, etc.) to catch related roles.
- **Time filtering** – Only fetch jobs posted in the last 24 hours (`past24h`), past week (`pastWeek`), or any time (`any`).
- **Cross-session deduplication** using LinkedIn jobId – avoids duplicate jobs across runs (stored in `data/seen-jobs.json`).
- **Tech stack extraction** – Extracts required skills (Python, SQL, Spark, AWS, etc.) from job descriptions when `enrichJobDetails` is enabled.
- **CSV exports** in `out/` with timestamps, including TechStack, SeniorityHint, and IsEntryLevel columns.
- **Web UI** (single-page app in `public/`):
  - **Home** – Job scraper form (keywords, location, results, time filter), trigger a run, and **Recent Exports** list with download links.
  - **Email Scraper** – Dedicated page for email-based scraping.
  - **Exports** – Full list of recent CSV exports.
  - **About Us** – Project info and GitHub link.
  - Modern dark theme, responsive layout, and mobile bottom navigation.
- **GitHub Actions workflow** – Scheduled daily scrape and manual dispatch with optional inputs; CSVs can be committed to the repo.
- **Vercel-friendly** – Static UI in `public/` plus `api/trigger.js` to trigger the workflow from the deployed site (no Playwright on Vercel).

### Tech Stack

- **Runtime**: Node.js (ES modules)
- **Scraping**: Playwright (Chromium)
- **Web server**: Express
- **CSV export**: `csv-writer`
- **Email (optional)**: `nodemailer`

---

## Arcane | Job Intelligence dashboard

A full job-search dashboard built on top of the scraper's own data. It reads the CSV exports in `out/`, runs scrapes through the existing pipeline and keeps your personal job-search data (saved jobs, notes, application tracker, campaigns) next to it. Everything shown comes from real exports and real runs; when a number can't be computed, the dashboard says so instead of estimating.

| Page | What it does |
|------|--------------|
| Overview | KPIs (total, today, companies, campaigns, remote, posted in the last day, keyword matches, success rate), jobs over time, location, companies, skills, seniority and employment type |
| Job Explorer | Sortable, paginated table with advanced filters, saved filter presets, column settings, bulk actions, CSV/JSON export and keyboard navigation (`j`/`k`, `Enter`, `s` save, `x` select) |
| Job detail drawer | Full metadata, match breakdown, extracted skills, stored description, notes, save / applied / tracker actions |
| Search Campaigns | Saved searches you can run, duplicate, pause and review; jobs and runs are attributed to their campaign |
| Saved Jobs | Priority, tags, notes, quick filters and export |
| Application Tracker | Kanban from Discovered to Offer with drag and drop, dates, follow-up reminders and interview notes; works without any scraped data |
| Analytics | Collection activity, skill demand over time, skill and company intelligence, geography, remote listings, freshness, campaign performance, data health |
| Scraper Activity | Live status and progress, execution history and a terminal-style log viewer |
| Data Management | Dataset status, quality checks, duplicate detection, CSV import, exports, backups |
| Settings | Appearance, scraper configuration (writes `config.json`), job-matching profile and weights, notifications, integrations status, privacy |

### Run it

```bash
npm install                 # scraper + server (unchanged)
npx playwright install chromium
npm start                   # http://localhost:4001/dashboard/
```

The built dashboard is committed in `public/dashboard/`, so `npm start` serves it with no extra step. To work on the dashboard itself:

```bash
npm run dashboard:install   # once
npm run dashboard:dev       # Vite on http://localhost:5173, proxies /api to npm start
npm run dashboard:build     # rebuilds public/dashboard/
```

### Two modes

- **Local server** (`npm start`): reads `out/` directly, starts runs through the shared run manager (one at a time, with a cooldown between manual runs), streams real logs, and stores personal data in `data/dashboard-state.json`.
- **Static / Vercel**: if no server answers, the dashboard reads the committed exports from GitHub (`raw.githubusercontent.com`, cached in IndexedDB), shows GitHub Actions runs, and "Run now" dispatches the existing workflow via `api/trigger.js`. Personal data stays in the browser.

### Files the dashboard adds

| Path | Purpose | Committed |
|------|---------|-----------|
| `data/runs.jsonl` | One line per run: parameters, counters, outcome, CSV file | Yes (by the workflow) |
| `data/details/*.json` | Full job descriptions per export (when job details are fetched) | Yes (by the workflow) |
| `data/run-logs/*.jsonl` | Console output of server-started runs, with secrets redacted | No |
| `data/dashboard-state.json` | Saved jobs, notes, tracker, campaigns, presets, settings | No |

CSV exports keep the exact same columns. New exports now include the header row; older files that were written without it are still read correctly.

### Beyond data engineering: finance, economics and other domains

The scraper can search any job title; the default search is just "data engineer". To collect other fields, create a campaign in **Search Campaigns**. **New campaign** offers templates you can start from:

| Template | Main keywords and variants |
|----------|----------------------------|
| Financial analyst | financial analyst, finance analyst, corporate finance analyst, business finance analyst |
| FP&A and budgeting | fp&a analyst, financial planning analyst, budget analyst, finance business partner |
| Investment and banking | investment analyst, investment banking analyst, equity research analyst, private equity analyst, m&a analyst |
| Risk and quant | risk analyst, credit risk analyst, market risk analyst, quantitative analyst, actuarial analyst |
| Economics and policy | economist, economic analyst, economic research analyst, policy analyst |
| Accounting and audit | accountant, financial accountant, auditor, tax analyst |
| Finance + data | financial data analyst, finance data analyst, financial reporting analyst, finance bi analyst |

You add the location, and every field stays editable. Campaign runs use only the campaign's own include and exclude keywords, not the "senior"/"lead" exclusions from the default config.

**Skills.** With "Fetch job details" on, each description is scanned for technologies and for over 70 finance, economics and accounting skills, such as Excel, VBA, SAP, Anaplan, Bloomberg, financial modelling, DCF, FP&A, P&L, IFRS, GAAP, Stata, EViews, R, econometrics, CFA and ACCA. Generic words are only counted in specific phrasings ("internal audit" rather than "audit logs"). Jobs collected earlier keep the skills they were saved with.

**Domains.** Every job gets a domain from its title: data engineering, ML & AI, software, cloud, analytics & BI, finance & FP&A, investment & banking, risk & quant, accounting & audit, economics & policy, and more. Technical roles at finance companies ("Data Engineer, Finance") stay in their technical domain. Filter by domain in the Job Explorer, or use "Finance & economics" on the Overview's domain chart.

### Job matching

Fill in a profile under Settings → Job matching (titles, skills, locations, level, remote preference, employment types, companies). Each job gets a 0–100 score: a weighted average of only the criteria that could be checked for that job, with the reasons, matched skills and missing skills shown. It's a transparent keyword heuristic that runs locally and needs no AI service.

### Configuration

No new environment variables are required. Existing ones still apply: `LINKEDIN_COOKIE`, `SMTP_*`/`MAIL_*` (`.env`), `GITHUB_TOKEN` (Vercel, for `api/trigger.js`), `PORT`. Optional `config.json` keys: `saveJobDetails` (default `true`) and `minManualRunGapMinutes` (default `3`). Secrets are never sent to the browser; the dashboard only shows whether each one is set.

---

## Project Structure

```text
.
├── public/
│   ├── index.html          # Single-page UI (job form, exports, email scraper, about)
│   └── dashboard/          # Built Arcane dashboard (served at /dashboard/)
├── dashboard/              # Dashboard source (React + TypeScript + Vite + Tailwind)
├── api/
│   └── trigger.js          # Vercel serverless: POST to trigger GitHub Actions workflow
├── src/
│   ├── server.js           # Express server + API + scheduler bootstrap
│   ├── main.js             # Scheduler entrypoint (automatic runs)
│   ├── runOnce.js          # Single-session CLI (one scrape run)
│   ├── scraper.js          # Playwright logic for LinkedIn jobs
│   ├── pipeline.js         # Runs scraper, writes CSV, optional email
│   ├── fileWriter.js       # CSV writer (TechStack, SeniorityHint, IsEntryLevel)
│   ├── techStack.js        # Skill extraction from job descriptions (tech, finance, economics, accounting)
│   ├── mailer.js           # Email sender (optional)
│   ├── config.js           # Config loader (.env + config.json)
│   ├── deduplicator.js     # Cross-session dedup (jobId + link + title/company)
│   ├── scheduler.js        # Randomized scheduler for runSession()
│   └── dashboard/          # Run manager, run records/logs, dashboard API routes
├── .github/workflows/
│   └── scrape.yml          # Daily cron + workflow_dispatch; runs scrape, commits CSV
├── data/
│   └── seen-jobs.json      # Dedup store (safe to delete to reset)
├── out/                    # Generated CSV exports (created at runtime)
├── config.json             # User config (gitignored; see config.example.json)
├── config.example.json     # Example config
├── package.json
└── README.md
```

---

## Getting Started (Local)

### 1. Requirements

- Node.js **18+** (recommended 20+)
- Playwright will download Chromium on first run.

### 2. Install dependencies

```bash
npm install
```

### 3. Create `config.json`

```bash
cp config.example.json config.json
```

Edit `config.json` as needed:

- **keywords** – Fallback search term (e.g. `"data engineer"`).
- **keywordVariants** – Array of job title variations to search (defaults include data engineer, ETL, Spark, etc.).
- **location** – Default location (e.g. `"India"`, `"Remote"`).
- **resultsPerSession** – Jobs per run (e.g. 40).
- **timePosted** – `"past24h"`, `"pastWeek"`, or `"any"`.
- **enrichJobDetails** – `true` to fetch each job page and extract skills (slower).
- **sessionsPerDay**, **minGapHours**, **maxGapHours** – Scheduler behaviour.
- **headless** – `true` for headless Chromium.
- **usePublicSearch** – `true` for no login; `false` to use LinkedIn cookie.
- **includeKeywords** / **excludeKeywords** – Filter jobs by title/company.
- **outputDir** – Where CSVs are written (e.g. `"out"`).
- **email** – Optional SMTP settings for summaries.

For logged-in scraping, set `LINKEDIN_COOKIE` in `.env`; `config.js` reads it.

---

## Running the Scraper

### Option A – Web UI (recommended)

```bash
npm start
```

Open **http://localhost:4001**. From the UI you can override keywords, location, results, and time filter, trigger a run, and download CSVs from Recent Exports (on Home or Exports page).

### Option B – Single run (CLI)

```bash
npm run scrape:once
```

Uses `config.json`, runs one session, writes CSV to `out/`.

### Option C – Scheduler (local)

```bash
npm run start:scheduler
```

Runs multiple sessions per day according to `sessionsPerDay` and gap settings. Suited to an always-on machine or cron/Task Scheduler.

---

## CSV Output Format

| Column        | Description |
|---------------|-------------|
| Title         | Job title |
| Company       | Company name |
| Location      | Job location |
| Link          | Direct link to the posting |
| ListedAt      | When the job was posted (if available) |
| ScrapedAt     | When we scraped it |
| SeniorityHint | Detected level (entry/intern, mid/unspecified, senior) |
| IsEntryLevel  | Boolean for entry-level/intern |
| TechStack     | Comma-separated skills from the description: technologies plus finance, economics and accounting skills (column name kept for compatibility) |

---

## Deduplication

- **Within a session** – In `scraper.js` via `sessionSeenLinks` and `sessionSeenJobIds`.
- **Across sessions** – In `deduplicator.js` using `data/seen-jobs.json` (LinkedIn jobId, with fallback to link + title/company).

Delete `data/seen-jobs.json` to reset history; it is recreated on the next run.

---

## Deployment (GitHub Actions + Vercel)

- **`.github/workflows/scrape.yml`** runs on a schedule (e.g. daily) and on `workflow_dispatch` with optional inputs (keywords, location, results, timePosted). It runs `npm run scrape:once` and can commit CSVs to the repo.
- **Vercel**: Deploy the repo with the static site from `public/` and the serverless function `api/trigger.js`. Set `GITHUB_TOKEN` in Vercel so the UI can trigger the workflow. The actual scraping runs in GitHub Actions, not on Vercel.

---

## License. 

This project is for **personal use**. Add an explicit license **(e.g. MIT)** and Give the **Credits** if You're cloning the Repo and using it for your Personal usecase :)
