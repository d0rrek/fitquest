import type { AppState, DateKey, DayLog, Meal, Shift } from '../types';
import { sum } from './util';
import { templateForDate } from './training';

export const SHIFT_LABEL: Record<Shift, string> = { frueh: 'Früh', spaet: 'Spät', nacht: 'Nacht', frei: 'Frei' };

export function emptyDay(date: DateKey): DayLog {
  return { date, supplements: {} };
}

export function getDay(state: AppState, date: DateKey): DayLog {
  return state.days[date] ?? emptyDay(date);
}

export function shiftFor(state: AppState, date: DateKey): Shift {
  return state.shifts[date] ?? state.defaultShift;
}

export function stepGoalFor(state: AppState, date: DateKey): number {
  return shiftFor(state, date) === 'frei' ? state.goals.stepsOff : state.goals.stepsWork;
}

// Index Mahlzeiten → Datum, gecacht pro Array-Instanz (immer erzeugt bei Änderungen ein neues Array)
const mealIndexCache = new WeakMap<Meal[], Map<DateKey, Meal[]>>();
function mealsByDate(meals: Meal[]): Map<DateKey, Meal[]> {
  let idx = mealIndexCache.get(meals);
  if (!idx) {
    idx = new Map();
    for (const m of meals) {
      const list = idx.get(m.date);
      if (list) list.push(m);
      else idx.set(m.date, [m]);
    }
    for (const list of idx.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    mealIndexCache.set(meals, idx);
  }
  return idx;
}

export function dayTotals(state: AppState, date: DateKey) {
  const meals = mealsByDate(state.meals).get(date) ?? [];
  return {
    meals,
    kcal: sum(meals, (m) => m.kcal),
    protein: sum(meals, (m) => m.protein),
    carbs: sum(meals, (m) => m.carbs),
    fat: sum(meals, (m) => m.fat),
  };
}

export const proteinReached = (state: AppState, protein: number) => protein >= state.goals.protein * 0.95;
export const kcalInRange = (state: AppState, kcal: number) => kcal >= state.goals.kcal * 0.9 && kcal <= state.goals.kcal * 1.1;
export const sleepReached = (state: AppState, h?: number) => (h ?? 0) >= state.goals.sleepHours - 0.25;

export function allSupplementsDone(state: AppState, day: DayLog): boolean {
  return state.supplements.length > 0 && state.supplements.every((s) => day.supplements[s.id]);
}

export function workoutsOn(state: AppState, date: DateKey) {
  return state.workouts.filter((w) => w.date === date && w.finishedAt);
}

export interface Quest {
  id: string;
  label: string;
  done: boolean;
  detail: string;
}

/** Tägliche Quests – mind. STREAK_THRESHOLD erfüllt = Streak-Tag. */
export const STREAK_THRESHOLD = 3;

export function dailyQuests(state: AppState, date: DateKey): Quest[] {
  const t = dayTotals(state, date);
  const day = getDay(state, date);
  const stepGoal = stepGoalFor(state, date);
  const quests: Quest[] = [
    { id: 'protein', label: 'Proteinziel', done: proteinReached(state, t.protein), detail: `${Math.round(t.protein)} / ${state.goals.protein} g` },
    { id: 'kcal', label: 'Kalorien im Ziel (±10 %)', done: kcalInRange(state, t.kcal), detail: `${Math.round(t.kcal)} / ${state.goals.kcal} kcal` },
    { id: 'supps', label: 'Supplements komplett', done: allSupplementsDone(state, day), detail: `${state.supplements.filter((s) => day.supplements[s.id]).length} / ${state.supplements.length}` },
    { id: 'steps', label: 'Schrittziel', done: (day.steps ?? 0) >= stepGoal, detail: `${(day.steps ?? 0).toLocaleString('de-DE')} / ${stepGoal.toLocaleString('de-DE')}` },
    { id: 'sleep', label: 'Schlafziel', done: sleepReached(state, day.sleepHours), detail: `${day.sleepHours != null ? day.sleepHours.toLocaleString('de-DE', { maximumFractionDigits: 1 }) : '–'} / ${state.goals.sleepHours.toLocaleString('de-DE')} h` },
  ];
  const planned = templateForDate(state, date);
  const done = workoutsOn(state, date);
  if (planned || done.length) {
    quests.push({ id: 'training', label: planned ? `Training: ${planned.name}` : 'Training', done: done.length > 0, detail: done.length ? 'erledigt' : 'offen' });
  }
  return quests;
}

export function isStreakDay(state: AppState, date: DateKey): boolean {
  return dailyQuests(state, date).filter((q) => q.done).length >= STREAK_THRESHOLD;
}

/** Ältestes Datum, für das es überhaupt Daten gibt. */
export function firstDataDate(state: AppState, fallback: DateKey): DateKey {
  let first = fallback;
  for (const k of Object.keys(state.days)) if (k < first) first = k;
  for (const m of state.meals) if (m.date < first) first = m.date;
  for (const w of state.workouts) if (w.date < first) first = w.date;
  return first;
}

export function movingAverage(values: (number | undefined)[], window = 7): (number | undefined)[] {
  return values.map((_, i) => {
    const slice = values.slice(Math.max(0, i - window + 1), i + 1).filter((v): v is number => v != null);
    if (!slice.length) return undefined;
    return Math.round((slice.reduce((a, b) => a + b, 0) / slice.length) * 10) / 10;
  });
}
