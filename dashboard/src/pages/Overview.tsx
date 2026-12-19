import { useReducedMotion } from 'motion/react';
import {
  Briefcase,
  Building2,
  CalendarDays,
  Crosshair,
  Globe2,
  Radio,
  ShieldCheck,
  Tags,
  TrendingDown,
  TrendingUp,
  Minus
} from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { useApp } from '../store';
import { NoDataYet, PageFrame } from '../components/Page';
import { BarList, Sparkline, TimeSeries } from '../components/charts';
import { Panel, Tabs, cx, Unavailable } from '../components/ui';
import { countBy, countMany, dailySeries, SENIORITY_ORDER, weeklySeries, windowTrend } from '../lib/analytics';
import { DAY, fmtDate, fmtNum, fmtPct, skillLabel, startOfLocalDay } from '../lib/format';
import type { Job } from '../lib/types';
import { FINANCE_DOMAINS } from '../lib/domains';

type Icon = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;

function useCountUp(target: number | null, ms = 900) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce || target === null ? target : 0);
  useEffect(() => {
    if (target === null) return setV(null);
    if (reduce) return setV(target);
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, reduce]);
  return v;
}

function Kpi({
  label,
  value,
  format,
  icon: I,
  spark,
  trend,
  context,
  accent,
  onClick
}: {
  label: string;
  value: number | null;
  format?: (n: number) => string;
  icon: Icon;
  spark?: number[];
  trend?: { change: number | null; label: string } | null;
  context: ReactNode;
  accent?: 'cyan' | 'toxic' | 'violet';
  onClick?: () => void;
}) {
  const shown = useCountUp(value);
  const color = accent === 'toxic' ? 'text-toxic glow-toxic' : accent === 'violet' ? 'text-[#c3a0f2]' : 'text-tx';
  const Body = (
    <>
      <div className="flex items-center gap-2 text-tx-2">
        <I size={15} strokeWidth={1.7} className="text-brass" />
        <span className="text-[12.5px]">{label}</span>
      </div>
      <div className="flex items-end gap-3 mt-2.5 h-[34px]">
        <div className={cx('font-display num text-[30px] leading-none font-semibold tracking-tight', value === null ? 'text-tx-3' : color)}>
          {shown === null ? '—' : format ? format(shown) : fmtNum(shown)}
        </div>
        {spark && spark.some((x) => x > 0) && (
          <div className="ml-auto pb-0.5">
            <Sparkline values={spark} color={accent === 'toxic' ? '#A8FF60' : '#00E5FF'} />
          </div>
        )}
      </div>
      <div className="mt-2.5 flex items-start gap-2 min-h-[34px]">
        {trend && trend.change !== null && (
          <span
            className={cx(
              'inline-flex items-center gap-0.5 num text-[11.5px] font-medium',
              trend.change > 0.005 ? 'text-toxic' : trend.change < -0.005 ? 'text-crimson' : 'text-tx-2'
            )}
          >
            {trend.change > 0.005 ? <TrendingUp size={12} /> : trend.change < -0.005 ? <TrendingDown size={12} /> : <Minus size={12} />}
            {trend.change > 0 ? '+' : ''}
            {fmtPct(trend.change)}
          </span>
        )}
        <span className="text-[11.5px] text-tx-3 leading-snug line-clamp-2" title={typeof context === 'string' ? context : undefined}>
          {trend && trend.change !== null ? (
            <>
              {trend.label}. {context}
            </>
          ) : (
            context
          )}
        </span>
      </div>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="plate plate-interactive p-4 text-left cursor-pointer">
      {Body}
    </button>
  ) : (
    <div className="plate p-4">{Body}</div>
  );
}

