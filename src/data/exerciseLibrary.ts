import type { Exercise, WorkoutKind } from '../types';
import { DEFAULT_EXERCISES } from './defaults';

/** Muskelgruppen-Filter der Bibliothek */
export const LIB_GROUPS = ['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Beine', 'Gesäß', 'Waden', 'Bauch', 'Ganzkörper', 'Cardio'] as const;
export type LibGroup = (typeof LIB_GROUPS)[number];

/** Geräte-Filter */
export const LIB_EQUIP = ['Langhantel', 'Kurzhantel', 'Kabel', 'Maschine', 'Körpergewicht', 'Kettlebell', 'Band', 'Cardio-Gerät'] as const;
export type LibEquip = (typeof LIB_EQUIP)[number];

export interface LibraryExercise extends Exercise {
  group: LibGroup;
  equip: LibEquip;
}

type Opts = { bw?: boolean; notes?: string; muscle?: string };

/** Kraftübung: Sätze, Wdh. min–max, Ziel-RPE, Steigerung, Startgewicht, Pause */
function k(id: string, name: string, group: LibGroup, equip: LibEquip, category: WorkoutKind, sets: number, repMin: number, repMax: number, targetRpe: number, increment: number, startWeight: number, restSec: number, o: Opts = {}): LibraryExercise {
  return { id, name, muscle: o.muscle ?? group, type: 'kraft', category, sets, repMin, repMax, targetRpe, increment, startWeight, restSec, group, equip, ...(o.bw ? { bodyweight: true } : {}), ...(o.notes ? { notes: o.notes } : {}) };
}

/** Cardio-Einheit in Minuten */
function c(id: string, name: string, equip: LibEquip, minutes: number, rpe: number, notes?: string): LibraryExercise {
  return { id, name, muscle: 'Herz-Kreislauf', type: 'cardio', category: 'cardio', sets: 1, repMin: 1, repMax: 1, targetRpe: rpe, increment: 0, startWeight: 0, restSec: 0, cardioMinutes: minutes, group: 'Cardio', equip, ...(notes ? { notes } : {}) };
}

const PH = 'Gewicht pro Hantel.';
const BW = 'Gewicht = Zusatzgewicht (0 = nur Körpergewicht).';

/** Zuordnung der vorinstallierten Übungen (gleiche IDs → keine Dubletten, Historie bleibt) */
const DEFAULT_META: Record<string, [LibGroup, LibEquip]> = {
  bench: ['Brust', 'Langhantel'],
  'incline-db': ['Brust', 'Kurzhantel'],
  'ohp-db': ['Schultern', 'Kurzhantel'],
  lateral: ['Schultern', 'Kurzhantel'],
  dips: ['Trizeps', 'Körpergewicht'],
  'triceps-cable': ['Trizeps', 'Kabel'],
  pullup: ['Rücken', 'Körpergewicht'],
  'bb-row': ['Rücken', 'Langhantel'],
  'lat-pulldown': ['Rücken', 'Maschine'],
  'cable-row': ['Rücken', 'Kabel'],
  facepull: ['Schultern', 'Kabel'],
  'curl-db': ['Bizeps', 'Kurzhantel'],
  'cardio-z2': ['Cardio', 'Cardio-Gerät'],
  squat: ['Beine', 'Langhantel'],
  rdl: ['Beine', 'Langhantel'],
  'leg-press': ['Beine', 'Maschine'],
  calf: ['Waden', 'Maschine'],
};

