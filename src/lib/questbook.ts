import type { AppState, DateKey, WorkoutKind } from '../types';
import { addDays, isoWeekKey } from './date';
import { allSupplementsDone, dailyQuests, dayTotals, getDay, isStreakDay, kcalInRange, proteinReached, sleepReached, stepGoalFor } from './metrics';
import { cardioMinutes, computePRs, doneSets, effectiveLoad, sessionVolume } from './training';
import { clamp } from './util';

/**
 * Questbuch: optionale Einmal-Quests je Level. Ein Kapitel wird mit dem Level freigeschaltet;
 * gezählt wird erst ab diesem Tag (alte Einträge erledigen nichts nachträglich).
 * Erledigte Quests werden per „Abholen“ gespeichert – erst dann gibt es die XP.
 */

export type QuestArea = 'ernaehrung' | 'training' | 'alltag';

export interface QuestCtx {
  state: AppState;
  from: DateKey;
  today: DateKey;
  days: DateKey[];
}

export interface BookQuest {
  id: string;
  level: number;
  area: QuestArea;
  title: string;
  description: string;
  target: number;
  unit: string;
  xp: number;
  progress: (c: QuestCtx) => number;
}

export interface QuestbookState {
  /** Tag, an dem das Kapitel (Level) freigeschaltet wurde – ab dann wird gezählt */
  started: Record<string, DateKey>;
  /** Abgeholte Quests */
  claimed: Record<string, { date: DateKey; xp: number }>;
}

// ---------------------------------------------------------------------------
// Messgrößen (alle ab ctx.from bis ctx.today)
// ---------------------------------------------------------------------------
const finished = (c: QuestCtx) => c.state.workouts.filter((w) => w.finishedAt && w.date >= c.from && w.date <= c.today);
const countDays = (c: QuestCtx, pred: (d: DateKey) => boolean) => c.days.filter(pred).length;
const meals = (c: QuestCtx) => c.state.meals.filter((m) => m.date >= c.from && m.date <= c.today);

const m = {
  meals: (c: QuestCtx) => meals(c).length,
  recipeMeals: (c: QuestCtx) => meals(c).filter((x) => x.source === 'rezept').length,
  daysWith3Meals: (c: QuestCtx) => countDays(c, (d) => dayTotals(c.state, d).meals.length >= 3),
  proteinDays: (c: QuestCtx) => countDays(c, (d) => { const t = dayTotals(c.state, d); return t.meals.length > 0 && proteinReached(c.state, t.protein); }),
  kcalDays: (c: QuestCtx) => countDays(c, (d) => { const t = dayTotals(c.state, d); return t.meals.length > 0 && kcalInRange(c.state, t.kcal); }),
  suppDays: (c: QuestCtx) => countDays(c, (d) => allSupplementsDone(c.state, getDay(c.state, d))),
  sleepDays: (c: QuestCtx) => countDays(c, (d) => sleepReached(c.state, getDay(c.state, d).sleepHours)),
  stepGoalDays: (c: QuestCtx) => countDays(c, (d) => (getDay(c.state, d).steps ?? 0) >= stepGoalFor(c.state, d)),
  steps: (c: QuestCtx) => c.days.reduce((n, d) => n + (getDay(c.state, d).steps ?? 0), 0),
  weightDays: (c: QuestCtx) => countDays(c, (d) => getDay(c.state, d).weight != null),
  perfectDays: (c: QuestCtx) => countDays(c, (d) => dailyQuests(c.state, d).every((q) => q.done)),
  workouts: (c: QuestCtx) => finished(c).length,
  workoutsOf: (kind: WorkoutKind) => (c: QuestCtx) => finished(c).filter((w) => w.kind === kind).length,
  cardioMin: (c: QuestCtx) => finished(c).reduce((n, w) => n + cardioMinutes(w), 0),
  volume: (c: QuestCtx) => Math.round(finished(c).reduce((n, w) => n + sessionVolume(w, c.state.exercises), 0)),
  prs: (c: QuestCtx) => computePRs(c.state).filter((p) => p.date >= c.from && p.date <= c.today).length,
  /** Mind. ein Satz mit (effektiver) Last ≥ Körpergewicht */
  bodyweightLift: (kind?: WorkoutKind) => (c: QuestCtx) => {
    for (const w of finished(c)) {
      for (const log of w.exercises) {
        const ex = c.state.exercises.find((e) => e.id === log.exerciseId);
        if (!ex || (kind && ex.category !== kind)) continue;
        if (doneSets(log).some((s) => effectiveLoad(ex, s, w.bodyweight) >= w.bodyweight)) return 1;
      }
    }
    return 0;
  },
  /** Kalenderwochen mit mindestens 3 Workouts */
  fullWeeks: (c: QuestCtx) => {
    const perWeek = new Map<string, number>();
    for (const w of finished(c)) perWeek.set(isoWeekKey(w.date), (perWeek.get(isoWeekKey(w.date)) ?? 0) + 1);
    return [...perWeek.values()].filter((n) => n >= 3).length;
  },
  /** Längste Streak-Serie seit Kapitelbeginn (Joker überbrücken) */
  streak: (c: QuestCtx) => {
    const jokers = new Set(c.state.jokers);
    let run = 0;
    let best = 0;
    for (const d of c.days) {
      if (isStreakDay(c.state, d)) run++;
      else if (!jokers.has(d) && d !== c.today) run = 0;
      best = Math.max(best, run);
    }
    return best;
  },
  /** Abgenommene kg seit dem ersten Gewichtseintrag im Kapitel (Schnitt der ersten vs. letzten 3 Einträge) */
  weightDrop: (c: QuestCtx) => {
    const ws = c.days.map((d) => getDay(c.state, d).weight).filter((w): w is number => w != null);
    if (ws.length < 4) return 0;
    const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    return Math.max(0, Math.round((avg(ws.slice(0, 3)) - avg(ws.slice(-3))) * 10) / 10);
  },
};

