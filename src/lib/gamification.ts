import type { AppState, DateKey, XpEntry } from '../types';
import { addDays, daysBetween, isoWeekKey, weekDays } from './date';
import { clamp, hashString } from './util';
import { allSupplementsDone, dayTotals, firstDataDate, getDay, isStreakDay, kcalInRange, proteinReached, sleepReached, stepGoalFor } from './metrics';
import { cardioMinutes, computePRs, doneSets, effectiveLoad, finishedSessions, latestBodyweight } from './training';
import { questById } from './questbook';

// ---------------------------------------------------------------------------
// XP-Werte
// ---------------------------------------------------------------------------
export const XP = {
  meal: 10,
  mealsPerDayCap: 5,
  protein: 50,
  kcal: 25,
  workout: 100,
  pb: 75,
  supplement: 5,
  supplementsAll: 10,
  steps: 30,
  sleep: 30,
};

const STREAK_MILESTONES: Record<number, number> = { 7: 100, 14: 200, 30: 500, 60: 800, 100: 1500 };

// ---------------------------------------------------------------------------
// Level-Kurve: kumulierte XP für Level L = 250 · (L−1)^1,6
// ---------------------------------------------------------------------------
export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.round((250 * Math.pow(level - 1, 1.6)) / 10) * 10;
}

export function levelInfo(totalXp: number) {
  let level = 1;
  while (totalXp >= xpForLevel(level + 1) && level < 99) level++;
  const cur = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, current: totalXp - cur, needed: next - cur, progress: (totalXp - cur) / (next - cur), totalXp, nextAt: next };
}

const TITLES: [number, string][] = [
  [1, 'Rookie'],
  [3, 'Starter'],
  [5, 'Gym-Regular'],
  [8, 'Athlet'],
  [12, 'Schichtkrieger'],
  [16, 'Iron Mind'],
  [20, 'Titan'],
  [25, 'Legende'],
];
export function titleForLevel(level: number): string {
  let t = TITLES[0][1];
  for (const [l, name] of TITLES) if (level >= l) t = name;
  return t;
}

// ---------------------------------------------------------------------------
// Avatar-Unlocks
// ---------------------------------------------------------------------------
export interface Unlock {
  level: number;
  id: string;
  name: string;
  description: string;
}
export const UNLOCKS: Unlock[] = [
  { level: 2, id: 'shoes', name: 'Neon-Sneaker', description: 'Leuchtende Sohlen' },
  { level: 3, id: 'shirt', name: 'Performance-Shirt', description: 'Neon-Streifen am Shirt' },
  { level: 4, id: 'wristbands', name: 'Schweißbänder', description: 'Für harte Sätze' },
  { level: 6, id: 'headband', name: 'Stirnband', description: 'Fokus-Modus an' },
  { level: 8, id: 'tank', name: 'Athleten-Tanktop', description: 'Zeigt die Arme' },
  { level: 10, id: 'shoulders', name: 'Schulterpanzer', description: 'Erste Rüstungsteile' },
  { level: 12, id: 'cape', name: 'Schicht-Cape', description: 'Für Nachtschicht-Helden' },
  { level: 15, id: 'chest', name: 'Brustpanzer', description: 'Volle Rüstung' },
  { level: 20, id: 'halo', name: 'Titan-Halo', description: 'Schwebender Ring' },
  { level: 25, id: 'gold', name: 'Goldene Rüstung', description: 'Legendenstatus' },
];

export function unlockedIds(level: number): Set<string> {
  return new Set(UNLOCKS.filter((u) => level >= u.level).map((u) => u.id));
}

export function nextUnlock(level: number): Unlock | undefined {
  return UNLOCKS.find((u) => u.level > level);
}

export function auraTier(streak: number): 0 | 1 | 2 | 3 | 4 {
  if (streak >= 30) return 4;
  if (streak >= 14) return 3;
  if (streak >= 7) return 2;
  if (streak >= 3) return 1;
  return 0;
}
export const AURA_LABEL = ['Keine Aura', 'Glimmende Aura (3+ Tage)', 'Funken-Aura (7+ Tage)', 'Goldene Aura (14+ Tage)', 'Legendäre Doppel-Aura (30+ Tage)'];

export interface AvatarParams {
  level: number;
  muscle: number; // 0..1 → Schulterbreite, Armumfang, Brust
  leanness: number; // 0..1 → schmalere Taille
  posture: number; // 0..1 → aufrechte Haltung
  aura: 0 | 1 | 2 | 3 | 4;
  unlocks: string[];
}

