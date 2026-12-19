import { DAY } from './format';
import type { Application, Filters, Job, SavedJob } from './types';

export const EMPTY_FILTERS: Filters = {
  q: '',
  title: '',
  keywords: [],
  domains: [],
  company: '',
  location: '',
  countries: [],
  workModes: [],
  employmentTypes: [],
  seniorities: [],
  postedWithinDays: null,
  collectedFrom: '',
  collectedTo: '',
  sources: [],
  campaign: '',
  saved: 'any',
  appStatus: '',
  minScore: 0
};

export function activeFilterCount(f: Filters): number {
  let n = 0;
  if (f.q) n++;
  if (f.title) n++;
  if (f.keywords.length) n++;
  if (f.domains?.length) n++;
  if (f.company) n++;
  if (f.location) n++;
  if (f.countries.length) n++;
  if (f.workModes.length) n++;
  if (f.employmentTypes.length) n++;
  if (f.seniorities.length) n++;
  if (f.postedWithinDays) n++;
  if (f.collectedFrom || f.collectedTo) n++;
  if (f.sources.length) n++;
  if (f.campaign) n++;
  if (f.saved !== 'any') n++;
  if (f.appStatus) n++;
  if (f.minScore) n++;
  return n;
}

export function applyFilters(
  jobs: Job[],
  f: Filters,
  ctx: { saved: Record<string, SavedJob>; appsByJob: Map<string, Application>; score?: (j: Job) => number | null; now?: number }
): Job[] {
  const now = ctx.now ?? Date.now();
  const q = f.q.trim().toLowerCase();
  const title = f.title.trim().toLowerCase();
  const company = f.company.trim().toLowerCase();
  const location = f.location.trim().toLowerCase();
  const from = f.collectedFrom ? new Date(`${f.collectedFrom}T00:00:00`).getTime() : null;
  const to = f.collectedTo ? new Date(`${f.collectedTo}T23:59:59.999`).getTime() : null;
  return jobs.filter((j) => {
    if (q && !`${j.title} ${j.company} ${j.location} ${j.techStack.join(' ')}`.toLowerCase().includes(q)) return false;
    if (title && !j.title.toLowerCase().includes(title)) return false;
    if (company && !j.company.toLowerCase().includes(company)) return false;
    if (location && !j.location.toLowerCase().includes(location)) return false;
    if (f.keywords.length && !f.keywords.every((k) => j.techStack.includes(k) || j.title.toLowerCase().includes(k))) return false;
    if (f.domains?.length && !f.domains.includes(j.domain)) return false;
    if (f.countries.length && !f.countries.includes(j.country || 'Unknown')) return false;
    if (f.workModes.length && !f.workModes.includes(j.workMode)) return false;
    if (f.employmentTypes.length && !f.employmentTypes.includes(j.employmentType)) return false;
    if (f.seniorities.length && !f.seniorities.includes(j.seniority)) return false;
    if (f.postedWithinDays) {
      if (j.listedAtMs === null || now - j.listedAtMs > f.postedWithinDays * DAY) return false;
    }
    if (from !== null && (j.scrapedAtMs === null || j.scrapedAtMs < from)) return false;
    if (to !== null && (j.scrapedAtMs === null || j.scrapedAtMs > to)) return false;
    if (f.sources.length && !f.sources.includes(j.source)) return false;
    if (f.campaign) {
      if (f.campaign === '__none' ? j.campaign : j.campaign?.id !== f.campaign) return false;
    }
    if (f.saved === 'saved' && !ctx.saved[j.key]) return false;
    if (f.saved === 'unsaved' && ctx.saved[j.key]) return false;
    if (f.appStatus) {
      const app = ctx.appsByJob.get(j.key);
      if (f.appStatus === 'untracked' ? !!app : app?.status !== f.appStatus) return false;
    }
    if (f.minScore && ctx.score) {
      const s = ctx.score(j);
      if (s === null || s < f.minScore) return false;
    }
    return true;
  });
}
