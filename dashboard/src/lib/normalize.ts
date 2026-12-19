import { jobDomain } from './domains';
import { parseCsv } from './csv';
import type {
  CsvFormat,
  Dataset,
  DetailFile,
  EmploymentType,
  FileInfo,
  Job,
  QualityReport,
  RawFile,
  RunRecord,
  Seniority,
  WorkMode
} from './types';

// Column order used by src/fileWriter.js (headerless files rely on it).
const CURRENT_COLUMNS = ['Title', 'Company', 'Location', 'Link', 'TechStack', 'ListedAt', 'ScrapedAt', 'SeniorityHint', 'IsEntryLevel'];

const US_STATES = new Set(
  'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR'.split(' ')
);

// LinkedIn country subdomains — only used when the location text has no country.
const SUBDOMAIN_COUNTRY: Record<string, string> = {
  www: 'United States', in: 'India', uk: 'United Kingdom', br: 'Brazil', ca: 'Canada', ae: 'United Arab Emirates',
  fr: 'France', es: 'Spain', sg: 'Singapore', de: 'Germany', au: 'Australia', nl: 'Netherlands', pt: 'Portugal',
  sa: 'Saudi Arabia', pl: 'Poland', id: 'Indonesia', my: 'Malaysia', eg: 'Egypt', ph: 'Philippines', it: 'Italy',
  ie: 'Ireland', se: 'Sweden', tr: 'Türkiye', za: 'South Africa', cn: 'China', mx: 'Mexico', be: 'Belgium',
  vn: 'Vietnam', ch: 'Switzerland', co: 'Colombia', il: 'Israel', pk: 'Pakistan', gr: 'Greece', jp: 'Japan',
  ro: 'Romania', pe: 'Peru', cl: 'Chile', kr: 'South Korea', bg: 'Bulgaria', hk: 'Hong Kong SAR', ar: 'Argentina',
  hu: 'Hungary', th: 'Thailand', ma: 'Morocco', lt: 'Lithuania', qa: 'Qatar', fi: 'Finland', dk: 'Denmark',
  ke: 'Kenya', ua: 'Ukraine', at: 'Austria', om: 'Oman', rs: 'Serbia', nz: 'New Zealand', mt: 'Malta',
  sk: 'Slovakia', cz: 'Czechia', kw: 'Kuwait', jo: 'Jordan', lk: 'Sri Lanka', no: 'Norway', ng: 'Nigeria',
  tw: 'Taiwan', kz: 'Kazakhstan', ee: 'Estonia', lu: 'Luxembourg', np: 'Nepal', hr: 'Croatia', lv: 'Latvia',
  bh: 'Bahrain', cr: 'Costa Rica', uy: 'Uruguay', ec: 'Ecuador', cy: 'Cyprus', bd: 'Bangladesh', dz: 'Algeria',
  tn: 'Tunisia', gh: 'Ghana', lb: 'Lebanon'
};

const REGION_LABELS = new Set(['EMEA', 'APAC', 'NAMER', 'LATAM', 'Latin America', 'European Union', 'European Economic Area', 'Europe', 'Asia', 'Worldwide', 'Remote']);
const AREA_RE = /\b(area|metropolitan|greater|region|metro|metroplex)\b/i;