export function avatarParams(state: AppState, today: DateKey, level: number, streak: number): AvatarParams {
  const workouts28 = state.workouts.filter((w) => w.finishedAt && daysBetween(w.date, today) <= 28 && daysBetween(w.date, today) >= 0).length;
  const prs = computePRs(state).length;
  const muscle = clamp(((level - 1) / 25) * 0.6 + Math.min(1, workouts28 / 12) * 0.3 + Math.min(1, prs / 20) * 0.1, 0, 1);
  const start = state.profile.startWeight;
  const goal = state.profile.goalWeight;
  const current = latestBodyweight(state);
  const leanness = start > goal ? clamp((start - current) / (start - goal), 0, 1) : 0.5;
  const posture = clamp((level - 1) / 8 + Math.min(streak, 14) / 28, 0, 1);
  return { level, muscle, leanness, posture, aura: auraTier(streak), unlocks: [...unlockedIds(level)] };
}

// ---------------------------------------------------------------------------
// Streaks inkl. Schicht-Joker (1× pro Kalenderwoche)
// ---------------------------------------------------------------------------
export function jokerUsedInWeek(state: AppState, date: DateKey): DateKey | undefined {
  const wk = isoWeekKey(date);
  return state.jokers.find((j) => isoWeekKey(j) === wk);
}

export interface StreakInfo {
  current: number;
  best: number;
  todayDone: boolean;
  todayJoker: boolean;
  yesterdayDone: boolean;
  yesterdayJoker: boolean;
  /** Streak, die gestern gerissen wäre und per Joker gerettet werden kann */
  rescuable: number;
}

function runStreak(state: AppState, from: DateKey, okCache: Map<DateKey, boolean>, stopAt: DateKey): number {
  let d = from;
  let count = 0;
  const jokers = new Set(state.jokers);
  for (let i = 0; i < 2000 && d >= stopAt; i++) {
    const ok = okCache.get(d) ?? isStreakDay(state, d);
    okCache.set(d, ok);
    if (ok) count++;
    else if (!jokers.has(d)) break;
    d = addDays(d, -1);
  }
  return count;
}

export function computeStreak(state: AppState, today: DateKey): StreakInfo {
  const cache = new Map<DateKey, boolean>();
  const first = firstDataDate(state, today);
  const jokers = new Set(state.jokers);
  const todayDone = isStreakDay(state, today);
  cache.set(today, todayDone);
  const yesterday = addDays(today, -1);
  const yesterdayDone = isStreakDay(state, yesterday);
  cache.set(yesterday, yesterdayDone);
  // Heute zählt erst, wenn erfüllt – ein offener Tag bricht die Serie nicht.
  const start = todayDone || jokers.has(today) ? today : yesterday;
  const current = runStreak(state, start, cache, first);
  const rescuable = !yesterdayDone && !jokers.has(yesterday) ? runStreak(state, addDays(today, -2), cache, first) : 0;

  // Beste Serie
  let best = 0;
  let run = 0;
  for (let d = first; d <= today; d = addDays(d, 1)) {
    const ok = cache.get(d) ?? isStreakDay(state, d);
    if (ok) run++;
    else if (!jokers.has(d) && d !== today) run = 0;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current), todayDone, todayJoker: jokers.has(today), yesterdayDone, yesterdayJoker: jokers.has(yesterday), rescuable };
}

// ---------------------------------------------------------------------------
// Wöchentliche Challenges
// ---------------------------------------------------------------------------
export interface ChallengeDef {
  id: string;
  group: 'ernaehrung' | 'training' | 'alltag';
  title: string;
  description: string;
  target: number;
  unit: string;
  xp: number;
  progress: (state: AppState, days: DateKey[], weekKey: string) => number;
}

