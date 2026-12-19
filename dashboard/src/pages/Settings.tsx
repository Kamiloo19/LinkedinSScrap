import { Bell, Database, Download, Gauge, KeyRound, Lock, Palette, RefreshCw, Save, Search, Server, SlidersHorizontal, Wrench } from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { useApp, useToast } from '../store';
import { PageFrame } from '../components/Page';
import { Badge, Button, Chip, cx, Field, Panel, TagInput, Toggle, Unavailable } from '../components/ui';
import { serverApi } from '../lib/api';
import { cacheClear } from '../lib/idb';
import { countMany } from '../lib/analytics';
import { fmtDateTime, fmtNum } from '../lib/format';
import { profileIsEmpty } from '../lib/match';
import type { EmploymentType, MatchProfile, Seniority, Settings as SettingsT } from '../lib/types';

type Section = 'general' | 'appearance' | 'scraper' | 'storage' | 'export' | 'search' | 'matching' | 'notifications' | 'integrations' | 'privacy';
type Icon = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
const SECTIONS: { id: Section; label: string; icon: Icon }[] = [
  { id: 'general', label: 'General', icon: Wrench },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'scraper', label: 'Scraper configuration', icon: Server },
  { id: 'storage', label: 'Data storage', icon: Database },
  { id: 'export', label: 'Export settings', icon: Download },
  { id: 'search', label: 'Search preferences', icon: Search },
  { id: 'matching', label: 'Job matching', icon: Gauge },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'integrations', label: 'API integrations', icon: KeyRound },
  { id: 'privacy', label: 'Privacy', icon: Lock }
];

