import { useState } from 'react';
import { BookmarkPlus, BookmarkCheck, ChefHat, Clock, Loader2, Plus, Sparkles, Trash2, WifiOff } from 'lucide-react';
import type { DateKey, Recipe } from '../../types';
import { useStore } from '../../lib/store';
import { useToast } from '../Toast';
import { Button, Card, Chip, Field, Segmented, TextInput } from '../ui';
import { generateRecipes, hasKey } from '../../lib/ai';
import { pickOfflineRecipes } from '../../data/offlineRecipes';
import { dayTotals, shiftFor, SHIFT_LABEL, workoutsOn } from '../../lib/metrics';
import { templateForDate } from '../../lib/training';
import { cx, fmt } from '../../lib/util';
import type { MealDraft } from './MealForm';

type Appliance = 'egal' | 'Airfryer' | 'Mikrowelle';
type MealType = 'Mahlzeit' | 'Frühstück' | 'Post-Workout' | 'Snack';

export function RecipeCard({ r, onLog, onToggleSave, onDelete }: { r: Recipe; onLog: () => void; onToggleSave: () => void; onDelete?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-line bg-card2 p-3.5">
      <button className="w-full text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="flex items-start justify-between gap-2">
          <p className="font-semibold leading-snug">{r.title}</p>
          <Chip color="var(--color-protein)">{fmt(r.protein)} g P</Chip>
        </div>
        <p className="tabular mt-1 flex flex-wrap items-center gap-x-2 text-xs text-mute">
          <span>{fmt(r.kcal)} kcal</span>·<span>{fmt(r.carbs)} g KH</span>·<span>{fmt(r.fat)} g F</span>·
          <span className="inline-flex items-center gap-1">
            <Clock size={12} /> {r.minutes} Min.
          </span>
          ·<span>{r.appliance}</span>
        </p>
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-mute">Zutaten</p>
            <ul className="list-disc space-y-0.5 pl-5 text-ink/90">
              {r.ingredients.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-mute">Zubereitung</p>
            <ol className="list-decimal space-y-1 pl-5 text-ink/90">
              {r.steps.map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ol>
          </div>
          {r.tip && <p className="rounded-xl bg-accent/10 px-3 py-2 text-xs text-accent">💡 {r.tip}</p>}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="primary" className="flex-1" onClick={onLog} icon={<Plus size={16} />}>
          Loggen
        </Button>
        <Button size="sm" onClick={onToggleSave} aria-label={r.saved ? 'Gespeichert' : 'Speichern'} icon={r.saved ? <BookmarkCheck size={16} className="text-accent" /> : <BookmarkPlus size={16} />}>
          {r.saved ? 'Gespeichert' : 'Merken'}
        </Button>
        {onDelete && (
          <Button size="sm" variant="danger" onClick={onDelete} aria-label="Löschen" icon={<Trash2 size={16} />}>
            {''}
          </Button>
        )}
      </div>
    </div>
  );
}

export function RecipeGenerator({ date, onLog }: { date: DateKey; onLog: (d: MealDraft) => void }) {
  const { state, update } = useStore();
  const toast = useToast();
  const [appliance, setAppliance] = useState<Appliance>('egal');
  const [maxMin, setMaxMin] = useState<'10' | '20' | '30'>('20');
  const [mealType, setMealType] = useState<MealType>('Mahlzeit');
  const [wish, setWish] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<Recipe[]>([]);

  const t = dayTotals(state, date);
  const remaining = {
    kcal: Math.max(0, state.goals.kcal - t.kcal),
    protein: Math.max(0, state.goals.protein - t.protein),
    carbs: Math.max(0, state.goals.carbs - t.carbs),
    fat: Math.max(0, state.goals.fat - t.fat),
  };
  const done = workoutsOn(state, date);
  const planned = templateForDate(state, date);
  const kind = done[0]?.kind ?? planned?.kind;
  const trainingLabel = done.length ? `${done.map((w) => w.name).join(' + ')} (erledigt)` : planned ? `${planned.name} (geplant)` : 'Ruhetag';
  const ctx: 'push' | 'pull' | 'cardio' | 'rest' = kind === 'push' || kind === 'pull' || kind === 'cardio' ? kind : kind === 'beine' || kind === 'ganzkoerper' ? 'push' : 'rest';
  const keyOk = hasKey(state.ai);

  const generate = async () => {
    setError('');
    if (!keyOk) {
      setResults(pickOfflineRecipes({ remainingKcal: remaining.kcal, remainingProtein: remaining.protein, context: ctx, diet: state.profile.diet, maxMinutes: Number(maxMin), appliance }));
      return;
    }
    setLoading(true);
    try {
      const recipes = await generateRecipes(state.ai, {
        remaining,
        training: trainingLabel,
        shift: SHIFT_LABEL[shiftFor(state, date)],
        diet: state.profile.diet,
        appliance,
        maxMinutes: Number(maxMin),
        mealType,
        wish,
        count: 3,
      });
      setResults(recipes);
    } catch (e) {
      setError((e as Error).message);
      setResults(pickOfflineRecipes({ remainingKcal: remaining.kcal, remainingProtein: remaining.protein, context: ctx, diet: state.profile.diet, maxMinutes: Number(maxMin), appliance }));
    } finally {
      setLoading(false);
    }
  };

  const toggleSave = (r: Recipe) => {
    const saved = state.recipes.some((x) => x.id === r.id);
    update((s) => {
      if (saved) s.recipes = s.recipes.filter((x) => x.id !== r.id);
      else s.recipes.unshift({ ...r, saved: true });
    });
    setResults((list) => list.map((x) => (x.id === r.id ? { ...x, saved: !saved } : x)));
    toast(saved ? 'Aus gespeicherten Rezepten entfernt' : 'Rezept gespeichert', 'info');
  };

  const logRecipe = (r: Recipe) => onLog({ name: r.title, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, source: 'rezept' });

  return (
    <>
      <Card title="Rezept-Generator" icon={<ChefHat size={18} />} action={!keyOk && <Chip><WifiOff size={11} /> Offline-Modus</Chip>}>
        <div className="mb-3 grid grid-cols-4 gap-2 rounded-2xl bg-card2 p-3 text-center">
          {[
            ['kcal', remaining.kcal, 'var(--color-kcal)'],
            ['Protein', remaining.protein, 'var(--color-protein)'],
            ['KH', remaining.carbs, 'var(--color-carbs)'],
            ['Fett', remaining.fat, 'var(--color-fat)'],
          ].map(([l, v, c]) => (
            <div key={l as string}>
              <p className="tabular text-base font-bold" style={{ color: c as string }}>
                {fmt(v as number)}
              </p>
              <p className="text-[10px] uppercase tracking-wide text-faint">{l} offen</p>
            </div>
          ))}
        </div>
        <p className="mb-3 text-xs text-mute">
          Training: <span className="text-ink">{trainingLabel}</span> · Schicht: <span className="text-ink">{SHIFT_LABEL[shiftFor(state, date)]}</span>
        </p>
        <div className="space-y-3">
          <Segmented<Appliance> size="sm" value={appliance} onChange={setAppliance} options={[{ value: 'egal', label: 'Egal' }, { value: 'Airfryer', label: 'Airfryer' }, { value: 'Mikrowelle', label: 'Mikrowelle' }]} />
          <div className="grid grid-cols-2 gap-2">
            <Segmented<'10' | '20' | '30'> size="sm" value={maxMin} onChange={setMaxMin} options={[{ value: '10', label: '≤10′' }, { value: '20', label: '≤20′' }, { value: '30', label: '≤30′' }]} />
            <select value={mealType} onChange={(e) => setMealType(e.target.value as MealType)} className="min-h-11 rounded-2xl border border-line bg-card2 px-3 text-sm text-ink" aria-label="Mahlzeit-Typ">
              {(['Mahlzeit', 'Frühstück', 'Post-Workout', 'Snack'] as MealType[]).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          {keyOk && (
            <Field label="Wunsch / Vorräte (optional)">
              <TextInput value={wish} onChange={(e) => setWish(e.target.value)} placeholder="z. B. habe Tofu, Brokkoli & Reis da" />
            </Field>
          )}
          <Button variant="primary" size="lg" className="w-full" onClick={generate} disabled={loading} icon={loading ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} />}>
            {loading ? 'KI kocht …' : keyOk ? '3 Rezepte vorschlagen' : 'Passende Rezepte finden'}
          </Button>
          {error && <p className="rounded-xl bg-bad/10 px-3 py-2 text-xs text-[#ff8b8b]">{error} – zeige Offline-Vorschläge.</p>}
        </div>
        {results.length > 0 && (
          <div className="mt-4 space-y-3">
            {results.map((r) => (
              <RecipeCard key={r.id} r={{ ...r, saved: state.recipes.some((x) => x.id === r.id) }} onLog={() => logRecipe(r)} onToggleSave={() => toggleSave(r)} />
            ))}
          </div>
        )}
      </Card>

      {state.recipes.length > 0 && (
        <Card title="Gespeicherte Rezepte" icon={<BookmarkCheck size={18} />} action={<span className="text-xs text-mute">{state.recipes.length}</span>}>
          <div className={cx('space-y-3')}>
            {state.recipes.map((r) => (
              <RecipeCard
                key={r.id}
                r={r}
                onLog={() => logRecipe(r)}
                onToggleSave={() => toggleSave(r)}
                onDelete={() =>
                  update((s) => {
                    s.recipes = s.recipes.filter((x) => x.id !== r.id);
                  })
                }
              />
            ))}
          </div>
        </Card>
      )}
    </>
  );
}
