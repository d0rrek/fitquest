import type { AppState, DateKey, Exercise, ExerciseLog, PRRecord, SetLog, WorkoutSession, WorkoutTemplate } from '../types';
import { round, uid } from './util';
import { weekday } from './date';

/** Epley-Formel für das geschätzte 1RM. */
export function e1rm(load: number, reps: number): number {
  if (reps <= 0 || load <= 0) return 0;
  if (reps === 1) return load;
  return load * (1 + Math.min(reps, 15) / 30);
}

/** Tatsächlich bewegte Last: bei Körpergewichtsübungen = Körpergewicht + Zusatz. */
export function effectiveLoad(ex: Exercise | undefined, set: SetLog, bodyweight: number): number {
  return ex?.bodyweight ? bodyweight + (set.weight || 0) : set.weight || 0;
}

export function doneSets(log: ExerciseLog): SetLog[] {
  return log.sets.filter((s) => s.done && s.reps > 0);
}

export function sessionVolume(session: WorkoutSession, exercises: Exercise[]): number {
  let v = 0;
  for (const log of session.exercises) {
    const ex = exercises.find((e) => e.id === log.exerciseId);
    if (!ex || ex.type !== 'kraft') continue;
    for (const s of doneSets(log)) v += effectiveLoad(ex, s, session.bodyweight) * s.reps;
  }
  return v;
}

export function bestE1rmInLog(log: ExerciseLog, ex: Exercise | undefined, bodyweight: number) {
  let best = { e1rm: 0, weight: 0, reps: 0 };
  for (const s of doneSets(log)) {
    const load = effectiveLoad(ex, s, bodyweight);
    const val = e1rm(load, s.reps);
    if (val > best.e1rm) best = { e1rm: val, weight: s.weight, reps: s.reps };
  }
  return best;
}

export function finishedSessions(state: AppState): WorkoutSession[] {
  return state.workouts
    .filter((w) => w.finishedAt)
    .slice()
    .sort((a, b) => (a.date === b.date ? a.startedAt.localeCompare(b.startedAt) : a.date.localeCompare(b.date)));
}

const prCache = new WeakMap<WorkoutSession[], { exercises: Exercise[]; prs: PRRecord[] }>();

/** Alle Personal Bests (geschätztes 1RM), chronologisch abgeleitet. Erste Einheit = Basiswert, kein PB. */
export function computePRs(state: AppState): PRRecord[] {
  const cached = prCache.get(state.workouts);
  if (cached && cached.exercises === state.exercises) return cached.prs;
  const prs = computePRsUncached(state);
  prCache.set(state.workouts, { exercises: state.exercises, prs });
  return prs;
}

function computePRsUncached(state: AppState): PRRecord[] {
  const best = new Map<string, number>();
  const prs: PRRecord[] = [];
  for (const session of finishedSessions(state)) {
    for (const log of session.exercises) {
      const ex = state.exercises.find((e) => e.id === log.exerciseId);
      if (!ex || ex.type !== 'kraft') continue;
      const b = bestE1rmInLog(log, ex, session.bodyweight);
      if (b.e1rm <= 0) continue;
      const prev = best.get(ex.id);
      if (prev !== undefined && b.e1rm > prev + 0.05) {
        prs.push({ exerciseId: ex.id, date: session.date, sessionId: session.id, e1rm: b.e1rm, weight: b.weight, reps: b.reps, previousBest: prev });
      }
      if (prev === undefined || b.e1rm > prev) best.set(ex.id, b.e1rm);
    }
  }
  return prs;
}

/** Bisherige Bestleistung vor einer bestimmten Einheit (für Live-PB-Erkennung). */
export function bestBefore(state: AppState, exerciseId: string, excludeSessionId?: string): number {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  let best = 0;
  for (const s of state.workouts) {
    if (!s.finishedAt || s.id === excludeSessionId) continue;
    for (const log of s.exercises) {
      if (log.exerciseId !== exerciseId) continue;
      best = Math.max(best, bestE1rmInLog(log, ex, s.bodyweight).e1rm);
    }
  }
  return best;
}

