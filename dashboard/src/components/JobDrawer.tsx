import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  SquareKanban,
  Send,
  X,
  Gauge
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp, useToast } from '../store';
import { download, jobToJson } from '../lib/exporters';
import { fmtDateTime, fmtListed, fmtRelative, skillLabel } from '../lib/format';
import { tokens } from '../lib/match';
import { Badge, Button, cx, Drawer, IconButton, Unavailable } from './ui';

const STOP_TITLE = new Set(['engineer', 'remote', 'hybrid', 'senior', 'junior', 'sr', 'jr', 'ii', 'iii', 'i', 'lead', 'm', 'f', 'd', 'w', 'h']);

export function JobDrawer() {
  const { openJobKey, openJob, jobsByKey, state, toggleSave, setNote, upsertApplication, appsByJob, scores, navigate, setFilters } = useApp();
  const { toast } = useToast();
  const job = openJobKey ? jobsByKey.get(openJobKey) : undefined;
  const [note, setNoteDraft] = useState('');

  useEffect(() => {
    setNoteDraft(job ? state.notes[job.key] || '' : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.key]);
  useEffect(() => {
    if (!job) return;
    const t = setTimeout(() => {
      if ((state.notes[job.key] || '') !== note) setNote(job.key, note);
    }, 500);
    return () => clearTimeout(t);
  }, [note, job, state.notes, setNote]);

  const saved = job ? state.saved[job.key] : undefined;
  const app = job ? appsByJob.get(job.key) : undefined;
  const match = job && scores ? scores.get(job.key) : undefined;

  const copy = async () => {
    if (!job) return;
    try {
      await navigator.clipboard.writeText(job.link);
      toast({ tone: 'success', title: 'Job URL copied' });
    } catch {
      toast({ tone: 'error', title: 'Clipboard is blocked', body: job.link });
    }
  };

  const filterBy = (patch: Parameters<typeof setFilters>[0]) => {
    setFilters(patch);
    openJob(null);
    navigate('explorer');
  };

  return (
    <Drawer open={!!job} onClose={() => openJob(null)} width={600} label="Job details">
      {job && (
        <>
          <header className="px-5 pt-5 pb-4 border-b border-line">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  <Badge tone="brass" mono>
                    {job.jobId ? `#${job.jobId}` : 'no job id'}
                  </Badge>
                  {saved && <Badge tone="violet">Saved</Badge>}
                  {app && <Badge tone="toxic">{app.status}</Badge>}
                  {job.occurrences > 1 && <Badge tone="amber">Seen in {job.occurrences} exports</Badge>}
                </div>
                <h2 className="font-display text-[20px] font-semibold leading-snug text-tx">{job.title || 'Untitled role'}</h2>
                <div className="mt-1 text-[14px] text-tx-2">
                  <button type="button" className="hover:text-cyan cursor-pointer" onClick={() => filterBy((f) => ({ ...f, company: job.company }))}>
                    {job.company || 'Unknown company'}
                  </button>
                  <span className="text-tx-3"> in </span>
                  {job.location || 'unknown location'}
                </div>
              </div>
              <IconButton icon={X} label="Close details" onClick={() => openJob(null)} />
            </div>
            <div className="flex flex-wrap gap-2 mt-4">
              <a
                href={job.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8.5 px-3.5 rounded-[4px] border bg-cyan/12 text-cyan border-cyan/45 hover:bg-cyan/20 hover:border-cyan/80 text-[13px] font-medium"
              >
                <ExternalLink size={15} strokeWidth={1.8} />
                Open on LinkedIn
              </a>
              <Button icon={saved ? BookmarkCheck : Bookmark} onClick={() => toggleSave(job)} variant={saved ? 'toxic' : 'secondary'}>
                {saved ? 'Saved' : 'Save'}
              </Button>
              <Button
                icon={app?.status === 'Applied' ? Check : Send}
                disabled={app?.status === 'Applied'}
                onClick={() => {
                  upsertApplication(job, { status: 'Applied' });
                  toast({ tone: 'success', title: 'Marked as applied', body: 'Added to the Applied column of your tracker.' });
                }}
              >
                {app?.status === 'Applied' ? 'Applied' : 'Mark as applied'}
              </Button>
              {app ? (
                <Button icon={SquareKanban} onClick={() => { openJob(null); navigate('tracker'); }}>
                  View in tracker
                </Button>
              ) : (
                <Button
                  icon={SquareKanban}
                  onClick={() => {
                    upsertApplication(job, { status: 'Discovered' });
                    toast({ tone: 'success', title: 'Added to tracker', body: 'Find it in the Discovered column.' });
                  }}
                >
                  Add to tracker
                </Button>
              )}
              <IconButton icon={Copy} label="Copy job URL" onClick={copy} />
              <IconButton
                icon={Download}
                label="Export job details as JSON"
                onClick={() =>
                  download(
                    `job-${job.jobId || 'details'}.json`,
                    JSON.stringify(jobToJson(job, { notes: state.notes[job.key] || null, application: app || null, saved: saved || null }), null, 2),
                    'application/json'
                  )
                }
              />
            </div>
          </header>

          <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-6">
            <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5 text-[13px]">
              <Meta label="Posted">{fmtListed(job.listedAt)}</Meta>
              <Meta label="Collected">
                <span title={job.scrapedAt || ''}>{fmtDateTime(job.scrapedAtMs)}</span>
                <span className="text-tx-3"> ({fmtRelative(job.scrapedAtMs)})</span>
              </Meta>
              <Meta label="Country" hint={job.countryInferred ? 'From the LinkedIn regional domain' : undefined}>
                {job.country || job.region || 'Not stated'}
              </Meta>
              <Meta label="Work mode" hint="Only when stated in the title or location">
                {job.workMode}
              </Meta>
              <Meta label="Seniority" hint={job.seniorityHint ? `Scraper hint: ${job.seniorityHint}` : 'Inferred from the title'}>
                {job.seniority}
              </Meta>
              <Meta label="Domain" hint="Grouped by keywords in the title">
                <button type="button" className="hover:text-cyan cursor-pointer" onClick={() => filterBy((f) => ({ ...f, domains: [job.domain] }))}>
                  {job.domain}
                </button>
              </Meta>
              <Meta label="Employment type" hint="Inferred from the title">
                {job.employmentType}
              </Meta>
              <Meta label="Salary">
                <span className="text-tx-3">Not captured by the scraper</span>
              </Meta>
              <Meta label="Source">{job.source}</Meta>
              <Meta label="Campaign">
                {job.campaign ? job.campaign.name : <span className="text-tx-3">Not attributed</span>}
                {job.query?.keywords && <div className="text-[11.5px] text-tx-3">Query: {job.query.keywords}{job.query.location ? ` in ${job.query.location}` : ''}</div>}
              </Meta>
              <Meta label="Export file">
                <span className="font-mono text-[11px] text-tx-2 break-all">{job.sourceFile}</span>
              </Meta>
            </dl>

            <Section title="Match" icon={Gauge}>
              {match && match.score !== null ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline gap-3">
                    <span className="font-display num text-[30px] font-semibold text-cyan glow-cyan leading-none">{match.score}</span>
                    <span className="text-[12px] text-tx-3">
                      out of 100, from {Math.round(match.coverage * 100)}% of your weighted criteria that could be checked
                    </span>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {match.components.map((c) => (
                      <li key={c.key} className="grid grid-cols-[120px_1fr_36px] items-center gap-3 text-[12.5px]">
                        <span className="text-tx-2">{c.label}</span>
                        <div>
                          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                            {c.score !== null && <div className="h-full rounded-full bg-cyan/80" style={{ width: `${c.score * 100}%` }} />}
                          </div>
                          <div className="text-[11.5px] text-tx-3 mt-0.5">{c.reason}</div>
                        </div>
                        <span className="num text-right text-tx-2">{c.score === null ? 'n/a' : Math.round(c.score * 100)}</span>
                      </li>
                    ))}
                  </ul>
                  {(match.matchedSkills.length > 0 || match.missingSkills.length > 0) && (
                    <div className="grid grid-cols-2 gap-4 text-[12px]">
                      <div>
                        <div className="text-tx-3 mb-1.5">Skills you have</div>
                        <div className="flex flex-wrap gap-1">{match.matchedSkills.length ? match.matchedSkills.map((s) => <Badge key={s} tone="toxic">{skillLabel(s)}</Badge>) : <span className="text-tx-3">None</span>}</div>
                      </div>
                      <div>
                        <div className="text-tx-3 mb-1.5">Listed, not in your profile</div>
                        <div className="flex flex-wrap gap-1">{match.missingSkills.length ? match.missingSkills.map((s) => <Badge key={s} tone="amber">{skillLabel(s)}</Badge>) : <span className="text-tx-3">None</span>}</div>
                      </div>
                    </div>
                  )}
                  <p className="text-[11.5px] text-tx-3">A keyword heuristic, not a prediction. Adjust the weights in Settings → Job matching.</p>
                </div>
              ) : (
                <Unavailable>
                  No match profile yet.{' '}
                  <button type="button" className="text-cyan hover:underline cursor-pointer" onClick={() => { openJob(null); navigate('settings'); }}>
                    Set target titles and skills
                  </button>{' '}
                  to score jobs.
                </Unavailable>
              )}
            </Section>

            <Section title="Extracted skills">
              {job.techStack.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {job.techStack.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => filterBy((f) => ({ ...f, keywords: f.keywords.includes(s) ? f.keywords : [...f.keywords, s] }))}
                      className="h-6.5 px-2 rounded-[3px] border border-cyan/25 bg-cyan/6 text-[12px] text-cyan hover:bg-cyan/12 cursor-pointer"
                      title={`Show all jobs that list ${skillLabel(s)}`}
                    >
                      {skillLabel(s)}
                    </button>
                  ))}
                </div>
              ) : (
                <Unavailable>
                  {job.hasTechStack
                    ? 'No known skills were found in the description (or the detail page could not be fetched).'
                    : 'This export pre-dates skill extraction.'}
                </Unavailable>
              )}
            </Section>

            <Section title="Title keywords">
              <div className="flex flex-wrap gap-1.5">
                {[...new Set(tokens(job.title))].filter((t) => t.length > 1 && !STOP_TITLE.has(t)).map((t) => (
                  <span key={t} className="h-6 px-2 inline-flex items-center rounded-[3px] bg-white/4 border border-line text-[12px] text-tx-2">
                    {t}
                  </span>
                ))}
              </div>
            </Section>

            <Section title="Job description" icon={FileText}>
              {job.description ? (
                <div className="text-[13px] text-tx-2 leading-relaxed whitespace-pre-line max-h-[420px] overflow-y-auto pr-2">{job.description}</div>
              ) : (
                <Unavailable>
                  The full description wasn't stored for this export. Runs from the updated pipeline save descriptions to{' '}
                  <code className="font-mono text-cyan">data/details/</code> when job details are enriched. Open the posting on LinkedIn to read it.
                </Unavailable>
              )}
            </Section>

            <Section title="Personal notes">
              <textarea
                className="field min-h-[110px] resize-y leading-relaxed"
                placeholder="Contacts, referral, why it fits, questions to ask"
                value={note}
                onChange={(e) => setNoteDraft(e.target.value)}
                aria-label="Personal notes for this job"
              />
              <div className="text-[11px] text-tx-3 mt-1">Saved automatically.</div>
            </Section>

            {app && app.history.length > 0 && (
              <Section title="Application history">
                <ol className="flex flex-col gap-1.5 border-l border-line-2 pl-3">
                  {app.history.map((h, i) => (
                    <li key={i} className="text-[12.5px]">
                      <span className="text-tx">{h.status}</span> <span className="font-mono text-[11px] text-tx-3">{fmtDateTime(h.at)}</span>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}

function Meta({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] text-tx-3" title={hint}>
        {label}
        {hint && <span className="ml-1 text-tx-3/70 cursor-help">ⓘ</span>}
      </dt>
      <dd className="text-tx mt-0.5 break-words">{children}</dd>
    </div>
  );
}

function Section({ title, children, icon: I }: { title: string; children: React.ReactNode; icon?: typeof Gauge }) {
  return (
    <section>
      <h3 className={cx('flex items-center gap-2 font-display text-[13.5px] font-semibold text-tx mb-2.5')}>
        {I ? <I size={14} className="text-brass" /> : <span className="hexmark" />}
        {title}
      </h3>
      {children}
    </section>
  );
}
