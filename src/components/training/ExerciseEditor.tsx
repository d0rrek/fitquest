import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Exercise, WorkoutKind } from '../../types';
import { useStore } from '../../lib/store';
import { useToast } from '../Toast';
import { Button, Field, NumberInput, Segmented, Sheet, TextInput, Toggle, inputClass } from '../ui';
import { uid } from '../../lib/util';

const KIND_LABEL: Record<WorkoutKind, string> = { push: 'Push', pull: 'Pull', beine: 'Beine', cardio: 'Cardio', ganzkoerper: 'Ganzkörper' };

export function blankExercise(category: WorkoutKind = 'push'): Exercise {
  return { id: '', name: '', muscle: '', type: category === 'cardio' ? 'cardio' : 'kraft', category, sets: 3, repMin: 8, repMax: 12, targetRpe: 8, increment: 2.5, startWeight: 20, restSec: 90, cardioMinutes: 30 };
}

/** Übung anlegen/bearbeiten. Neue Übungen werden optional direkt einer Vorlage hinzugefügt. */
export function ExerciseEditor({ open, onClose, exercise, addToTemplateId, onCreated }: { open: boolean; onClose: () => void; exercise: Exercise | null; addToTemplateId?: string; onCreated?: (id: string) => void }) {
  const { update } = useStore();
  const toast = useToast();
  const [e, setE] = useState<Exercise>(blankExercise());
  useEffect(() => {
    if (open && exercise) setE(exercise);
  }, [open, exercise]);

  const isNew = !e.id;
  const set = (patch: Partial<Exercise>) => setE((x) => ({ ...x, ...patch }));

  const save = () => {
    if (!e.name.trim()) return toast('Bitte einen Namen eingeben', 'error');
    if (e.type === 'kraft' && e.repMin > e.repMax) return toast('Wdh.-Minimum darf nicht über dem Maximum liegen', 'error');
    const newId = `ex-${uid()}`;
    update((d) => {
      if (isNew) {
        const id = newId;
        d.exercises.push({ ...e, id, name: e.name.trim() });
        if (addToTemplateId) d.templates.find((t) => t.id === addToTemplateId)?.exerciseIds.push(id);
      } else {
        const idx = d.exercises.findIndex((x) => x.id === e.id);
        if (idx >= 0) d.exercises[idx] = { ...e, name: e.name.trim() };
      }
    });
    if (isNew) onCreated?.(newId);
    toast(isNew ? 'Übung angelegt' : 'Übung gespeichert');
    onClose();
  };

  const remove = () => {
    update((d) => {
      d.exercises = d.exercises.filter((x) => x.id !== e.id);
      for (const t of d.templates) t.exerciseIds = t.exerciseIds.filter((id) => id !== e.id);
    });
    toast('Übung gelöscht', 'info', 'Vergangene Workouts bleiben erhalten.');
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isNew ? 'Neue Übung' : 'Übung bearbeiten'}
      footer={
        <div className="flex gap-2">
          {!isNew && <Button variant="danger" onClick={remove} icon={<Trash2 size={18} />} aria-label="Übung löschen">{''}</Button>}
          <Button variant="primary" size="lg" className="flex-1" onClick={save}>
            Speichern
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <TextInput value={e.name} onChange={(ev) => set({ name: ev.target.value })} placeholder="z. B. Arnold Press" />
        </Field>
        <Field label="Muskelgruppe">
          <TextInput value={e.muscle} onChange={(ev) => set({ muscle: ev.target.value })} placeholder="z. B. Schultern" />
        </Field>
        <Field label="Kategorie" hint="Wichtig für Challenges (z. B. Pull-Übungen)">
          <select className={inputClass} value={e.category} onChange={(ev) => set({ category: ev.target.value as WorkoutKind, type: ev.target.value === 'cardio' ? 'cardio' : 'kraft' })}>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        {e.type === 'kraft' ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Sätze">
                <NumberInput value={e.sets} onChange={(v) => set({ sets: Math.max(1, Math.round(v ?? 1)) })} decimal={false} center />
              </Field>
              <Field label="Wdh. min">
                <NumberInput value={e.repMin} onChange={(v) => set({ repMin: Math.max(1, Math.round(v ?? 1)) })} decimal={false} center />
              </Field>
              <Field label="Wdh. max">
                <NumberInput value={e.repMax} onChange={(v) => set({ repMax: Math.max(1, Math.round(v ?? 1)) })} decimal={false} center />
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Ziel-RPE">
                <NumberInput value={e.targetRpe} onChange={(v) => set({ targetRpe: Math.min(10, Math.max(5, v ?? 8)) })} center />
              </Field>
              <Field label="Steigerung">
                <NumberInput value={e.increment} onChange={(v) => set({ increment: v ?? 2.5 })} unit="kg" />
              </Field>
              <Field label="Pause">
                <NumberInput value={e.restSec} onChange={(v) => set({ restSec: Math.round(v ?? 90) })} unit="s" decimal={false} />
              </Field>
            </div>
            <Field label={e.bodyweight ? 'Start-Zusatzgewicht' : 'Startgewicht'} hint="Wird nur genutzt, solange es noch keine Historie gibt.">
              <NumberInput value={e.startWeight} onChange={(v) => set({ startWeight: v ?? 0 })} unit="kg" />
            </Field>
            <div className="flex items-center justify-between rounded-2xl bg-card2 px-4 py-3">
              <span className="text-sm">
                Körpergewichtsübung
                <span className="block text-xs text-mute">Last = Körpergewicht + Zusatz (z. B. Klimmzüge, Dips)</span>
              </span>
              <Toggle checked={!!e.bodyweight} onChange={(v) => set({ bodyweight: v })} label="Körpergewichtsübung" />
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ziel-Minuten">
              <NumberInput value={e.cardioMinutes} onChange={(v) => set({ cardioMinutes: Math.round(v ?? 30) })} unit="min" decimal={false} />
            </Field>
            <Field label="Ziel-RPE">
              <NumberInput value={e.targetRpe} onChange={(v) => set({ targetRpe: v ?? 6 })} center />
            </Field>
          </div>
        )}
        <Field label="Technik-Notiz">
          <textarea className={`${inputClass} py-3`} rows={2} value={e.notes ?? ''} onChange={(ev) => set({ notes: ev.target.value })} />
        </Field>
        {isNew && (
          <Segmented<'kraft' | 'cardio'>
            size="sm"
            value={e.type}
            onChange={(v) => set({ type: v, category: v === 'cardio' ? 'cardio' : e.category === 'cardio' ? 'push' : e.category })}
            options={[
              { value: 'kraft', label: 'Kraft' },
              { value: 'cardio', label: 'Cardio' },
            ]}
          />
        )}
      </div>
    </Sheet>
  );
}

export { KIND_LABEL };
