import { useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import type { Exercise } from '../../types';
import { useStore } from '../../lib/store';
import { Button, Sheet, inputClass } from '../ui';
import { EXERCISE_LIBRARY, LIB_EQUIP, LIB_GROUPS, guessGroup, libraryExercise, normSearch, toStoredExercise, type LibEquip, type LibGroup } from '../../data/exerciseLibrary';
import { cx } from '../../lib/util';

interface Row {
  ex: Exercise;
  group?: LibGroup;
  equip?: LibEquip;
  own: boolean;
}

export function exerciseSummary(ex: Exercise) {
  if (ex.type === 'cardio') return `${ex.cardioMinutes ?? 30} Min. · RPE ${ex.targetRpe}`;
  return `${ex.sets}×${ex.repMin}–${ex.repMax}`;
}

/**
 * Übungsbibliothek: suchen, nach Muskelgruppe/Gerät filtern, mehrere auswählen.
 * Ausgewählte Bibliotheksübungen werden beim Bestätigen in deine Übungen kopiert.
 */
export function ExerciseLibrary({
  open,
  onClose,
  onPick,
  exclude = [],
  confirmLabel = 'hinzufügen',
}: {
  open: boolean;
  onClose: () => void;
  onPick: (ids: string[]) => void;
  exclude?: string[];
  confirmLabel?: string;
}) {
  const { state, update } = useStore();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<LibGroup | 'Eigene' | null>(null);
  const [equip, setEquip] = useState<LibEquip | null>(null);
  const [sel, setSel] = useState<string[]>([]);

  const rows: Row[] = useMemo(() => {
    const own = state.exercises
      .filter((e) => !libraryExercise(e.id))
      .map<Row>((e) => ({ ex: e, group: guessGroup(e), own: true }));
    // Bibliotheksübungen: gespeicherte Version bevorzugen (deine angepassten Ziele)
    const lib = EXERCISE_LIBRARY.map<Row>((l) => ({ ex: state.exercises.find((e) => e.id === l.id) ?? l, group: l.group, equip: l.equip, own: false }));
    return [...own, ...lib];
  }, [state.exercises]);

  const filtered = useMemo(() => {
    const words = normSearch(q).split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      if (group === 'Eigene' ? !r.own : group && r.group !== group) return false;
      if (equip && r.equip !== equip) return false;
      if (!words.length) return true;
      const hay = normSearch(`${r.ex.name} ${r.ex.muscle} ${r.group ?? ''} ${r.equip ?? ''}`);
      return words.every((w) => hay.includes(w));
    });
  }, [rows, q, group, equip]);

  const hasOwn = rows.some((r) => r.own);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const close = () => {
    setSel([]);
    setQ('');
    onClose();
  };

  const confirm = () => {
    const ids = sel;
    update((d) => {
      for (const id of ids) {
        if (d.exercises.some((e) => e.id === id)) continue;
        const lib = libraryExercise(id);
        if (lib) d.exercises.push(toStoredExercise(lib));
      }
    });
    onPick(ids);
    close();
  };

  const chip = (active: boolean) =>
    cx('shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition', active ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-card2 text-mute');

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Übungsbibliothek"
      footer={
        <Button variant="primary" size="lg" className="w-full" disabled={!sel.length} onClick={confirm} icon={<Check size={18} />}>
          {sel.length ? `${sel.length} ${sel.length === 1 ? 'Übung' : 'Übungen'} ${confirmLabel}` : 'Übungen antippen zum Auswählen'}
        </Button>
      }
    >
      <div className="sticky top-0 z-10 -mx-5 space-y-2 bg-card px-5 pb-2">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input className={cx(inputClass, 'pl-9 pr-9')} placeholder={`${EXERCISE_LIBRARY.length} Übungen durchsuchen …`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Übung suchen" />
          {q && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-faint" onClick={() => setQ('')} aria-label="Suche leeren">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5" role="group" aria-label="Muskelgruppe">
          <button className={chip(group === null)} onClick={() => setGroup(null)}>
            Alle
          </button>
          {hasOwn && (
            <button className={chip(group === 'Eigene')} onClick={() => setGroup(group === 'Eigene' ? null : 'Eigene')}>
              Eigene
            </button>
          )}
          {LIB_GROUPS.map((g) => (
            <button key={g} className={chip(group === g)} onClick={() => setGroup(group === g ? null : g)}>
              {g}
            </button>
          ))}
        </div>
        <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5" role="group" aria-label="Gerät">
          {LIB_EQUIP.map((e) => (
            <button key={e} className={chip(equip === e)} onClick={() => setEquip(equip === e ? null : e)}>
              {e}
            </button>
          ))}
        </div>
      </div>

      <p className="mb-1.5 mt-1 text-xs text-faint">{filtered.length} Treffer</p>
      <ul className="space-y-1.5">
        {filtered.map(({ ex, equip: eq, group: g, own }) => {
          const inTpl = exclude.includes(ex.id);
          const on = sel.includes(ex.id);
          return (
            <li key={ex.id}>
              <button
                disabled={inTpl}
                onClick={() => toggle(ex.id)}
                aria-pressed={on}
                className={cx('flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition', on ? 'border-accent bg-accent/10' : 'border-transparent bg-card2', inTpl && 'opacity-45')}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-snug">{ex.name}</span>
                  <span className="block truncate text-[11px] text-mute">
                    {[own ? 'Eigene Übung' : g, eq, exerciseSummary(ex)].filter(Boolean).join(' · ')}
                    {inTpl && ' · schon im Workout'}
                  </span>
                </span>
                <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-full border', on ? 'border-accent bg-accent text-black' : 'border-line text-transparent')}>
                  <Check size={16} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!filtered.length && <p className="py-8 text-center text-sm text-mute">Nichts gefunden. Probier einen anderen Begriff oder lege unten im Workout eine eigene Übung an.</p>}
    </Sheet>
  );
}
