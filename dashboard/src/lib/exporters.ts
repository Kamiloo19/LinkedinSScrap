import { toCsv } from './csv';
import type { Application, Job, SavedJob } from './types';

// Same columns and order as src/fileWriter.js, so exports re-import cleanly
// and open in the same spreadsheets as the scraper's own CSVs.
export const LEGACY_HEADER = ['Title', 'Company', 'Location', 'Link', 'TechStack', 'ListedAt', 'ScrapedAt', 'SeniorityHint', 'IsEntryLevel'];

export function jobsToLegacyCsv(jobs: Job[], bom = true): string {
  return toCsv(
    LEGACY_HEADER,
    jobs.map((j) => [
      j.title,
      j.company,
      j.location,
      j.link,
      j.techStack.join(', '),
      j.listedAt || '',
      j.scrapedAt || '',
      j.seniorityHint || '',
      j.isEntryLevel === null ? '' : String(j.isEntryLevel)
    ]),
    bom
  );
}

export function jobToJson(j: Job, extra: Record<string, unknown> = {}) {
  return {
    jobId: j.jobId,
    title: j.title,
    company: j.company,
    location: j.location,
    country: j.country,
    link: j.link,
    listedAt: j.listedAt,
    scrapedAt: j.scrapedAt,
    seniorityHint: j.seniorityHint,
    seniority: j.seniority,
    employmentType: j.employmentType,
    workMode: j.workMode,
    isEntryLevel: j.isEntryLevel,
    techStack: j.techStack,
    source: j.source,
    sourceFiles: j.files,
    campaign: j.campaign,
    description: j.description,
    ...extra
  };
}

export function savedToCsv(
  rows: { job: { title: string; company: string; location: string; link: string }; saved: SavedJob; note: string; app?: Application }[],
  bom = true
) {
  return toCsv(
    ['Title', 'Company', 'Location', 'Link', 'Priority', 'Tags', 'SavedAt', 'ApplicationStatus', 'Notes'],
    rows.map((r) => [r.job.title, r.job.company, r.job.location, r.job.link, r.saved.priority, r.saved.tags.join('; '), r.saved.savedAt, r.app?.status || '', r.note]),
    bom
  );
}

export function download(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}
