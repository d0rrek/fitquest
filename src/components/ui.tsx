import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { cx, parseNumber } from '../lib/util';

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
export function Card({
  title,
  icon,
  action,
  children,
  className,
  padded = true,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={cx('rounded-[var(--radius-card)] border border-line/70 bg-card', padded && 'p-4', className)}>
      {(title || action) && (
        <header className={cx('mb-3 flex items-center justify-between gap-2', !padded && 'px-4 pt-4')}>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-ink">
            {icon && <span className="text-accent">{icon}</span>}
            {title}
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  icon,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: ReactNode }) {
  return (
    <button
      {...rest}
      className={cx(
        'inline-flex select-none items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100',
        size === 'sm' && 'min-h-9 px-3 text-sm',
        size === 'md' && 'min-h-12 px-4 text-[15px]',
        size === 'lg' && 'min-h-14 px-5 text-base',
        variant === 'primary' && 'bg-accent text-black glow-accent',
        variant === 'secondary' && 'bg-card2 text-ink hover:bg-card3',
        variant === 'outline' && 'border border-line bg-transparent text-ink hover:bg-card2',
        variant === 'ghost' && 'bg-transparent text-mute hover:text-ink',
        variant === 'danger' && 'bg-bad/15 text-[#ff7b7b] hover:bg-bad/25',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...rest}
      className={cx('inline-flex h-10 w-10 items-center justify-center rounded-xl text-mute transition hover:bg-card2 hover:text-ink active:scale-95', className)}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------
export function ProgressBar({ value, max, color = 'var(--color-accent)', height = 8, className, glow }: { value: number; max: number; color?: string; height?: number; className?: string; glow?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const over = max > 0 && value > max * 1.1;
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-card3', className)} style={{ height }} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemax={Math.round(max)}>
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${pct}%`, background: over ? 'var(--color-warn)' : color, boxShadow: glow ? `0 0 12px ${color}` : undefined }}
      />
    </div>
  );
}

export function Ring({ value, max, color, size = 76, stroke = 8, children }: { value: number; max: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-card3)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          style={{ transition: 'stroke-dashoffset 0.6s ease', filter: pct >= 1 ? `drop-shadow(0 0 6px ${color})` : undefined }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------
export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full min-h-12 rounded-xl border border-line bg-card2 px-3.5 text-ink placeholder:text-faint outline-none transition focus:border-accent/70 focus:ring-2 focus:ring-accent/20';

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputClass, props.className)} />;
}

/**
 * Zahlenfeld, das lokale Eingaben ("7,5") akzeptiert und erst beim Verlassen/Enter übernimmt.
 * Große Touch-Fläche für die Nutzung im Gym.
 */
export function NumberInput({
  value,
  onChange,
  unit,
  step,
  min,
  placeholder,
  className,
  decimal = true,
  ariaLabel,
  center,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  unit?: string;
  step?: number;
  min?: number;
  placeholder?: string;
  className?: string;
  decimal?: boolean;
  ariaLabel?: string;
  center?: boolean;
}) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(value == null ? '' : String(value).replace('.', ','));
  }, [value, focused]);
  const commit = () => {
    const n = parseNumber(text, decimal ? 'decimal' : 'int');
    if (n == null || text.trim() === '') onChange(undefined);
    else onChange(min != null ? Math.max(min, n) : n);
  };
  return (
    <div className={cx('relative', className)}>
      <input
        aria-label={ariaLabel}
        inputMode={decimal ? 'decimal' : 'numeric'}
        enterKeyHint="done"
        value={text}
        step={step}
        placeholder={placeholder}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onChange={(e) => setText(e.target.value.replace(/[^\d.,-]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className={cx(inputClass, 'tabular', unit && 'pr-12', center && 'text-center')}
      />
      {unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-faint">{unit}</span>}
    </div>
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, unit, decimal = true, label }: { value: number; onChange: (v: number) => void; step?: number; min?: number; unit?: string; decimal?: boolean; label: string }) {
  return (
    <div className="flex items-stretch gap-1.5">
      <button type="button" aria-label={`${label} verringern`} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))} className="w-11 shrink-0 rounded-xl bg-card3 text-xl font-bold text-ink active:scale-95">
        −
      </button>
      <NumberInput ariaLabel={label} value={value} onChange={(v) => onChange(v ?? 0)} unit={unit} decimal={decimal} min={min} center className="flex-1" />
      <button type="button" aria-label={`${label} erhöhen`} onClick={() => onChange(+(value + step).toFixed(2))} className="w-11 shrink-0 rounded-xl bg-card3 text-xl font-bold text-ink active:scale-95">
        +
      </button>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md', className }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md'; className?: string }) {
  return (
    <div role="radiogroup" className={cx('flex gap-1 rounded-2xl bg-card2 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex-1 rounded-xl font-semibold transition',
            size === 'md' ? 'min-h-11 px-2 text-sm' : 'min-h-9 px-2 text-xs',
            o.value === value ? 'bg-accent text-black shadow' : 'text-mute hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cx('relative h-8 w-14 shrink-0 rounded-full transition', checked ? 'bg-accent' : 'bg-card3')}>
      <span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', checked ? 'left-7' : 'left-1')} />
    </button>
  );
}

export function Chip({ children, color, className }: { children: ReactNode; color?: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', className)} style={{ background: color ? `color-mix(in srgb, ${color} 18%, transparent)` : 'var(--color-card2)', color: color ?? 'var(--color-mute)' }}>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Bottom-Sheet (Modal)
// ---------------------------------------------------------------------------
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="animate-fade absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-sheet relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-line bg-card">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-card3" />
        <header className="flex items-center justify-between gap-2 px-5 pb-2 pt-3">
          <h2 id={id} className="text-lg font-bold tracking-tight">
            {title}
          </h2>
          <IconButton label="Schließen" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line/70 px-5 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3">{footer}</div>}
        {!footer && <div className="pb-[env(safe-area-inset-bottom)]" />}
      </div>
    </div>,
    document.body,
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-card2 text-mute">{icon}</div>
      <p className="font-semibold">{title}</p>
      {text && <p className="max-w-xs text-sm text-mute">{text}</p>}
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <header className="pt-safe mb-4 flex items-end justify-between gap-3">
      <div>
        {subtitle && <p className="text-sm text-mute">{subtitle}</p>}
        <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
      </div>
      {right}
    </header>
  );
}