export function exerciseHistory(state: AppState, exerciseId: string) {
  const ex = state.exercises.find((e) => e.id === exerciseId);
  return finishedSessions(state)
    .map((s) => {
      const log = s.exercises.find((l) => l.exerciseId === exerciseId);
      if (!log) return null;
      const sets = doneSets(log);
      if (!sets.length && !log.cardio) return null;
      const best = bestE1rmInLog(log, ex, s.bodyweight);
      const volume = sets.reduce((v, st) => v + effectiveLoad(ex, st, s.bodyweight) * st.reps, 0);
      return { date: s.date, sessionId: s.id, sets, e1rm: best.e1rm, volume, topWeight: Math.max(0, ...sets.map((x) => x.weight)), cardio: log.cardio };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

export interface Suggestion {
  weight: number;
  reps: number; // Ziel-Wdh. pro Satz
  sets: number;
  kind: 'start' | 'increase' | 'reps' | 'hold' | 'deload';
  message: string;
  lastSummary?: string;
}

/**
 * Progressive Overload – doppelte Progression:
 *  • alle Sätze am oberen Wdh.-Ende (und RPE nicht über Ziel) → Gewicht + Inkrement, zurück auf untere Wdh.
 *  • alle Sätze im Zielbereich → gleiches Gewicht, +1 Wdh.
 *  • Wdh.-Minimum verfehlt → Gewicht halten; zweimal in Folge verfehlt → Deload −10 %.
 */
export function suggestNext(state: AppState, ex: Exercise): Suggestion {
  const hist = exerciseHistory(state, ex.id).filter((h) => h.sets.length > 0);
  const unit = ex.bodyweight ? 'kg Zusatz' : 'kg';
  if (ex.type === 'cardio') {
    return { weight: 0, reps: 0, sets: 1, kind: 'start', message: `Ziel: ${ex.cardioMinutes ?? 45} Min. im Zielpuls (RPE ${ex.targetRpe}).` };
  }
  if (!hist.length) {
    return {
      weight: ex.startWeight,
      reps: ex.repMin,
      sets: ex.sets,
      kind: 'start',
      message: `Startwert: ${ex.sets}×${ex.repMin}–${ex.repMax} @ ${fmtKg(ex.startWeight)} ${unit}. Passe das Gewicht an, sodass RPE ~${ex.targetRpe} erreicht wird.`,
    };
  }
  const last = hist[hist.length - 1];
  const working = last.sets;
  const lastWeight = Math.max(...working.map((s) => s.weight));
  const topSets = working.filter((s) => s.weight === lastWeight);
  const lastSummary = `${fmtKg(lastWeight)} ${unit} × ${topSets.map((s) => s.reps).join(', ')}`;
  const allAtTop = topSets.length >= ex.sets && topSets.every((s) => s.reps >= ex.repMax);
  const allInRange = topSets.length >= ex.sets && topSets.every((s) => s.reps >= ex.repMin);
  const rpeTooHigh = topSets.some((s) => (s.rpe ?? 0) > ex.targetRpe + 1);
  const minReps = Math.min(...topSets.map((s) => s.reps));

  if (allAtTop && !rpeTooHigh) {
    const w = round(lastWeight + ex.increment, 0.25);
    return { weight: w, reps: ex.repMin, sets: ex.sets, kind: 'increase', lastSummary, message: `Stark! Alle Sätze bei ${ex.repMax} Wdh. → steigere auf ${fmtKg(w)} ${unit} × ${ex.repMin}.` };
  }
  if (allInRange) {
    const target = Math.min(ex.repMax, minReps + 1);
    return { weight: lastWeight, reps: target, sets: ex.sets, kind: 'reps', lastSummary, message: `Gewicht halten (${fmtKg(lastWeight)} ${unit}) und ${target} Wdh. pro Satz anpeilen.` };
  }
  const prev = hist.length > 1 ? hist[hist.length - 2] : null;
  const prevMissed = prev ? prev.sets.filter((s) => s.weight === lastWeight).some((s) => s.reps < ex.repMin) : false;
  if (prevMissed && lastWeight > 0) {
    const w = round(lastWeight * 0.9, ex.increment >= 2.5 ? 2.5 : 1);
    return { weight: w, reps: ex.repMin + 1, sets: ex.sets, kind: 'deload', lastSummary, message: `Zweimal unter ${ex.repMin} Wdh. → kurzer Deload auf ${fmtKg(w)} ${unit}, dann wieder aufbauen.` };
  }
  return { weight: lastWeight, reps: ex.repMin, sets: ex.sets, kind: 'hold', lastSummary, message: `Gewicht halten und alle Sätze auf mindestens ${ex.repMin} Wdh. bringen.` };
}

export function fmtKg(v: number) {
  return v.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

export function templateForDate(state: AppState, date: DateKey): WorkoutTemplate | null {
  const override = state.planOverrides[date];
  const id = override !== undefined ? override : state.weekPlan[weekday(date)] ?? null;
  return id ? state.templates.find((t) => t.id === id) ?? null : null;
}

export function latestBodyweight(state: AppState, upTo?: DateKey): number {
  const keys = Object.keys(state.days)
    .filter((k) => state.days[k].weight && (!upTo || k <= upTo))
    .sort();
  const k = keys[keys.length - 1];
  return k ? state.days[k].weight! : state.profile.startWeight;
}

export function createSession(state: AppState, template: WorkoutTemplate, date: DateKey): WorkoutSession {
  const bw = latestBodyweight(state, date);
  return {
    id: uid(),
    date,
    templateId: template.id,
    name: template.name,
    kind: template.kind,
    startedAt: new Date().toISOString(),
    bodyweight: bw,
    exercises: template.exerciseIds
      .map((id) => state.exercises.find((e) => e.id === id))
      .filter((e): e is Exercise => !!e)
      .map((ex) => {
        if (ex.type === 'cardio') return { exerciseId: ex.id, sets: [], cardio: { minutes: ex.cardioMinutes ?? 45 } };
        const s = suggestNext(state, ex);
        return { exerciseId: ex.id, sets: Array.from({ length: s.sets }, () => ({ weight: s.weight, reps: s.reps, done: false })) };
      }),
  };
}

export function isSessionComplete(session: WorkoutSession): boolean {
  return session.exercises.some((l) => doneSets(l).length > 0 || (l.cardio && l.cardio.minutes > 0));
}

export function cardioMinutes(session: WorkoutSession): number {
  return session.exercises.reduce((m, l) => m + (l.cardio?.minutes ?? 0), 0);
}
