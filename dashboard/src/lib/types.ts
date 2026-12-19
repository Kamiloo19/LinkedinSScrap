export type WorkMode = 'Remote' | 'Hybrid' | 'On-site' | 'Not stated';
export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Temporary' | 'Internship' | 'Not stated';
export type Seniority =
  | 'Intern'
  | 'Entry-level'
  | 'Associate'
  | 'Mid-level'
  | 'Senior'
  | 'Lead'
  | 'Manager'
  | 'Director'
  | 'Not stated';

export type CsvFormat = '6-col header' | '8-col header' | '9-col header' | '9-col headerless';

export interface RawFile {
  name: string;
  size?: number;
  modified?: string;
  content: string;
}

export interface DetailFile {
  csvFile: string;
  runId?: string;
  campaign?: { id: string; name: string } | null;
  query?: { keywords?: string; location?: string };
  jobs: { jobId: string | null; link: string; description: string }[];
}

export interface RunStats {
  queriesPlanned?: number;
  queriesRun?: number;
  pagesVisited?: number;
  cardsSeen?: number;
  filteredByLocation?: number;
  filteredByKeyword?: number;
  duplicatesInSession?: number;
  duplicatesFromHistory?: number;
  accepted?: number;
  enrichAttempted?: number;
  enrichFailed?: number;
  filteredByPipeline?: number;
  errors?: number;
}

export interface RunRecord {
  id: string;
  trigger: string;
  campaign?: { id: string; name: string } | null;
  params: {
    keywords?: string;
    keywordVariants?: string[];
    location?: string;
    resultsPerSession?: number;
    timePosted?: string;
    enrichJobDetails?: boolean;
  };
  startedAt: string;
  endedAt?: string | null;
  durationMs?: number;
  status: 'running' | 'completed' | 'failed';
  newJobs?: number;
  csvFile?: string | null;
  stats?: RunStats;
  error?: string | null;
}

export interface LogLine {
  seq: number;
  ts: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
}

export interface LiveRun extends RunRecord {
  progress?: {
    value: number;
    phase: string;
    query?: string | null;
    collected?: number;
    target?: number;
    enrichIndex?: number;
    enrichTotal?: number;
  };
  logs?: LogLine[];
  logSeq?: number;
  logsAvailable?: boolean;
  result?: { newJobs: number; csvFile: string | null } | null;
}

export interface Job {
  key: string;
  jobId: string | null;
  title: string;
  company: string;
  location: string;
  link: string;
  techStack: string[];
  domain: string; // from the title, see lib/domains.ts
  hasTechStack: boolean; // false when the source file pre-dates the TechStack column
  listedAt: string | null;
  listedAtMs: number | null;
  scrapedAt: string | null;
  scrapedAtMs: number | null;
  seniorityHint: string | null; // as written by the scraper
  seniority: Seniority; // inferred from title (transparent heuristic)
  isEntryLevel: boolean | null;
  country: string | null;
  countryInferred: boolean; // true when taken from the LinkedIn subdomain rather than the location text
  region: string | null; // e.g. EMEA / APAC when no country is given
  city: string | null;
  workMode: WorkMode;
  employmentType: EmploymentType;
  source: string; // e.g. "LinkedIn · in"
  sourceFile: string;
  occurrences: number;
  files: string[];
  campaign: { id: string; name: string } | null;
  query: { keywords?: string; location?: string } | null;
  description: string | null;
}

export interface FileInfo {
  name: string;
  format: CsvFormat;
  rows: number;
  malformedRows: number;
  size: number;
  timestamp: string | null; // from file name
  modified?: string;
  imported: boolean;
}

export interface QualityReport {
  totalRows: number;
  uniqueJobs: number;
  duplicateRows: number;
  malformedRows: number;
  headerlessFiles: number;
  missing: Record<'title' | 'company' | 'location' | 'listedAt' | 'scrapedAt' | 'techStack' | 'link', number>;
  techStackUnavailable: number; // rows from files without the column
  invalidDates: number;
  maskedListings: number; // LinkedIn showed ***** instead of the title or company
  formats: Record<string, number>;
}