const CHALLENGES: ChallengeDef[] = [
  {
    id: 'protein5', group: 'ernaehrung', title: 'Protein-Profi', description: 'Triff 5× diese Woche dein Proteinziel.', target: 5, unit: 'Tage', xp: 200,
    progress: (s, days) => days.filter((d) => proteinReached(s, dayTotals(s, d).protein)).length,
  },
  {
    id: 'meals6', group: 'ernaehrung', title: 'Food-Tracker', description: 'Logge an 6 Tagen mindestens 3 Mahlzeiten.', target: 6, unit: 'Tage', xp: 150,
    progress: (s, days) => days.filter((d) => dayTotals(s, d).meals.length >= 3).length,
  },
  {
    id: 'kcal4', group: 'ernaehrung', title: 'Punktlandung', description: 'Bleib an 4 Tagen im Kalorienziel (±10 %).', target: 4, unit: 'Tage', xp: 150,
    progress: (s, days) => days.filter((d) => kcalInRange(s, dayTotals(s, d).kcal)).length,
  },
  {
    id: 'pullbw', group: 'training', title: 'Pull-Power', description: 'Bewege 1× dein Körpergewicht bei einer Pull-Übung (KG-Übungen zählen inkl. Körpergewicht).', target: 1, unit: 'Satz', xp: 200,
    progress: (s, days) => {
      let hits = 0;
      for (const w of s.workouts) {
        if (!w.finishedAt || !days.includes(w.date)) continue;
        for (const log of w.exercises) {
          const ex = s.exercises.find((e) => e.id === log.exerciseId);
          if (!ex || ex.category !== 'pull') continue;
          if (doneSets(log).some((st) => effectiveLoad(ex, st, w.bodyweight) >= w.bodyweight)) hits++;
        }
      }
      return Math.min(hits, 1);
    },
  },
  {
    id: 'workouts3', group: 'training', title: 'Plan erfüllt', description: 'Schließe diese Woche 3 Workouts ab.', target: 3, unit: 'Workouts', xp: 200,
    progress: (s, days) => s.workouts.filter((w) => w.finishedAt && days.includes(w.date)).length,
  },
  {
    id: 'pb1', group: 'training', title: 'Neuer Rekord', description: 'Stelle mindestens 1 neuen Personal Best auf.', target: 1, unit: 'PB', xp: 150,
    progress: (s, days) => computePRs(s).filter((p) => days.includes(p.date)).length,
  },
  {
    id: 'cardio90', group: 'training', title: 'Ausdauer-Boost', description: 'Sammle 90 Minuten Cardio diese Woche.', target: 90, unit: 'Min.', xp: 150,
    progress: (s, days) => s.workouts.filter((w) => w.finishedAt && days.includes(w.date)).reduce((m, w) => m + cardioMinutes(w), 0),
  },
  {
    id: 'steps3', group: 'alltag', title: 'Schrittmacher', description: 'Schaffe 3× mindestens 6.000 Schritte.', target: 3, unit: 'Tage', xp: 150,
    progress: (s, days) => days.filter((d) => (getDay(s, d).steps ?? 0) >= 6000).length,
  },
  {
    id: 'sleep4', group: 'alltag', title: 'Erholungs-Champion', description: '4 Nächte (bzw. Schlafphasen) mit 7+ Std. Schlaf.', target: 4, unit: 'Nächte', xp: 150,
    progress: (s, days) => days.filter((d) => (getDay(s, d).sleepHours ?? 0) >= 7).length,
  },
  {
    id: 'supps6', group: 'alltag', title: 'Supplement-Routine', description: 'Hake an 6 Tagen alle Supplements ab.', target: 6, unit: 'Tage', xp: 120,
    progress: (s, days) => days.filter((d) => allSupplementsDone(s, getDay(s, d))).length,
  },
  {
    id: 'steps40k', group: 'alltag', title: 'Wochen-Kilometer', description: 'Sammle 40.000 Schritte in dieser Woche.', target: 40000, unit: 'Schritte', xp: 150,
    progress: (s, days) => days.reduce((n, d) => n + (getDay(s, d).steps ?? 0), 0),
  },
];

export function challengesForWeek(date: DateKey): ChallengeDef[] {
  const wk = isoWeekKey(date);
  const h = hashString(wk);
  const pick = (group: ChallengeDef['group'], salt: number) => {
    const list = CHALLENGES.filter((c) => c.group === group);
    return list[(h >>> salt) % list.length];
  };
  return [pick('ernaehrung', 0), pick('training', 5), pick('alltag', 11)];
}

export function challengeStatus(state: AppState, date: DateKey) {
  const days = weekDays(date);
  const wk = isoWeekKey(date);
  return challengesForWeek(date).map((c) => {
    const value = c.progress(state, days, wk);
    return { def: c, value, done: value >= c.target, pct: clamp(value / c.target, 0, 1) };
  });
}

