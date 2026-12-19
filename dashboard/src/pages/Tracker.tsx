import { AlarmClock, ExternalLink, GripVertical, NotebookPen, PanelRightOpen, Plus, SquareKanban, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp, useToast } from '../store';
import { PageFrame } from '../components/Page';
import { Badge, Button, cx, EmptyState, Field, Modal, Stat } from '../components/ui';
import { fmtDate, fmtDateTime, fmtRelative } from '../lib/format';
import { STAGES, type Application, type Stage } from '../lib/types';

const STAGE_COLOR: Record<Stage, string> = {
  Discovered: '#647184',
  Shortlisted: '#9B5DE5',
  'Ready to Apply': '#5B8CFF',
  Applied: '#00E5FF',
  Interview: '#A8FF60',
  Assessment: '#F0B35A',
  Offer: '#A8FF60',
  Rejected: '#E05C67',
  Archived: '#3a4556'
};

function toInputDate(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA');
}
function fromInputDate(v: string) {
  return v ? new Date(`${v}T09:00:00`).toISOString() : null;
}

export default function Tracker() {
  const { state, moveApplication, mode } = useApp();
  const { toast } = useToast();
  const [editing, setEditing] = useState<Application | 'new' | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<Stage | null>(null);
  const [q, setQ] = useState('');

  const apps = Object.values(state.applications);
  const byStage = useMemo(() => {
    const ql = q.toLowerCase();
    const m = new Map<Stage, Application[]>(STAGES.map((s) => [s, []]));
    for (const a of apps) {
      if (ql && !`${a.title} ${a.company} ${a.location} ${a.notes}`.toLowerCase().includes(ql)) continue;
      m.get(a.status)?.push(a);
    }
    for (const list of m.values()) list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.applications, q]);

  const now = Date.now();
  const dueFollowUps = apps.filter((a) => a.followUpAt && Date.parse(a.followUpAt) <= now && !['Rejected', 'Archived', 'Offer'].includes(a.status)).length;
  const applied = apps.filter((a) => a.appliedAt).length;

  const drop = (stage: Stage) => {
    if (dragId) {
      const a = state.applications[dragId];
      if (a && a.status !== stage) {
        moveApplication(dragId, stage);
        toast({ tone: 'success', title: `Moved to ${stage}`, body: a.title });
      }
    }
    setDragId(null);
    setOver(null);
  };

  return (
    <PageFrame
      wide
      intro={`Track applications from discovery to offer. Works with or without scraped data, and saves ${mode === 'server' ? 'to the local server' : 'in this browser'}.`}
      actions={
        <>
          <input className="field !h-8.5 !w-[220px]" placeholder="Search applications" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search applications" />
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            Add application
          </Button>
        </>
      }
    >
      {apps.length > 0 && (
        <div className="plate px-4 py-3 mb-4 grid grid-cols-2 sm:grid-cols-5 gap-4">
          <Stat label="In pipeline" value={apps.filter((a) => !['Rejected', 'Archived'].includes(a.status)).length} />
          <Stat label="Applied" value={applied} tone="cyan" />
          <Stat label="Interviewing" value={(byStage.get('Interview')?.length || 0) + (byStage.get('Assessment')?.length || 0)} tone="toxic" />
          <Stat label="Offers" value={byStage.get('Offer')?.length || 0} tone="toxic" />
          <Stat label="Follow-ups due" value={dueFollowUps} tone={dueFollowUps ? 'amber' : undefined} />
        </div>
      )}

      {apps.length === 0 ? (
        <div className="plate">
          <EmptyState
            icon={SquareKanban}
            title="Your tracker is empty"
            body="Add jobs from the Job Explorer with “Add to tracker”, or add an application you found elsewhere."
            action={
              <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                Add application
              </Button>
            }
          />
        </div>
      ) : (
        <>
        <nav className="flex flex-wrap gap-1.5 mb-3" aria-label="Jump to stage">
          {STAGES.map((stage) => (
            <button
              key={stage}
              type="button"
              onClick={() => document.getElementById(`stage-${stage}`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-line-2 text-[12px] text-tx-2 hover:text-tx hover:border-tx-3 cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rotate-45" style={{ background: STAGE_COLOR[stage] }} />
              {stage}
              <span className="num text-tx-3">{byStage.get(stage)?.length || 0}</span>
            </button>
          ))}
        </nav>
        <div className="flex gap-3 overflow-x-auto pb-4 -mx-1 px-1 snap-x" role="list" aria-label="Application stages">
          {STAGES.map((stage) => {
            const list = byStage.get(stage) || [];
            return (
              <section
                key={stage}
                id={`stage-${stage}`}
                role="listitem"
                aria-label={`${stage}, ${list.length} applications`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (over !== stage) setOver(stage);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === stage ? null : o));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(stage);
                }}
                className={cx(
                  'snap-start flex-none w-[244px] flex flex-col rounded-[6px] border bg-ink-900/45 transition-colors min-h-[420px] max-h-[calc(100vh-240px)]',
                  over === stage ? 'border-cyan/60 bg-cyan/[0.04] shadow-[0_0_24px_-8px_rgba(0,229,255,0.5)]' : 'border-line'
                )}
              >
                <header className="flex items-center gap-2 px-3 h-11 border-b border-line flex-none">
                  <span className="w-2 h-2 rotate-45 flex-none" style={{ background: STAGE_COLOR[stage], boxShadow: `0 0 8px ${STAGE_COLOR[stage]}66` }} />
                  <h2 className="font-display text-[13px] font-semibold">{stage}</h2>
                  <span className="ml-auto num text-[11.5px] text-tx-3">{list.length}</span>
                </header>
                <ul className="flex-1 overflow-y-auto p-2 flex flex-col gap-2">
                  {list.map((a) => (
                    <Card key={a.id} app={a} dragging={dragId === a.id} onDragStart={() => setDragId(a.id)} onDragEnd={() => { setDragId(null); setOver(null); }} onOpen={() => setEditing(a)} />
                  ))}
                  {list.length === 0 && <li className="text-[11.5px] text-tx-3 text-center py-6 border border-dashed border-line rounded-[4px]">Drop a card here</li>}
                </ul>
              </section>
            );
          })}
        </div>
        </>
      )}
      {editing && <AppEditor initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </PageFrame>
  );
}

