// Zentrale Datentypen der App. Alles wird lokal (localStorage) gespeichert.

export type DateKey = string; // 'YYYY-MM-DD' (lokale Zeit, logischer Tag)

export type Shift = 'frueh' | 'spaet' | 'nacht' | 'frei';

export type Tab = 'dashboard' | 'nutrition' | 'training' | 'quests' | 'progress' | 'settings';

export interface Profile {
  name: string;
  heightCm: number;
  startWeight: number;
  goalWeight: number;
  diet: 'vegetarisch' | 'vegan';
}

export interface Goals {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  stepsWork: number; // Schrittziel an Arbeitstagen (Früh/Spät/Nacht)
  stepsOff: number; // Schrittziel an freien Tagen
  sleepHours: number;
}

export interface Supplement {
  id: string;
  name: string;
  dose: string;
  timing: 'morgens' | 'mittags' | 'abends';
}

export type MealSource = 'manuell' | 'foto' | 'text' | 'speisekarte' | 'rezept' | 'favorit';

export interface Meal {
  id: string;
  date: DateKey;
  time: string; // ISO-Zeitstempel
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  source: MealSource;
  note?: string;
}

export interface DayLog {
  date: DateKey;
  steps?: number;
  sleepHours?: number;
  weight?: number;
  supplements: Record<string, boolean>;
  healthSource?: 'shortcut' | 'manuell' | 'json';
  healthImportedAt?: string;
}

export type ExerciseType = 'kraft' | 'cardio';
export type WorkoutKind = 'push' | 'pull' | 'beine' | 'cardio' | 'ganzkoerper';

export interface Exercise {
  id: string;
  name: string;
  muscle: string;
  type: ExerciseType;
  category: WorkoutKind; // für Challenges (z. B. Pull-Übung)
  sets: number;
  repMin: number;
  repMax: number;
  targetRpe: number;
  increment: number; // kg-Sprung beim Progressive Overload
  startWeight: number; // kg (bei Körpergewicht: Zusatzgewicht)
  bodyweight?: boolean; // Körpergewichtsübung (Last = KG + Zusatz)
  restSec: number;
  cardioMinutes?: number; // Ziel für Cardio
  notes?: string;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  kind: WorkoutKind;
  exerciseIds: string[];
  durationMin: number;
  /** selbst erstelltes Workout */
  custom?: boolean;
}

export interface SetLog {
  weight: number;
  reps: number;
  rpe?: number;
  done: boolean;
}

export interface CardioLog {
  minutes: number;
  distanceKm?: number;
  avgHr?: number;
  kcal?: number;
}

export interface ExerciseLog {
  exerciseId: string;
  sets: SetLog[];
  cardio?: CardioLog;
}

export interface WorkoutSession {
  id: string;
  date: DateKey;
  templateId: string;
  name: string;
  kind: WorkoutKind;
  startedAt: string;
  finishedAt?: string;
  exercises: ExerciseLog[];
  bodyweight: number; // Körpergewicht zum Zeitpunkt (für KG-Übungen)
  notes?: string;
}

export interface Recipe {
  id: string;
  title: string;
  createdAt: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  minutes: number;
  appliance: string;
  diet: 'vegetarisch' | 'vegan';
  ingredients: string[];
  steps: string[];
  tip?: string;
  saved: boolean;
  source: 'ki' | 'offline';
}

export type AIProvider = 'anthropic' | 'openai';

export interface AISettings {
  provider: AIProvider;
  anthropicKey: string;
  openaiKey: string;
  anthropicModel: string;
  openaiModel: string;
}

export type HairStyle = 'glatze' | 'buzz' | 'kurz' | 'scheitel' | 'undercut' | 'locken' | 'mittel' | 'lang' | 'zopf' | 'dutt';
export type BeardStyle = 'keiner' | 'stoppeln' | 'kurz' | 'voll' | 'schnurrbart' | 'kinnbart';
export type GlassesStyle = 'keine' | 'rund' | 'eckig';

/** Wie der Avatar aussieht (unabhängig vom Fortschritt). */
export interface AvatarLook {
  skin: string;
  hairStyle: HairStyle;
  hairColor: string;
  beard: BeardStyle;
  glasses: GlassesStyle;
  eyeColor: string;
  build: 'schmal' | 'mittel' | 'breit';
  figure: 'gerade' | 'kurvig';
  shirtColor: string;
}

export interface AppSettings {
  dayStartHour: number; // Tageswechsel (für Nachtschicht), z. B. 4 = 04:00 Uhr
  restTimer: boolean;
  lastLevelSeen: number;
  lastBackupAt?: string;
  onboarded: boolean;
  avatarSkin: number; // alt: Index in SKIN_TONES (nur noch für Migration)
  avatarLook?: AvatarLook;
}

export interface AppState {
  version: 1;
  profile: Profile;
  goals: Goals;
  supplements: Supplement[];
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  weekPlan: Record<number, string | null>; // 0 = Sonntag … 6 = Samstag → templateId
  planOverrides: Record<DateKey, string | null>; // Einzeltage verschieben/streichen
  shifts: Record<DateKey, Shift>;
  defaultShift: Shift;
  days: Record<DateKey, DayLog>;
  meals: Meal[];
  favorites: Omit<Meal, 'id' | 'date' | 'time'>[];
  workouts: WorkoutSession[];
  activeWorkout: WorkoutSession | null;
  recipes: Recipe[];
  jokers: DateKey[]; // Tage, an denen der Schicht-Joker eingesetzt wurde
  questbook: { started: Record<string, DateKey>; claimed: Record<string, { date: DateKey; xp: number }> };
  ai: AISettings;
  settings: AppSettings;
}

export interface XpEntry {
  key: string;
  date: DateKey;
  amount: number;
  label: string;
  category: 'meal' | 'protein' | 'workout' | 'pb' | 'supplement' | 'steps' | 'sleep' | 'challenge' | 'streak' | 'quest';
}

export interface PRRecord {
  exerciseId: string;
  date: DateKey;
  sessionId: string;
  e1rm: number;
  weight: number;
  reps: number;
  previousBest: number;
}