const q = (level: number, area: QuestArea, id: string, title: string, description: string, target: number, unit: string, xp: number, progress: (c: QuestCtx) => number): BookQuest => ({
  id: `q${level}-${id}`, level, area, title, description, target, unit, xp, progress,
});

const BOOK: BookQuest[] = [
  // Kapitel 1
  q(1, 'ernaehrung', 'meals', 'Erste Bissen', 'Logge 3 Mahlzeiten.', 3, 'Mahlzeiten', 60, m.meals),
  q(1, 'alltag', 'supps', 'Routine starten', 'Hake an 2 Tagen alle Supplements ab.', 2, 'Tage', 60, m.suppDays),
  q(1, 'training', 'workout', 'Erstes Training', 'Schließe ein Workout ab.', 1, 'Workout', 100, m.workouts),
  // Kapitel 2
  q(2, 'ernaehrung', 'protein', 'Protein-Starter', 'Erreiche an 2 Tagen dein Proteinziel.', 2, 'Tage', 100, m.proteinDays),
  q(2, 'alltag', 'steps', 'Spaziergänger', 'Sammle insgesamt 15.000 Schritte.', 15000, 'Schritte', 80, m.steps),
  q(2, 'alltag', 'weight', 'Auf die Waage', 'Trage an 3 Tagen dein Gewicht ein.', 3, 'Tage', 80, m.weightDays),
  // Kapitel 3
  q(3, 'ernaehrung', 'diary', 'Food-Tagebuch', 'Logge an 3 Tagen mindestens 3 Mahlzeiten.', 3, 'Tage', 110, m.daysWith3Meals),
  q(3, 'alltag', 'sleep', 'Ausgeschlafen', 'Erreiche an 3 Tagen dein Schlafziel.', 3, 'Tage', 110, m.sleepDays),
  q(3, 'training', 'pb', 'Erster Rekord', 'Stelle einen neuen Personal Best auf.', 1, 'PB', 120, m.prs),
  // Kapitel 4
  q(4, 'training', 'push', 'Drück-Kommando', 'Schließe 2 Push-Workouts ab.', 2, 'Workouts', 130, m.workoutsOf('push')),
  q(4, 'training', 'pull', 'Zug um Zug', 'Schließe 2 Pull-Workouts ab.', 2, 'Workouts', 130, m.workoutsOf('pull')),
  q(4, 'alltag', 'perfect', 'Perfekter Tag', 'Erfülle an einem Tag alle Tagesquests.', 1, 'Tag', 150, m.perfectDays),
  // Kapitel 5
  q(5, 'training', 'cardio', 'Ausdauer-Anfang', 'Sammle 60 Minuten Cardio.', 60, 'Min.', 140, m.cardioMin),
  q(5, 'ernaehrung', 'kcal', 'Punktlandung', 'Bleib an 3 Tagen im Kalorienziel (±10 %).', 3, 'Tage', 140, m.kcalDays),
  q(5, 'alltag', 'streak', 'Dranbleiben', 'Schaffe eine Streak von 5 Tagen.', 5, 'Tage', 160, m.streak),
  // Kapitel 6
  q(6, 'ernaehrung', 'recipes', 'Küchenheld', 'Logge 2 Mahlzeiten aus dem Rezept-Generator.', 2, 'Rezepte', 140, m.recipeMeals),
  q(6, 'alltag', 'stepgoal', 'Schritt für Schritt', 'Erreiche an 5 Tagen dein Schrittziel.', 5, 'Tage', 150, m.stepGoalDays),
  q(6, 'training', 'volume', 'Zehn Tonnen', 'Bewege insgesamt 10.000 kg Trainingsvolumen.', 10000, 'kg', 160, m.volume),
  // Kapitel 7
  q(7, 'ernaehrung', 'protein5', 'Protein-Woche', 'Erreiche an 5 Tagen dein Proteinziel.', 5, 'Tage', 180, m.proteinDays),
  q(7, 'training', 'workouts5', 'Gym-Stammgast', 'Schließe 5 Workouts ab.', 5, 'Workouts', 180, m.workouts),
  q(7, 'alltag', 'supps7', 'Disziplin', 'Hake an 7 Tagen alle Supplements ab.', 7, 'Tage', 160, m.suppDays),
  // Kapitel 8
  q(8, 'training', 'pb3', 'Rekordjäger', 'Stelle 3 neue Personal Bests auf.', 3, 'PBs', 200, m.prs),
  q(8, 'alltag', 'sleep6', 'Schlafmeister', 'Erreiche an 6 Tagen dein Schlafziel.', 6, 'Tage', 180, m.sleepDays),
  q(8, 'alltag', 'steps50', 'Fünfzigtausend', 'Sammle insgesamt 50.000 Schritte.', 50000, 'Schritte', 180, m.steps),
  // Kapitel 9
  q(9, 'alltag', 'perfect3', 'Drei perfekte Tage', 'Erfülle an 3 Tagen alle Tagesquests.', 3, 'Tage', 220, m.perfectDays),
  q(9, 'training', 'legs', 'Leg Day', 'Schließe 2 Bein-Workouts ab.', 2, 'Workouts', 200, m.workoutsOf('beine')),
  q(9, 'ernaehrung', 'meals40', 'Fleißig geloggt', 'Logge 40 Mahlzeiten.', 40, 'Mahlzeiten', 200, m.meals),
  // Kapitel 10
  q(10, 'alltag', 'streak10', 'Zweistellig', 'Schaffe eine Streak von 10 Tagen.', 10, 'Tage', 260, m.streak),
  q(10, 'training', 'bw', 'Eigengewicht', 'Bewege bei einer Übung mindestens dein Körpergewicht (Körpergewichtsübungen zählen inkl. Körpergewicht).', 1, 'Satz', 240, m.bodyweightLift()),
  q(10, 'training', 'cardio180', 'Cardio-Konto', 'Sammle 180 Minuten Cardio.', 180, 'Min.', 240, m.cardioMin),
  // Kapitel 11
  q(11, 'training', 'volume50', 'Fünfzig Tonnen', 'Bewege insgesamt 50.000 kg Trainingsvolumen.', 50000, 'kg', 260, m.volume),
  q(11, 'ernaehrung', 'protein10', 'Protein-Routine', 'Erreiche an 10 Tagen dein Proteinziel.', 10, 'Tage', 260, m.proteinDays),
  q(11, 'training', 'week3', 'Plan erfüllt', 'Schaffe 3 Workouts in einer Kalenderwoche.', 1, 'Woche', 260, m.fullWeeks),
  // Kapitel 12
  q(12, 'training', 'pb5', 'Rekordserie', 'Stelle 5 neue Personal Bests auf.', 5, 'PBs', 280, m.prs),
  q(12, 'alltag', 'steps100', '100k-Club', 'Sammle insgesamt 100.000 Schritte.', 100000, 'Schritte', 280, m.steps),
  q(12, 'ernaehrung', 'kcal7', 'Kalorien-Kontrolle', 'Bleib an 7 Tagen im Kalorienziel.', 7, 'Tage', 280, m.kcalDays),
  // Kapitel 13
  q(13, 'alltag', 'perfect5', 'Perfektionist', 'Erfülle an 5 Tagen alle Tagesquests.', 5, 'Tage', 300, m.perfectDays),
  q(13, 'training', 'workouts12', 'Dauerkarte', 'Schließe 12 Workouts ab.', 12, 'Workouts', 300, m.workouts),
  q(13, 'alltag', 'sleep10', 'Erholungsprofi', 'Erreiche an 10 Tagen dein Schlafziel.', 10, 'Tage', 300, m.sleepDays),
  // Kapitel 14
  q(14, 'alltag', 'streak14', 'Zwei Wochen am Stück', 'Schaffe eine Streak von 14 Tagen.', 14, 'Tage', 340, m.streak),
  q(14, 'training', 'bwpull', 'Pull-Power', 'Bewege bei einer Pull-Übung mindestens dein Körpergewicht.', 1, 'Satz', 320, m.bodyweightLift('pull')),
  q(14, 'alltag', 'supps14', 'Supplement-Profi', 'Hake an 14 Tagen alle Supplements ab.', 14, 'Tage', 300, m.suppDays),
  // Kapitel 15
  q(15, 'training', 'weeks2', 'Doppelwoche', 'Schaffe in 2 Kalenderwochen je 3 Workouts.', 2, 'Wochen', 360, m.fullWeeks),
  q(15, 'ernaehrung', 'protein15', 'Protein-Maschine', 'Erreiche an 15 Tagen dein Proteinziel.', 15, 'Tage', 360, m.proteinDays),
  q(15, 'alltag', 'weightdrop', 'Formkurve', 'Nimm 1 kg ab (Schnitt deiner ersten 3 vs. letzten 3 Gewichtseinträge im Kapitel).', 1, 'kg', 380, m.weightDrop),
  // Kapitel 16
  q(16, 'training', 'volume100', 'Hundert Tonnen', 'Bewege insgesamt 100.000 kg Trainingsvolumen.', 100000, 'kg', 380, m.volume),
  q(16, 'alltag', 'steps200', 'Langstrecke', 'Sammle insgesamt 200.000 Schritte.', 200000, 'Schritte', 360, m.steps),
  q(16, 'training', 'cardio300', 'Cardio-Ass', 'Sammle 300 Minuten Cardio.', 300, 'Min.', 380, m.cardioMin),
  // Kapitel 17
  q(17, 'training', 'pb8', 'Rekordmaschine', 'Stelle 8 neue Personal Bests auf.', 8, 'PBs', 400, m.prs),
  q(17, 'alltag', 'perfect8', 'Fehlerlos', 'Erfülle an 8 Tagen alle Tagesquests.', 8, 'Tage', 420, m.perfectDays),
  q(17, 'ernaehrung', 'meals100', 'Hundert Mahlzeiten', 'Logge 100 Mahlzeiten.', 100, 'Mahlzeiten', 380, m.meals),
  // Kapitel 18
  q(18, 'alltag', 'streak21', 'Neue Gewohnheit', 'Schaffe eine Streak von 21 Tagen.', 21, 'Tage', 450, m.streak),
  q(18, 'training', 'workouts20', 'Zwanzig Einheiten', 'Schließe 20 Workouts ab.', 20, 'Workouts', 420, m.workouts),
  q(18, 'alltag', 'sleep14', 'Schlaf-Routine', 'Erreiche an 14 Tagen dein Schlafziel.', 14, 'Tage', 420, m.sleepDays),
  // Kapitel 19
  q(19, 'training', 'weeks4', 'Ein Monat in Form', 'Schaffe in 4 Kalenderwochen je 3 Workouts.', 4, 'Wochen', 480, m.fullWeeks),
  q(19, 'ernaehrung', 'protein21', 'Protein-Legende', 'Erreiche an 21 Tagen dein Proteinziel.', 21, 'Tage', 460, m.proteinDays),
  q(19, 'ernaehrung', 'kcal14', 'Feinjustiert', 'Bleib an 14 Tagen im Kalorienziel.', 14, 'Tage', 460, m.kcalDays),
  // Kapitel 20
  q(20, 'alltag', 'streak30', 'Monats-Streak', 'Schaffe eine Streak von 30 Tagen.', 30, 'Tage', 600, m.streak),
  q(20, 'training', 'volume250', 'Viertelmillion', 'Bewege insgesamt 250.000 kg Trainingsvolumen.', 250000, 'kg', 550, m.volume),
  q(20, 'alltag', 'perfect12', 'Meisterhafte Tage', 'Erfülle an 12 Tagen alle Tagesquests.', 12, 'Tage', 550, m.perfectDays),
];