function Card({ app, dragging, onDragStart, onDragEnd, onOpen }: { app: Application; dragging: boolean; onDragStart: () => void; onDragEnd: () => void; onOpen: () => void }) {
  const follow = app.followUpAt ? Date.parse(app.followUpAt) : null;
  const overdue = follow !== null && follow <= Date.now() && !['Rejected', 'Archived', 'Offer'].includes(app.status);
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', app.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      onClick={onOpen}
      aria-label={`${app.title} at ${app.company}. Press Enter to edit or change stage.`}
      className={cx(
        'group plate-flat !bg-plate p-3 cursor-grab active:cursor-grabbing hover:border-line-2 transition-[border-color,opacity]',
        dragging && 'opacity-40',
        overdue && 'border-amber/50'
      )}
    >
      <div className="flex gap-1.5">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-tx leading-snug line-clamp-2">{app.title || 'Untitled role'}</div>
          <div className="text-[12px] text-tx-2 truncate mt-0.5">{app.company || 'Unknown company'}</div>
        </div>
        <GripVertical size={14} className="text-tx-3 opacity-0 group-hover:opacity-100 flex-none" aria-hidden />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
        {app.appliedAt && <span className="font-mono text-[10.5px] text-tx-3">applied {fmtDate(app.appliedAt, { day: '2-digit', month: 'short' })}</span>}
        {follow !== null && (
          <Badge tone={overdue ? 'amber' : 'neutral'}>
            <AlarmClock size={11} /> {overdue ? 'follow up' : fmtRelative(follow)}
          </Badge>
        )}
        {(app.notes || app.interviewNotes) && <NotebookPen size={12} className="text-brass" aria-label="Has notes" />}
      </div>
    </li>
  );
}

