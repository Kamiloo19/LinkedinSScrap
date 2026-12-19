import {
  CalendarClock,
  Copy,
  Crosshair,
  History,
  MapPin,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Settings2,
  Trash2,
  Download as Import
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useApp, useRun, useToast } from '../store';
import { PageFrame } from '../components/Page';
import { Badge, Button, cx, EmptyState, Field, IconButton, MenuItem, Modal, Popover, TagInput, Toggle, Unavailable } from '../components/ui';
import { blankCampaign } from '../lib/defaults';
import { CAMPAIGN_TEMPLATES, type CampaignTemplate } from '../lib/campaignTemplates';
import { serverApi } from '../lib/api';
import { fmtDateTime, fmtDuration, fmtNum, fmtRelative, uid } from '../lib/format';
import { campaignParams, useStartRun } from '../lib/useStartRun';
import type { Campaign, RunRecord } from '../lib/types';

const TIME_LABEL = { past24h: 'Past 24 hours', pastWeek: 'Past week', any: 'Any time' } as const;

export default function Campaigns() {
  const { state, update, dataset, mode, serverConfig, refreshConfig, setFilters, navigate } = useApp();
  const { live } = useRun();
  const { toast } = useToast();
  const { start, busy } = useStartRun();
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Campaign | null>(null);
  const [history, setHistory] = useState<Campaign | null>(null);

  const stats = useMemo(() => {
    const m = new Map<string, { jobs: number; runs: RunRecord[] }>();
    for (const c of state.campaigns) m.set(c.id, { jobs: 0, runs: [] });
    for (const j of dataset?.jobs || []) if (j.campaign && m.has(j.campaign.id)) m.get(j.campaign.id)!.jobs++;
    for (const r of dataset?.runs || []) if (r.campaign && m.has(r.campaign.id)) m.get(r.campaign.id)!.runs.push(r);
    return m;
  }, [state.campaigns, dataset]);

  const save = (c: Campaign) => {
    update((s) => {
      const exists = s.campaigns.some((x) => x.id === c.id);
      return { ...s, campaigns: exists ? s.campaigns.map((x) => (x.id === c.id ? c : x)) : [...s.campaigns, c] };
    });
    toast({ tone: 'success', title: editing === 'new' ? 'Campaign created' : 'Campaign saved', body: c.name });
    setEditing(null);
  };

  const importFromConfig = () => {
    const cfg = serverConfig?.config as Record<string, unknown> | undefined;
    if (!cfg) return;
    const now = new Date().toISOString();
    const c: Campaign = {
      ...blankCampaign(),
      id: uid('cmp'),
      name: `${cfg.keywords || 'Search'}${cfg.location ? ` in ${cfg.location}` : ''}`,
      keywords: String(cfg.keywords || ''),
      keywordVariants: (cfg.keywordVariants as string[]) || [],
      location: String(cfg.location || ''),
      resultsPerSession: Number(cfg.resultsPerSession) || 40,
      timePosted: (cfg.timePosted as Campaign['timePosted']) || 'past24h',
      enrichJobDetails: !!cfg.enrichJobDetails,
      includeKeywords: (cfg.includeKeywords as string[]) || [],
      excludeKeywords: (cfg.excludeKeywords as string[]) || [],
      createdAt: now,
      updatedAt: now
    };
    save(c);
  };

  const useForScheduler = async (c: Campaign) => {
    try {
      const p = campaignParams(c);
      await serverApi.putConfig({ ...p });
      await refreshConfig();
      toast({ tone: 'success', title: 'Scheduler search updated', body: 'Saved to config.json. Scheduled runs use these settings from now on.' });
    } catch (err) {
      toast({ tone: 'error', title: 'Could not update config.json', body: err instanceof Error ? err.message : String(err) });
    }
  };

  const unattributed = (dataset?.jobs.length || 0) - [...stats.values()].reduce((s, x) => s + x.jobs, 0);

  return (
    <PageFrame
      intro="Each campaign is a saved search the scraper can run: its keywords, location, filters and history. Runs go through the existing pipeline one at a time, with the scraper's own pacing."
      actions={
        <>
          {mode === 'server' && serverConfig && (
            <Button icon={Import} onClick={importFromConfig}>
              Import scraper config
            </Button>
          )}
          <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
            New campaign
          </Button>
        </>
      }
    >
      {state.campaigns.length === 0 ? (
        <div className="plate">
          <EmptyState
            icon={Crosshair}
            title="No search campaigns yet"
            body={
              <>
                Create a campaign for each search you run, like a role in a region. Its runs and collected jobs are tracked here.
                {mode === 'server' && serverConfig ? ' You can also start from the search in your current config.json.' : ''}
              </>
            }
            action={
              <>
                <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
                  New campaign
                </Button>
                {mode === 'server' && serverConfig && (
                  <Button icon={Import} onClick={importFromConfig}>
                    Import scraper config
                  </Button>
                )}
              </>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {state.campaigns.map((c) => {
            const st = stats.get(c.id) || { jobs: 0, runs: [] };
            const runs = [...st.runs].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
            const last = runs[0];
            const running = live?.campaign?.id === c.id;
            const ok = runs.filter((r) => r.status === 'completed').length;
            const failed = runs.filter((r) => r.status === 'failed').length;
            const lastAt = last?.startedAt || c.lastRunAt || null;
            return (
              <article key={c.id} className={cx('plate flex flex-col', running && 'plate-live', c.status === 'paused' && 'opacity-75')}>
                <header className="flex items-start gap-3 px-4 pt-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className={cx('hexmark', running && 'hexmark-live')} />
                      <h3 className="font-display text-[15px] font-semibold truncate">{c.name}</h3>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[12.5px] text-tx-2">
                      <MapPin size={13} className="text-tx-3" />
                      {c.location || 'Any location'}
                    </div>
                  </div>
                  {running ? (
                    <Badge tone="cyan">
                      <span className="beacon live bg-cyan text-cyan !w-1.5 !h-1.5" /> Running
                    </Badge>
                  ) : c.status === 'paused' ? (
                    <Badge tone="amber">Paused</Badge>
                  ) : (
                    <Badge tone="toxic">Active</Badge>
                  )}
                  <Popover
                    align="right"
                    width={230}
                    trigger={({ toggle }) => <IconButton icon={MoreHorizontal} label={`Actions for ${c.name}`} size="sm" onClick={toggle} />}
                  >
                    {(close) => (
                      <>
                        <MenuItem icon={Pencil} onClick={() => { setEditing(c); close(); }}>Edit</MenuItem>
                        <MenuItem
                          icon={Copy}
                          onClick={() => {
                            const now = new Date().toISOString();
                            save({ ...c, id: uid('cmp'), name: `${c.name} (copy)`, createdAt: now, updatedAt: now, lastRunAt: null, lastRunId: null, lastRunStatus: null });
                            close();
                          }}
                        >
                          Duplicate
                        </MenuItem>
                        <MenuItem
                          icon={c.status === 'paused' ? Play : Pause}
                          onClick={() => {
                            update((s) => ({ ...s, campaigns: s.campaigns.map((x) => (x.id === c.id ? { ...x, status: x.status === 'paused' ? 'active' : 'paused', updatedAt: new Date().toISOString() } : x)) }));
                            close();
                          }}
                        >
                          {c.status === 'paused' ? 'Resume' : 'Pause'}
                        </MenuItem>
                        <MenuItem icon={History} onClick={() => { setHistory(c); close(); }}>View history</MenuItem>
                        {mode === 'server' && (
                          <MenuItem icon={CalendarClock} onClick={() => { useForScheduler(c); close(); }}>
                            Use for scheduled runs
                          </MenuItem>
                        )}
                        <div className="h-px bg-line my-1" />
                        <MenuItem icon={Trash2} danger onClick={() => { setDeleting(c); close(); }}>Delete</MenuItem>
                      </>
                    )}
                  </Popover>
                </header>

                <div className="px-4 pt-3 flex flex-col gap-2.5 text-[12.5px]">
                  <div>
                    <div className="text-tx-3 text-[11.5px] mb-1">Keywords</div>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone="cyan">{c.keywords}</Badge>
                      {c.keywordVariants.slice(0, 4).map((k) => (
                        <Badge key={k}>{k}</Badge>
                      ))}
                      {c.keywordVariants.length > 4 && <Badge>+{c.keywordVariants.length - 4} variants</Badge>}
                    </div>
                  </div>
                  <div className="text-tx-2">
                    {TIME_LABEL[c.timePosted]}, up to {c.resultsPerSession} jobs per run{c.enrichJobDetails ? ', with job details' : ''}
                    {c.excludeKeywords.length > 0 && <span className="text-tx-3">. Excludes {c.excludeKeywords.join(', ')}</span>}
                    {c.includeKeywords.length > 0 && <span className="text-tx-3">. Requires {c.includeKeywords.join(', ')}</span>}
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-3 mx-4 mt-4 py-3 border-y border-line">
                  <div>
                    <dt className="text-[11px] text-tx-3">Jobs collected</dt>
                    <dd className="font-display num text-[18px] font-semibold">{fmtNum(st.jobs)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-tx-3">New last run</dt>
                    <dd className="font-display num text-[18px] font-semibold">{last ? fmtNum(last.newJobs ?? 0) : '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-tx-3">Runs</dt>
                    <dd className="font-display num text-[18px] font-semibold">
                      {runs.length}
                      {runs.length > 0 && (
                        <span className="ml-1.5 text-[11px] font-sans font-normal">
                          <span className="text-toxic">{ok} ok</span>
                          {failed > 0 && <span className="text-crimson"> {failed} failed</span>}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="px-4 py-3 flex items-center gap-2 mt-auto">
                  <div className="text-[11.5px] text-tx-3 min-w-0">
                    {running ? (
                      <span className="text-cyan">{Math.round((live?.progress?.value || 0) * 100)}% · {live?.progress?.phase}</span>
                    ) : lastAt ? (
                      <span title={fmtDateTime(lastAt)}>
                        Last run {fmtRelative(lastAt)}
                        {last ? (last.status === 'failed' ? <span className="text-crimson">, failed</span> : <span className="text-toxic">, completed</span>) : c.lastRunStatus === 'dispatched' ? ', dispatched to GitHub' : ''}
                      </span>
                    ) : (
                      'Never run'
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={Play}
                    className="ml-auto"
                    disabled={busy || running || !!live || c.status === 'paused'}
                    title={c.status === 'paused' ? 'Resume the campaign to run it' : live ? 'Another scrape is running' : undefined}
                    onClick={() => start(campaignParams(c), c)}
                  >
                    Run now
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {state.campaigns.length > 0 && unattributed > 0 && (
        <div className="mt-4">
          <Unavailable>
            {fmtNum(unattributed)} jobs come from runs that weren't started from a campaign (scheduled runs, the CLI, GitHub Actions without a campaign, or exports from before run recording).{' '}
            <button type="button" className="text-cyan hover:underline cursor-pointer" onClick={() => { setFilters((f) => ({ ...f, campaign: '__none' })); navigate('explorer'); }}>
              Show them
            </button>
          </Unavailable>
        </div>
      )}
      <div className="mt-3">
        <Unavailable>
          {mode === 'server'
            ? 'Runs execute on this machine through the existing Playwright pipeline. Only one runs at a time, with a short cooldown between manual runs. The dashboard never changes the scraper’s delays, and it doesn’t retry blocked pages.'
            : 'In static mode, “Run now” dispatches the existing GitHub Actions workflow via /api/trigger. The workflow accepts keywords, keyword variants, location, results and time filter; include and exclude keywords from config.example.json apply.'}
        </Unavailable>
      </div>

      {editing && <CampaignForm initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={save} />}

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete campaign?"
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button
              variant="danger"
              icon={Trash2}
              onClick={() => {
                update((s) => ({ ...s, campaigns: s.campaigns.filter((x) => x.id !== deleting?.id) }));
                toast({ tone: 'success', title: 'Campaign deleted', body: deleting?.name });
                setDeleting(null);
              }}
            >
              Delete campaign
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-tx-2">
          <span className="text-tx">{deleting?.name}</span> will be removed from this dashboard. Jobs it collected stay in the CSV exports, and its run records stay in <code className="font-mono text-cyan">data/runs.jsonl</code>.
        </p>
      </Modal>

      <Modal open={!!history} onClose={() => setHistory(null)} title={`History: ${history?.name || ''}`} width={720}>
        {history && <CampaignHistory runs={(stats.get(history.id)?.runs || []).sort((a, b) => b.startedAt.localeCompare(a.startedAt))} onOpen={() => { setHistory(null); navigate('scraper'); }} />}
      </Modal>
    </PageFrame>
  );
}

function CampaignHistory({ runs, onOpen }: { runs: RunRecord[]; onOpen: () => void }) {
  if (!runs.length) return <EmptyState compact icon={History} title="No recorded runs" body="Runs started from this campaign will be listed here." />;
  return (
    <div className="overflow-x-auto">
      <table className="jt">
        <thead>
          <tr>
            <th className="px-2">Started</th>
            <th className="px-2">Status</th>
            <th className="px-2">Duration</th>
            <th className="px-2 text-right">New jobs</th>
            <th className="px-2 text-right">Duplicates skipped</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} onClick={onOpen} className="cursor-pointer">
              <td className="px-2 font-mono text-[11.5px]">{fmtDateTime(r.startedAt)}</td>
              <td className="px-2">
                <Badge tone={r.status === 'failed' ? 'crimson' : r.status === 'running' ? 'cyan' : 'toxic'}>{r.status}</Badge>
              </td>
              <td className="px-2 num">{fmtDuration(r.durationMs)}</td>
              <td className="px-2 num text-right">{fmtNum(r.newJobs ?? 0)}</td>
              <td className="px-2 num text-right">{fmtNum((r.stats?.duplicatesInSession || 0) + (r.stats?.duplicatesFromHistory || 0))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CampaignForm({ initial, onClose, onSave }: { initial: Campaign | null; onClose: () => void; onSave: (c: Campaign) => void }) {
  const [c, setC] = useState(() => initial || { ...blankCampaign(), id: '', createdAt: '', updatedAt: '' });
  const [touched, setTouched] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const set = (p: Partial<Campaign>) => setC((x) => ({ ...x, ...p }));
  const applyTemplate = (t: CampaignTemplate) => {
    setTemplateId(t.id);
    // Keep anything the user already typed in name and location
    setC((x) => ({ ...x, ...t.fields, name: x.name.trim() ? x.name : t.label }));
  };
  const errors: Record<string, string> = {};
  if (!c.name.trim()) errors.name = 'Give the campaign a name.';
  if (!c.keywords.trim()) errors.keywords = 'Enter the main search keywords.';
  if (!(c.resultsPerSession >= 1 && c.resultsPerSession <= 100)) errors.results = 'Choose between 1 and 100 jobs per run.';
  const valid = Object.keys(errors).length === 0;
  const submit = () => {
    setTouched(true);
    if (!valid) return;
    const now = new Date().toISOString();
    onSave({ ...c, name: c.name.trim(), keywords: c.keywords.trim(), location: c.location.trim(), id: c.id || uid('cmp'), createdAt: c.createdAt || now, updatedAt: now });
  };
  const err = (k: string) => touched && errors[k] ? <span className="text-crimson">{errors[k]}</span> : undefined;
  return (
    <Modal
      open
      onClose={onClose}
      title={initial ? 'Edit campaign' : 'New search campaign'}
      width={640}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>{initial ? 'Save campaign' : 'Create campaign'}</Button>
        </>
      }
    >
      {!initial && (
        <div className="mb-5">
          <div className="text-[12px] font-medium text-tx-2 mb-2">Start from a template (optional)</div>
          <div className="flex flex-wrap gap-1.5">
            {CAMPAIGN_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.description}
                aria-pressed={templateId === t.id}
                onClick={() => applyTemplate(t)}
                className={cx(
                  'h-7 px-2.5 rounded-full border text-[12px] cursor-pointer transition-colors',
                  templateId === t.id ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-line-2 text-tx-2 hover:text-tx hover:border-tx-3'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          {templateId && (
            <p className="text-[11.5px] text-tx-3 mt-2">
              {CAMPAIGN_TEMPLATES.find((t) => t.id === templateId)?.description}. Add a location, then adjust anything below.
            </p>
          )}
        </div>
      )}
      <form className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <Field label="Campaign name" hint={err('name')} className="sm:col-span-2">
          <input className="field" autoFocus value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder="Backend developer, Netherlands" />
        </Field>
        <Field label="Main keywords" hint={err('keywords') || 'Used when no variants are set'}>
          <input className="field" value={c.keywords} onChange={(e) => set({ keywords: e.target.value })} placeholder="backend developer" />
        </Field>
        <Field label="Location" hint="As you'd type it into LinkedIn search">
          <input className="field" value={c.location} onChange={(e) => set({ location: e.target.value })} placeholder="Netherlands, Remote, Amsterdam" />
        </Field>
        <Field label="Keyword variants" hint="Each variant is searched in turn and results are merged. Leave empty to search only the main keywords." className="sm:col-span-2">
          <TagInput value={c.keywordVariants} onChange={(v) => set({ keywordVariants: v })} placeholder="python developer, api engineer" />
        </Field>
        <Field label="Posted within">
          <select className="field" value={c.timePosted} onChange={(e) => set({ timePosted: e.target.value as Campaign['timePosted'] })}>
            <option value="past24h">Past 24 hours</option>
            <option value="pastWeek">Past week</option>
            <option value="any">Any time</option>
          </select>
        </Field>
        <Field label="Jobs per run" hint={err('results') || 'Capped at 100 by the server'}>
          <input type="number" min={1} max={100} className="field num" value={c.resultsPerSession} onChange={(e) => set({ resultsPerSession: Number(e.target.value) })} />
        </Field>
        <Field label="Require any of" hint="Title or company must contain one of these">
          <TagInput value={c.includeKeywords} onChange={(v) => set({ includeKeywords: v })} placeholder="python" />
        </Field>
        <Field label="Exclude" hint="Skip titles or companies containing these">
          <TagInput value={c.excludeKeywords} onChange={(v) => set({ excludeKeywords: v })} placeholder="senior, lead" />
        </Field>
        <div className="sm:col-span-2 flex flex-col gap-3 pt-1">
          <Toggle checked={c.enrichJobDetails} onChange={(v) => set({ enrichJobDetails: v })} label="Fetch job details" hint="Visits each posting to extract skills (tech, finance, economics) and save the description. Slower: about 2–3 seconds per job." />
          <Toggle checked={c.status === 'active'} onChange={(v) => set({ status: v ? 'active' : 'paused' })} label="Active" hint="Paused campaigns can't be run until resumed." />
        </div>
        <button type="submit" className="hidden" />
      </form>
      <div className="mt-4 flex items-center gap-2 text-[11.5px] text-tx-3">
        <Settings2 size={13} /> Pacing, headless mode and login come from the scraper configuration in Settings.
      </div>
    </Modal>
  );
}
