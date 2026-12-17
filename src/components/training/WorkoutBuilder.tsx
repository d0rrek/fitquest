import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Library, Plus, Trash2, X } from 'lucide-react';
import type { AppState, Exercise, WorkoutKind, WorkoutTemplate } from '../../types';
import { useStore } from '../../lib/store';
import { useToast } from '../Toast';
import { Button, Field, IconButton, Sheet, TextInput } from '../ui';
import { ExerciseEditor, KIND_LABEL, blankExercise } from './ExerciseEditor';
import { ExerciseLibrary, exerciseSummary } from './ExerciseLibrary';
import { libraryExercise, toStoredExercise } from '../../data/exerciseLibrary';
import { cx, uid } from '../../lib/util';

/** Grobe Dauer: Arbeitszeit pro Satz + Pause, Cardio in Minuten, plus Aufwärmen */
export function estimateMinutes(exercises: Exercise[]) {
  let sec = 0;
  for (const ex of exercises) {
    if (ex.type === 'cardio') sec += (ex.cardioMinutes ?? 30) * 60;
    else sec += ex.sets * (45 + ex.restSec);
  }
  if (exercises.some((e) => e.type === 'kraft')) sec += 8 * 60;
  return Math.max(10, Math.round(sec / 60 / 5) * 5);
}

/** Häufigste Kategorie der Übungen als Workout-Typ vorschlagen */
function guessKind(exercises: Exercise[]): WorkoutKind {
  if (!exercises.length) return 'ganzkoerper';
  const count: Partial<Record<WorkoutKind, number>> = {};
  for (const e of exercises) count[e.category] = (count[e.category] ?? 0) + 1;
  const sorted = (Object.entries(count) as [WorkoutKind, number][]).sort((a, b) => b[1] - a[1]);
  if (sorted.length > 1 && sorted[0][1] === sorted[1][1]) return 'ganzkoerper';
  if (sorted.length > 2) return 'ganzkoerper';
  return sorted[0][0];
}

function findEx(state: AppState, id: string): Exercise | undefined {
  return state.exercises.find((e) => e.id === id) ?? libraryExercise(id);
}