// ---------------------------------------------------------------------------
// XP-Ledger – komplett aus den Daten abgeleitet (immer konsistent: Löschen = XP weg)
// ---------------------------------------------------------------------------
export function computeXpLedger(state: AppState, today: DateKey): XpEntry[] {
  const out: XpEntry[] = [];

  // Questbuch (abgeholte Quests)
  for (const [id, c] of Object.entries(state.questbook?.claimed ?? {})) {
    out.push({ key: `quest:${id}`, date: c.date, amount: c.xp, label: `Quest: ${questById(id)?.title ?? 'Questbuch'}`, category: 'quest' });
  }
  const supNames = new Map(state.supplements.map((s) => [s.id, s.name]));

  // Mahlzeiten (max. 5 pro Tag zählen)
  const perDay = new Map<DateKey, number>();
  for (const m of [...state.meals].sort((a, b) => a.time.localeCompare(b.time))) {
    const n = (perDay.get(m.date) ?? 0) + 1;
    perDay.set(m.date, n);
    if (n <= XP.mealsPerDayCap) out.push({ key: `meal:${m.id}`, date: m.date, amount: XP.meal, label: `Mahlzeit geloggt: ${m.name}`, category: 'meal' });
  }

  const dates = new Set<DateKey>([...Object.keys(state.days), ...state.meals.map((m) => m.date)]);
  for (const d of dates) {
    if (d > today) continue;
    const t = dayTotals(state, d);
    if (t.meals.length && proteinReached(state, t.protein)) out.push({ key: `protein:${d}`, date: d, amount: XP.protein, label: 'Proteinziel erreicht', category: 'protein' });
    if (t.meals.length && kcalInRange(state, t.kcal)) out.push({ key: `kcal:${d}`, date: d, amount: XP.kcal, label: 'Kalorienziel getroffen', category: 'protein' });
    const day = state.days[d];
    if (!day) continue;
    for (const [id, on] of Object.entries(day.supplements)) {
      if (on && supNames.has(id)) out.push({ key: `supp:${d}:${id}`, date: d, amount: XP.supplement, label: `${supNames.get(id)} genommen`, category: 'supplement' });
    }
    if (allSupplementsDone(state, day)) out.push({ key: `suppall:${d}`, date: d, amount: XP.supplementsAll, label: 'Alle Supplements – Bonus', category: 'supplement' });
    if ((day.steps ?? 0) >= stepGoalFor(state, d)) out.push({ key: `steps:${d}`, date: d, amount: XP.steps, label: 'Schrittziel erreicht', category: 'steps' });
    if (day.sleepHours != null && sleepReached(state, day.sleepHours)) out.push({ key: `sleep:${d}`, date: d, amount: XP.sleep, label: 'Schlafziel erreicht', category: 'sleep' });
  }

  for (const w of finishedSessions(state)) {
    out.push({ key: `workout:${w.id}`, date: w.date, amount: XP.workout, label: `Workout abgeschlossen: ${w.name}`, category: 'workout' });
  }
  const exName = new Map(state.exercises.map((e) => [e.id, e.name]));
  for (const pr of computePRs(state)) {
    out.push({ key: `pb:${pr.sessionId}:${pr.exerciseId}`, date: pr.date, amount: XP.pb, label: `Neuer PB: ${exName.get(pr.exerciseId) ?? 'Übung'}`, category: 'pb' });
  }

  // Challenges aller Wochen mit Daten
  const weeks = new Map<string, DateKey>();
  for (const d of dates) weeks.set(isoWeekKey(d), d);
  for (const w of state.workouts) weeks.set(isoWeekKey(w.date), w.date);
  for (const [wk, sample] of weeks) {
    if (sample > today) continue;
    for (const c of challengeStatus(state, sample)) {
      if (c.done) out.push({ key: `challenge:${wk}:${c.def.id}`, date: sample, amount: c.def.xp, label: `Challenge geschafft: ${c.def.title}`, category: 'challenge' });
    }
  }

  // Streak-Meilensteine
  const first = firstDataDate(state, today);
  const jokers = new Set(state.jokers);
  let run = 0;
  for (let d = first; d <= today; d = addDays(d, 1)) {
    if (isStreakDay(state, d)) {
      run++;
      const bonus = STREAK_MILESTONES[run];
      if (bonus) out.push({ key: `streak:${d}:${run}`, date: d, amount: bonus, label: `${run}-Tage-Streak!`, category: 'streak' });
    } else if (!jokers.has(d) && d !== today) run = 0;
  }
  return out;
}

export function totalXp(ledger: XpEntry[]): number {
  return ledger.reduce((s, e) => s + e.amount, 0);
}