export const BOOK_LAST_FIXED_LEVEL = 20;

/** Ab Level 21: Meister-Quests, die mit jedem Level etwas anspruchsvoller werden. */
function masterQuests(level: number): BookQuest[] {
  const n = level - BOOK_LAST_FIXED_LEVEL;
  const xp = 500 + 25 * n;
  return [
    q(level, 'ernaehrung', 'm-protein', `Meister-Protein ${n}`, `Erreiche an ${10 + n} Tagen dein Proteinziel.`, 10 + n, 'Tage', xp, m.proteinDays),
    q(level, 'training', 'm-workouts', `Meister-Training ${n}`, `Schließe ${8 + Math.floor(n / 2)} Workouts ab.`, 8 + Math.floor(n / 2), 'Workouts', xp, m.workouts),
    q(level, 'alltag', 'm-steps', `Meister-Wanderer ${n}`, `Sammle insgesamt ${(150 + 10 * n).toLocaleString('de-DE')}.000 Schritte.`, (150 + 10 * n) * 1000, 'Schritte', xp, m.steps),
  ];
}

export function questsForLevel(level: number): BookQuest[] {
  return level <= BOOK_LAST_FIXED_LEVEL ? BOOK.filter((x) => x.level === level) : masterQuests(level);
}

/** Titel einer Quest anhand der ID (auch Meister-Quests), für das XP-Protokoll. */
export function questById(id: string): BookQuest | undefined {
  const fixed = BOOK.find((x) => x.id === id);
  if (fixed) return fixed;
  const mm = id.match(/^q(\d+)-/);
  return mm ? masterQuests(Number(mm[1])).find((x) => x.id === id) : undefined;
}