/** Eigenes Workout anlegen oder bestehendes bearbeiten (Name, Typ, Übungen, Reihenfolge). */
export function WorkoutBuilder({ open, onClose, templateId, onSaved }: { open: boolean; onClose: () => void; templateId: string | null; onSaved?: (id: string) => void }) {
  const { state, update } = useStore();
  const toast = useToast();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WorkoutKind>('ganzkoerper');
  const [kindTouched, setKindTouched] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [libOpen, setLibOpen] = useState(false);
  const [editEx, setEditEx] = useState<Exercise | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);

  const existing = templateId ? state.templates.find((t) => t.id === templateId) : undefined;

  useEffect(() => {
    if (!open) return;
    setName(existing?.name ?? '');
    setKind(existing?.kind ?? 'ganzkoerper');
    setKindTouched(!!existing);
    setIds(existing?.exerciseIds ?? []);
    setConfirmDel(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, templateId]);

  const exercises = ids.map((id) => findEx(state, id)).filter((e): e is Exercise => !!e);
  const minutes = estimateMinutes(exercises);

  const addIds = (newIds: string[]) => {
    setIds((cur) => {
      const next = [...cur, ...newIds.filter((i) => !cur.includes(i))];
      if (!kindTouched) setKind(guessKind(next.map((i) => findEx(state, i)).filter((e): e is Exercise => !!e)));
      return next;
    });
  };

  const move = (idx: number, dir: -1 | 1) =>
    setIds((cur) => {
      const next = [...cur];
      [next[idx], next[idx + dir]] = [next[idx + dir], next[idx]];
      return next;
    });

  const save = () => {
    const n = name.trim();
    if (!n) return toast('Gib deinem Workout einen Namen', 'error');
    if (!ids.length) return toast('Füge mindestens eine Übung hinzu', 'error');
    const id = existing?.id ?? `t-${uid()}`;
    update((d) => {
      // Bibliotheksübungen sicher in den Speicher übernehmen
      for (const exId of ids) {
        if (!d.exercises.some((e) => e.id === exId)) {
          const lib = libraryExercise(exId);
          if (lib) d.exercises.push(toStoredExercise(lib));
        }
      }
      const tpl: WorkoutTemplate = { id, name: n, kind, exerciseIds: ids.filter((i) => d.exercises.some((e) => e.id === i)), durationMin: minutes, custom: existing ? existing.custom : true };
      const idx = d.templates.findIndex((t) => t.id === id);
      if (idx >= 0) d.templates[idx] = tpl;
      else d.templates.push(tpl);
    });
    toast(existing ? 'Workout gespeichert' : 'Workout erstellt', 'success', existing ? undefined : 'Du kannst es jetzt starten oder in den Wochenplan legen.');
    onSaved?.(id);
    onClose();
  };

  const remove = () => {
    if (!existing) return;
    if (!confirmDel) return setConfirmDel(true);
    update((d) => {
      d.templates = d.templates.filter((t) => t.id !== existing.id);
      for (const k of Object.keys(d.weekPlan)) if (d.weekPlan[Number(k)] === existing.id) d.weekPlan[Number(k)] = null;
      for (const k of Object.keys(d.planOverrides)) if (d.planOverrides[k] === existing.id) delete d.planOverrides[k];
    });
    toast('Workout gelöscht', 'info', 'Erledigte Trainings bleiben im Verlauf.');
    onClose();
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={existing ? 'Workout bearbeiten' : 'Eigenes Workout'}
        footer={
          <div className="flex gap-2">
            {existing && (
              <Button variant="danger" onClick={remove} icon={<Trash2 size={18} />} aria-label="Workout löschen">
                {confirmDel ? 'Wirklich?' : ''}
              </Button>
            )}
            <Button variant="primary" size="lg" className="flex-1" onClick={save}>
              {existing ? 'Speichern' : 'Workout erstellen'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Name">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Oberkörper Spätschicht" />
          </Field>
          <Field label="Typ" hint="Zählt für Challenges und Quests (z. B. Pull-Trainings).">
            <div className="grid grid-cols-5 gap-1 rounded-2xl bg-card2 p-1">
              {(Object.keys(KIND_LABEL) as WorkoutKind[]).map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    setKind(k);
                    setKindTouched(true);
                  }}
                  className={cx('min-h-10 rounded-xl px-0.5 text-[11.5px] font-semibold transition', kind === k ? 'bg-accent text-black' : 'text-mute')}
                >
                  {k === 'ganzkoerper' ? 'Ganzk.' : KIND_LABEL[k]}
                </button>
              ))}
            </div>
          </Field>

          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <span className="text-sm font-semibold text-mute">Übungen ({exercises.length})</span>
              {exercises.length > 0 && <span className="text-xs text-faint">ca. {minutes} Min.</span>}
            </div>
            {exercises.length > 0 && <p className="mb-1.5 text-xs text-faint">Übung antippen, um Sätze, Wdh. oder Gewicht anzupassen.</p>}
            {exercises.length === 0 && <p className="mb-2 rounded-2xl border border-dashed border-line p-4 text-center text-sm text-mute">Noch leer. Hol dir Übungen aus der Bibliothek.</p>}
            <ul className="space-y-1.5">
              {exercises.map((ex, idx) => (
                <li key={ex.id} className="flex items-center gap-1 rounded-xl bg-card2 p-2 pl-3">
                  <button
                    className="min-w-0 flex-1 text-left"
                    onClick={() => {
                      // Ziele anpassen: Übung muss dafür im Speicher liegen
                      const stored = state.exercises.find((e) => e.id === ex.id);
                      if (!stored) {
                        update((d) => {
                          d.exercises.push(toStoredExercise(libraryExercise(ex.id)!));
                        });
                      }
                      setEditEx(stored ?? toStoredExercise(libraryExercise(ex.id)!));
                    }}
                  >
                    <span className="block truncate text-sm font-semibold">
                      <span className="tabular mr-1.5 text-faint">{idx + 1}.</span>
                      {ex.name}
                    </span>
                    <span className="block text-[11px] text-mute">{exerciseSummary(ex)}</span>
                  </button>
                  <IconButton label="Nach oben" className="h-8 w-8" disabled={idx === 0} onClick={() => move(idx, -1)}>
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton label="Nach unten" className="h-8 w-8" disabled={idx === exercises.length - 1} onClick={() => move(idx, 1)}>
                    <ArrowDown size={16} />
                  </IconButton>
                  <IconButton label="Entfernen" className="h-8 w-8" onClick={() => setIds((cur) => cur.filter((i) => i !== ex.id))}>
                    <X size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setLibOpen(true)} icon={<Library size={18} />}>
                Aus Bibliothek
              </Button>
              <Button variant="outline" onClick={() => setEditEx(blankExercise(kind === 'ganzkoerper' ? 'push' : kind))} icon={<Plus size={18} />}>
                Eigene
              </Button>
            </div>
          </div>
        </div>
      </Sheet>

      <ExerciseLibrary open={libOpen} onClose={() => setLibOpen(false)} exclude={ids} onPick={addIds} />
      <ExerciseEditor
        open={editEx !== null}
        exercise={editEx}
        onClose={() => setEditEx(null)}
        onCreated={(id) => addIds([id])}
      />
    </>
  );
}