export default function Settings() {
  const [section, setSection] = useState<Section>('general');
  return (
    <PageFrame>
      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 items-start">
        <nav className="plate p-1.5 flex lg:flex-col gap-0.5 overflow-x-auto lg:sticky lg:top-4" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              aria-current={section === s.id ? 'true' : undefined}
              className={cx(
                'flex items-center gap-2.5 h-8.5 px-2.5 rounded-[3px] text-[13px] whitespace-nowrap cursor-pointer',
                section === s.id ? 'bg-cyan/10 text-cyan' : 'text-tx-2 hover:text-tx hover:bg-white/4'
              )}
            >
              <s.icon size={15} strokeWidth={1.7} />
              {s.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 max-w-[880px]">
          {section === 'general' && <General />}
          {section === 'appearance' && <Appearance />}
          {section === 'scraper' && <ScraperConfig />}
          {section === 'storage' && <Storage />}
          {section === 'export' && <ExportSettings />}
          {section === 'search' && <SearchPrefs />}
          {section === 'matching' && <Matching />}
          {section === 'notifications' && <Notifications />}
          {section === 'integrations' && <Integrations />}
          {section === 'privacy' && <Privacy />}
        </div>
      </div>
    </PageFrame>
  );
}

function useSettings() {
  const { state, update } = useApp();
  const set = (p: Partial<SettingsT>) => update((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  return [state.settings, set] as const;
}

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-2 md:gap-6 py-4 border-b border-line last:border-0">
      <div>
        <div className="text-[13px] text-tx">{label}</div>
        {hint && <div className="text-[12px] text-tx-3 mt-0.5 leading-snug">{hint}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function General() {
  const { mode, state, update, reload, dataset } = useApp();
  const [gh, setGh] = useState(state.settings.github);
  const dirty = JSON.stringify(gh) !== JSON.stringify(state.settings.github);
  return (
    <Panel title="General">
      <Row label="Data source" hint="Detected automatically when the dashboard loads.">
        <div className="flex items-center gap-2">
          <Badge tone={mode === 'server' ? 'toxic' : 'violet'}>{mode === 'server' ? 'Local server' : 'GitHub mirror (static)'}</Badge>
          {dataset && <span className="text-[12px] text-tx-3">{fmtNum(dataset.files.length)} exports loaded {fmtDateTime(dataset.loadedAt)}</span>}
        </div>
        <p className="text-[12px] text-tx-3 mt-2">
          {mode === 'server'
            ? 'Reading out/ directly through the Express server started with npm start.'
            : 'No local server answered, so exports are read from the GitHub repository below. Runs are dispatched to GitHub Actions.'}
        </p>
      </Row>
      <Row label="GitHub repository" hint="Used in static mode to read exports and workflow runs. Must be public.">
        <div className="grid grid-cols-3 gap-2">
          <input className="field" aria-label="Owner" value={gh.owner} onChange={(e) => setGh({ ...gh, owner: e.target.value.trim() })} />
          <input className="field" aria-label="Repository" value={gh.repo} onChange={(e) => setGh({ ...gh, repo: e.target.value.trim() })} />
          <input className="field" aria-label="Branch" value={gh.branch} onChange={(e) => setGh({ ...gh, branch: e.target.value.trim() })} />
        </div>
        <div className="mt-2 flex gap-2">
          <Button
            size="sm"
            variant="primary"
            icon={Save}
            disabled={!dirty || !gh.owner || !gh.repo || !gh.branch}
            onClick={() => {
              update((s) => ({ ...s, settings: { ...s.settings, github: gh } }));
              if (mode === 'github') setTimeout(reload, 50);
            }}
          >
            Save{mode === 'github' ? ' and reload' : ''}
          </Button>
        </div>
      </Row>
      <Row label="Visits" hint="Used for “new since your last visit”.">
        <div className="text-[12.5px] text-tx-2">Previous visit: {state.previousVisitAt ? fmtDateTime(state.previousVisitAt) : 'first visit'}</div>
      </Row>
    </Panel>
  );
}

function Appearance() {
  const [s, set] = useSettings();
  return (
    <Panel title="Appearance">
      <Row label="Motion" hint="“Follow system” respects your OS reduced-motion setting.">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['system', 'Follow system'],
              ['reduce', 'Reduced'],
              ['full', 'Full']
            ] as const
          ).map(([id, label]) => (
            <Chip key={id} active={s.motion === id} onClick={() => set({ motion: id })}>
              {label}
            </Chip>
          ))}
        </div>
      </Row>
      <Row label="Table density" hint="Compact rows fit more jobs on screen and hide skill previews.">
        <div className="flex gap-1.5">
          {(['comfortable', 'compact'] as const).map((d) => (
            <Chip key={d} active={s.density === d} onClick={() => set({ density: d })}>
              {d === 'comfortable' ? 'Comfortable' : 'Compact'}
            </Chip>
          ))}
        </div>
      </Row>
      <Row label="Ambient effects" hint="Drifting fog and particles behind the interface. Turned off automatically with reduced motion.">
        <Toggle checked={s.ambient} onChange={(v) => set({ ambient: v })} label={s.ambient ? 'On' : 'Off'} />
      </Row>
    </Panel>
  );
}

const CONFIG_FIELDS = ['keywords', 'keywordVariants', 'location', 'resultsPerSession', 'timePosted', 'enrichJobDetails', 'saveJobDetails', 'headless', 'usePublicSearch', 'includeKeywords', 'excludeKeywords', 'scheduleMode', 'dailyIstTime', 'sessionsPerDay', 'minGapHours', 'maxGapHours', 'minManualRunGapMinutes'] as const;

function ScraperConfig() {
  const { mode, serverConfig, refreshConfig } = useApp();
  const { toast } = useToast();
  const [cfg, setCfg] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (serverConfig) setCfg({ saveJobDetails: true, minManualRunGapMinutes: 3, ...serverConfig.config });
  }, [serverConfig]);
  if (mode !== 'server')
    return (
      <Panel title="Scraper configuration">
        <Unavailable>
          In static mode the scraper runs in GitHub Actions, which builds its config from <code className="font-mono text-cyan">config.example.json</code> plus the inputs sent with each run. Edit that file in the repository to change defaults.
        </Unavailable>
      </Panel>
    );
  if (!cfg) return <Panel title="Scraper configuration"><div className="text-[12.5px] text-tx-3 py-6">Loading configuration…</div></Panel>;
  const set = (k: string, v: unknown) => setCfg((c) => ({ ...c!, [k]: v }));
  const str = (k: string) => String(cfg[k] ?? '');
  const list = (k: string) => (Array.isArray(cfg[k]) ? (cfg[k] as string[]) : []);
  const save = async () => {
    setSaving(true);
    try {
      const patch: Record<string, unknown> = {};
      for (const k of CONFIG_FIELDS) if (cfg[k] !== undefined) patch[k] = cfg[k];
      const res = await serverApi.putConfig(patch);
      await refreshConfig();
      toast({ tone: 'success', title: 'Configuration saved', body: res.note });
    } catch (err) {
      toast({ tone: 'error', title: 'Configuration not saved', body: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Panel
      title="Scraper configuration"
      actions={
        <>
          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={refreshConfig}>Revert</Button>
          <Button size="sm" variant="primary" icon={Save} disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save to config.json'}</Button>
        </>
      }
      note="Credentials (LinkedIn cookie, SMTP password) are never sent to the browser. Set them in .env. Scheduler timing changes take effect after restarting the server."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Default keywords">
          <input className="field" value={str('keywords')} onChange={(e) => set('keywords', e.target.value)} />
        </Field>
        <Field label="Default location">
          <input className="field" value={str('location')} onChange={(e) => set('location', e.target.value)} />
        </Field>
        <Field label="Keyword variants" className="sm:col-span-2" hint="Searched one by one; results merged and deduplicated.">
          <TagInput value={list('keywordVariants')} onChange={(v) => set('keywordVariants', v)} />
        </Field>
        <Field label="Jobs per run" hint="1 to 100">
          <input type="number" min={1} max={100} className="field num" value={str('resultsPerSession')} onChange={(e) => set('resultsPerSession', Number(e.target.value))} />
        </Field>
        <Field label="Posted within">
          <select className="field" value={str('timePosted')} onChange={(e) => set('timePosted', e.target.value)}>
            <option value="past24h">Past 24 hours</option>
            <option value="pastWeek">Past week</option>
            <option value="any">Any time</option>
          </select>
        </Field>
        <Field label="Require any of">
          <TagInput value={list('includeKeywords')} onChange={(v) => set('includeKeywords', v)} />
        </Field>
        <Field label="Exclude">
          <TagInput value={list('excludeKeywords')} onChange={(v) => set('excludeKeywords', v)} />
        </Field>
        <Field label="Schedule mode">
          <select className="field" value={str('scheduleMode') || 'gap'} onChange={(e) => set('scheduleMode', e.target.value)}>
            <option value="daily_ist">Once a day (IST time)</option>
            <option value="gap">Sessions per day with random gaps</option>
          </select>
        </Field>
        {cfg.scheduleMode === 'daily_ist' ? (
          <Field label="Daily run time (IST)">
            <input className="field font-mono" value={str('dailyIstTime')} onChange={(e) => set('dailyIstTime', e.target.value)} placeholder="10:00" />
          </Field>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Field label="Sessions/day">
              <input type="number" min={1} className="field num" value={str('sessionsPerDay')} onChange={(e) => set('sessionsPerDay', Number(e.target.value))} />
            </Field>
            <Field label="Min gap (h)">
              <input type="number" min={0} className="field num" value={str('minGapHours')} onChange={(e) => set('minGapHours', Number(e.target.value))} />
            </Field>
            <Field label="Max gap (h)">
              <input type="number" min={0} className="field num" value={str('maxGapHours')} onChange={(e) => set('maxGapHours', Number(e.target.value))} />
            </Field>
          </div>
        )}
        <Field label="Cooldown between manual runs (minutes)">
          <input type="number" min={0} className="field num" value={str('minManualRunGapMinutes')} onChange={(e) => set('minManualRunGapMinutes', Number(e.target.value))} />
        </Field>
        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <Toggle checked={!!cfg.enrichJobDetails} onChange={(v) => set('enrichJobDetails', v)} label="Fetch job details" hint="Visit each posting to extract skills (slower)." />
          <Toggle checked={cfg.saveJobDetails !== false} onChange={(v) => set('saveJobDetails', v)} label="Store descriptions" hint="Save full descriptions to data/details/ (not in the CSV)." />
          <Toggle checked={!!cfg.headless} onChange={(v) => set('headless', v)} label="Headless browser" />
          <Toggle checked={!!cfg.usePublicSearch} onChange={(v) => set('usePublicSearch', v)} label="Public search (no login)" hint="Off uses LINKEDIN_COOKIE from .env." />
        </div>
      </div>
    </Panel>
  );
}

function Storage() {
  const { mode, persist, dataset } = useApp();
  const rows: [string, string, string][] = [
    ['Job exports', 'out/*.csv', 'Written by the scraper. Read-only for the dashboard.'],
    ['Run history', 'data/runs.jsonl', 'One line per run with parameters, counters and outcome. Committed by GitHub Actions.'],
    ['Job descriptions', 'data/details/*.json', 'Optional sidecar per export when “Store descriptions” is on.'],
    ['Run logs', 'data/run-logs/*.jsonl', 'Console output of runs started through the server. Git-ignored.'],
    ['Deduplication', 'data/seen-jobs.json', 'Existing cross-session history used by the scraper.'],
    ['Personal data', mode === 'server' ? 'data/dashboard-state.json' : 'browser localStorage', 'Saved jobs, notes, tracker, campaigns and settings. Git-ignored.']
  ];
  return (
    <Panel title="Data storage" note="Plain files, no database. At this size (tens of thousands of rows) parsing the CSVs takes a fraction of a second, so a database would add moving parts without benefit.">
      <ul className="flex flex-col">
        {rows.map(([what, where, desc]) => (
          <li key={what} className="grid grid-cols-1 md:grid-cols-[160px_240px_1fr] gap-1 md:gap-4 py-3 border-b border-line last:border-0 text-[12.5px]">
            <span className="text-tx">{what}</span>
            <code className="font-mono text-[11.5px] text-cyan">{where}</code>
            <span className="text-tx-3">{desc}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 text-[12px] text-tx-2">
        Save status: <span className={persist === 'error' ? 'text-amber' : 'text-toxic'}>{{ idle: 'idle', saving: 'saving…', saved: 'saved to server', local: 'saved in this browser', error: 'server save failed, kept in this browser' }[persist]}</span>
        {dataset?.outputDir && (
          <span className="text-tx-3">
            . CSV folder on disk: <code className="font-mono">{dataset.outputDir}</code>
          </span>
        )}
      </div>
    </Panel>
  );
}

function ExportSettings() {
  const [s, set] = useSettings();
  return (
    <Panel title="Export settings">
      <Row label="Excel-compatible encoding" hint="Adds a UTF-8 byte-order mark so Excel shows accented characters correctly. The scraper's own CSVs use it too.">
        <Toggle checked={s.exportBom} onChange={(v) => set({ exportBom: v })} label={s.exportBom ? 'UTF-8 with BOM' : 'Plain UTF-8'} />
      </Row>
      <Row label="CSV columns" hint="Exports keep the scraper's column order so they open and re-import like native exports.">
        <code className="font-mono text-[11.5px] text-tx-2">Title, Company, Location, Link, TechStack, ListedAt, ScrapedAt, SeniorityHint, IsEntryLevel</code>
      </Row>
    </Panel>
  );
}

function SearchPrefs() {
  const [s, set] = useSettings();
  const { dataset } = useApp();
  const suggestions = useMemo(() => countMany(dataset?.jobs || [], (j) => j.techStack, 200).map((b) => b.key), [dataset]);
  return (
    <Panel title="Search preferences">
      <Row label="Preferred keywords" hint="Powers the “Match preferred keywords” KPI. Matched against extracted skills and titles. Falls back to your profile skills when empty.">
        <TagInput value={s.preferredKeywords} onChange={(v) => set({ preferredKeywords: v.map((x) => x.toLowerCase()) })} placeholder="python, airflow, dbt" suggestions={suggestions} />
      </Row>
      <Row label="Rows per page" hint="Job Explorer default.">
        <select className="field !w-auto" value={s.pageSize} onChange={(e) => set({ pageSize: Number(e.target.value) })}>
          {[25, 50, 100, 200].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Row>
    </Panel>
  );
}

const LEVELS: Seniority[] = ['Intern', 'Entry-level', 'Associate', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Director'];
const EMP: EmploymentType[] = ['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship'];

function Matching() {
  const { state, update, scores, dataset } = useApp();
  const p = state.profile;
  const set = (patch: Partial<MatchProfile>) => update((s) => ({ ...s, profile: { ...s.profile, ...patch } }));
  const suggestions = useMemo(() => countMany(dataset?.jobs || [], (j) => j.techStack, 200).map((b) => b.key), [dataset]);
  const dist = useMemo(() => {
    if (!scores) return null;
    let hi = 0;
    let mid = 0;
    let scored = 0;
    for (const r of scores.values()) {
      if (r.score === null) continue;
      scored++;
      if (r.score >= 75) hi++;
      else if (r.score >= 50) mid++;
    }
    return { hi, mid, scored };
  }, [scores]);
  const W: [keyof MatchProfile['weights'], string][] = [
    ['title', 'Title similarity'],
    ['skills', 'Skills overlap'],
    ['location', 'Location fit'],
    ['seniority', 'Seniority fit'],
    ['employment', 'Employment type'],
    ['company', 'Company of interest']
  ];
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Match profile"
        icon={SlidersHorizontal}
        note="The score is a weighted average of the criteria you fill in, using only those that can be checked for each job. It runs entirely in your browser, needs no AI service, and is a sorting aid rather than a prediction."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Target job titles">
            <TagInput value={p.targetTitles} onChange={(v) => set({ targetTitles: v })} placeholder="data engineer, analytics engineer" />
          </Field>
          <Field label="Skills you have" hint="Compared with the skills extracted from each job description (tech, finance and economics)">
            <TagInput value={p.skills} onChange={(v) => set({ skills: v.map((x) => x.toLowerCase()) })} placeholder="python, sql, airflow" suggestions={suggestions} />
          </Field>
          <Field label="Preferred locations">
            <TagInput value={p.preferredLocations} onChange={(v) => set({ preferredLocations: v })} placeholder="Netherlands, Berlin" />
          </Field>
          <Field label="Remote preference" hint="Only listings that state remote or hybrid can match this">
            <select className="field" value={p.remotePreference} onChange={(e) => set({ remotePreference: e.target.value as MatchProfile['remotePreference'] })}>
              <option value="any">No preference</option>
              <option value="remote">Remote only</option>
              <option value="hybrid-or-remote">Hybrid or remote</option>
            </select>
          </Field>
          <Field label="Experience level">
            <select className="field" value={p.experienceLevel} onChange={(e) => set({ experienceLevel: e.target.value as Seniority | '' })}>
              <option value="">Not set</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Employment types">
            <div className="flex flex-wrap gap-1.5">
              {EMP.map((e) => (
                <Chip key={e} active={p.employmentTypes.includes(e)} onClick={() => set({ employmentTypes: p.employmentTypes.includes(e) ? p.employmentTypes.filter((x) => x !== e) : [...p.employmentTypes, e] })}>
                  {e}
                </Chip>
              ))}
            </div>
          </Field>
          <Field label="Companies of interest">
            <TagInput value={p.companiesOfInterest} onChange={(v) => set({ companiesOfInterest: v })} placeholder="Adyen, Booking.com" />
          </Field>
          <Field label="Industries" hint="Kept for reference. Job data has no industry field, so it doesn't affect the score.">
            <TagInput value={p.industries} onChange={(v) => set({ industries: v })} placeholder="fintech, logistics" />
          </Field>
        </div>
      </Panel>
      <Panel title="Weights" note="0 turns a criterion off. Weights are relative to each other.">
        <ul className="flex flex-col gap-3">
          {W.map(([k, label]) => (
            <li key={k} className="grid grid-cols-[160px_1fr_28px] items-center gap-4 text-[13px]">
              <span className="text-tx-2">{label}</span>
              <input type="range" className="range" min={0} max={5} step={1} value={p.weights[k]} aria-label={`${label} weight`} onChange={(e) => set({ weights: { ...p.weights, [k]: Number(e.target.value) } })} />
              <span className="num text-right text-tx">{p.weights[k]}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 text-[12.5px] text-tx-2">
          {profileIsEmpty(p) || !dist ? (
            'Fill in at least one criterion to score jobs.'
          ) : (
            <>
              Of {fmtNum(dist.scored)} scored jobs, <span className="text-toxic num">{fmtNum(dist.hi)}</span> score 75 or more and <span className="text-cyan num">{fmtNum(dist.mid)}</span> score 50 to 74.
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}

function Notifications() {
  const [s, set] = useSettings();
  return (
    <Panel title="Notifications" note="Notifications appear in the bell menu while the dashboard is open. Nothing is sent by email or push.">
      <div className="flex flex-col gap-4">
        <Toggle checked={s.notifyFollowUps} onChange={(v) => set({ notifyFollowUps: v })} label="Follow-up reminders" hint="When an application's follow-up date is due within a day or overdue." />
        <Toggle checked={s.notifyNewJobs} onChange={(v) => set({ notifyNewJobs: v })} label="New jobs since last visit" />
        <Toggle checked={s.notifyRuns} onChange={(v) => set({ notifyRuns: v })} label="Scrape finished or failed" hint="Runs started on the local server." />
      </div>
      <p className="mt-4 text-[12px] text-tx-3">The scraper's own email summary is configured with SMTP settings in .env and config.json.</p>
    </Panel>
  );
}

function Integrations() {
  const { mode, serverConfig } = useApp();
  const sec = serverConfig?.secrets;
  const item = (label: string, ok: boolean | undefined, how: ReactNode) => (
    <li className="grid grid-cols-1 md:grid-cols-[200px_120px_1fr] gap-1 md:gap-4 py-3 border-b border-line last:border-0 text-[12.5px] items-center">
      <span className="text-tx">{label}</span>
      {ok === undefined ? <Badge>Unknown</Badge> : ok ? <Badge tone="toxic">Configured</Badge> : <Badge>Not set</Badge>}
      <span className="text-tx-3">{how}</span>
    </li>
  );
  return (
    <Panel title="API integrations" note="Only whether a secret is present is shown. Values are never sent to the browser, logged or exported.">
      {mode !== 'server' && (
        <div className="mb-3">
          <Unavailable>Secret status is only available from the local server. On Vercel, set GITHUB_TOKEN in the project's environment variables.</Unavailable>
        </div>
      )}
      <ul>
        {item('LinkedIn session cookie', sec?.linkedInCookieConfigured, <>LINKEDIN_COOKIE in .env. Only used when public search is off.</>)}
        {item('SMTP email', sec?.smtpConfigured, <>SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_TO, MAIL_FROM in .env.</>)}
        {item('GitHub token', sec?.githubTokenConfigured, <>GITHUB_TOKEN, used by api/trigger.js to dispatch the workflow.</>)}
        {item('AI matching', false, <>Not used. Matching is a transparent keyword score that works offline.</>)}
      </ul>
    </Panel>
  );
}

function Privacy() {
  const { mode, navigate } = useApp();
  const { toast } = useToast();
  return (
    <Panel title="Privacy">
      <ul className="flex flex-col gap-2.5 text-[13px] text-tx-2 leading-relaxed list-disc pl-5 marker:text-brass">
        <li>Everything is processed in your browser. {mode === 'server' ? 'Personal data is stored on your own machine.' : 'Personal data is stored in this browser only.'}</li>
        <li>The dashboard makes no analytics or tracking requests. {mode === 'github' ? 'It contacts api.github.com and raw.githubusercontent.com to read the public repository.' : 'It talks only to the local server.'}</li>
        <li>Opening a job goes to LinkedIn in a new tab, without your notes or match data.</li>
        <li>Run logs are scrubbed of cookie values and tokens before they're stored or shown.</li>
        <li>Personal data (saved jobs, notes, tracker) is git-ignored and never committed by the workflow.</li>
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={async () => {
            await cacheClear();
            toast({ tone: 'success', title: 'Cached downloads cleared', body: 'Exports cached from GitHub will be fetched again next time.' });
          }}
        >
          Clear cached downloads
        </Button>
        <Button size="sm" variant="ghost" onClick={() => navigate('data')}>
          Back up or reset personal data
        </Button>
      </div>
    </Panel>
  );
}
