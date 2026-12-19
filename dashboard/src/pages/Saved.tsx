import { Bookmark, Download, ExternalLink, NotebookPen, PanelRightOpen, SquareKanban, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp, useToast } from '../store';
import { PageFrame } from '../components/Page';
import { Badge, Button, Chip, cx, EmptyState, IconButton, TagInput } from '../components/ui';
import { download, savedToCsv, stamp } from '../lib/exporters';
import { DAY, fmtDate, fmtRelative } from '../lib/format';
import type { Application, Job, SavedJob } from '../lib/types';

type Quick = 'all' | 'high' | 'notApplied' | 'recent' | 'remote' | 'companies';
const PRIORITIES: SavedJob['priority'][] = ['high', 'medium', 'low'];
const APPLIED_OR_LATER = new Set(['Applied', 'Interview', 'Assessment', 'Offer', 'Rejected', 'Archived']);

interface Item {
  key: string;
  saved: SavedJob;
  job: Job | undefined;
  view: { title: string; company: string; location: string; link: string };
  app: Application | undefined;
  note: string;
}

export default function Saved() {
  const { state, update, jobsByKey, appsByJob, openJob, navigate, upsertApplication, setNote, mode } = useApp();
  const { toast } = useToast();
  const [quick, setQuick] = useState<Quick>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<'saved' | 'priority' | 'company'>('saved');
  const [editingNote, setEditingNote] = useState<string | null>(null);

  const items: Item[] = useMemo(
    () =>
      Object.entries(state.saved).map(([key, saved]) => {
        const job = jobsByKey.get(key);
        const snap = saved.snapshot;
        return {
          key,
          saved,
          job,
          view: { title: job?.title || snap?.title || 'Unknown job', company: job?.company || snap?.company || '', location: job?.location || snap?.location || '', link: job?.link || snap?.link || '' },
          app: appsByJob.get(key),
          note: state.notes[key] || ''
        };
      }),
    [state.saved, state.notes, jobsByKey, appsByJob]
  );

  const companies = state.profile.companiesOfInterest.map((c) => c.toLowerCase());
  const tests: Record<Quick, (i: Item) => boolean> = {
    all: () => true,
    high: (i) => i.saved.priority === 'high',
    notApplied: (i) => !i.app || !APPLIED_OR_LATER.has(i.app.status),
    recent: (i) => Date.now() - Date.parse(i.saved.savedAt) < 7 * DAY,
    remote: (i) => (i.job ? i.job.workMode === 'Remote' : /remote/i.test(`${i.view.title} ${i.view.location}`)),
    companies: (i) => companies.some((c) => i.view.company.toLowerCase().includes(c))
  };
  const counts = Object.fromEntries((Object.keys(tests) as Quick[]).map((k) => [k, items.filter(tests[k]).length])) as Record<Quick, number>;

  const shown = useMemo(() => {
    const ql = q.toLowerCase();
    const rank = { high: 0, medium: 1, low: 2 };
    return items
      .filter(tests[quick])
      .filter((i) => !ql || `${i.view.title} ${i.view.company} ${i.view.location} ${i.saved.tags.join(' ')} ${i.note}`.toLowerCase().includes(ql))
      .sort((a, b) =>
        sort === 'priority'
          ? rank[a.saved.priority] - rank[b.saved.priority] || b.saved.savedAt.localeCompare(a.saved.savedAt)
          : sort === 'company'
            ? a.view.company.localeCompare(b.view.company)
            : b.saved.savedAt.localeCompare(a.saved.savedAt)
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, quick, q, sort, state.profile.companiesOfInterest]);

  const allTags = useMemo(() => [...new Set(items.flatMap((i) => i.saved.tags))].sort(), [items]);
  const patch = (key: string, p: Partial<SavedJob>) => update((s) => ({ ...s, saved: { ...s.saved, [key]: { ...s.saved[key], ...p } } }));

  if (!items.length)
    return (
      <PageFrame>
        <div className="plate">
          <EmptyState
            icon={Bookmark}
            title="No saved jobs yet"
            body="Save jobs from the Job Explorer or a job's detail panel. Here you can add tags, set a priority and keep notes."
            action={<Button variant="primary" onClick={() => navigate('explorer')}>Open Job Explorer</Button>}
          />
        </div>
      </PageFrame>
    );

  return (
    <PageFrame
      actions={
        <Button
          icon={Download}
          onClick={() => {
            download(`saved-jobs-${stamp()}.csv`, savedToCsv(shown.map((i) => ({ job: i.view, saved: i.saved, note: i.note, app: i.app })), state.settings.exportBom));
            toast({ tone: 'success', title: `Exported ${shown.length} saved jobs` });
          }}
        >
          Export {shown.length === items.length ? 'all' : 'shown'}
        </Button>
      }
      intro={`${items.length} saved jobs. Tags, notes and priorities are stored ${mode === 'server' ? 'on the local server in data/dashboard-state.json' : 'in this browser'}.`}
    >
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {(
          [
            ['all', 'All'],
            ['high', 'High priority'],
            ['notApplied', 'Not applied'],
            ['recent', 'Saved this week'],
            ['remote', 'Remote'],
            ['companies', 'Companies of interest']
          ] as [Quick, string][]
        ).map(([k, label]) => (
          <Chip key={k} active={quick === k} count={counts[k]} onClick={() => setQuick(k)}>
            {label}
          </Chip>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <input className="field !h-8 !w-[240px]" placeholder="Search saved jobs, tags, notes" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search saved jobs" />
          <select className="field !h-8 !w-auto" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort saved jobs">
            <option value="saved">Newest first</option>
            <option value="priority">Priority</option>
            <option value="company">Company</option>
          </select>
        </div>
      </div>
      {quick === 'companies' && !companies.length && (
        <p className="text-[12.5px] text-tx-3 mb-3">
          Add companies of interest in{' '}
          <button type="button" className="text-cyan hover:underline cursor-pointer" onClick={() => navigate('settings')}>
            Settings → Job matching
          </button>
          .
        </p>
      )}

      <ul className="flex flex-col gap-2.5">
        {shown.map((i) => (
          <li key={i.key} className="plate px-4 py-3.5">
            <div className="flex flex-wrap lg:flex-nowrap gap-x-5 gap-y-3 items-start">
              <div className="flex-1 min-w-[240px]">
                <div className="flex items-center gap-2">
                  <span className={cx('w-1.5 h-1.5 rounded-full flex-none', i.saved.priority === 'high' ? 'bg-amber shadow-[0_0_8px_rgba(240,179,90,0.8)]' : i.saved.priority === 'medium' ? 'bg-cyan/70' : 'bg-tx-3')} aria-hidden />
                  <button
                    type="button"
                    disabled={!i.job}
                    onClick={() => i.job && openJob(i.key)}
                    className="text-left text-[14px] font-medium text-tx hover:text-cyan disabled:hover:text-tx cursor-pointer disabled:cursor-default truncate"
                  >
                    {i.view.title}
                  </button>
                </div>
                <div className="text-[12.5px] text-tx-2 mt-0.5 pl-3.5">
                  {i.view.company}
                  {i.view.location && <span className="text-tx-3"> in {i.view.location}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-3.5">
                  {i.app ? <Badge tone={i.app.status === 'Rejected' ? 'crimson' : i.app.status === 'Offer' ? 'toxic' : 'cyan'}>{i.app.status}</Badge> : <Badge>Not in tracker</Badge>}
                  <span className="font-mono text-[11px] text-tx-3" title={fmtDate(i.saved.savedAt)}>
                    saved {fmtRelative(i.saved.savedAt)}
                  </span>
                  {!i.job && <Badge tone="amber">Not in current dataset</Badge>}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 w-full sm:w-auto">
                <span className="text-[11px] text-tx-3">Priority</span>
                <div className="inline-flex p-0.5 rounded-[4px] border border-line bg-ink-900/60" role="radiogroup" aria-label="Priority">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={i.saved.priority === p}
                      onClick={() => patch(i.key, { priority: p })}
                      className={cx(
                        'h-6 px-2.5 rounded-[3px] text-[12px] capitalize cursor-pointer',
                        i.saved.priority === p ? (p === 'high' ? 'bg-amber/15 text-amber' : p === 'medium' ? 'bg-cyan/12 text-cyan' : 'bg-white/8 text-tx') : 'text-tx-3 hover:text-tx'
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 w-full lg:w-[280px]">
                <span className="text-[11px] text-tx-3">Tags</span>
                <TagInput value={i.saved.tags} onChange={(tags) => patch(i.key, { tags })} placeholder="Add a tag" suggestions={allTags} />
              </div>

              <div className="flex items-center gap-0.5 lg:pt-5">
                <IconButton icon={NotebookPen} label={i.note ? 'Edit note' : 'Add note'} active={!!i.note} onClick={() => setEditingNote(editingNote === i.key ? null : i.key)} />
                {i.job && <IconButton icon={PanelRightOpen} label="Open details" onClick={() => openJob(i.key)} />}
                {!i.app && (
                  <IconButton
                    icon={SquareKanban}
                    label="Add to tracker"
                    onClick={() => {
                      if (i.job) upsertApplication(i.job, { status: 'Shortlisted' });
                      else upsertApplication(null, { status: 'Shortlisted', jobKey: i.key, title: i.view.title, company: i.view.company, location: i.view.location, link: i.view.link });
                      toast({ tone: 'success', title: 'Added to tracker as Shortlisted' });
                    }}
                  />
                )}
                {i.view.link && (
                  <a href={i.view.link} target="_blank" rel="noopener noreferrer" aria-label="Open on LinkedIn" title="Open on LinkedIn" className="w-8.5 h-8.5 inline-grid place-items-center rounded-[4px] text-tx-2 hover:text-cyan hover:bg-white/5">
                    <ExternalLink size={16} strokeWidth={1.8} />
                  </a>
                )}
                <IconButton
                  icon={Trash2}
                  label="Remove from saved"
                  onClick={() => {
                    update((s) => {
                      const saved = { ...s.saved };
                      delete saved[i.key];
                      return { ...s, saved };
                    });
                    toast({ tone: 'success', title: 'Removed from saved jobs', body: i.view.title });
                  }}
                />
              </div>
            </div>
            {(editingNote === i.key || i.note) && (
              <div className="mt-3 pl-3.5">
                {editingNote === i.key ? (
                  <textarea
                    autoFocus
                    className="field min-h-[80px]"
                    defaultValue={i.note}
                    placeholder="Notes for this job"
                    onBlur={(e) => {
                      setNote(i.key, e.target.value);
                      setEditingNote(null);
                    }}
                    aria-label="Note"
                  />
                ) : (
                  <button type="button" onClick={() => setEditingNote(i.key)} className="text-left text-[12.5px] text-tx-2 whitespace-pre-line border-l-2 border-brass/50 pl-3 hover:text-tx cursor-text w-full">
                    {i.note}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
        {shown.length === 0 && <li className="text-center text-[13px] text-tx-3 py-10">No saved jobs match this view.</li>}
      </ul>
    </PageFrame>
  );
}
