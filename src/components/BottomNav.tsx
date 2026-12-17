import { BookOpen, Dumbbell, House, LineChart, Settings, UtensilsCrossed } from 'lucide-react';
import type { Tab } from '../types';
import { cx } from '../lib/util';

const ITEMS: { id: Tab; label: string; icon: typeof Dumbbell }[] = [
  { id: 'dashboard', label: 'Start', icon: House },
  { id: 'nutrition', label: 'Ernährung', icon: UtensilsCrossed },
  { id: 'training', label: 'Training', icon: Dumbbell },
  { id: 'quests', label: 'Quests', icon: BookOpen },
  { id: 'progress', label: 'Fortschritt', icon: LineChart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({ tab, onChange, trainingActive, questsReady = 0 }: { tab: Tab; onChange: (t: Tab) => void; trainingActive: boolean; questsReady?: number }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-[#0e0f12]/92 backdrop-blur-xl" aria-label="Hauptnavigation">
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1.5">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              aria-current={active ? 'page' : undefined}
              className={cx('relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-semibold transition active:scale-95', active ? 'text-accent' : 'text-faint')}
            >
              <span className={cx('flex h-8 w-11 items-center justify-center rounded-full transition', active && 'bg-accent/12')}>
                <Icon size={22} strokeWidth={active ? 2.4 : 2} />
              </span>
              {label}
              {id === 'quests' && questsReady > 0 && (
                <span className="absolute right-[14%] top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-extrabold text-black" aria-label={`${questsReady} Belohnungen abholbereit`}>
                  {questsReady}
                </span>
              )}
              {id === 'training' && trainingActive && <span className="absolute right-[22%] top-1.5 h-2.5 w-2.5 animate-pulse rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]" aria-label="Workout läuft" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
