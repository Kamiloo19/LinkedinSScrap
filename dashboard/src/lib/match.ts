import type { Job, MatchProfile, Seniority } from './types';

export interface MatchComponent {
  key: keyof MatchProfile['weights'];
  label: string;
  weight: number;
  score: number | null; // 0..1, null = not applicable (no data or no preference)
  reason: string;
}

export interface MatchResult {
  score: number | null; // 0..100, null when the profile is empty
  components: MatchComponent[];
  matchedSkills: string[];
  missingSkills: string[];
  coverage: number; // share of total weight that could be evaluated
}

const LEVELS: Seniority[] = ['Intern', 'Entry-level', 'Associate', 'Mid-level', 'Senior', 'Lead', 'Manager', 'Director'];
const STOP = new Set(['and', 'or', 'the', 'of', 'for', 'with', 'a', 'an', 'to', 'in', 'at', '&', '-', '|', '/']);

export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter((t) => t && !STOP.has(t));
}

export function profileIsEmpty(p: MatchProfile) {
  return (
    !p.targetTitles.length &&
    !p.skills.length &&
    !p.preferredLocations.length &&
    !p.experienceLevel &&
    p.remotePreference === 'any' &&
    !p.employmentTypes.length &&
    !p.companiesOfInterest.length
  );
}

export function scoreJob(job: Job, p: MatchProfile): MatchResult {
  const comps: MatchComponent[] = [];
  const w = p.weights;
  const titleL = job.title.toLowerCase();

  // Title similarity: best token-overlap ratio against any target title.
  if (p.targetTitles.length) {
    const jt = new Set(tokens(job.title));
    let best = 0;
    let bestTitle = '';
    for (const t of p.targetTitles) {
      if (titleL.includes(t.toLowerCase().trim())) {
        best = 1;
        bestTitle = t;
        break;
      }
      const tt = tokens(t);
      if (!tt.length) continue;
      const hit = tt.filter((x) => jt.has(x)).length / tt.length;
      if (hit > best) {
        best = hit;
        bestTitle = t;
      }
    }
    comps.push({
      key: 'title', label: 'Title similarity', weight: w.title, score: best,
      reason: best === 1 ? `Title contains "${bestTitle}"` : best > 0 ? `${Math.round(best * 100)}% of words in "${bestTitle}" appear in the title` : 'No target title words in the job title'
    });
  }

  // Skills overlap: needs a tech stack extracted from the description.
  let matchedSkills: string[] = [];
  let missingSkills: string[] = [];
  if (p.skills.length) {
    const wanted = p.skills.map((s) => s.toLowerCase().trim()).filter(Boolean);
    const stack = new Set(job.techStack);
    if (!job.techStack.length) {
      comps.push({ key: 'skills', label: 'Skills overlap', weight: w.skills, score: null, reason: job.hasTechStack ? 'No tech stack was extracted for this job' : 'This export pre-dates tech-stack extraction' });
    } else {
      matchedSkills = wanted.filter((s) => stack.has(s) || titleL.includes(s));
      missingSkills = job.techStack.filter((s) => !wanted.includes(s));
      // Score: share of the job's required stack that you have, blended with share of your skills it uses.
      const jobCoverage = job.techStack.filter((s) => wanted.includes(s)).length / job.techStack.length;
      const yourCoverage = matchedSkills.length / wanted.length;
      const score = 0.6 * jobCoverage + 0.4 * yourCoverage;
      comps.push({ key: 'skills', label: 'Skills overlap', weight: w.skills, score, reason: `${matchedSkills.length} of your skills listed; covers ${Math.round(jobCoverage * 100)}% of the job's ${job.techStack.length} extracted skills` });
    }
  }

  // Location / remote preference.
  if (p.preferredLocations.length || p.remotePreference !== 'any') {
    const loc = `${job.location} ${job.country || ''}`.toLowerCase();
    const locHit = p.preferredLocations.find((l) => l.trim() && loc.includes(l.toLowerCase().trim()));
    const remoteOk = p.remotePreference === 'remote' ? job.workMode === 'Remote' : p.remotePreference === 'hybrid-or-remote' ? job.workMode === 'Remote' || job.workMode === 'Hybrid' : false;
    let score = 0;
    let reason = 'Location is outside your preferences';
    if (locHit) {
      score = 1;
      reason = `Location matches "${locHit}"`;
    } else if (remoteOk) {
      score = 1;
      reason = `${job.workMode} (stated in title/location)`;
    } else if (p.remotePreference !== 'any' && job.workMode === 'Not stated' && !p.preferredLocations.length) {
      score = 0.5;
      reason = 'Work mode not stated in the listing';
    }
    comps.push({ key: 'location', label: 'Location fit', weight: w.location, score, reason });
  }

  // Seniority compatibility: distance on the level ladder.
  if (p.experienceLevel) {
    if (job.seniority === 'Not stated') {
      comps.push({ key: 'seniority', label: 'Seniority fit', weight: w.seniority, score: 0.6, reason: 'Level not stated in the title (neutral)' });
    } else {
      const d = Math.abs(LEVELS.indexOf(job.seniority) - LEVELS.indexOf(p.experienceLevel));
      const score = d === 0 ? 1 : d === 1 ? 0.6 : d === 2 ? 0.25 : 0;
      comps.push({ key: 'seniority', label: 'Seniority fit', weight: w.seniority, score, reason: d === 0 ? `${job.seniority} matches` : `${job.seniority} vs your ${p.experienceLevel} (${d} level${d > 1 ? 's' : ''} apart)` });
    }
  }

  if (p.employmentTypes.length) {
    if (job.employmentType === 'Not stated') {
      comps.push({ key: 'employment', label: 'Employment type', weight: w.employment, score: null, reason: 'Employment type not stated in the listing' });
    } else {
      const ok = p.employmentTypes.includes(job.employmentType);
      comps.push({ key: 'employment', label: 'Employment type', weight: w.employment, score: ok ? 1 : 0, reason: ok ? `${job.employmentType} is preferred` : `${job.employmentType} is not in your preferences` });
    }
  }

  if (p.companiesOfInterest.length) {
    const c = job.company.toLowerCase();
    const hit = p.companiesOfInterest.find((x) => x.trim() && c.includes(x.toLowerCase().trim()));
    comps.push({ key: 'company', label: 'Company of interest', weight: w.company, score: hit ? 1 : 0, reason: hit ? `Matches "${hit}"` : 'Not on your companies list' });
  }

  const totalWeight = comps.reduce((s, c) => s + c.weight, 0);
  const evaluated = comps.filter((c) => c.score !== null && c.weight > 0);
  const evalWeight = evaluated.reduce((s, c) => s + c.weight, 0);
  const score = evalWeight > 0 ? Math.round((evaluated.reduce((s, c) => s + (c.score as number) * c.weight, 0) / evalWeight) * 100) : null;
  return { score, components: comps, matchedSkills, missingSkills, coverage: totalWeight ? evalWeight / totalWeight : 0 };
}
