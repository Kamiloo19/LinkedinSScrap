import { ArrowDownToLine, Copy, Pause, Play, Search, TerminalSquare } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { serverApi } from '../lib/api';
import { fmtTime } from '../lib/format';
import type { LogLine } from '../lib/types';
import { useToast } from '../store';
import { Chip, cx, EmptyState, IconButton } from './ui';

const LEVEL_STYLE: Record<LogLine['level'], string> = {
  info: 'text-cyan/80',
  debug: 'text-tx-3',
  warn: 'text-amber',
  error: 'text-crimson'
};

/** Streams a run's real console output from the server (incremental polling). */
export function LogViewer({ runId, running, height = 380 }: { runId: string | null; running: boolean; height?: number }) {
  const { toast } = useToast();
  const [lines, setLines] = useState<LogLine[]>([]);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [q, setQ] = useState('');
  const [levels, setLevels] = useState<Set<LogLine['level']>>(new Set(['info', 'warn', 'error', 'debug']));
  const [follow, setFollow] = useState(true);
  const [paused, setPaused] = useState(false);
  const [buffered, setBuffered] = useState(0);
  const seqRef = useRef(0);
  const pending = useRef<LogLine[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    setLines([]);
    pending.current = [];
    setBuffered(0);
    seqRef.current = 0;
    setAvailable(null);
    if (!runId) return;
    let stop = false;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const r = await serverApi.getRun(runId, seqRef.current);
        if (stop) return; // a newer run was selected while this request was in flight
        const fresh = r.logs || [];
        if (fresh.length) {
          seqRef.current = fresh[fresh.length - 1].seq;
          if (pausedRef.current) {
            pending.current.push(...fresh);
            setBuffered(pending.current.length);
          } else setLines((l) => [...l, ...fresh].slice(-4000));
        }
        setAvailable(r.logsAvailable === false && !fresh.length && seqRef.current === 0 ? false : true);
        if (!stop && (r.status === 'running' || running)) timer = window.setTimeout(tick, 1200);
      } catch {
        if (!stop) setAvailable(false);
      }
    };
    tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [runId, running]);

  useEffect(() => {
    if (!paused && pending.current.length) {
      const p = pending.current;
      pending.current = [];
      setBuffered(0);
      setLines((l) => [...l, ...p].slice(-4000));
    }
  }, [paused]);

  const shown = useMemo(() => {
    const ql = q.toLowerCase();
    return lines.filter((l) => levels.has(l.level) && (!ql || l.message.toLowerCase().includes(ql)));
  }, [lines, q, levels]);

  useEffect(() => {
    if (follow && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [shown, follow]);

  const counts = useMemo(() => {
    const c = { info: 0, warn: 0, error: 0, debug: 0 };
    for (const l of lines) c[l.level]++;
    return c;
  }, [lines]);

  const copy = async () => {
    const text = shown.map((l) => `${l.ts} ${l.level.toUpperCase().padEnd(5)} ${l.message}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast({ tone: 'success', title: `Copied ${shown.length} log lines` });
    } catch {
      toast({ tone: 'error', title: 'Clipboard is blocked by the browser' });
    }
  };

  if (!runId) return <EmptyState compact icon={TerminalSquare} title="No run selected" body="Start a run or pick one from the history to read its log." />;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px] max-w-[320px]">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-tx-3" />
          <input className="field !h-7.5 !pl-7 font-mono !text-[12px]" placeholder="Filter log" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter log lines" />
        </div>
        {(['info', 'warn', 'error', 'debug'] as const).map((lv) => (
          <Chip
            key={lv}
            active={levels.has(lv)}
            count={counts[lv]}
            onClick={() =>
              setLevels((s) => {
                const n = new Set(s);
                if (n.has(lv)) n.delete(lv);
                else n.add(lv);
                return n;
              })
            }
          >
            {lv}
          </Chip>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <IconButton size="sm" icon={ArrowDownToLine} label={follow ? 'Auto-scroll on' : 'Auto-scroll off'} active={follow} onClick={() => setFollow((f) => !f)} />
          <IconButton size="sm" icon={paused ? Play : Pause} label={paused ? `Resume (${buffered} new lines)` : 'Pause viewing'} active={paused} tone="amber" onClick={() => setPaused((p) => !p)} />
          <IconButton size="sm" icon={Copy} label="Copy visible lines" onClick={copy} />
        </div>
      </div>
      <div
        ref={box}
        className="terminal overflow-auto px-3 py-2"
        style={{ height }}
        onScroll={(e) => {
          const el = e.currentTarget;
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
          if (!atBottom && follow) setFollow(false);
        }}
        role="log"
        aria-live={paused ? 'off' : 'polite'}
      >
        {available === false && lines.length === 0 ? (
          <div className="text-tx-3 py-6 text-center">No log was stored for this run. Logs are kept for runs started through the local server.</div>
        ) : shown.length === 0 ? (
          <div className="text-tx-3 py-6 text-center">{lines.length ? 'No lines match the filter.' : running ? 'Waiting for output…' : 'Loading log…'}</div>
        ) : (
          shown.map((l) => (
            <div
              key={l.seq}
              className={cx(
                'flex gap-3 whitespace-pre-wrap break-words',
                l.level === 'error' && 'bg-crimson/8 -mx-3 px-3 border-l-2 border-crimson',
                l.level === 'warn' && 'bg-amber/5 -mx-3 px-3 border-l-2 border-amber/70'
              )}
            >
              <span className="text-tx-3 flex-none select-none">{fmtTime(l.ts)}</span>
              <span className={cx('w-11 flex-none uppercase select-none', LEVEL_STYLE[l.level])}>{l.level}</span>
              <span className={l.level === 'error' ? 'text-[#f3a6ad]' : l.level === 'warn' ? 'text-[#f6d39f]' : 'text-tx/90'}>{l.message}</span>
            </div>
          ))
        )}
        {paused && buffered > 0 && <div className="sticky bottom-0 text-center text-amber text-[11px] py-1 bg-ink-950/90">Paused. {buffered} new lines waiting.</div>}
      </div>
    </div>
  );
}
