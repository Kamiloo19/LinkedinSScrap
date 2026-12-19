import { AnimatePresence, motion } from 'motion/react';
import { X, Info, Plus } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentType,
  type ReactNode
} from 'react';

type Icon = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ---------- Panel ----------
export function Panel({
  title,
  icon: I,
  actions,
  children,
  className,
  bodyClass,
  live,
  note,
  id
}: {
  title?: ReactNode;
  icon?: Icon;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  live?: boolean;
  note?: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className={cx('plate flex flex-col min-w-0', live && 'plate-live', className)}>
      {(title || actions) && (
        <header className="flex items-center gap-3 px-4 pt-3.5 pb-2 min-h-11">
          {I ? <I size={15} className={live ? 'text-cyan' : 'text-brass'} strokeWidth={1.75} /> : <span className={cx('hexmark', live && 'hexmark-live')} />}
          <h2 className="font-display text-[14px] font-semibold tracking-tight text-tx truncate">{title}</h2>
          <div className="ml-auto flex items-center gap-1.5">{actions}</div>
        </header>
      )}
      <div className={cx('px-4 pb-4 flex-1 min-h-0', !title && !actions && 'pt-4', bodyClass)}>{children}</div>
      {note && <footer className="px-4 pb-3 -mt-1 text-[11.5px] text-tx-3 leading-snug">{note}</footer>}
    </section>
  );
}

// ---------- Buttons ----------
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'toxic';
const BTN: Record<BtnVariant, string> = {
  primary:
    'bg-cyan/12 text-cyan border-cyan/45 hover:bg-cyan/20 hover:border-cyan/80 hover:shadow-[0_0_18px_-4px_rgba(0,229,255,0.55)]',
  secondary: 'bg-plate-2 text-tx border-line-2 hover:border-tx-3 hover:bg-plate-3',
  ghost: 'bg-transparent text-tx-2 border-transparent hover:text-tx hover:bg-white/5',
  danger: 'bg-crimson/10 text-crimson border-crimson/40 hover:bg-crimson/18 hover:border-crimson/70',
  toxic: 'bg-toxic/10 text-toxic border-toxic/40 hover:bg-toxic/18 hover:border-toxic/70'
};
export function Button({
  variant = 'secondary',
  size = 'md',
  icon: I,
  iconRight: IR,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md'; icon?: Icon; iconRight?: Icon }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 border rounded-[4px] font-medium whitespace-nowrap transition-all duration-150 disabled:opacity-40 disabled:pointer-events-none cursor-pointer select-none',
        size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-8.5 px-3.5 text-[13px]',
        BTN[variant],
        className
      )}
    >
      {I && <I size={size === 'sm' ? 13 : 15} strokeWidth={1.8} />}
      {children}
      {IR && <IR size={size === 'sm' ? 13 : 15} strokeWidth={1.8} />}
    </button>
  );
}

export function IconButton({
  icon: I,
  label,
  active,
  className,
  size = 'md',
  tone,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: Icon; label: string; active?: boolean; size?: 'sm' | 'md'; tone?: 'cyan' | 'toxic' | 'amber' }) {
  const toneClass = active ? (tone === 'toxic' ? 'text-toxic' : tone === 'amber' ? 'text-amber' : 'text-cyan') : 'text-tx-2';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        'inline-grid place-items-center rounded-[4px] border border-transparent hover:border-line-2 hover:bg-white/5 hover:text-tx transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none',
        size === 'sm' ? 'w-7 h-7' : 'w-8.5 h-8.5',
        toneClass,
        className
      )}
    >
      <I size={size === 'sm' ? 14 : 16} strokeWidth={1.8} />
    </button>
  );
}

