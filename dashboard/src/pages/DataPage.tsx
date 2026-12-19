import { Archive, CopyCheck, Database, Download, FileJson, FileSpreadsheet, FileUp, HardDrive, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useApp, useToast } from '../store';
import { PageFrame } from '../components/Page';
import { Badge, Button, cx, Modal, Panel, Stat, Unavailable } from '../components/ui';
import { apiBase, serverApi } from '../lib/api';
import { cacheClear } from '../lib/idb';
import { defaultState, mergeState } from '../lib/defaults';
import { download, jobsToLegacyCsv, jobToJson, stamp } from '../lib/exporters';
import { applyFilters, activeFilterCount } from '../lib/filters';
import { parseExportFile } from '../lib/normalize';
import { fmtBytes, fmtDateTime, fmtNum, fmtPct, fmtRelative } from '../lib/format';

interface ImportPreview {
  name: string;
  format: string;
  rows: number;
  valid: number;
  malformed: number;
  records: Record<string, unknown>[];
}

export default function DataPage() {
  const { dataset, mode, state, update, filters, appsByJob, reload, navigate } = useApp();
  const { toast } = useToast();
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [fileLimit, setFileLimit] = useState(15);
  const csvInput = useRef<HTMLInputElement>(null);
  const stateInput = useRef<HTMLInputElement>(null);

  const filteredCount = useMemo(
    () => (dataset ? applyFilters(dataset.jobs, filters, { saved: state.saved, appsByJob }).length : 0),
    [dataset, filters, state.saved, appsByJob]
  );
  const dupes = useMemo(() => (dataset ? dataset.jobs.filter((j) => j.occurrences > 1).sort((a, b) => b.occurrences - a.occurrences) : []), [dataset]);

  if (!dataset) return null;
  const q = dataset.quality;
  const rows = Math.max(1, q.totalRows);
  const gh = state.settings.github;
  const fileUrl = (name: string) =>
    mode === 'server' ? `${apiBase}/files/${encodeURIComponent(name)}` : `https://raw.githubusercontent.com/${gh.owner}/${gh.repo}/${gh.branch}/out/${encodeURIComponent(name)}`;

  const onCsv = async (file: File) => {
    const text = await file.text();
    const { info, rows: parsed } = parseExportFile({ name: file.name, content: text });
    const records = parsed
      .filter((r) => /^https?:\/\//.test(r.link))
      .map((r) => ({ title: r.title, company: r.company, location: r.location, link: r.link, techStack: r.techStack || '', listedAt: r.listedAt, scrapedAt: r.scrapedAt, seniority: r.seniorityHint, isEntryLevel: r.isEntryLevel === 'true' }));
    setPreview({ name: file.name, format: info.format, rows: parsed.length, valid: records.length, malformed: info.malformedRows, records });
  };

  const doImport = async () => {
    if (!preview) return;
    setImporting(true);
    try {
      const res = await serverApi.importRecords(preview.records);
      toast({ tone: 'success', title: `Imported ${fmtNum(res.imported)} rows`, body: `Written to ${res.file}${res.skipped ? `, ${res.skipped} rows skipped` : ''}.` });
      setPreview(null);
      reload();
    } catch (err) {
      toast({ tone: 'error', title: 'Import failed', body: err instanceof Error ? err.message : String(err) });
    } finally {
      setImporting(false);
    }
  };

  const onStateFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const candidate = parsed?.state || parsed;
      if (!candidate || typeof candidate !== 'object' || candidate.version !== 1) throw new Error('This is not a dashboard backup (missing version 1 marker).');
      const next = mergeState(candidate);
      update(() => next);
      toast({ tone: 'success', title: 'Personal data restored', body: `${Object.keys(next.saved).length} saved jobs, ${Object.keys(next.applications).length} applications, ${next.campaigns.length} campaigns.` });
    } catch (err) {
      toast({ tone: 'error', title: 'Backup could not be restored', body: err instanceof Error ? err.message : String(err) });
    }
  };

  const missingRows: [string, number, string?][] = [
    ['Title', q.missing.title],
    ['Company', q.missing.company],
    ['Location', q.missing.location],
    ['Link', q.missing.link],
    ['Posted date', q.missing.listedAt],
    ['Collected at', q.missing.scrapedAt],
    ['Skills (empty)', q.missing.techStack, 'Detail page had no recognised skills or could not be fetched'],
    ['Skills (no column)', q.techStackUnavailable, 'Exports written before the TechStack column existed']
  ];

  return (
    <PageFrame intro="The scraper's CSV files are the source of truth. This page reads them and never edits or deletes them; imports and cleaned exports are written as new files.">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Dataset status" icon={Database} className="xl:col-span-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label="Unique jobs" value={fmtNum(dataset.jobs.length)} tone="cyan" />
            <Stat label="Rows in exports" value={fmtNum(q.totalRows)} />
            <Stat label="Export files" value={fmtNum(dataset.files.length)} />
            <Stat label="With full description" value={fmtNum(dataset.descriptionsAvailable)} sub="from data/details/" />
          </div>
          <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px]">
            <div className="flex gap-2">
              <dt className="text-tx-3 w-32 flex-none">Source</dt>
              <dd className="text-tx">{mode === 'server' ? 'Local server' : `GitHub: ${gh.owner}/${gh.repo}@${gh.branch}`}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-tx-3 w-32 flex-none">Loaded</dt>
              <dd className="font-mono text-[11.5px] text-tx-2">{fmtDateTime(dataset.loadedAt)}</dd>
            </div>
            <div className="flex gap-2 min-w-0">
              <dt className="text-tx-3 w-32 flex-none">CSV folder</dt>
              <dd className="font-mono text-[11.5px] text-tx-2 break-all">{dataset.outputDir || 'out/'}</dd>
            </div>
            <div className="flex gap-2 min-w-0">
              <dt className="text-tx-3 w-32 flex-none">Run records</dt>
              <dd className="font-mono text-[11.5px] text-tx-2">data/runs.jsonl ({fmtNum(dataset.runs.length)})</dd>
            </div>
            <div className="flex gap-2 min-w-0">
              <dt className="text-tx-3 w-32 flex-none">Dedup history</dt>
              <dd className="font-mono text-[11.5px] text-tx-2">data/seen-jobs.json{dataset.seenJobs ? ` (${fmtNum(dataset.seenJobs.totalJobIds)} ids, ${fmtNum(dataset.seenJobs.totalLinks)} links)` : ''}</dd>
            </div>
            <div className="flex gap-2 min-w-0">
              <dt className="text-tx-3 w-32 flex-none">Personal data</dt>
              <dd className="font-mono text-[11.5px] text-tx-2">{mode === 'server' ? 'data/dashboard-state.json' : 'browser localStorage'}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {Object.entries(q.formats).map(([f, n]) => (
              <Badge key={f} tone={f === '9-col headerless' ? 'amber' : 'neutral'}>
                {f}: {n} files
              </Badge>
            ))}
          </div>
        </Panel>

        <Panel title="Export" icon={Download}>
          <div className="flex flex-col gap-2.5">
            <p className="text-[12px] text-tx-3">Same column order as the scraper's CSV, one row per unique job.</p>
            <Button icon={FileSpreadsheet} onClick={() => download(`linkedin-jobs-all-${stamp()}.csv`, jobsToLegacyCsv(dataset.jobs, state.settings.exportBom))}>
              All jobs as CSV ({fmtNum(dataset.jobs.length)})
            </Button>
            <Button icon={FileJson} onClick={() => download(`linkedin-jobs-all-${stamp()}.json`, JSON.stringify(dataset.jobs.map((j) => jobToJson(j)), null, 2), 'application/json')}>
              All jobs as JSON
            </Button>
            <Button
              icon={FileSpreadsheet}
              disabled={!activeFilterCount(filters)}
              onClick={() => {
                const jobs = applyFilters(dataset.jobs, filters, { saved: state.saved, appsByJob });
                download(`linkedin-jobs-filtered-${stamp()}.csv`, jobsToLegacyCsv(jobs, state.settings.exportBom));
              }}
            >
              Explorer filter as CSV ({activeFilterCount(filters) ? fmtNum(filteredCount) : 'no filter set'})
            </Button>
            <button type="button" className="text-left text-[12px] text-tx-3 hover:text-cyan cursor-pointer" onClick={() => navigate('explorer')}>
              Set filters in the Job Explorer
            </button>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4">
        <Panel title="Data quality" icon={ShieldCheck}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
            <Stat label="Masked by LinkedIn" value={fmtNum(q.maskedListings)} tone={q.maskedListings ? 'amber' : 'toxic'} sub="title or company hidden as ****" />
            <Stat label="Malformed rows" value={fmtNum(q.malformedRows)} tone={q.malformedRows ? 'amber' : 'toxic'} sub="wrong column count" />
            <Stat label="Invalid dates" value={fmtNum(q.invalidDates)} tone={q.invalidDates ? 'amber' : 'toxic'} />
            <Stat label="Headerless files" value={fmtNum(q.headerlessFiles)} tone={q.headerlessFiles ? 'amber' : 'toxic'} />
          </div>
          <div className="text-[12px] font-medium text-tx-2 mb-1.5">Missing fields</div>
          <ul className="flex flex-col gap-1.5">
            {missingRows.map(([label, n, hint]) => (
              <li key={label} className="grid grid-cols-[150px_1fr_80px] items-center gap-3 text-[12.5px]" title={hint}>
                <span className="text-tx-2">{label}</span>
                <span className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <span className={cx('block h-full rounded-full', n ? 'bg-amber/80' : 'bg-toxic/70')} style={{ width: `${Math.max(n ? 1.5 : 100, (n / rows) * 100)}%` }} />
                </span>
                <span className="num text-right text-tx-2">{n ? `${fmtNum(n)} (${fmtPct(n / rows, 1)})` : 'none'}</span>
              </li>
            ))}
          </ul>
          {q.headerlessFiles > 0 && (
            <div className="mt-4">
              <Unavailable>
                {q.headerlessFiles} files have no header row. The previous CSV writer put the Excel BOM first and then appended rows, which dropped the header. They're read with the known column order. New exports include a header.
              </Unavailable>
            </div>
          )}
        </Panel>

        <Panel title="Duplicate detection" icon={CopyCheck} note="Jobs are matched by LinkedIn job ID (or canonical link). Repeats are merged; the earliest collection time is kept.">
          <div className="grid grid-cols-3 gap-4 mb-3">
            <Stat label="Jobs seen more than once" value={fmtNum(dupes.length)} />
            <Stat label="Duplicate rows" value={fmtNum(q.duplicateRows)} />
            <Stat label="Duplicate rate" value={fmtPct(q.duplicateRows / rows, 1)} />
          </div>
          {dupes.length > 0 ? (
            <ul className="flex flex-col max-h-[250px] overflow-y-auto">
              {dupes.slice(0, 40).map((j) => (
                <li key={j.key} className="flex items-center gap-3 h-8 px-1 text-[12.5px] border-b border-line/60">
                  <span className="truncate flex-1 text-tx">{j.title}</span>
                  <span className="truncate text-tx-3 max-w-[30%]">{j.company}</span>
                  <Badge tone="amber">{j.occurrences}×</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Unavailable>No job appears in more than one export.</Unavailable>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mt-4">
        <Panel title="Import CSV" icon={FileUp}>
          <p className="text-[12.5px] text-tx-2 mb-3">
            Add jobs from a CSV in the scraper's format (with or without a header). The file is checked here first, then saved to the CSV folder as a new <code className="font-mono text-cyan text-[11.5px]">…-imported.csv</code> export.
          </p>
          <input ref={csvInput} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onCsv(e.target.files[0])} />
          <Button icon={Upload} disabled={mode !== 'server'} onClick={() => csvInput.current?.click()}>
            Choose CSV file
          </Button>
          {mode !== 'server' && (
            <div className="mt-3">
              <Unavailable>Importing writes a file, so it needs the local server (npm start). In static mode, commit the CSV to out/ instead.</Unavailable>
            </div>
          )}
        </Panel>

        <Panel title="Personal data" icon={Archive}>
          <p className="text-[12.5px] text-tx-2 mb-3">Saved jobs, notes, tracker, campaigns, presets and settings. Back them up or move them between machines.</p>
          <div className="flex flex-wrap gap-2">
            <Button icon={Download} onClick={() => download(`arcane-dashboard-backup-${stamp()}.json`, JSON.stringify(state, null, 2), 'application/json')}>
              Download backup
            </Button>
            <input ref={stateInput} type="file" accept=".json,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && onStateFile(e.target.files[0])} />
            <Button icon={Upload} onClick={() => stateInput.current?.click()}>
              Restore
            </Button>
          </div>
          <Button variant="danger" size="sm" icon={RotateCcw} className="mt-3" onClick={() => setConfirmReset(true)}>
            Reset personal data
          </Button>
        </Panel>

        <Panel title="Cleanup" icon={HardDrive}>
          <div className="flex flex-col gap-2.5">
            <p className="text-[12.5px] text-tx-2">A cleaned copy merges duplicates, trims whitespace and writes one consistent header. Your original exports stay untouched.</p>
            <Button icon={FileSpreadsheet} onClick={() => download(`linkedin-jobs-cleaned-${stamp()}.csv`, jobsToLegacyCsv(dataset.jobs, state.settings.exportBom))}>
              Download cleaned dataset
            </Button>
            {mode === 'github' && (
              <Button
                icon={RotateCcw}
                onClick={async () => {
                  await cacheClear();
                  toast({ tone: 'success', title: 'Download cache cleared', body: 'Exports will be fetched from GitHub again.' });
                  reload();
                }}
              >
                Clear download cache
              </Button>
            )}
            <div className="text-[11.5px] text-tx-3">
              To reset scraper deduplication, delete <code className="font-mono">data/seen-jobs.json</code>. Future runs will then collect jobs seen before.
            </div>
          </div>
        </Panel>
      </div>

      <Panel title="Export files" className="mt-4" note={mode === 'server' ? 'Served by the existing /files route.' : 'Downloaded from raw.githubusercontent.com.'}>
        <div className="-mx-4 overflow-x-auto">
          <table className="jt min-w-[720px]">
            <thead>
              <tr>
                <th className="pl-4 px-2">File</th>
                <th className="px-2">Written</th>
                <th className="px-2">Format</th>
                <th className="px-2 text-right">Rows</th>
                <th className="px-2 text-right">Malformed</th>
                <th className="px-2 text-right">Size</th>
                <th className="pr-4 text-right">Download</th>
              </tr>
            </thead>
            <tbody>
              {dataset.files.slice(0, fileLimit).map((f) => (
                <tr key={f.name}>
                  <td className="pl-4 px-2 font-mono text-[11.5px] text-tx-2">
                    {f.name}
                    {f.imported && <Badge tone="violet" className="ml-2">imported</Badge>}
                  </td>
                  <td className="px-2 text-tx-2 whitespace-nowrap" title={f.timestamp || ''}>{fmtRelative(f.timestamp)}</td>
                  <td className="px-2 text-tx-3">{f.format}</td>
                  <td className="px-2 num text-right">{fmtNum(f.rows)}</td>
                  <td className={cx('px-2 num text-right', f.malformedRows ? 'text-amber' : 'text-tx-3')}>{f.malformedRows}</td>
                  <td className="px-2 num text-right text-tx-2">{fmtBytes(f.size)}</td>
                  <td className="pr-4 text-right">
                    <a href={fileUrl(f.name)} download={f.name} className="text-[12px] text-cyan hover:underline" target={mode === 'github' ? '_blank' : undefined} rel="noopener noreferrer">
                      CSV
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {dataset.files.length > fileLimit && (
          <Button size="sm" className="mt-3" onClick={() => setFileLimit((n) => n + 50)}>
            Show more ({fmtNum(dataset.files.length - fileLimit)} remaining)
          </Button>
        )}
      </Panel>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title="Import preview"
        width={520}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreview(null)}>Cancel</Button>
            <Button variant="primary" icon={Upload} disabled={!preview?.valid || importing} onClick={doImport}>
              {importing ? 'Importing…' : `Import ${fmtNum(preview?.valid || 0)} rows`}
            </Button>
          </>
        }
      >
        {preview && (
          <div className="flex flex-col gap-4">
            <div className="font-mono text-[12px] text-tx-2 break-all">{preview.name}</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <Stat label="Format" value={<span className="text-[13px] font-sans">{preview.format}</span>} />
              <Stat label="Rows" value={fmtNum(preview.rows)} />
              <Stat label="Valid" value={fmtNum(preview.valid)} tone="toxic" />
              <Stat label="Malformed" value={fmtNum(preview.malformed)} tone={preview.malformed ? 'amber' : undefined} />
            </div>
            {preview.valid < preview.rows && <Unavailable>{fmtNum(preview.rows - preview.valid)} rows have no http(s) link and will be skipped.</Unavailable>}
            <Unavailable>Rows already in the dataset are merged by job ID when displayed, so importing an earlier export again creates no duplicate jobs.</Unavailable>
          </div>
        )}
      </Modal>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset personal data?"
        width={460}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button>
            <Button
              variant="danger"
              icon={RotateCcw}
              onClick={() => {
                update(() => ({ ...defaultState(), settings: state.settings }));
                setConfirmReset(false);
                toast({ tone: 'success', title: 'Personal data reset', body: 'Settings were kept.' });
              }}
            >
              Reset
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-tx-2">
          This removes {Object.keys(state.saved).length} saved jobs, {Object.keys(state.applications).length} applications, {state.campaigns.length} campaigns, notes and filter presets. Settings are kept. Download a backup first if you might want them back. Job data is not affected.
        </p>
      </Modal>
    </PageFrame>
  );
}