function AppEditor({ initial, onClose }: { initial: Application | null; onClose: () => void }) {
  const { upsertApplication, update, jobsByKey, openJob } = useApp();
  const { toast } = useToast();
  const [a, setA] = useState<Partial<Application>>(
    () => initial || { title: '', company: '', location: '', link: '', status: 'Discovered', notes: '', interviewNotes: '', companyInfo: '', followUpAt: null, appliedAt: null }
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (p: Partial<Application>) => setA((x) => ({ ...x, ...p }));
  const job = initial?.jobKey ? jobsByKey.get(initial.jobKey) : undefined;
  const valid = !!(a.title?.trim() && a.company?.trim());

  const save = () => {
    if (!valid) return;
    if (initial) upsertApplication(null, { ...a, id: initial.id });
    else upsertApplication(null, { ...a, jobKey: null });
    toast({ tone: 'success', title: initial ? 'Application updated' : 'Application added', body: a.title });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={initial ? 'Edit application' : 'Add application'}
      width={720}
      footer={
        <>
          {initial &&
            (confirmDelete ? (
              <Button
                variant="danger"
                icon={Trash2}
                className="mr-auto"
                onClick={() => {
                  update((s) => {
                    const applications = { ...s.applications };
                    delete applications[initial.id];
                    return { ...s, applications };
                  });
                  toast({ tone: 'success', title: 'Application deleted' });
                  onClose();
                }}
              >
                Confirm delete
              </Button>
            ) : (
              <Button variant="ghost" icon={Trash2} className="mr-auto" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            ))}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            {initial ? 'Save changes' : 'Add application'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Job title">
          <input className="field" autoFocus={!initial} value={a.title || ''} onChange={(e) => set({ title: e.target.value })} placeholder="Data engineer" />
        </Field>
        <Field label="Company">
          <input className="field" value={a.company || ''} onChange={(e) => set({ company: e.target.value })} />
        </Field>
        <Field label="Location">
          <input className="field" value={a.location || ''} onChange={(e) => set({ location: e.target.value })} />
        </Field>
        <Field label="Job URL">
          <input className="field" type="url" value={a.link || ''} onChange={(e) => set({ link: e.target.value })} placeholder="https://" />
        </Field>
        <Field label="Stage">
          <select className="field" value={a.status} onChange={(e) => set({ status: e.target.value as Stage })}>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Applied on">
            <input type="date" className="field" value={toInputDate(a.appliedAt || null)} onChange={(e) => set({ appliedAt: fromInputDate(e.target.value) })} />
          </Field>
          <Field label="Follow up on" hint="Shows in notifications">
            <input type="date" className="field" value={toInputDate(a.followUpAt || null)} onChange={(e) => set({ followUpAt: fromInputDate(e.target.value) })} />
          </Field>
        </div>
        <Field label="Notes" className="sm:col-span-2">
          <textarea className="field min-h-[80px]" value={a.notes || ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Referral, contacts, salary range discussed" />
        </Field>
        <Field label="Interview notes">
          <textarea className="field min-h-[100px]" value={a.interviewNotes || ''} onChange={(e) => set({ interviewNotes: e.target.value })} placeholder="Rounds, interviewers, questions asked" />
        </Field>
        <Field label="Company information">
          <textarea className="field min-h-[100px]" value={a.companyInfo || ''} onChange={(e) => set({ companyInfo: e.target.value })} placeholder="Team, product, size, culture" />
        </Field>
      </div>
      {initial && (
        <div className="mt-5 flex flex-wrap gap-6">
          <div>
            <div className="text-[12px] font-medium text-tx-2 mb-2">Stage history</div>
            <ol className="flex flex-col gap-1 border-l border-line-2 pl-3">
              {initial.history.map((h, i) => (
                <li key={i} className="text-[12px]">
                  <span className="text-tx">{h.status}</span> <span className="font-mono text-[11px] text-tx-3">{fmtDateTime(h.at)}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-col gap-2 items-start">
            {job && (
              <Button size="sm" icon={PanelRightOpen} onClick={() => { onClose(); openJob(job.key); }}>
                Open job details
              </Button>
            )}
            {a.link && (
              <a href={a.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[12.5px] text-cyan hover:underline">
                Open job posting <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