const EXTRA: LibraryExercise[] = [
  // ---------------- Brust ----------------
  k('lib-db-bench', 'Bankdrücken (Kurzhantel)', 'Brust', 'Kurzhantel', 'push', 3, 8, 10, 8, 2, 24, 120, { notes: PH }),
  k('lib-incline-bench', 'Schrägbankdrücken (Langhantel)', 'Brust', 'Langhantel', 'push', 3, 6, 10, 8, 2.5, 50, 150, { muscle: 'Obere Brust' }),
  k('lib-decline-bench', 'Negativ-Bankdrücken', 'Brust', 'Langhantel', 'push', 3, 8, 10, 8, 2.5, 50, 120, { muscle: 'Untere Brust' }),
  k('lib-close-bench', 'Enges Bankdrücken', 'Trizeps', 'Langhantel', 'push', 3, 6, 10, 8, 2.5, 45, 150, { muscle: 'Trizeps, Brust', notes: 'Griff schulterbreit, Ellbogen nah am Körper.' }),
  k('lib-machine-chest', 'Brustpresse (Maschine)', 'Brust', 'Maschine', 'push', 3, 8, 12, 8, 5, 50, 90),
  k('lib-smith-incline', 'Schrägbankdrücken (Multipresse)', 'Brust', 'Maschine', 'push', 3, 8, 12, 8, 2.5, 40, 120, { muscle: 'Obere Brust' }),
  k('lib-db-fly', 'Fliegende (Kurzhantel)', 'Brust', 'Kurzhantel', 'push', 3, 10, 15, 8, 1, 10, 75, { notes: `${PH} Ellbogen leicht gebeugt, tiefe Dehnung.` }),
  k('lib-cable-fly', 'Cable Flys (Kabelzug)', 'Brust', 'Kabel', 'push', 3, 12, 15, 9, 2.5, 12.5, 75, { notes: 'Gewicht pro Seite.' }),
  k('lib-low-cable-fly', 'Cable Flys von unten', 'Brust', 'Kabel', 'push', 3, 12, 15, 9, 2.5, 10, 75, { muscle: 'Obere Brust', notes: 'Gewicht pro Seite.' }),
  k('lib-pec-deck', 'Butterfly (Maschine)', 'Brust', 'Maschine', 'push', 3, 10, 15, 9, 2.5, 40, 75),
  k('lib-pushup', 'Liegestütze', 'Brust', 'Körpergewicht', 'push', 3, 10, 20, 8, 2.5, 0, 75, { bw: true, notes: `${BW} Körper bleibt ein Brett.` }),
  k('lib-incline-pushup', 'Liegestütze erhöht (Hände auf Bank)', 'Brust', 'Körpergewicht', 'push', 3, 12, 20, 8, 0, 0, 60, { bw: true, notes: 'Leichtere Variante – gut zum Einstieg oder als Finisher.' }),
  k('lib-decline-pushup', 'Liegestütze (Füße erhöht)', 'Brust', 'Körpergewicht', 'push', 3, 8, 15, 8, 2.5, 0, 75, { bw: true, muscle: 'Obere Brust, Schultern', notes: BW }),
  k('lib-chest-dips', 'Dips (Brustfokus)', 'Brust', 'Körpergewicht', 'push', 3, 8, 12, 8, 2.5, 0, 120, { bw: true, notes: `${BW} Oberkörper nach vorn lehnen.` }),
  k('lib-svend', 'Svend Press (Hantelscheibe)', 'Brust', 'Kurzhantel', 'push', 3, 12, 15, 8, 2.5, 10, 60, { notes: 'Scheibe zwischen den Handflächen zusammendrücken.' }),
  k('lib-band-pushup', 'Liegestütze mit Band', 'Brust', 'Band', 'push', 3, 8, 15, 8, 0, 0, 75, { bw: true, notes: 'Band über den Rücken, Enden unter den Händen.' }),

  // ---------------- Rücken ----------------
  k('lib-chinup', 'Chin-ups (Untergriff)', 'Rücken', 'Körpergewicht', 'pull', 3, 5, 10, 8, 2.5, 0, 150, { bw: true, muscle: 'Latissimus, Bizeps', notes: BW }),
  k('lib-neutral-pullup', 'Klimmzüge (neutraler Griff)', 'Rücken', 'Körpergewicht', 'pull', 3, 5, 10, 8, 2.5, 0, 150, { bw: true, notes: BW }),
  k('lib-assisted-pullup', 'Klimmzüge (Maschine mit Unterstützung)', 'Rücken', 'Maschine', 'pull', 3, 6, 10, 8, 2.5, 30, 120, { notes: 'Gewicht = Unterstützung. Ziel: Unterstützung über die Zeit senken.' }),
  k('lib-band-pullup', 'Klimmzüge mit Band', 'Rücken', 'Band', 'pull', 3, 5, 10, 8, 0, 0, 120, { bw: true, notes: 'Dünneres Band = schwerer.' }),
  k('lib-negative-pullup', 'Negative Klimmzüge', 'Rücken', 'Körpergewicht', 'pull', 3, 4, 6, 8, 2.5, 0, 120, { bw: true, notes: 'Hochspringen, 4–5 Sek. ablassen.' }),
  k('lib-close-pulldown', 'Latziehen (enger Griff)', 'Rücken', 'Kabel', 'pull', 3, 8, 12, 8, 2.5, 50, 90),
  k('lib-single-pulldown', 'Latziehen einarmig', 'Rücken', 'Kabel', 'pull', 3, 10, 12, 8, 2.5, 20, 75, { notes: 'Gewicht pro Seite.' }),
  k('lib-straight-pulldown', 'Überzüge am Kabel (gestreckte Arme)', 'Rücken', 'Kabel', 'pull', 3, 12, 15, 8, 2.5, 25, 60, { muscle: 'Latissimus' }),
  k('lib-db-row', 'Kurzhantelrudern einarmig', 'Rücken', 'Kurzhantel', 'pull', 3, 8, 12, 8, 2, 26, 90, { notes: `${PH} Knie und Hand auf der Bank.` }),
  k('lib-chest-row', 'Rudern auf der Schrägbank (Kurzhantel)', 'Rücken', 'Kurzhantel', 'pull', 3, 8, 12, 8, 2, 20, 90, { notes: `${PH} Brust auf der Bank – schont den unteren Rücken.` }),
  k('lib-tbar-row', 'T-Bar-Rudern', 'Rücken', 'Langhantel', 'pull', 3, 8, 10, 8, 2.5, 40, 120),
  k('lib-pendlay-row', 'Pendlay-Rudern', 'Rücken', 'Langhantel', 'pull', 4, 5, 8, 8, 2.5, 50, 150, { notes: 'Jede Wdh. vom Boden, Oberkörper parallel.' }),
  k('lib-machine-row', 'Rudermaschine (Brust gestützt)', 'Rücken', 'Maschine', 'pull', 3, 8, 12, 8, 5, 45, 90),
  k('lib-wide-cable-row', 'Kabelrudern (breiter Griff)', 'Rücken', 'Kabel', 'pull', 3, 10, 12, 8, 2.5, 45, 90, { muscle: 'Oberer Rücken' }),
  k('lib-inverted-row', 'Australian Pull-ups (Rudern am Körper)', 'Rücken', 'Körpergewicht', 'pull', 3, 8, 15, 8, 2.5, 0, 90, { bw: true, notes: 'An Stange oder Ringen; flacher = schwerer.' }),
  k('lib-band-row', 'Rudern mit Band', 'Rücken', 'Band', 'pull', 3, 12, 20, 8, 0, 0, 60, { notes: 'Gewicht leer lassen oder Bandstärke notieren.' }),
  k('lib-kb-row', 'Kettlebell-Rudern', 'Rücken', 'Kettlebell', 'pull', 3, 10, 12, 8, 4, 16, 75),
  k('lib-deadlift', 'Kreuzheben (konventionell)', 'Rücken', 'Langhantel', 'pull', 3, 3, 6, 8, 5, 80, 180, { muscle: 'Rücken, Beine, Gesäß', notes: 'Stange nah am Körper, Rücken neutral. Steigerung: 5 kg.' }),
  k('lib-rack-pull', 'Rack Pulls', 'Rücken', 'Langhantel', 'pull', 3, 5, 8, 8, 5, 90, 150, { muscle: 'Oberer Rücken, Gesäß' }),
  k('lib-hyperext', 'Hyperextensions', 'Rücken', 'Maschine', 'pull', 3, 12, 15, 8, 2.5, 0, 60, { muscle: 'Unterer Rücken, Gesäß', notes: 'Gewicht = Scheibe vor der Brust.' }),
  k('lib-shrug-bb', 'Shrugs (Langhantel)', 'Rücken', 'Langhantel', 'pull', 3, 10, 15, 8, 5, 60, 60, { muscle: 'Trapez' }),
  k('lib-shrug-db', 'Shrugs (Kurzhantel)', 'Rücken', 'Kurzhantel', 'pull', 3, 10, 15, 8, 2, 26, 60, { muscle: 'Trapez', notes: PH }),
  k('lib-superman', 'Superman (Rückenstrecker)', 'Rücken', 'Körpergewicht', 'pull', 3, 12, 20, 7, 0, 0, 45, { bw: true, muscle: 'Unterer Rücken' }),

  // ---------------- Schultern ----------------
  k('lib-ohp', 'Schulterdrücken stehend (Langhantel)', 'Schultern', 'Langhantel', 'push', 4, 5, 8, 8, 2.5, 40, 150, { notes: 'Gesäß fest, Stange nah am Gesicht vorbei.' }),
  k('lib-arnold', 'Arnold Press', 'Schultern', 'Kurzhantel', 'push', 3, 8, 12, 8, 2, 14, 90, { notes: PH }),
  k('lib-machine-shoulder', 'Schulterpresse (Maschine)', 'Schultern', 'Maschine', 'push', 3, 8, 12, 8, 5, 35, 90),
  k('lib-landmine-press', 'Landmine Press', 'Schultern', 'Langhantel', 'push', 3, 8, 12, 8, 2.5, 20, 90, { notes: 'Gewicht = Scheiben auf der Stange. Schulterfreundlich.' }),
  k('lib-pike-pushup', 'Pike Push-ups', 'Schultern', 'Körpergewicht', 'push', 3, 6, 12, 8, 0, 0, 90, { bw: true, notes: 'Hüfte hoch, Kopf Richtung Boden.' }),
  k('lib-cable-lateral', 'Seitheben am Kabel', 'Schultern', 'Kabel', 'push', 3, 12, 15, 9, 1.25, 5, 60, { muscle: 'Seitliche Schulter' }),
  k('lib-machine-lateral', 'Seitheben (Maschine)', 'Schultern', 'Maschine', 'push', 3, 12, 15, 9, 2.5, 20, 60, { muscle: 'Seitliche Schulter' }),
  k('lib-lean-lateral', 'Seitheben einarmig angelehnt', 'Schultern', 'Kurzhantel', 'push', 3, 12, 15, 9, 1, 8, 60, { muscle: 'Seitliche Schulter' }),
  k('lib-band-lateral', 'Seitheben mit Band', 'Schultern', 'Band', 'push', 3, 15, 20, 9, 0, 0, 45, { muscle: 'Seitliche Schulter' }),
  k('lib-front-raise', 'Frontheben (Kurzhantel)', 'Schultern', 'Kurzhantel', 'push', 3, 10, 15, 8, 1, 8, 60, { muscle: 'Vordere Schulter', notes: PH }),
  k('lib-upright-row', 'Aufrechtes Rudern (Kabel)', 'Schultern', 'Kabel', 'push', 3, 10, 15, 8, 2.5, 25, 75, { muscle: 'Schultern, Trapez', notes: 'Weiter Griff, Ellbogen nur bis Schulterhöhe.' }),
  k('lib-reverse-fly', 'Reverse Flys (Kurzhantel)', 'Schultern', 'Kurzhantel', 'pull', 3, 12, 15, 9, 1, 6, 60, { muscle: 'Hintere Schulter', notes: PH }),
  k('lib-reverse-pec', 'Reverse Butterfly (Maschine)', 'Schultern', 'Maschine', 'pull', 3, 12, 15, 9, 2.5, 30, 60, { muscle: 'Hintere Schulter' }),
  k('lib-cable-rear', 'Hintere Schulter am Kabel (überkreuzt)', 'Schultern', 'Kabel', 'pull', 3, 12, 15, 9, 1.25, 5, 60, { muscle: 'Hintere Schulter' }),
  k('lib-band-pullapart', 'Band Pull-Aparts', 'Schultern', 'Band', 'pull', 3, 15, 25, 8, 0, 0, 45, { muscle: 'Hintere Schulter, oberer Rücken' }),
  k('lib-kb-press', 'Kettlebell-Drücken einarmig', 'Schultern', 'Kettlebell', 'push', 3, 6, 10, 8, 4, 12, 90),

  // ---------------- Bizeps ----------------
  k('lib-bb-curl', 'Langhantelcurls', 'Bizeps', 'Langhantel', 'pull', 3, 8, 12, 9, 2.5, 25, 75),
  k('lib-ez-curl', 'SZ-Curls', 'Bizeps', 'Langhantel', 'pull', 3, 8, 12, 9, 2.5, 20, 75),
  k('lib-hammer', 'Hammercurls', 'Bizeps', 'Kurzhantel', 'pull', 3, 10, 12, 9, 1, 12, 75, { muscle: 'Bizeps, Unterarm', notes: PH }),
  k('lib-incline-curl', 'Schrägbank-Curls', 'Bizeps', 'Kurzhantel', 'pull', 3, 10, 12, 9, 1, 8, 75, { notes: `${PH} Große Dehnung unten.` }),
  k('lib-preacher', 'Scottcurls (Maschine/SZ)', 'Bizeps', 'Maschine', 'pull', 3, 10, 12, 9, 2.5, 20, 75),
  k('lib-conc-curl', 'Konzentrationscurls', 'Bizeps', 'Kurzhantel', 'pull', 2, 10, 15, 9, 1, 8, 60),
  k('lib-cable-curl', 'Bizepscurls am Kabel', 'Bizeps', 'Kabel', 'pull', 3, 10, 15, 9, 2.5, 20, 60),
  k('lib-bayesian', 'Bayesian Curls (Kabel hinter dem Körper)', 'Bizeps', 'Kabel', 'pull', 3, 10, 15, 9, 1.25, 7.5, 60, { notes: 'Gewicht pro Seite.' }),
  k('lib-spider', 'Spider Curls', 'Bizeps', 'Kurzhantel', 'pull', 3, 10, 15, 9, 1, 8, 60, { notes: PH }),
  k('lib-band-curl', 'Bizepscurls mit Band', 'Bizeps', 'Band', 'pull', 3, 15, 20, 9, 0, 0, 45),
  k('lib-kb-curl', 'Kettlebell-Curls', 'Bizeps', 'Kettlebell', 'pull', 3, 10, 12, 9, 4, 12, 60),
  k('lib-reverse-curl', 'Reverse Curls (Obergriff)', 'Bizeps', 'Langhantel', 'pull', 3, 10, 15, 8, 2.5, 15, 60, { muscle: 'Unterarm, Brachialis' }),
  k('lib-wrist-curl', 'Unterarmcurls', 'Bizeps', 'Kurzhantel', 'pull', 3, 15, 20, 9, 1, 10, 45, { muscle: 'Unterarm' }),
  k('lib-farmers', 'Farmer’s Walk', 'Ganzkörper', 'Kurzhantel', 'ganzkoerper', 3, 30, 40, 8, 2, 24, 90, { muscle: 'Griff, Core, Trapez', notes: `${PH} Wdh. = Schritte.` }),

  // ---------------- Trizeps ----------------
  k('lib-rope-pushdown', 'Trizepsdrücken mit Seil', 'Trizeps', 'Kabel', 'push', 3, 10, 15, 9, 2.5, 20, 60),
  k('lib-overhead-cable', 'Überkopf-Trizepsstrecken (Kabel)', 'Trizeps', 'Kabel', 'push', 3, 10, 15, 9, 2.5, 20, 75, { notes: 'Lange Dehnung des langen Trizepskopfs.' }),
  k('lib-overhead-db', 'Überkopf-Trizepsstrecken (Kurzhantel)', 'Trizeps', 'Kurzhantel', 'push', 3, 10, 12, 9, 2, 20, 75, { notes: 'Eine Hantel mit beiden Händen.' }),
  k('lib-skullcrusher', 'French Press / Skullcrusher (SZ)', 'Trizeps', 'Langhantel', 'push', 3, 8, 12, 8, 2.5, 25, 90),
  k('lib-kickback', 'Trizeps-Kickbacks', 'Trizeps', 'Kurzhantel', 'push', 3, 12, 15, 9, 1, 6, 60, { notes: PH }),
  k('lib-cable-kickback', 'Kickbacks am Kabel', 'Trizeps', 'Kabel', 'push', 3, 12, 15, 9, 1.25, 5, 60),
  k('lib-bench-dips', 'Bankdips', 'Trizeps', 'Körpergewicht', 'push', 3, 10, 20, 8, 2.5, 0, 60, { bw: true, notes: `${BW} Scheibe auf den Oberschenkeln.` }),
  k('lib-diamond-pushup', 'Diamant-Liegestütze', 'Trizeps', 'Körpergewicht', 'push', 3, 8, 15, 8, 0, 0, 75, { bw: true }),
  k('lib-dip-machine', 'Dip-Maschine', 'Trizeps', 'Maschine', 'push', 3, 8, 12, 8, 5, 50, 90),
  k('lib-band-pushdown', 'Trizepsdrücken mit Band', 'Trizeps', 'Band', 'push', 3, 15, 20, 9, 0, 0, 45),
  k('lib-jm-press', 'JM Press', 'Trizeps', 'Langhantel', 'push', 3, 8, 10, 8, 2.5, 30, 90),

  // ---------------- Beine ----------------
  k('lib-front-squat', 'Frontkniebeugen', 'Beine', 'Langhantel', 'beine', 3, 5, 8, 8, 2.5, 50, 180, { muscle: 'Quadrizeps, Core' }),
  k('lib-goblet', 'Goblet Squats', 'Beine', 'Kurzhantel', 'beine', 3, 8, 12, 8, 2, 20, 90, { muscle: 'Quadrizeps, Gesäß', notes: 'Eine Hantel vor der Brust.' }),
  k('lib-kb-goblet', 'Goblet Squats (Kettlebell)', 'Beine', 'Kettlebell', 'beine', 3, 10, 15, 8, 4, 16, 90),
  k('lib-hack-squat', 'Hackenschmidt-Kniebeugen', 'Beine', 'Maschine', 'beine', 3, 8, 12, 8, 5, 60, 120, { muscle: 'Quadrizeps' }),
  k('lib-smith-squat', 'Kniebeugen (Multipresse)', 'Beine', 'Maschine', 'beine', 3, 8, 12, 8, 2.5, 50, 120),
  k('lib-pendulum', 'Pendel-Kniebeuge', 'Beine', 'Maschine', 'beine', 3, 8, 12, 8, 5, 40, 120, { muscle: 'Quadrizeps' }),
  k('lib-bss', 'Bulgarian Split Squats', 'Beine', 'Kurzhantel', 'beine', 3, 8, 12, 8, 2, 12, 90, { muscle: 'Quadrizeps, Gesäß', notes: `${PH} Wdh. pro Bein.` }),
  k('lib-lunge', 'Ausfallschritte (Kurzhantel)', 'Beine', 'Kurzhantel', 'beine', 3, 10, 12, 8, 2, 14, 90, { notes: `${PH} Wdh. pro Bein.` }),
  k('lib-walking-lunge', 'Walking Lunges', 'Beine', 'Kurzhantel', 'beine', 3, 10, 16, 8, 2, 12, 90, { notes: `${PH} Wdh. = Schritte gesamt.` }),
  k('lib-reverse-lunge', 'Ausfallschritte rückwärts', 'Beine', 'Körpergewicht', 'beine', 3, 10, 15, 7, 2.5, 0, 75, { bw: true, notes: 'Knieschonend. Wdh. pro Bein.' }),
  k('lib-stepup', 'Step-ups (Kurzhantel)', 'Beine', 'Kurzhantel', 'beine', 3, 8, 12, 8, 2, 12, 90, { muscle: 'Quadrizeps, Gesäß', notes: `${PH} Wdh. pro Bein.` }),
  k('lib-bw-squat', 'Kniebeugen ohne Gewicht', 'Beine', 'Körpergewicht', 'beine', 3, 15, 25, 7, 0, 0, 60, { bw: true }),
  k('lib-jump-squat', 'Sprungkniebeugen', 'Beine', 'Körpergewicht', 'beine', 3, 8, 12, 8, 0, 0, 75, { bw: true, notes: 'Weich landen.' }),
  k('lib-wall-sit', 'Wandsitzen', 'Beine', 'Körpergewicht', 'beine', 3, 30, 60, 8, 0, 0, 60, { bw: true, notes: 'Wdh. = Sekunden.' }),
  k('lib-leg-ext', 'Beinstrecker', 'Beine', 'Maschine', 'beine', 3, 10, 15, 9, 2.5, 40, 75, { muscle: 'Quadrizeps' }),
  k('lib-sissy', 'Sissy Squats', 'Beine', 'Körpergewicht', 'beine', 3, 8, 15, 8, 0, 0, 75, { bw: true, muscle: 'Quadrizeps' }),
  k('lib-lying-curl', 'Beinbeuger liegend', 'Beine', 'Maschine', 'beine', 3, 10, 12, 9, 2.5, 35, 75, { muscle: 'Hamstrings' }),
  k('lib-seated-curl', 'Beinbeuger sitzend', 'Beine', 'Maschine', 'beine', 3, 10, 12, 9, 2.5, 40, 75, { muscle: 'Hamstrings' }),
  k('lib-nordic', 'Nordic Curls', 'Beine', 'Körpergewicht', 'beine', 3, 4, 8, 8, 0, 0, 120, { bw: true, muscle: 'Hamstrings', notes: 'Langsam absenken, mit den Händen abfangen.' }),
  k('lib-db-rdl', 'Rumänisches Kreuzheben (Kurzhantel)', 'Beine', 'Kurzhantel', 'beine', 3, 8, 12, 8, 2, 22, 120, { muscle: 'Hamstrings, Gesäß', notes: PH }),
  k('lib-single-rdl', 'Einbeiniges Kreuzheben (Kurzhantel)', 'Beine', 'Kurzhantel', 'beine', 3, 8, 12, 8, 2, 14, 90, { muscle: 'Hamstrings, Gesäß, Balance', notes: 'Wdh. pro Bein.' }),
  k('lib-good-morning', 'Good Mornings', 'Beine', 'Langhantel', 'beine', 3, 8, 12, 7, 2.5, 30, 120, { muscle: 'Hamstrings, unterer Rücken' }),
  k('lib-sumo-dl', 'Sumo-Kreuzheben', 'Beine', 'Langhantel', 'beine', 3, 4, 6, 8, 5, 80, 180, { muscle: 'Beine, Gesäß, Adduktoren' }),
  k('lib-trapbar', 'Trap-Bar-Kreuzheben', 'Beine', 'Langhantel', 'beine', 3, 5, 8, 8, 5, 80, 150, { muscle: 'Beine, Gesäß, Rücken' }),
  k('lib-adductor', 'Adduktorenmaschine', 'Beine', 'Maschine', 'beine', 3, 12, 15, 9, 5, 40, 60, { muscle: 'Adduktoren' }),
  k('lib-leg-press-single', 'Beinpresse einbeinig', 'Beine', 'Maschine', 'beine', 3, 10, 12, 8, 5, 50, 90, { notes: 'Wdh. pro Bein.' }),

  // ---------------- Gesäß ----------------
  k('lib-hip-thrust', 'Hip Thrusts (Langhantel)', 'Gesäß', 'Langhantel', 'beine', 3, 8, 12, 8, 5, 60, 120, { notes: 'Kinn zur Brust, oben 1 Sek. halten.' }),
  k('lib-glute-bridge', 'Glute Bridge', 'Gesäß', 'Körpergewicht', 'beine', 3, 12, 20, 8, 2.5, 0, 60, { bw: true, notes: `${BW} Scheibe auf der Hüfte.` }),
  k('lib-single-bridge', 'Glute Bridge einbeinig', 'Gesäß', 'Körpergewicht', 'beine', 3, 10, 15, 8, 0, 0, 60, { bw: true, notes: 'Wdh. pro Bein.' }),
  k('lib-hip-thrust-machine', 'Hip-Thrust-Maschine', 'Gesäß', 'Maschine', 'beine', 3, 8, 12, 8, 5, 60, 90),
  k('lib-cable-kickback-glute', 'Glute Kickbacks am Kabel', 'Gesäß', 'Kabel', 'beine', 3, 12, 15, 9, 1.25, 10, 60, { notes: 'Wdh. pro Bein.' }),
  k('lib-abductor', 'Abduktorenmaschine', 'Gesäß', 'Maschine', 'beine', 3, 12, 20, 9, 5, 40, 60, { muscle: 'Gesäß (seitlich)' }),
  k('lib-band-walk', 'Seitliches Gehen mit Miniband', 'Gesäß', 'Band', 'beine', 3, 15, 20, 8, 0, 0, 45, { notes: 'Wdh. = Schritte pro Seite.' }),
  k('lib-kb-swing', 'Kettlebell Swings', 'Gesäß', 'Kettlebell', 'ganzkoerper', 4, 15, 20, 8, 4, 16, 75, { muscle: 'Gesäß, Hamstrings, Ganzkörper', notes: 'Hüftstreckung, nicht aus den Armen.' }),
  k('lib-cable-pullthrough', 'Pull-Through am Kabel', 'Gesäß', 'Kabel', 'beine', 3, 12, 15, 8, 2.5, 25, 75, { muscle: 'Gesäß, Hamstrings' }),

  // ---------------- Waden ----------------
  k('lib-seated-calf', 'Wadenheben sitzend', 'Waden', 'Maschine', 'beine', 3, 12, 20, 9, 2.5, 30, 60),
  k('lib-legpress-calf', 'Wadenheben an der Beinpresse', 'Waden', 'Maschine', 'beine', 3, 12, 20, 9, 5, 80, 60),
  k('lib-single-calf', 'Wadenheben einbeinig (Kurzhantel)', 'Waden', 'Kurzhantel', 'beine', 3, 10, 15, 9, 2, 10, 60, { notes: 'Auf einer Stufe, volle Dehnung. Wdh. pro Bein.' }),
  k('lib-bw-calf', 'Wadenheben auf der Treppe', 'Waden', 'Körpergewicht', 'beine', 3, 15, 25, 9, 0, 0, 45, { bw: true }),
  k('lib-tibialis', 'Tibialis Raises', 'Waden', 'Körpergewicht', 'beine', 2, 15, 25, 8, 0, 0, 45, { bw: true, muscle: 'Schienbeinmuskel' }),

  // ---------------- Bauch / Core ----------------
  k('lib-plank', 'Unterarmstütz (Plank)', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 30, 60, 8, 0, 0, 60, { bw: true, muscle: 'Core', notes: 'Wdh. = Sekunden.' }),
  k('lib-side-plank', 'Seitstütz', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 20, 45, 8, 0, 0, 45, { bw: true, muscle: 'Seitliche Bauchmuskeln', notes: 'Wdh. = Sekunden pro Seite.' }),
  k('lib-hanging-raise', 'Beinheben hängend', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 8, 15, 8, 0, 0, 75, { bw: true, notes: 'Becken einrollen, nicht schwingen.' }),
  k('lib-captains-chair', 'Knieheben am Dip-Barren', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 10, 15, 8, 0, 0, 60, { bw: true }),
  k('lib-cable-crunch', 'Kabel-Crunches kniend', 'Bauch', 'Kabel', 'ganzkoerper', 3, 10, 15, 9, 2.5, 30, 60),
  k('lib-crunch', 'Crunches', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 15, 25, 8, 0, 0, 45, { bw: true }),
  k('lib-ab-machine', 'Bauchmaschine', 'Bauch', 'Maschine', 'ganzkoerper', 3, 10, 15, 9, 2.5, 30, 60),
  k('lib-ab-wheel', 'Ab Wheel Rollouts', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 6, 12, 8, 0, 0, 75, { bw: true, notes: 'Erst kniend, Rücken nicht durchhängen lassen.' }),
  k('lib-dead-bug', 'Dead Bugs', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 10, 16, 7, 0, 0, 45, { bw: true, notes: 'Lendenwirbel bleibt am Boden.' }),
  k('lib-russian-twist', 'Russian Twists', 'Bauch', 'Kurzhantel', 'ganzkoerper', 3, 16, 24, 8, 1, 6, 45, { muscle: 'Seitliche Bauchmuskeln', notes: 'Wdh. = Drehungen gesamt.' }),
  k('lib-pallof', 'Pallof Press', 'Bauch', 'Kabel', 'ganzkoerper', 3, 10, 12, 7, 1.25, 10, 45, { muscle: 'Core (Anti-Rotation)', notes: 'Wdh. pro Seite.' }),
  k('lib-woodchop', 'Holzhacker am Kabel', 'Bauch', 'Kabel', 'ganzkoerper', 3, 10, 12, 8, 1.25, 12.5, 45, { muscle: 'Seitliche Bauchmuskeln', notes: 'Wdh. pro Seite.' }),
  k('lib-mountain', 'Mountain Climbers', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 20, 40, 8, 0, 0, 45, { bw: true, notes: 'Wdh. = Beinwechsel.' }),
  k('lib-hollow', 'Hollow Hold', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 20, 40, 8, 0, 0, 45, { bw: true, notes: 'Wdh. = Sekunden.' }),
  k('lib-reverse-crunch', 'Reverse Crunches', 'Bauch', 'Körpergewicht', 'ganzkoerper', 3, 12, 20, 8, 0, 0, 45, { bw: true }),
  k('lib-band-crunch', 'Crunches mit Band', 'Bauch', 'Band', 'ganzkoerper', 3, 15, 20, 8, 0, 0, 45),

  // ---------------- Ganzkörper ----------------
  k('lib-thruster', 'Thrusters (Kurzhantel)', 'Ganzkörper', 'Kurzhantel', 'ganzkoerper', 3, 8, 12, 8, 2, 12, 90, { notes: `${PH} Kniebeuge + Drücken in einer Bewegung.` }),
  k('lib-burpee', 'Burpees', 'Ganzkörper', 'Körpergewicht', 'ganzkoerper', 3, 8, 15, 8, 0, 0, 60, { bw: true }),
  k('lib-clean-press', 'Clean & Press (Kurzhantel)', 'Ganzkörper', 'Kurzhantel', 'ganzkoerper', 3, 6, 10, 8, 2, 14, 90, { notes: PH }),
  k('lib-power-clean', 'Umsetzen (Power Clean)', 'Ganzkörper', 'Langhantel', 'ganzkoerper', 4, 3, 5, 7, 2.5, 40, 150, { notes: 'Technik vor Gewicht.' }),
  k('lib-turkish', 'Turkish Get-up', 'Ganzkörper', 'Kettlebell', 'ganzkoerper', 3, 2, 4, 7, 4, 8, 90, { notes: 'Wdh. pro Seite, langsam.' }),
  k('lib-kb-clean', 'Kettlebell Clean & Press', 'Ganzkörper', 'Kettlebell', 'ganzkoerper', 3, 6, 10, 8, 4, 12, 90, { notes: 'Wdh. pro Seite.' }),
  k('lib-kb-snatch', 'Kettlebell Snatch', 'Ganzkörper', 'Kettlebell', 'ganzkoerper', 3, 8, 12, 8, 4, 12, 90, { notes: 'Wdh. pro Seite.' }),
  k('lib-man-maker', 'Man Makers', 'Ganzkörper', 'Kurzhantel', 'ganzkoerper', 3, 5, 8, 8, 2, 10, 90, { notes: PH }),
  k('lib-sled-push', 'Schlitten schieben', 'Ganzkörper', 'Maschine', 'ganzkoerper', 4, 20, 30, 8, 10, 40, 120, { notes: 'Gewicht = Zusatzgewicht, Wdh. = Meter.' }),
  k('lib-battle-rope', 'Battle Ropes', 'Ganzkörper', 'Cardio-Gerät', 'ganzkoerper', 4, 20, 40, 8, 0, 0, 60, { bw: true, notes: 'Wdh. = Sekunden.' }),
  k('lib-box-jump', 'Box Jumps', 'Ganzkörper', 'Körpergewicht', 'ganzkoerper', 3, 5, 8, 7, 0, 0, 90, { bw: true, notes: 'Runter steigen, nicht springen.' }),

  // ---------------- Cardio ----------------
  c('lib-treadmill-walk', 'Laufband – zügiges Gehen mit Steigung', 'Cardio-Gerät', 30, 5, '10–12 % Steigung, 5–6 km/h. Gelenkschonend, super nach Schichten.'),
  c('lib-run', 'Laufen (locker)', 'Körpergewicht', 30, 6, 'Unterhaltungstempo.'),
  c('lib-intervals', 'Intervalle (Laufband/Rad)', 'Cardio-Gerät', 20, 8, 'z. B. 8× 30 Sek. schnell / 90 Sek. locker, plus Auf- und Abwärmen.'),
  c('lib-bike', 'Ergometer / Spinning', 'Cardio-Gerät', 40, 6),
  c('lib-crosstrainer', 'Crosstrainer', 'Cardio-Gerät', 40, 6),
  c('lib-rower', 'Rudergerät', 'Cardio-Gerät', 20, 7, 'Beine – Rücken – Arme, zurück in umgekehrter Reihenfolge.'),
  c('lib-stairs', 'Stepper / Treppensteiger', 'Cardio-Gerät', 20, 7),
  c('lib-swim', 'Schwimmen', 'Körpergewicht', 30, 6),
  c('lib-cycling', 'Radfahren draußen', 'Cardio-Gerät', 45, 5),
  c('lib-walk', 'Spaziergang', 'Körpergewicht', 45, 3, 'Zählt für Schritte und Erholung.'),
  c('lib-hiit', 'HIIT-Zirkel (Körpergewicht)', 'Körpergewicht', 20, 8, 'z. B. 40 Sek. Belastung / 20 Sek. Pause.'),
  c('lib-jump-rope', 'Seilspringen', 'Körpergewicht', 15, 7),
  c('lib-assault-bike', 'Air Bike', 'Cardio-Gerät', 15, 8),
  c('lib-mobility', 'Mobility / Dehnen', 'Körpergewicht', 15, 3, 'Hüfte, Brustwirbelsäule, Schultern.'),
  c('lib-yoga', 'Yoga', 'Körpergewicht', 30, 4),
];

