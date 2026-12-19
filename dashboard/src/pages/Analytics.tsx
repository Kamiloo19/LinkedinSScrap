import { Building2, Cpu, PanelRightOpen, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp } from '../store';
import { NoDataYet, PageFrame } from '../components/Page';
import { BarList, Columns, MultiLine, shortDay } from '../components/charts';
import { Badge, Button, Panel, Stat, Tabs, Unavailable } from '../components/ui';
import { countBy, countMany, dailySeries, freshnessBuckets, monthKey, roleCategory, SENIORITY_ORDER, weeklySeries } from '../lib/analytics';
import { fmtNum, fmtPct, fmtRelative, skillLabel } from '../lib/format';
import type { Job } from '../lib/types';

function monthLabel(k: string) {
  const [y, m] = k.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}

export default function Analytics() {
  const { dataset, setFilters, navigate, openJob, state } = useApp();
  const [activity, setActivity] = useState<'daily' | 'weekly'>('weekly');
  const [skill, setSkill] = useState<string | null>(null);
  const [company, setCompany] = useState<string | null>(null);
  const [companyQ, setCompanyQ] = useState('');

  const a = useMemo(() => {
    if (!dataset) return null;
    const jobs = dataset.jobs;
    const withStack = jobs.filter((j) => j.techStack.length);
    const skills = countMany(withStack, (j) => j.techStack);
    // Monthly share of the top 5 skills among jobs with an extracted stack.
    const top5 = skills.slice(0, 5).map((s) => s.key);
    const byMonth = new Map<string, Job[]>();
    for (const j of withStack) {
      if (j.scrapedAtMs === null) continue;
      const k = monthKey(j.scrapedAtMs);
      if (!byMonth.has(k)) byMonth.set(k, []);
      byMonth.get(k)!.push(j);
    }
    const skillTrend = [...byMonth.entries()]
      .filter(([, js]) => js.length >= 20)
      .sort(([x], [y]) => x.localeCompare(y))
      .map(([k, js]) => {
        const row: Record<string, number | string> = { x: k };
        for (const s of top5) row[s] = js.filter((j) => j.techStack.includes(s)).length / js.length;
        return row;
      });
    const sen = countBy(jobs, (j) => j.seniority);
    sen.sort((x, y) => SENIORITY_ORDER.indexOf(x.key as Job['seniority']) - SENIORITY_ORDER.indexOf(y.key as Job['seniority']));
    const remoteWeekly = weeklySeries(jobs.filter((j) => j.workMode === 'Remote' || j.workMode === 'Hybrid'), (j) => j.scrapedAtMs);
    const runs = dataset.runs.filter((r) => r.status !== 'running');
    const campaignPerf = new Map<string, { name: string; runs: number; ok: number; newJobs: number; dupes: number; durationMs: number }>();
    for (const r of runs) {
      const key = r.campaign?.id || '__direct';
      const name = r.campaign?.name || 'Direct runs (no campaign)';
      const p = campaignPerf.get(key) || { name, runs: 0, ok: 0, newJobs: 0, dupes: 0, durationMs: 0 };
      p.runs++;
      if (r.status === 'completed') p.ok++;
      p.newJobs += r.newJobs || 0;
      p.dupes += (r.stats?.duplicatesFromHistory || 0) + (r.stats?.duplicatesInSession || 0);
      p.durationMs += r.durationMs || 0;
      campaignPerf.set(key, p);
    }
    const seenBefore = runs.reduce((s, r) => s + (r.stats?.duplicatesFromHistory || 0), 0);
    const accepted = runs.reduce((s, r) => s + (r.stats?.accepted || 0), 0);
    return {
      jobs,
      withStack,
      skills,
      top5,
      skillTrend,
      companies: countBy(jobs, (j) => j.company || null),
      countries: countBy(jobs, (j) => j.country || j.region || 'Not stated'),
      sen,
      emp: countBy(jobs, (j) => j.employmentType),
      modes: countBy(jobs, (j) => j.workMode),
      remoteWeekly,
      freshness: freshnessBuckets(jobs),
      categories: countBy(jobs, (j) => roleCategory(j.title)),
      domains: countBy(jobs, (j) => j.domain),
      daily: dailySeries(jobs, 90),
      weekly: weeklySeries(jobs, (j) => j.scrapedAtMs),
      campaignPerf: [...campaignPerf.values()].sort((x, y) => y.newJobs - x.newJobs),
      runs,
      seenBefore,
      accepted
    };
  }, [dataset]);

  // Default to the top skill/company so the explorers open with real content.
  const effSkill = skill ?? a?.skills[0]?.key ?? null;
  const effCompany = company ?? a?.companies[0]?.key ?? null;
  const skillDetail = useMemo(() => {
    const skill = effSkill;
    if (!a || !skill) return null;
    const js = a.withStack.filter((j) => j.techStack.includes(skill));
    return {
      count: js.length,
      share: js.length / a.withStack.length,
      companies: countBy(js, (j) => j.company || null, 6),
      countries: countBy(js, (j) => j.country || 'Not stated', 6),
      cooccur: countMany(js, (j) => j.techStack.filter((s) => s !== skill), 8),
      recent: js.slice(0, 6)
    };
  }, [a, effSkill]);

  const companyDetail = useMemo(() => {
    const company = effCompany;
    if (!a || !company) return null;
    const js = a.jobs.filter((j) => j.company === company);
    const times = js.map((j) => j.scrapedAtMs).filter((t): t is number => t !== null);
    const first = Math.min(...times);
    const last = Math.max(...times);
    const weeks = Math.max(1, (last - first) / (7 * 86_400_000));
    return {
      count: js.length,
      categories: countBy(js, (j) => roleCategory(j.title)),
      locations: countBy(js, (j) => j.location || null, 6),
      skills: countMany(js, (j) => j.techStack, 8),
      recent: js.slice(0, 6),
      weekly: weeklySeries(js, (j) => j.scrapedAtMs).slice(-26),
      perWeek: js.length / weeks,
      first,
      last
    };
  }, [a, effCompany]);

  if (!dataset || !a) return null;
  if (!dataset.jobs.length) return <NoDataYet />;
  const toExplorer = (patch: Parameters<typeof setFilters>[0]) => {
    setFilters(patch);
    navigate('explorer');
  };
  const total = a.jobs.length;
  const companyList = companyQ ? a.companies.filter((c) => c.key.toLowerCase().includes(companyQ.toLowerCase())) : a.companies;
  const stated = a.modes.filter((m) => m.key !== 'Not stated').reduce((s, m) => s + m.value, 0);

  return (
    <PageFrame intro="Patterns in the jobs you've collected. Collection volume follows your scraping schedule, so treat time trends as “what the scraper found”, not the whole market.">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel
          title="Collection activity"
          actions={<Tabs value={activity} onChange={setActivity} items={[{ id: 'daily', label: 'Daily, 90 days' }, { id: 'weekly', label: 'Weekly, all time' }]} />}
          note={activity === 'weekly' ? 'Weeks start on Monday.' : 'Days with no runs show as gaps.'}
        >
          <Columns data={activity === 'daily' ? a.daily : a.weekly} height={240} labelFormat={shortDay} />
        </Panel>

        <Panel title="Skill demand over time" note={`Share of jobs (with extracted skills) that list each of the five most common skills, by month of collection. Months with fewer than 20 such jobs are left out.`}>
          {a.skillTrend.length >= 2 ? (
            <MultiLine
              data={a.skillTrend}
              series={a.top5.map((s) => ({ key: s, label: skillLabel(s) }))}
              height={220}
              valueFormat={(v) => fmtPct(v)}
              xFormat={monthLabel}
            />
          ) : (
            <Unavailable>Not enough months with extracted skills to show a trend yet.</Unavailable>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.2fr] gap-4 mt-4">
        <Panel title="Skills ranking" icon={Cpu} note={`From ${fmtNum(a.withStack.length)} jobs with extracted skills (${fmtPct(a.withStack.length / total)} of all). Select a skill to explore it.`}>
          <BarList data={a.skills} total={a.withStack.length} max={15} labelFormat={skillLabel} color="#9B5DE5" selected={effSkill} onSelect={(b) => setSkill(b.key)} />
        </Panel>
        <Panel title={effSkill ? `Skill: ${skillLabel(effSkill)}` : 'Skill explorer'}>
          {!skillDetail ? (
            <div className="h-full grid place-items-center text-center text-[13px] text-tx-3 py-12">Pick a skill on the left to see who asks for it, where, and what it's paired with.</div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end gap-6">
                <Stat label="Jobs listing it" value={fmtNum(skillDetail.count)} tone="cyan" />
                <Stat label="Share of jobs with a stack" value={fmtPct(skillDetail.share)} />
                <Button size="sm" variant="primary" className="ml-auto" onClick={() => toExplorer((f) => ({ ...f, keywords: [effSkill!] }))}>
                  Show all {fmtNum(skillDetail.count)} jobs
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-[12px] text-tx-2 mb-1">Often paired with</div>
                  <BarList data={skillDetail.cooccur} total={skillDetail.count} max={8} labelFormat={skillLabel} color="#9B5DE5" onSelect={(b) => setSkill(b.key)} />
                </div>
                <div className="flex flex-col gap-3">
                  <div>
                    <div className="text-[12px] text-tx-2 mb-1">Top companies</div>
                    <BarList data={skillDetail.companies} max={6} onSelect={(b) => toExplorer((f) => ({ ...f, keywords: [effSkill!], company: b.key }))} />
                  </div>
                  <div>
                    <div className="text-[12px] text-tx-2 mb-1">Top countries</div>
                    <BarList data={skillDetail.countries} max={6} />
                  </div>
                </div>
              </div>
              <RecentJobs jobs={skillDetail.recent} onOpen={openJob} />
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.2fr] gap-4 mt-4">
        <Panel title="Companies hiring most" icon={Building2} note="Ranked by jobs collected. Select a company for its profile.">
          <div className="relative mb-2">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-tx-3" />
            <input className="field !h-8 !pl-7" placeholder={`Search ${fmtNum(a.companies.length)} companies`} value={companyQ} onChange={(e) => setCompanyQ(e.target.value)} aria-label="Search companies" />
          </div>
          <BarList data={companyList} max={14} selected={effCompany} onSelect={(b) => setCompany(b.key)} emptyLabel="No company matches" />
        </Panel>
        <Panel title={effCompany ? `Company: ${effCompany}` : 'Company intelligence'}>
          {!companyDetail ? (
            <div className="h-full grid place-items-center text-center text-[13px] text-tx-3 py-12">Pick a company to see its roles, locations and how often it shows up in your searches.</div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-end gap-6">
                <Stat label="Jobs collected" value={fmtNum(companyDetail.count)} tone="cyan" />
                <Stat label="Per week while seen" value={companyDetail.perWeek.toFixed(1)} sub={`${fmtRelative(companyDetail.first)} to ${fmtRelative(companyDetail.last)}`} />
                <Button size="sm" variant="primary" className="ml-auto" onClick={() => toExplorer((f) => ({ ...f, company: effCompany! }))}>
                  Show all jobs
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-[12px] text-tx-2 mb-1">Role categories</div>
                  <BarList data={companyDetail.categories} total={companyDetail.count} max={6} />
                  <div className="text-[11px] text-tx-3 mt-1 px-2">Grouped by keywords in the title.</div>
                </div>
                <div>
                  <div className="text-[12px] text-tx-2 mb-1">Locations</div>
                  <BarList data={companyDetail.locations} max={6} />
                </div>
              </div>
              {companyDetail.skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {companyDetail.skills.map((s) => (
                    <Badge key={s.key} tone="violet">
                      {skillLabel(s.key)} <span className="num opacity-70">{s.value}</span>
                    </Badge>
                  ))}
                </div>
              )}
              {companyDetail.weekly.length > 1 && (
                <div>
                  <div className="text-[12px] text-tx-2 mb-1">Posting frequency (jobs collected per week)</div>
                  <Columns data={companyDetail.weekly} height={120} labelFormat={shortDay} />
                </div>
              )}
              <RecentJobs jobs={companyDetail.recent} onOpen={openJob} />
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
        <Panel title="Geographic distribution" note="Country from the location text, or the LinkedIn regional domain when the text has none.">
          <BarList data={a.countries} total={total} max={12} muted={(b) => b.key === 'Not stated'} onSelect={(b) => b.key !== 'Not stated' && toExplorer((f) => ({ ...f, countries: [b.key] }))} />
        </Panel>
        <Panel title="Seniority distribution" note="From title words like Junior, Senior, Lead.">
          <BarList data={a.sen} total={total} max={9} muted={(b) => b.key === 'Not stated'} />
        </Panel>
        <Panel title="Employment type">
          <BarList data={a.emp} total={total} max={6} muted={(b) => b.key === 'Not stated'} />
          <div className="mt-2">
            <Unavailable>Only known when the title states it. LinkedIn search cards don't include it.</Unavailable>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
        <Panel title="Jobs by domain" note="From keywords in the title. Click to explore a domain.">
          <BarList data={a.domains} total={total} max={14} muted={(b) => b.key === 'Other'} onSelect={(b) => toExplorer((f) => ({ ...f, domains: [b.key] }))} />
        </Panel>
        <Panel title="Remote and hybrid listings" note={`${fmtNum(stated)} listings (${fmtPct(stated / total, 1)}) state a work mode in the title or location. This chart counts only those that say remote or hybrid, so it understates the real number.`}>
          <Columns data={a.remoteWeekly} height={200} labelFormat={shortDay} color="#5FA82A" unit="remote or hybrid" />
        </Panel>
        <Panel title="Posting freshness" note={`Days between LinkedIn's posting date and collection, for ${fmtNum(a.freshness[0]?.ms || 0)} jobs with both dates. Most searches ask for the past 24 hours.`}>
          <Columns data={a.freshness} height={200} labelFormat={(k) => k} />
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-4 mt-4">
        <Panel title="Campaign performance">
          {a.campaignPerf.length === 0 ? (
            <Unavailable>
              No recorded runs yet. Runs started from the dashboard, the CLI or GitHub Actions on the updated pipeline are recorded in <code className="font-mono text-cyan">data/runs.jsonl</code> and appear here.
            </Unavailable>
          ) : (
            <div className="-mx-4 overflow-x-auto">
              <table className="jt min-w-[560px]">
                <thead>
                  <tr>
                    <th className="pl-4 px-2">Campaign</th>
                    <th className="px-2 text-right">Runs</th>
                    <th className="px-2 text-right">Success</th>
                    <th className="px-2 text-right">New jobs</th>
                    <th className="px-2 text-right">Per run</th>
                    <th className="pr-4 text-right">Seen before</th>
                  </tr>
                </thead>
                <tbody>
                  {a.campaignPerf.map((p) => (
                    <tr key={p.name}>
                      <td className="pl-4 px-2 text-tx">{p.name}</td>
                      <td className="px-2 num text-right">{p.runs}</td>
                      <td className="px-2 num text-right">{fmtPct(p.ok / p.runs)}</td>
                      <td className="px-2 num text-right">{fmtNum(p.newJobs)}</td>
                      <td className="px-2 num text-right">{(p.newJobs / p.runs).toFixed(1)}</td>
                      <td className="pr-4 num text-right text-tx-2">{fmtNum(p.dupes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {state.campaigns.length === 0 && <div className="mt-2 text-[11.5px] text-tx-3">Tip: create campaigns to compare searches side by side.</div>}
        </Panel>
        <Panel title="Data health">
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Duplicate rows across exports" value={fmtPct(dataset.quality.duplicateRows / Math.max(1, dataset.quality.totalRows), 1)} sub={`${fmtNum(dataset.quality.duplicateRows)} of ${fmtNum(dataset.quality.totalRows)} rows`} />
            <Stat
              label="Skipped as seen before"
              value={a.accepted + a.seenBefore > 0 ? fmtPct(a.seenBefore / (a.accepted + a.seenBefore), 0) : '—'}
              sub={a.runs.length ? `in ${a.runs.length} recorded runs` : 'needs recorded runs'}
            />
            <Stat
              label="Collection success"
              value={a.runs.length ? fmtPct(a.runs.filter((r) => r.status === 'completed').length / a.runs.length) : '—'}
              sub={a.runs.length ? `${a.runs.length} recorded runs` : 'no recorded runs yet'}
              tone="toxic"
            />
            <Stat
              label="Dedup history"
              value={dataset.seenJobs ? fmtNum(dataset.seenJobs.totalJobIds) : '—'}
              sub={dataset.seenJobs ? 'job IDs in seen-jobs.json' : 'available with the local server'}
            />
          </div>
          <Button size="sm" className="mt-4" onClick={() => navigate('data')}>
            Open data quality checks
          </Button>
        </Panel>
      </div>
    </PageFrame>
  );
}

function RecentJobs({ jobs, onOpen }: { jobs: Job[]; onOpen: (k: string) => void }) {
  return (
    <div>
      <div className="text-[12px] text-tx-2 mb-1">Recently collected</div>
      <ul className="flex flex-col">
        {jobs.map((j) => (
          <li key={j.key}>
            <button type="button" onClick={() => onOpen(j.key)} className="w-full flex items-center gap-3 h-8 px-2 rounded-[3px] text-left hover:bg-white/4 cursor-pointer">
              <span className="truncate text-[12.5px] text-tx flex-1">{j.title}</span>
              <span className="truncate text-[12px] text-tx-3 max-w-[40%]">{j.company}</span>
              <span className="font-mono text-[10.5px] text-tx-3 w-14 text-right">{fmtRelative(j.scrapedAtMs)}</span>
              <PanelRightOpen size={12} className="text-tx-3 flex-none" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
