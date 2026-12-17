import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Sparkles, Info } from 'lucide-react';
import { cx } from '../lib/util';

type Kind = 'success' | 'error' | 'xp' | 'info';
interface ToastItem {
  id: number;
  kind: Kind;
  text: string;
  sub?: string;
}

const ToastContext = createContext<(text: string, kind?: Kind, sub?: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const push = useCallback((text: string, kind: Kind = 'success', sub?: string) => {
    const id = ++counter.current;
    setItems((list) => [...list.slice(-2), { id, kind, text, sub }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 5000 : 2800);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              'animate-toast pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md',
              t.kind === 'error' ? 'border-bad/40 bg-[#2a1416]/95' : t.kind === 'xp' ? 'border-accent/40 bg-[#18200c]/95' : 'border-line bg-card2/95',
            )}
          >
            <span className={cx('shrink-0', t.kind === 'error' ? 'text-[#ff7b7b]' : t.kind === 'xp' ? 'text-accent' : t.kind === 'info' ? 'text-accent2' : 'text-good')}>
              {t.kind === 'error' ? <AlertTriangle size={20} /> : t.kind === 'xp' ? <Sparkles size={20} /> : t.kind === 'info' ? <Info size={20} /> : <CheckCircle2 size={20} />}
            </span>
            <div className="min-w-0">
              <p className={cx('text-sm font-semibold', t.kind === 'xp' && 'text-accent')}>{t.text}</p>
              {t.sub && <p className="truncate text-xs text-mute">{t.sub}</p>}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