export const EXERCISE_LIBRARY: LibraryExercise[] = [
  ...DEFAULT_EXERCISES.filter((e) => DEFAULT_META[e.id]).map((e) => ({ ...e, group: DEFAULT_META[e.id][0], equip: DEFAULT_META[e.id][1] })),
  ...EXTRA,
];

const BY_ID = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]));
export const libraryExercise = (id: string) => BY_ID.get(id);

/** Kopie für den Speicher (ohne Filter-Metadaten) */
export function toStoredExercise(lib: LibraryExercise): Exercise {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { group, equip, ...ex } = lib;
  return { ...ex };
}

/** Eigene Übungen grob einer Gruppe zuordnen (für Filter in der Bibliothek) */
export function guessGroup(ex: Exercise): LibGroup | undefined {
  if (ex.type === 'cardio') return 'Cardio';
  const m = `${ex.muscle} ${ex.name}`.toLowerCase();
  const map: [RegExp, LibGroup][] = [
    [/brust|bank|chest/, 'Brust'],
    [/rücken|lat|ruder|klimm|trapez/, 'Rücken'],
    [/schulter|delt|seitheben/, 'Schultern'],
    [/bizeps|curl/, 'Bizeps'],
    [/trizeps|dip/, 'Trizeps'],
    [/gesäß|glute|hip/, 'Gesäß'],
    [/wade|calf/, 'Waden'],
    [/bauch|core|plank|crunch/, 'Bauch'],
    [/bein|quad|ham|squat|knie/, 'Beine'],
  ];
  return map.find(([re]) => re.test(m))?.[1];
}

/** Normalisierte Suche (Umlaute/Groß-/Kleinschreibung egal) */
export function normSearch(s: string) {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9 ]/g, ' ');
}