export default function Overview() {
  const { dataset, state, setFilters, navigate, mode, actionsRuns } = useApp();
  const [range, setRange] = useState<'7' | '30' | '90' | 'all'>('30');
  const [geo, setGeo] = useState<'country' | 'city'>('country');

  const m = useMemo(() => {
    if (!dataset) return null;
    const jobs = dataset.jobs;
    const now = Date.now();
    const today = startOfLocalDay(now);
    const daily14 = dailySeries(jobs, 14, now);
    const collectedToday = jobs.filter((j) => (j.scrapedAtMs || 0) >= today).length;
    const yesterday = daily14[daily14.length - 2]?.value ?? 0;

    // companies, first-seen per company
    const firstSeen = new Map<string, number>();
    for (const j of jobs) {
      const c = j.company.trim().toLowerCase();
      if (!c) continue;
      const t = j.scrapedAtMs ?? Infinity;
      if (!firstSeen.has(c) || t < firstSeen.get(c)!) firstSeen.set(c, t);
    }
    const newCompaniesWeek = [...firstSeen.values()].filter((t) => t > now - 7 * DAY).length;
    const weeklyNewCompanies = weeklySeries([...firstSeen.values()], (t) => (Number.isFinite(t) ? t : null)).slice(-12).map((b) => b.value);

    const remote = jobs.filter((j) => j.workMode === 'Remote');
    const utcToday = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
    const postedLastDay = jobs.filter((j) => j.listedAtMs !== null && j.listedAtMs >= utcToday - DAY).length;

    const kw = (state.settings.preferredKeywords.length ? state.settings.preferredKeywords : state.profile.skills).map((k) => k.toLowerCase().trim()).filter(Boolean);
    const kwSource = state.settings.preferredKeywords.length ? 'preferred keywords' : 'profile skills';
    const matchKw = kw.length ? jobs.filter((j) => kw.some((k) => j.techStack.includes(k) || j.title.toLowerCase().includes(k))).length : null;

    let success: { rate: number | null; basis: string } = { rate: null, basis: '' };
    if (mode === 'server' || dataset.runs.length) {
      const done = dataset.runs.filter((r) => r.status !== 'running');
      const ok = done.filter((r) => r.status === 'completed').length;
      success = done.length
        ? { rate: ok / done.length, basis: `${ok} of ${done.length} recorded runs completed` }
        : { rate: null, basis: 'No recorded runs yet; older exports have no outcome data' };
    }
    if (mode === 'github' && !dataset.runs.length) {
      const done = actionsRuns.runs.filter((r) => r.status === 'completed');
      const ok = done.filter((r) => r.conclusion === 'success').length;
      success = done.length
        ? { rate: ok / done.length, basis: `${ok} of ${done.length} recent GitHub Actions runs succeeded` }
        : { rate: null, basis: actionsRuns.error ? `GitHub Actions: ${actionsRuns.error}` : 'No workflow runs found' };
    }

    const minMs = Math.min(...jobs.map((j) => j.scrapedAtMs ?? Infinity));
    return {
      jobs,
      total: jobs.length,
      trend7: windowTrend(jobs, 7, now),
      weekly12: weeklySeries(jobs, (j) => j.scrapedAtMs).slice(-12).map((b) => b.value),
      daily14: daily14.map((b) => b.value),
      collectedToday,
      yesterday,
      companies: firstSeen.size,
      newCompaniesWeek,
      weeklyNewCompanies,
      remote: remote.length,
      remoteWeek: remote.filter((j) => (j.scrapedAtMs || 0) > now - 7 * DAY).length,
      postedLastDay,
      matchKw,
      kwCount: kw.length,
      kwSource,
      success,
      span: Number.isFinite(minMs) ? `${fmtDate(minMs)} to ${fmtDate(Math.max(...jobs.map((j) => j.scrapedAtMs ?? 0)))}` : ''
    };
  }, [dataset, state.settings.preferredKeywords, state.profile.skills, mode, actionsRuns]);

  const series = useMemo(() => {
    if (!dataset) return [];
    if (range === 'all') return weeklySeries(dataset.jobs, (j) => j.scrapedAtMs);
    return dailySeries(dataset.jobs, Number(range));
  }, [dataset, range]);

  const charts = useMemo(() => {
    if (!dataset) return null;
    const jobs = dataset.jobs;
    const withStack = jobs.filter((j) => j.techStack.length);
    const seniority = countBy(jobs, (j) => j.seniority);
    seniority.sort((a, b) => SENIORITY_ORDER.indexOf(a.key as Job['seniority']) - SENIORITY_ORDER.indexOf(b.key as Job['seniority']));
    return {
      country: countBy(jobs, (j) => j.country || j.region || 'Not stated'),
      city: countBy(jobs, (j) => j.city),
      citiesKnown: jobs.filter((j) => j.city).length,
      employment: countBy(jobs, (j) => j.employmentType),
      domains: countBy(jobs, (j) => j.domain),
      seniority,
      companies: countBy(jobs, (j) => j.company || null, 40),
      skills: countMany(withStack, (j) => j.techStack, 40),
      withStack: withStack.length
    };
  }, [dataset]);

  if (!dataset || !m || !charts) return null;
  if (!dataset.jobs.length) return <NoDataYet />;

  const active = state.campaigns.filter((c) => c.status === 'active').length;
  const paused = state.campaigns.length - active;
  const toExplorer = (patch: Parameters<typeof setFilters>[0]) => {
    setFilters(patch);
    navigate('explorer');
  };
  const rangeTotal = series.reduce((s, b) => s + b.value, 0);

  return (
    <PageFrame
      intro={
        <>
          Computed from <span className="text-tx num">{fmtNum(m.total)}</span> unique jobs across{' '}
          <span className="text-tx num">{dataset.files.length}</span> export files, collected {m.span}.
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <Kpi
          label="Total jobs collected"
          icon={Briefcase}
          value={m.total}
          accent="cyan"
          spark={m.weekly12}
          trend={{ change: m.trend7.change, label: 'last 7 days vs the 7 before' }}
          context={`${fmtNum(dataset.quality.duplicateRows)} repeat rows merged by job ID`}
          onClick={() => toExplorer((f) => f)}
        />
        <Kpi
          label="Collected today"
          icon={CalendarDays}
          value={m.collectedToday}
          spark={m.daily14}
          context={`Yesterday: ${fmtNum(m.yesterday)}. Sparkline is the last 14 days.`}
          onClick={() => toExplorer((f) => ({ ...f, collectedFrom: new Date(startOfLocalDay()).toLocaleDateString('en-CA') }))}
        />
        <Kpi
          label="Unique companies"
          icon={Building2}
          value={m.companies}
          spark={m.weeklyNewCompanies}
          context={`${fmtNum(m.newCompaniesWeek)} first seen in the last 7 days`}
        />
        <Kpi
          label="Active search campaigns"
          icon={Crosshair}
          value={active}
          accent="violet"
          context={state.campaigns.length ? `${paused} paused` : 'No campaigns yet. Create one to organise runs.'}
          onClick={() => navigate('campaigns')}
        />
        <Kpi
          label="Remote opportunities"
          icon={Globe2}
          value={m.remote}
          context={`${fmtNum(m.remoteWeek)} this week. Counts only listings that state "remote".`}
          onClick={() => toExplorer((f) => ({ ...f, workModes: ['Remote'] }))}
        />
        <Kpi
          label="Posted in the last day"
          icon={Radio}
          value={m.postedLastDay}
          accent="toxic"
          context="By LinkedIn posting date (today or yesterday, UTC)"
          onClick={() => toExplorer((f) => ({ ...f, postedWithinDays: 1 }))}
        />
        <Kpi
          label="Match preferred keywords"
          icon={Tags}
          value={m.matchKw}
          context={m.matchKw === null ? 'Add preferred keywords in Settings → Search preferences' : `Any of your ${m.kwCount} ${m.kwSource}, in skills or title`}
          onClick={m.matchKw === null ? () => navigate('settings') : undefined}
        />
        <Kpi
          label="Collection success rate"
          icon={ShieldCheck}
          value={m.success.rate === null ? null : Math.round(m.success.rate * 100)}
          format={(n) => `${n}%`}
          accent="toxic"
          context={m.success.basis || 'No run outcomes available'}
          onClick={() => navigate('scraper')}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 sm:gap-4 mt-4">
        <Panel
          title="Jobs over time"
          className="xl:col-span-2"
          actions={
            <Tabs
              value={range}
              onChange={setRange}
              items={[
                { id: '7', label: '7 days' },
                { id: '30', label: '30 days' },
                { id: '90', label: '90 days' },
                { id: 'all', label: 'All' }
              ]}
            />
          }
          note={`${fmtNum(rangeTotal)} jobs in this range, by day of collection${range === 'all' ? ' (weekly totals)' : ''}. A job is counted once, on the day it was first collected.`}
        >
          <TimeSeries data={series} height={300} weekly={range === 'all'} />
        </Panel>

        <Panel
          title="Jobs by location"
          actions={<Tabs value={geo} onChange={setGeo} items={[{ id: 'country', label: 'Country' }, { id: 'city', label: 'City' }]} />}
          note={
            geo === 'country'
              ? 'From the last part of the location. When missing, the LinkedIn regional domain is used.'
              : `${fmtNum(charts.citiesKnown)} jobs name a city. Metro areas are kept as written.`
          }
        >
          <BarList
            data={geo === 'country' ? charts.country : charts.city}
            total={m.total}
            max={9}
            muted={(b) => b.key === 'Not stated'}
            onSelect={(b) =>
              b.key !== 'Not stated' &&
              toExplorer((f) => (geo === 'country' ? { ...f, countries: [b.key] } : { ...f, location: b.key }))
            }
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 mt-4">
        <Panel title="Top hiring companies" note="Click a company to see its listings.">
          <BarList data={charts.companies} max={10} onSelect={(b) => toExplorer((f) => ({ ...f, company: b.key }))} />
        </Panel>

        <Panel title="Keyword intelligence" note={`Skills found in ${fmtNum(charts.withStack)} job descriptions (${fmtPct(charts.withStack / m.total)} of jobs). Click to filter.`}>
          <BarList
            data={charts.skills}
            total={charts.withStack}
            max={10}
            labelFormat={skillLabel}
            color="#9B5DE5"
            onSelect={(b) => toExplorer((f) => ({ ...f, keywords: [b.key] }))}
          />
        </Panel>

        <Panel
          title="Jobs by domain"
          className="lg:col-span-2 xl:col-span-1"
          actions={
            <button type="button" className="text-[11.5px] text-tx-3 hover:text-cyan cursor-pointer" onClick={() => toExplorer((f) => ({ ...f, domains: FINANCE_DOMAINS }))}>
              Finance &amp; economics
            </button>
          }
          note="Grouped by keywords in the job title. Data, ML and software roles at finance firms stay in their technical domain."
        >
          <BarList data={charts.domains} total={m.total} max={10} muted={(b) => b.key === 'Other'} onSelect={(b) => toExplorer((f) => ({ ...f, domains: [b.key] }))} />
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 mt-4">
        <Panel title="Seniority" note="Inferred from job titles. Most titles state no level.">
          <BarList
            data={charts.seniority}
            total={m.total}
            max={9}
            muted={(b) => b.key === 'Not stated'}
            onSelect={(b) => toExplorer((f) => ({ ...f, seniorities: [b.key as Job['seniority']] }))}
          />
        </Panel>
        <Panel title="Employment type">
          <BarList
            data={charts.employment}
            total={m.total}
            max={6}
            muted={(b) => b.key === 'Not stated'}
            onSelect={(b) => toExplorer((f) => ({ ...f, employmentTypes: [b.key as Job['employmentType']] }))}
          />
          <div className="mt-2">
            <Unavailable>LinkedIn search cards don't include employment type, so it's only known when the title says it (for example "Intern" or "Contract").</Unavailable>
          </div>
        </Panel>
      </div>
    </PageFrame>
  );
}
