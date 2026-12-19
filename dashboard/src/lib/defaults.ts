import type { Campaign, MatchProfile, Settings, UserState } from './types';

export const ALL_COLUMNS = [
  { id: 'title', label: 'Job title', required: true },
  { id: 'company', label: 'Company' },
  { id: 'location', label: 'Location' },
  { id: 'employmentType', label: 'Employment type' },
  { id: 'seniority', label: 'Seniority' },
  { id: 'listedAt', label: 'Date posted' },
  { id: 'scrapedAt', label: 'Date collected' },
  { id: 'source', label: 'Source' },
  { id: 'match', label: 'Match' },
  { id: 'status', label: 'Status' }
] as const;
export type ColumnId = (typeof ALL_COLUMNS)[number]['id'];

export const DEFAULT_PROFILE: MatchProfile = {
  targetTitles: [],
  preferredLocations: [],
  skills: [],
  experienceLevel: '',
  remotePreference: 'any',
  employmentTypes: [],
  industries: [],
  companiesOfInterest: [],
  weights: { title: 3, skills: 3, location: 2, seniority: 2, employment: 1, company: 1 }
};

export const DEFAULT_SETTINGS: Settings = {
  motion: 'system',
  density: 'comfortable',
  ambient: true,
  github: { owner: 'CodewithJha', repo: 'linkedin-scrapper', branch: 'main' },
  exportBom: true,
  notifyFollowUps: true,
  notifyRuns: true,
  notifyNewJobs: true,
  pageSize: 50,
  visibleColumns: ['title', 'company', 'location', 'seniority', 'listedAt', 'scrapedAt', 'match', 'status'],
  preferredKeywords: []
};

export function defaultState(): UserState {
  return {
    version: 1,
    saved: {},
    notes: {},
    applications: {},
    campaigns: [],
    presets: [],
    profile: structuredClone(DEFAULT_PROFILE),
    settings: structuredClone(DEFAULT_SETTINGS),
    lastVisitAt: null,
    previousVisitAt: null,
    dismissedNotifications: [],
    sidebarCollapsed: false
  };
}

// Merge a persisted state onto defaults so new fields always exist.
export function mergeState(loaded: Partial<UserState> | null | undefined): UserState {
  const base = defaultState();
  if (!loaded || typeof loaded !== 'object') return base;
  return {
    ...base,
    ...loaded,
    version: 1,
    saved: loaded.saved && typeof loaded.saved === 'object' ? loaded.saved : {},
    notes: loaded.notes && typeof loaded.notes === 'object' ? loaded.notes : {},
    applications: loaded.applications && typeof loaded.applications === 'object' ? loaded.applications : {},
    campaigns: Array.isArray(loaded.campaigns) ? loaded.campaigns : [],
    presets: Array.isArray(loaded.presets) ? loaded.presets : [],
    profile: { ...base.profile, ...(loaded.profile || {}), weights: { ...base.profile.weights, ...(loaded.profile?.weights || {}) } },
    settings: {
      ...base.settings,
      ...(loaded.settings || {}),
      github: { ...base.settings.github, ...(loaded.settings?.github || {}) }
    },
    dismissedNotifications: Array.isArray(loaded.dismissedNotifications) ? loaded.dismissedNotifications.slice(-300) : []
  };
}

export function blankCampaign(): Omit<Campaign, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    name: '',
    keywords: '',
    keywordVariants: [],
    location: '',
    resultsPerSession: 40,
    timePosted: 'past24h',
    enrichJobDetails: true,
    includeKeywords: [],
    excludeKeywords: [],
    status: 'active'
  };
}