export function extractJobId(link: string): string | null {
  if (!link) return null;
  const direct = link.match(/\/jobs\/view\/(\d{5,})(?:[/?#]|$)/);
  if (direct) return direct[1];
  const trailing = link.split(/[?#]/)[0].replace(/\/+$/, '').match(/-(\d{6,})$/);
  if (trailing) return trailing[1];
  const q = link.match(/[?&](?:currentJobId|jobId)=(\d+)/);
  return q ? q[1] : null;
}

function subdomain(link: string): string | null {
  const m = link.match(/^https?:\/\/([a-z]{2,3})\.linkedin\.com/i);
  return m ? m[1].toLowerCase() : null;
}

export function parseLocation(location: string, link: string) {
  const parts = location.split(',').map((p) => p.trim()).filter(Boolean);
  const sub = subdomain(link);
  const last = parts[parts.length - 1] || '';
  let country: string | null = null;
  let region: string | null = null;
  let countryInferred = false;
  const masked = /^\*+(\s\*+)*$/.test(last);

  if (!last || masked) {
    // nothing usable in the text
  } else if (US_STATES.has(last) && (sub === 'www' || parts.length >= 2)) {
    country = 'United States';
  } else if (REGION_LABELS.has(last)) {
    region = last;
  } else if (!AREA_RE.test(last)) {
    country = last;
  }
  if (!country && !region && sub && SUBDOMAIN_COUNTRY[sub]) {
    country = SUBDOMAIN_COUNTRY[sub];
    countryInferred = true;
  }
  let city: string | null = null;
  if (parts.length >= 2) city = parts[0];
  else if (parts.length === 1 && AREA_RE.test(parts[0])) city = parts[0].replace(/^Greater\s+/i, '').replace(/\s+(Metropolitan\s+)?(Area|Region)$/i, '');
  return { country, region, city, countryInferred };
}

const has = (re: RegExp, s: string) => re.test(s);

export function inferWorkMode(title: string, location: string): WorkMode {
  const t = `${title} ${location}`.toLowerCase();
  if (has(/\bhybrid\b|h[ií]brido|hybride/, t)) return 'Hybrid';
  if (has(/\bremote\b|remoto|remota|work from home|\bwfh\b|home[\s-]?office|teletrabajo|t[eé]l[eé]travail|anywhere/, t)) return 'Remote';
  if (has(/on[\s-]?site|presencial|\bin[\s-]office\b/, t)) return 'On-site';
  return 'Not stated';
}

export function inferEmploymentType(title: string): EmploymentType {
  const t = title.toLowerCase();
  if (has(/\bintern(ship)?s?\b|est[aá]gi|\bstagiaire\b|\bpracticante\b|\bpraktikant|\bapprenti|\bwerkstudent|working student|\bco-?op\b/, t)) return 'Internship';
  if (has(/\btemporary\b|\btemp\b|\bseasonal\b|tempor[aá]ri/, t)) return 'Temporary';
  if (has(/\bcontract(or)?\b|fixed[\s-]term|\bfreelanc|\bpj\b|\bcdd\b|\bconsultant \(contract/, t)) return 'Contract';
  if (has(/part[\s-]time|teilzeit|meio per[ií]odo/, t)) return 'Part-time';
  if (has(/full[\s-]time|\bpermanent\b|\bcdi\b|\bclt\b|vollzeit/, t)) return 'Full-time';
  return 'Not stated';
}

export function inferSeniority(title: string): Seniority {
  const t = title.toLowerCase();
  if (has(/\bintern(ship)?s?\b|est[aá]gi|\bstagiaire|\bpracticante|\bwerkstudent|working student|\bco-?op\b/, t)) return 'Intern';
  if (has(/\bdirector\b|\bvp\b|vice president|\bhead of\b|\bdiretor|\bdirectora?\b/, t)) return 'Director';
  if (has(/\bmanager\b|\bgerente\b|\bmanagement\b/, t)) return 'Manager';
  if (has(/\blead\b|\bstaff\b|\bprincipal\b|\barchitect\b|\btech lead\b|\bl[ií]der\b/, t)) return 'Lead';
  if (has(/\bsenior\b|\bsr\.?\b|s[eê]nior|\biii\b|\biv\b|\bl5\b|\bl6\b/, t)) return 'Senior';
  if (has(/\bjunior\b|\bjr\.?\b|j[uú]nior|entry[\s-]level|\bgraduate\b|\bfresher\b|\btrainee\b|new grad|early career|\bi\b(?!\w)/, t)) return 'Entry-level';
  if (has(/\bassociate\b|\bassoc\b/, t)) return 'Associate';
  if (has(/\bmid\b|mid[\s-]level|intermediate|\bpleno\b|\bii\b|confirm[eé]/, t)) return 'Mid-level';
  return 'Not stated';
}

function toMs(value: string | null): number | null {
  if (!value) return null;
  const v = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

function fileTimestamp(name: string): string | null {
  const m = name.match(/linkedin-jobs-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z/);
  return m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z` : null;
}

interface ParsedRow {
  title: string;
  company: string;
  location: string;
  link: string;
  techStack: string | null;
  listedAt: string;
  scrapedAt: string;
  seniorityHint: string;
  isEntryLevel: string;
}

export function parseExportFile(file: RawFile): { info: FileInfo; rows: ParsedRow[] } {
  const text = file.content.replace(/^﻿/, '');
  const table = parseCsv(text);
  let format: CsvFormat;
  let columns: string[];
  let body = table;
  if (table.length && table[0][0] === 'Title') {
    columns = table[0].map((c) => c.trim());
    body = table.slice(1);
    format = columns.length === 6 ? '6-col header' : columns.length === 8 ? '8-col header' : '9-col header';
  } else {
    columns = CURRENT_COLUMNS;
    format = '9-col headerless';
  }
  const idx = (name: string) => columns.indexOf(name);
  const iTitle = idx('Title');
  const iCompany = idx('Company');
  const iLoc = idx('Location');
  const iLink = idx('Link');
  const iStack = idx('TechStack');
  const iListed = idx('ListedAt');
  const iScraped = idx('ScrapedAt');
  const iSen = idx('SeniorityHint');
  const iEntry = idx('IsEntryLevel');
  const rows: ParsedRow[] = [];
  let malformed = 0;
  for (const r of body) {
    if (r.length !== columns.length) {
      malformed += 1;
      if (r.length < 4) continue;
    }
    const get = (i: number) => (i >= 0 && i < r.length ? r[i].trim() : '');
    rows.push({
      title: get(iTitle),
      company: get(iCompany),
      location: get(iLoc),
      link: get(iLink),
      techStack: iStack >= 0 ? get(iStack) : null,
      listedAt: get(iListed),
      scrapedAt: get(iScraped),
      seniorityHint: get(iSen),
      isEntryLevel: get(iEntry)
    });
  }
  return {
    info: {
      name: file.name,
      format,
      rows: rows.length,
      malformedRows: malformed,
      size: file.size ?? file.content.length,
      timestamp: fileTimestamp(file.name),
      modified: file.modified,
      imported: /-imported\.csv$/.test(file.name)
    },
    rows
  };
}

function canonicalLink(link: string) {
  return link.split(/[?#]/)[0].replace(/\/+$/, '');
}

export function buildDataset(input: {
  source: 'server' | 'github';
  files: RawFile[];
  details?: DetailFile[];
  runs?: RunRecord[];
  seenJobs?: Dataset['seenJobs'];
  outputDir?: string;
}): Dataset {
  const details = input.details || [];
  const runs = input.runs || [];
  const descByKey = new Map<string, string>();
  const campaignByFile = new Map<string, { campaign: Job['campaign']; query: Job['query'] }>();
  for (const d of details) {
    campaignByFile.set(d.csvFile, { campaign: d.campaign || null, query: d.query || null });
    for (const j of d.jobs || []) {
      const key = j.jobId || extractJobId(j.link) || canonicalLink(j.link);
      if (j.description) descByKey.set(key, j.description);
    }
  }
  for (const r of runs) {
    if (r.csvFile && !campaignByFile.has(r.csvFile)) {
      campaignByFile.set(r.csvFile, { campaign: r.campaign || null, query: { keywords: r.params?.keywords, location: r.params?.location } });
    }
  }

  const sorted = [...input.files].sort((a, b) => a.name.localeCompare(b.name));
  const byKey = new Map<string, Job>();
  const infos: FileInfo[] = [];
  const quality: QualityReport = {
    totalRows: 0,
    uniqueJobs: 0,
    duplicateRows: 0,
    malformedRows: 0,
    headerlessFiles: 0,
    missing: { title: 0, company: 0, location: 0, listedAt: 0, scrapedAt: 0, techStack: 0, link: 0 },
    techStackUnavailable: 0,
    invalidDates: 0,
    maskedListings: 0,
    formats: {}
  };

  for (const file of sorted) {
    const { info, rows } = parseExportFile(file);
    infos.push(info);
    quality.malformedRows += info.malformedRows;
    quality.formats[info.format] = (quality.formats[info.format] || 0) + 1;
    if (info.format === '9-col headerless') quality.headerlessFiles += 1;
    const attribution = campaignByFile.get(file.name);
    for (const row of rows) {
      quality.totalRows += 1;
      if (!row.title) quality.missing.title += 1;
      if (!row.company) quality.missing.company += 1;
      if (!row.location) quality.missing.location += 1;
      if (!row.listedAt) quality.missing.listedAt += 1;
      if (!row.scrapedAt) quality.missing.scrapedAt += 1;
      if (row.techStack === null) quality.techStackUnavailable += 1;
      else if (!row.techStack) quality.missing.techStack += 1;
      if (!row.link) {
        quality.missing.link += 1;
        continue;
      }
      const listedAtMs = toMs(row.listedAt || null);
      const scrapedAtMs = toMs(row.scrapedAt || null) ?? toMs(info.timestamp);
      if ((row.listedAt && listedAtMs === null) || (row.scrapedAt && toMs(row.scrapedAt) === null)) quality.invalidDates += 1;

      const jobId = extractJobId(row.link);
      const key = jobId || canonicalLink(row.link);
      const existing = byKey.get(key);
      if (existing) {
        quality.duplicateRows += 1;
        existing.occurrences += 1;
        existing.files.push(file.name);
        // Keep earliest collection; fill gaps from later rows.
        if (scrapedAtMs !== null && (existing.scrapedAtMs === null || scrapedAtMs < existing.scrapedAtMs)) {
          existing.scrapedAtMs = scrapedAtMs;
          existing.scrapedAt = new Date(scrapedAtMs).toISOString();
        }
        if (!existing.hasTechStack && row.techStack !== null) {
          existing.hasTechStack = true;
          existing.techStack = splitStack(row.techStack);
        }
        continue;
      }
      const loc = parseLocation(row.location, row.link);
      const sub = subdomain(row.link);
      const hint = row.seniorityHint || null;
      byKey.set(key, {
        key,
        jobId,
        title: row.title,
        company: row.company,
        location: row.location,
        link: row.link,
        domain: jobDomain(row.title),
        techStack: row.techStack ? splitStack(row.techStack) : [],
        hasTechStack: row.techStack !== null,
        listedAt: row.listedAt || null,
        listedAtMs,
        scrapedAt: scrapedAtMs !== null ? new Date(scrapedAtMs).toISOString() : null,
        scrapedAtMs,
        seniorityHint: hint,
        seniority: inferSeniority(row.title),
        isEntryLevel: row.isEntryLevel === '' ? null : row.isEntryLevel === 'true',
        country: loc.country,
        countryInferred: loc.countryInferred,
        region: loc.region,
        city: loc.city,
        workMode: inferWorkMode(row.title, row.location),
        employmentType: inferEmploymentType(row.title),
        source: sub ? `LinkedIn · ${sub}` : 'LinkedIn',
        sourceFile: file.name,
        occurrences: 1,
        files: [file.name],
        campaign: attribution?.campaign || null,
        query: attribution?.query || null,
        description: descByKey.get(key) || null
      });
    }
  }
  const jobs = [...byKey.values()].sort((a, b) => (b.scrapedAtMs || 0) - (a.scrapedAtMs || 0));
  const masked = /^[*\s]+$/;
  quality.maskedListings = jobs.filter((j) => masked.test(j.title) || masked.test(j.company)).length;
  quality.uniqueJobs = jobs.length;
  return {
    source: input.source,
    loadedAt: new Date().toISOString(),
    jobs,
    files: infos.sort((a, b) => (b.timestamp || b.name).localeCompare(a.timestamp || a.name)),
    runs: [...runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    quality,
    seenJobs: input.seenJobs,
    outputDir: input.outputDir,
    descriptionsAvailable: jobs.filter((j) => j.description).length
  };
}

function splitStack(s: string): string[] {
  return s
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}