// ---------- Badges & chips ----------
export type Tone = 'neutral' | 'cyan' | 'violet' | 'toxic' | 'amber' | 'crimson' | 'brass';
const TONE: Record<Tone, string> = {
  neutral: 'text-tx-2 bg-white/4 border-line-2',
  cyan: 'text-cyan bg-cyan/8 border-cyan/30',
  violet: 'text-[#c3a0f2] bg-violet/10 border-violet/35',
  toxic: 'text-toxic bg-toxic/8 border-toxic/30',
  amber: 'text-amber bg-amber/8 border-amber/30',
  crimson: 'text-crimson bg-crimson/8 border-crimson/35',
  brass: 'text-[#d6b27c] bg-brass/10 border-brass/35'
};
export function Badge({ tone = 'neutral', children, className, mono }: { tone?: Tone; children: ReactNode; className?: string; mono?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 h-5 px-1.5 rounded-[3px] border text-[11px] font-medium whitespace-nowrap leading-none',
        mono && 'font-mono text-[10.5px]',
        TONE[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Chip({ active, onClick, children, count }: { active?: boolean; onClick?: () => void; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-[12px] transition-colors cursor-pointer',
        active ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-line-2 text-tx-2 hover:text-tx hover:border-tx-3'
      )}
    >
      {children}
      {count !== undefined && <span className={cx('num text-[11px]', active ? 'text-cyan/80' : 'text-tx-3')}>{count.toLocaleString()}</span>}
    </button>
  );
}

// ---------- Form ----------
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cx('flex flex-col gap-1.5 min-w-0', className)}>
      <span className="text-[12px] font-medium text-tx-2">{label}</span>
      {children}
      {hint && <span className="text-[11.5px] text-tx-3 leading-snug">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={cx('flex items-start gap-3', disabled && 'opacity-50')}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 w-9 h-5 rounded-full border transition-colors flex-none cursor-pointer',
          checked ? 'bg-cyan/20 border-cyan/60' : 'bg-ink-900 border-line-2'
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 w-3.5 h-3.5 rounded-full transition-all duration-200',
            checked ? 'left-[18px] bg-cyan shadow-[0_0_8px_rgba(0,229,255,0.7)]' : 'left-0.5 bg-tx-3'
          )}
        />
      </button>
      <label htmlFor={id} className="flex flex-col cursor-pointer">
        <span className="text-[13px] text-tx">{label}</span>
        {hint && <span className="text-[11.5px] text-tx-3 leading-snug">{hint}</span>}
      </label>
    </div>
  );
}