export function emptyQuestbook(): QuestbookState {
  return { started: {}, claimed: {} };
}

export interface QuestStatus {
  quest: BookQuest;
  value: number;
  pct: number;
  done: boolean;
  claimed: boolean;
  startedAt?: DateKey;
}

function dayRange(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let d = from; d <= to && out.length < 3000; d = addDays(d, 1)) out.push(d);
  return out;
}

export function questStatus(state: AppState, quest: BookQuest, today: DateKey): QuestStatus {
  const book = state.questbook ?? emptyQuestbook();
  const claimedEntry = book.claimed[quest.id];
  const startedAt = book.started[String(quest.level)];
  if (claimedEntry) return { quest, value: quest.target, pct: 1, done: true, claimed: true, startedAt };
  if (!startedAt) return { quest, value: 0, pct: 0, done: false, claimed: false };
  const ctx: QuestCtx = { state, from: startedAt, today, days: dayRange(startedAt, today) };
  const value = quest.progress(ctx);
  return { quest, value, pct: clamp(value / quest.target, 0, 1), done: value >= quest.target, claimed: false, startedAt };
}

/** Anzahl abholbereiter Quests (für Badges). */
export function claimableCount(state: AppState, level: number, today: DateKey): number {
  let n = 0;
  for (let l = 1; l <= level; l++) for (const quest of questsForLevel(l)) {
    const s = questStatus(state, quest, today);
    if (s.done && !s.claimed) n++;
  }
  return n;
}