export interface Dataset {
  source: 'server' | 'github';
  loadedAt: string;
  jobs: Job[];
  files: FileInfo[];
  runs: RunRecord[];
  quality: QualityReport;
  seenJobs?: { totalJobIds: number; totalLinks: number; totalTitleCompanyKeys: number };
  outputDir?: string;
  descriptionsAvailable: number;
}

export const STAGES = [
  'Discovered',
  'Shortlisted',
  'Ready to Apply',
  'Applied',
  'Interview',
  'Assessment',
  'Offer',
  'Rejected',
  'Archived'
] as const;
export type Stage = (typeof STAGES)[number];

export interface Application {
  id: string;
  jobKey: string | null;
  title: string;
  company: string;
  location: string;
  link: string;
  status: Stage;
  createdAt: string;
  updatedAt: string;
  appliedAt: string | null;
  followUpAt: string | null;
  notes: string;
  interviewNotes: string;
  companyInfo: string;
  history: { status: Stage; at: string }[];
}

export interface JobSnapshot {
  title: string;
  company: string;
  location: string;
  link: string;
  listedAt?: string | null;
  scrapedAt?: string | null;
}

export interface SavedJob {
  savedAt: string;
  tags: string[];
  priority: 'high' | 'medium' | 'low';
  // Kept so saved jobs survive when an export file is removed or the data source changes
  snapshot?: JobSnapshot;
}

export interface Campaign {
  id: string;
  name: string;
  keywords: string;
  keywordVariants: string[];
  location: string;
  resultsPerSession: number;
  timePosted: 'past24h' | 'pastWeek' | 'any';
  enrichJobDetails: boolean;
  includeKeywords: string[];
  excludeKeywords: string[];
  status: 'active' | 'paused';
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string | null;
  lastRunId?: string | null;
  lastRunStatus?: string | null;
}

export interface Filters {
  q: string;
  title: string;
  keywords: string[]; // extracted skills (all must match)
  domains: string[]; // job domains (any may match)
  company: string;
  location: string;
  countries: string[];
  workModes: WorkMode[];
  employmentTypes: EmploymentType[];
  seniorities: Seniority[];
  postedWithinDays: number | null;
  collectedFrom: string; // yyyy-mm-dd
  collectedTo: string;
  sources: string[];
  campaign: string; // campaign id | '' | '__none'
  saved: 'any' | 'saved' | 'unsaved';
  appStatus: string; // '' | 'untracked' | Stage
  minScore: number;
}

export interface FilterPreset {
  id: string;
  name: string;
  filters: Filters;
  createdAt: string;
}

export interface MatchProfile {
  targetTitles: string[];
  preferredLocations: string[];
  skills: string[];
  experienceLevel: Seniority | '';
  remotePreference: 'any' | 'remote' | 'hybrid-or-remote';
  employmentTypes: EmploymentType[];
  industries: string[];
  companiesOfInterest: string[];
  weights: { title: number; skills: number; location: number; seniority: number; employment: number; company: number };
}

export interface Settings {
  motion: 'system' | 'reduce' | 'full';
  density: 'comfortable' | 'compact';
  ambient: boolean;
  github: { owner: string; repo: string; branch: string };
  exportBom: boolean;
  notifyFollowUps: boolean;
  notifyRuns: boolean;
  notifyNewJobs: boolean;
  pageSize: number;
  visibleColumns: string[];
  preferredKeywords: string[];
}

export interface UserState {
  version: 1;
  saved: Record<string, SavedJob>;
  notes: Record<string, string>;
  applications: Record<string, Application>;
  campaigns: Campaign[];
  presets: FilterPreset[];
  profile: MatchProfile;
  settings: Settings;
  lastVisitAt: string | null;
  previousVisitAt: string | null;
  dismissedNotifications: string[];
  sidebarCollapsed: boolean;
}
