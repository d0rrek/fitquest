import type { AppState, Exercise, Supplement, WorkoutTemplate } from '../types';

// ---------- Übungen (realistisch, aber fordernd: doppelte Progression) ----------
export const DEFAULT_EXERCISES: Exercise[] = [
  // PUSH
  { id: 'bench', name: 'Bankdrücken (Langhantel)', muscle: 'Brust, Trizeps', type: 'kraft', category: 'push', sets: 4, repMin: 6, repMax: 8, targetRpe: 8, increment: 2.5, startWeight: 60, restSec: 150, notes: 'Schulterblätter zusammen, Füße fest. Letzter Satz 1–2 Wdh. vor Muskelversagen.' },
  { id: 'incline-db', name: 'Schrägbankdrücken (Kurzhantel)', muscle: 'Obere Brust', type: 'kraft', category: 'push', sets: 3, repMin: 8, repMax: 10, targetRpe: 8, increment: 2, startWeight: 22, restSec: 120, notes: 'Gewicht pro Hantel. Bank 30°.' },
  { id: 'ohp-db', name: 'Schulterdrücken (Kurzhantel, sitzend)', muscle: 'Schultern', type: 'kraft', category: 'push', sets: 3, repMin: 8, repMax: 10, targetRpe: 8, increment: 2, startWeight: 18, restSec: 120, notes: 'Gewicht pro Hantel.' },
  { id: 'lateral', name: 'Seitheben', muscle: 'Seitliche Schulter', type: 'kraft', category: 'push', sets: 3, repMin: 12, repMax: 15, targetRpe: 9, increment: 1, startWeight: 8, restSec: 75, notes: 'Kontrolliert, kein Schwung.' },
  { id: 'dips', name: 'Dips', muscle: 'Brust, Trizeps', type: 'kraft', category: 'push', sets: 3, repMin: 8, repMax: 12, targetRpe: 8, increment: 2.5, startWeight: 0, bodyweight: true, restSec: 120, notes: 'Gewicht = Zusatzgewicht am Gürtel.' },
  { id: 'triceps-cable', name: 'Trizepsdrücken am Kabel', muscle: 'Trizeps', type: 'kraft', category: 'push', sets: 3, repMin: 10, repMax: 12, targetRpe: 9, increment: 2.5, startWeight: 25, restSec: 75 },

  // PULL
  { id: 'pullup', name: 'Klimmzüge', muscle: 'Latissimus, Bizeps', type: 'kraft', category: 'pull', sets: 4, repMin: 5, repMax: 8, targetRpe: 8, increment: 2.5, startWeight: 0, bodyweight: true, restSec: 150, notes: 'Volle Bewegung. Gewicht = Zusatzgewicht.' },
  { id: 'bb-row', name: 'Langhantelrudern', muscle: 'Oberer Rücken', type: 'kraft', category: 'pull', sets: 4, repMin: 6, repMax: 8, targetRpe: 8, increment: 2.5, startWeight: 60, restSec: 150, notes: 'Oberkörper ~45°, Rücken neutral.' },
  { id: 'lat-pulldown', name: 'Latziehen', muscle: 'Latissimus', type: 'kraft', category: 'pull', sets: 3, repMin: 8, repMax: 10, targetRpe: 8, increment: 2.5, startWeight: 55, restSec: 120 },
  { id: 'cable-row', name: 'Kabelrudern (enger Griff)', muscle: 'Mittlerer Rücken', type: 'kraft', category: 'pull', sets: 3, repMin: 10, repMax: 12, targetRpe: 8, increment: 2.5, startWeight: 50, restSec: 90 },
  { id: 'facepull', name: 'Face Pulls', muscle: 'Hintere Schulter', type: 'kraft', category: 'pull', sets: 3, repMin: 12, repMax: 15, targetRpe: 8, increment: 2.5, startWeight: 20, restSec: 60 },
  { id: 'curl-db', name: 'Bizepscurls (Kurzhantel)', muscle: 'Bizeps', type: 'kraft', category: 'pull', sets: 3, repMin: 8, repMax: 12, targetRpe: 9, increment: 1, startWeight: 12, restSec: 75, notes: 'Gewicht pro Hantel.' },

  // CARDIO
  { id: 'cardio-z2', name: 'Cardio Zone 2 (Laufband/Crosstrainer/Rad)', muscle: 'Herz-Kreislauf', type: 'cardio', category: 'cardio', sets: 1, repMin: 1, repMax: 1, targetRpe: 6, increment: 0, startWeight: 0, restSec: 0, cardioMinutes: 60, notes: '60 Min. bei ~60–70 % HFmax. Du kannst dich noch in ganzen Sätzen unterhalten.' },

  // BEINE (optional, nicht im Standardplan)
  { id: 'squat', name: 'Kniebeugen (Langhantel)', muscle: 'Beine, Gesäß', type: 'kraft', category: 'beine', sets: 4, repMin: 5, repMax: 8, targetRpe: 8, increment: 2.5, startWeight: 70, restSec: 180 },
  { id: 'rdl', name: 'Rumänisches Kreuzheben', muscle: 'Hamstrings, Gesäß', type: 'kraft', category: 'beine', sets: 3, repMin: 8, repMax: 10, targetRpe: 8, increment: 2.5, startWeight: 60, restSec: 150 },
  { id: 'leg-press', name: 'Beinpresse', muscle: 'Quadrizeps', type: 'kraft', category: 'beine', sets: 3, repMin: 10, repMax: 12, targetRpe: 8, increment: 5, startWeight: 120, restSec: 120 },
  { id: 'calf', name: 'Wadenheben stehend', muscle: 'Waden', type: 'kraft', category: 'beine', sets: 3, repMin: 12, repMax: 15, targetRpe: 9, increment: 5, startWeight: 40, restSec: 60 },
];