/** Free-text list input: Enter or comma adds an item. */
export function TagInput({
  value,
  onChange,
  placeholder,
  suggestions
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState('');
  const listId = useId();
  const add = (raw: string) => {
    const items = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    if (items.length) onChange([...value, ...items]);
    setDraft('');
  };
  return (
    <div className="field flex flex-wrap items-center gap-1.5 min-h-[34px] py-1">
      {value.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-[3px] bg-plate-3 border border-line-2 text-[12px] text-tx">
          {v}
          <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="text-tx-3 hover:text-crimson cursor-pointer">
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        className="flex-1 min-w-[100px] bg-transparent outline-none text-[13px] placeholder:text-tx-3"
        value={draft}
        list={suggestions ? listId : undefined}
        placeholder={value.length ? '' : placeholder}
        onChange={(e) => {
          if (e.target.value.endsWith(',')) add(e.target.value);
          else setDraft(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(draft);
          } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => draft && add(draft)}
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.slice(0, 200).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}

// ---------- States ----------
export function EmptyState({ icon: I, title, body, action, compact }: { icon: Icon; title: string; body?: ReactNode; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center gap-3 mx-auto max-w-md', compact ? 'py-8' : 'py-16')}>
      <div className="relative w-14 h-14 grid place-items-center">
        <svg viewBox="0 0 56 56" className="absolute inset-0" aria-hidden>
          <path d="M28 3l21.6 12.5v25L28 53 6.4 40.5v-25z" fill="none" stroke="rgba(184,146,90,0.5)" strokeWidth="1" />
          <path d="M28 10l15.6 9v18L28 46 12.4 37V19z" fill="rgba(0,229,255,0.04)" stroke="rgba(0,229,255,0.25)" strokeWidth="1" />
        </svg>
        <I size={20} className="text-cyan relative" strokeWidth={1.6} />
      </div>
      <h3 className="font-display text-[16px] font-semibold text-tx">{title}</h3>
      {body && <div className="text-[13px] text-tx-2 leading-relaxed">{body}</div>}
      {action && <div className="mt-1 flex flex-wrap gap-2 justify-center">{action}</div>}
    </div>
  );
}

export function Unavailable({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-[4px] border border-dashed border-line-2 px-3 py-2.5 text-[12px] text-tx-3 leading-snug">
      <Info size={14} className="mt-px flex-none" />
      <div>{children}</div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} />;
}

// ---------- Overlays ----------
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = 560
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink-950/75 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            className="plate relative w-full max-h-[88vh] flex flex-col !bg-plate"
            style={{ maxWidth: width }}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header className="flex items-center gap-3 px-5 py-4 border-b border-line">
              <span className="hexmark" />
              <h2 className="font-display text-[16px] font-semibold">{title}</h2>
              <IconButton icon={X} label="Close" onClick={onClose} className="ml-auto" size="sm" />
            </header>
            <div className="px-5 py-4 overflow-y-auto">{children}</div>
            {footer && <footer className="px-5 py-3.5 border-t border-line flex justify-end gap-2">{footer}</footer>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({ open, onClose, children, width = 560, side = 'right', label }: { open: boolean; onClose: () => void; children: ReactNode; width?: number; side?: 'right' | 'left'; label: string }) {
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="drawer-backdrop"
          className="fixed inset-0 z-40 bg-ink-950/50 md:bg-ink-950/30"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />
      )}
      {open && (
        <motion.aside
          key="drawer-panel"
          role="dialog"
          aria-label={label}
          aria-modal="true"
          className={cx(
            'fixed top-0 bottom-0 z-50 w-full flex flex-col bg-ink-900/97 backdrop-blur-xl border-line-2 shadow-[0_0_60px_rgba(0,0,0,0.7)]',
            side === 'right' ? 'right-0 border-l' : 'left-0 border-r'
          )}
          style={{ maxWidth: width }}
          initial={{ x: side === 'right' ? 40 : -40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: side === 'right' ? 40 : -40, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {children}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export function useEscape(active: boolean, fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ref.current();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [active]);
}

/** Click-to-open popover anchored under its trigger. */
export function Popover({ trigger, children, align = 'left', width = 260 }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', on);
    return () => document.removeEventListener('mousedown', on);
  }, [open]);
  useEscape(open, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className={cx('absolute z-40 mt-1.5 plate !bg-plate p-1.5 shadow-2xl', align === 'right' ? 'right-0' : 'left-0')}
            style={{ width }}
          >
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function MenuItem({ icon: I, children, onClick, danger, disabled }: { icon?: Icon; children: ReactNode; onClick?: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'w-full flex items-center gap-2.5 px-2.5 h-8 rounded-[3px] text-left text-[13px] cursor-pointer disabled:opacity-40',
        danger ? 'text-crimson hover:bg-crimson/10' : 'text-tx-2 hover:text-tx hover:bg-white/5'
      )}
    >
      {I && <I size={14} strokeWidth={1.8} />}
      {children}
    </button>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[] }) {
  return (
    <div role="tablist" className="inline-flex items-center p-0.5 rounded-[5px] border border-line bg-ink-900/60">
      {items.map((it) => (
        <button
          key={it.id}
          role="tab"
          type="button"
          aria-selected={value === it.id}
          onClick={() => onChange(it.id)}
          className={cx(
            'h-6.5 px-2.5 rounded-[3px] text-[12px] transition-colors cursor-pointer',
            value === it.id ? 'bg-cyan/12 text-cyan shadow-[inset_0_0_0_1px_rgba(0,229,255,0.35)]' : 'text-tx-2 hover:text-tx'
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'cyan' | 'toxic' | 'amber' | 'crimson' }) {
  const color = tone === 'toxic' ? 'text-toxic' : tone === 'amber' ? 'text-amber' : tone === 'crimson' ? 'text-crimson' : tone === 'cyan' ? 'text-cyan' : 'text-tx';
  return (
    <div className="min-w-0">
      <div className="text-[11.5px] text-tx-3">{label}</div>
      <div className={cx('font-display num text-[20px] font-semibold leading-tight', color)}>{value}</div>
      {sub && <div className="text-[11.5px] text-tx-3 truncate">{sub}</div>}
    </div>
  );
}

export function AddButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <Button variant="primary" icon={Plus} onClick={onClick}>
      {children}
    </Button>
  );
}
