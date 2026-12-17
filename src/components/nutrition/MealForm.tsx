import { useEffect, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import type { DateKey, Meal, MealSource } from '../../types';
import { useStore } from '../../lib/store';
import { useToast } from '../Toast';
import { Button, Field, NumberInput, Segmented, Sheet, TextInput, Toggle } from '../ui';
import { uid, round } from '../../lib/util';
import { logicalToday, fromKey } from '../../lib/date';

export interface MealDraft {
  id?: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  source: MealSource;
  note?: string;
}

const PORTIONS = ['0.5', '0.75', '1', '1.25', '1.5', '2'] as const;

export function MealForm({ open, onClose, initial, date }: { open: boolean; onClose: () => void; initial: MealDraft | null; date: DateKey }) {
  const { state, update } = useStore();
  const toast = useToast();
  const [d, setD] = useState<MealDraft>({ name: '', kcal: 0, protein: 0, carbs: 0, fat: 0, source: 'manuell' });
  const [portion, setPortion] = useState<(typeof PORTIONS)[number]>('1');
  const [fav, setFav] = useState(false);

  useEffect(() => {
    if (open && initial) {
      setD(initial);
      setPortion('1');
      setFav(false);
    }
  }, [open, initial]);

  const f = Number(portion);
  const scaled = { kcal: Math.round(d.kcal * f), protein: round(d.protein * f, 0.5), carbs: round(d.carbs * f, 0.5), fat: round(d.fat * f, 0.5) };
  const kcalFromMacros = Math.round(scaled.protein * 4 + scaled.carbs * 4 + scaled.fat * 9);
  const mismatch = scaled.kcal > 0 && Math.abs(kcalFromMacros - scaled.kcal) / scaled.kcal > 0.2;

  const save = () => {
    if (!d.name.trim()) {
      toast('Bitte einen Namen eingeben', 'error');
      return;
    }
    update((s) => {
      if (d.id) {
        const m = s.meals.find((x) => x.id === d.id);
        if (m) Object.assign(m, { name: d.name.trim(), note: d.note, ...scaled });
      } else {
        const isToday = date === logicalToday(s.settings.dayStartHour);
        const time = isToday ? new Date().toISOString() : new Date(fromKey(date).setHours(12, 0, 0, 0)).toISOString();
        const meal: Meal = { id: uid(), date, time, name: d.name.trim(), source: d.source, note: d.note, ...scaled };
        s.meals.push(meal);
      }
      if (fav && !s.favorites.some((x) => x.name === d.name.trim())) {
        s.favorites.unshift({ name: d.name.trim(), source: 'favorit', ...scaled });
      }
    });
    toast(d.id ? 'Mahlzeit aktualisiert' : 'Mahlzeit gespeichert');
    onClose();
  };

  const remove = () => {
    if (!d.id) return;
    update((s) => {
      s.meals = s.meals.filter((m) => m.id !== d.id);
    });
    toast('Mahlzeit gelöscht', 'info');
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={d.id ? 'Mahlzeit bearbeiten' : 'Mahlzeit speichern'}
      footer={
        <div className="flex gap-2">
          {d.id && (
            <Button variant="danger" onClick={remove} aria-label="Löschen" icon={<Trash2 size={18} />}>
              {''}
            </Button>
          )}
          <Button variant="primary" size="lg" className="flex-1" onClick={save}>
            Speichern · {scaled.kcal} kcal
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <TextInput value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="z. B. Tofu-Bowl" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kalorien">
            <NumberInput value={d.kcal} onChange={(v) => setD({ ...d, kcal: v ?? 0 })} unit="kcal" decimal={false} />
          </Field>
          <Field label="Protein">
            <NumberInput value={d.protein} onChange={(v) => setD({ ...d, protein: v ?? 0 })} unit="g" />
          </Field>
          <Field label="Kohlenhydrate">
            <NumberInput value={d.carbs} onChange={(v) => setD({ ...d, carbs: v ?? 0 })} unit="g" />
          </Field>
          <Field label="Fett">
            <NumberInput value={d.fat} onChange={(v) => setD({ ...d, fat: v ?? 0 })} unit="g" />
          </Field>
        </div>
        {!d.id && (
          <Field label="Portion" hint={f !== 1 ? `Gespeichert wird: ${scaled.kcal} kcal · ${scaled.protein} g P · ${scaled.carbs} g KH · ${scaled.fat} g F` : undefined}>
            <Segmented size="sm" value={portion} onChange={setPortion} options={PORTIONS.map((p) => ({ value: p, label: `${p.replace('.', ',')}×` }))} />
          </Field>
        )}
        {mismatch && <p className="rounded-xl bg-warn/10 px-3 py-2 text-xs text-warn">Hinweis: Aus den Makros ergeben sich ca. {kcalFromMacros} kcal – bitte Werte prüfen.</p>}
        <Field label="Notiz (optional)">
          <TextInput value={d.note ?? ''} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder="z. B. Restaurant, Kantine …" />
        </Field>
        {!d.id && (
          <div className="flex items-center justify-between rounded-2xl bg-card2 px-4 py-3">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Star size={18} className="text-carbs" /> Als Favorit speichern
            </span>
            <Toggle checked={fav} onChange={setFav} label="Als Favorit speichern" />
          </div>
        )}
        {state.meals.length === 0 && <p className="text-xs text-faint">Tipp: Jede geloggte Mahlzeit bringt +10 XP (max. 5 pro Tag).</p>}
      </div>
    </Sheet>
  );
}