export const DEFAULT_TEMPLATES: WorkoutTemplate[] = [
  { id: 't-push', name: 'Push', kind: 'push', exerciseIds: ['bench', 'incline-db', 'ohp-db', 'lateral', 'dips', 'triceps-cable'], durationMin: 70 },
  { id: 't-cardio', name: 'Cardio 60 Min.', kind: 'cardio', exerciseIds: ['cardio-z2'], durationMin: 60 },
  { id: 't-pull', name: 'Pull', kind: 'pull', exerciseIds: ['pullup', 'bb-row', 'lat-pulldown', 'cable-row', 'facepull', 'curl-db'], durationMin: 70 },
  { id: 't-legs', name: 'Beine (optional)', kind: 'beine', exerciseIds: ['squat', 'rdl', 'leg-press', 'calf'], durationMin: 60 },
];

export const DEFAULT_SUPPLEMENTS: Supplement[] = [
  { id: 'creatine', name: 'Kreatin Monohydrat', dose: '3–5 g', timing: 'morgens' },
  { id: 'multi', name: 'Vegan Multivitamin', dose: '1 Portion', timing: 'morgens' },
  { id: 'magnesium', name: 'Magnesium Bisglycinat', dose: '1 Portion', timing: 'abends' },
];

export const ANTHROPIC_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (beste Qualität)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (schnell & günstiger)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (am günstigsten)' },
];

export function createDefaultState(): AppState {
  return {
    version: 1,
    profile: { name: '', heightCm: 180, startWeight: 85, goalWeight: 80, diet: 'vegetarisch' },
    goals: { kcal: 2500, protein: 180, carbs: 260, fat: 75, stepsWork: 5000, stepsOff: 7000, sleepHours: 7.5 },
    supplements: DEFAULT_SUPPLEMENTS.map((s) => ({ ...s })),
    exercises: DEFAULT_EXERCISES.map((e) => ({ ...e })),
    templates: DEFAULT_TEMPLATES.map((t) => ({ ...t, exerciseIds: [...t.exerciseIds] })),
    // 1 = Montag Push, 3 = Mittwoch Cardio, 5 = Freitag Pull
    weekPlan: { 0: null, 1: 't-push', 2: null, 3: 't-cardio', 4: null, 5: 't-pull', 6: null },
    planOverrides: {},
    shifts: {},
    defaultShift: 'frueh',
    days: {},
    meals: [],
    favorites: [
      { name: 'Skyr (500 g) mit Beeren', kcal: 370, protein: 55, carbs: 35, fat: 1, source: 'favorit' },
      { name: 'Proteinshake (Erbse/Reis, 40 g) mit Hafermilch', kcal: 260, protein: 34, carbs: 18, fat: 5, source: 'favorit' },
      { name: 'Tofu-Bowl (200 g Tofu, Reis, Gemüse)', kcal: 620, protein: 40, carbs: 70, fat: 18, source: 'favorit' },
    ],
    workouts: [],
    activeWorkout: null,
    recipes: [],
    jokers: [],
    ai: {
      provider: 'anthropic',
      anthropicKey: '',
      openaiKey: '',
      anthropicModel: 'claude-opus-5-5',
      openaiModel: 'gpt-5-mini',
    },
    questbook: { started: {}, claimed: {} },
    settings: { dayStartHour: 4, restTimer: true, lastLevelSeen: 1, onboarded: false, avatarSkin: 1 },
  };
}
