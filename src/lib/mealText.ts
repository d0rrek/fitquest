import { parseNumber } from './util';

/**
 * Liest Nährwerte aus Text, den z. B. Gemini oder ChatGPT geschrieben hat – ganz ohne KI.
 *
 * Erkennt u. a.:
 *  • "Kartoffeln, gebacken (235 g): ~219 kcal | ~5 g Protein | ~47 g Kohlenhydrate | ~0 g Fett"
 *  • Markdown (**fett**, Aufzählungen, Tabellen) und das, was beim Kopieren aus einer App übrig bleibt
 *  • Werte auf mehreren Zeilen ("Skyr (250 g)" / "158 kcal" / "27 g Protein")
 *  • Tagesstand-Tabellen ("Kalorien | ~1.259 kcal | 2.500 kcal") → als Tagessumme, nicht als Mahlzeit
 */

export interface ParsedMacros {
  kcal?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
}
export interface ParsedFood extends ParsedMacros {
  name: string;
  amount: string;
}
export interface ParsedNutrition {
  items: ParsedFood[];
  /** Tagesstand ("Bisher erreicht", "Zwischenstand", Tabelle mit Kalorien/Protein/…) */
  dayTotal?: ParsedMacros;
  /** "Gesamt"/"Summe" einer Mahlzeit – nur genutzt, wenn keine Einzelposten gefunden wurden */
  mealTotal?: ParsedMacros;
  /** Überschrift wie "Mittagessen", falls erkennbar */
  title?: string;
}

const NUM = String.raw`(\d{1,3}(?:[.\s]\d{3})+|\d+(?:[.,]\d+)?)`;
const KCAL_RE = new RegExp(`${NUM}\\s*(?:kcal|kalorien|cal\\b)`, 'i');
const KCAL_LABEL_RE = new RegExp(`(?:kalorien|energie|kcal)\\s*[:=]?\\s*${NUM}`, 'i');
const MACRO_RES: Record<'protein' | 'carbs' | 'fat', RegExp[]> = {
  protein: [new RegExp(`${NUM}\\s*g\\s*(?:protein|eiweiß|eiweiss|\\bp\\b)`, 'i'), new RegExp(`(?:protein|eiweiß|eiweiss)\\s*[:=]?\\s*${NUM}\\s*g?`, 'i')],
  carbs: [new RegExp(`${NUM}\\s*g\\s*(?:kohlenhydrate|kohlenhydraten|\\bkh\\b|carbs?)`, 'i'), new RegExp(`(?:kohlenhydrate|\\bkh\\b|carbs?)\\s*[:=]?\\s*${NUM}\\s*g?`, 'i')],
  fat: [new RegExp(`${NUM}\\s*g\\s*(?:fett|fette|fat|\\bf\\b)`, 'i'), new RegExp(`(?:fett|fette|fat)\\s*[:=]?\\s*${NUM}\\s*g?`, 'i')],
};

const METRIC_LABELS: Record<string, keyof ParsedMacros> = {
  kalorien: 'kcal',
  energie: 'kcal',
  kcal: 'kcal',
  protein: 'protein',
  eiweiß: 'protein',
  eiweiss: 'protein',
  kohlenhydrate: 'carbs',
  kh: 'carbs',
  carbs: 'carbs',
  fett: 'fat',
  fette: 'fat',
  fat: 'fat',
};
const DAY_RE = /bisher|zwischenstand|tagesstand|tagesbilanz|heute insgesamt|tagessumme|stand heute|aktueller stand/i;
const MEAL_TOTAL_RE = /^(?:gesamt|summe|insgesamt|total|zusammen)\b/i;
/** "Abendbrot gesamt", "Summe Frühstück", "Mittag insgesamt" – Summenwort irgendwo im (kurzen) Namen */
const NAMED_TOTAL_RE = /(?:^|[\s(–-])(?:gesamt|summe|insgesamt|total|zusammen)(?:$|[\s):])/i;
const SKIP_RE = /tagesziel|^ziel\b|übrig|verbleibend|noch offen|restbudget|^kennzahl/i;
const MEAL_TITLE_RE = /(frühstück|mittagessen|mittag|abendessen|abendbrot|snack|zwischenmahlzeit|nachtisch|dessert|pre-?workout|post-?workout)/i;

function toNum(raw: string, kind: 'int' | 'decimal'): number | undefined {
  const n = parseNumber(raw.replace(/\s/g, kind === 'int' ? '' : ' ').trim(), kind);
  return n != null && Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Markdown & Deko entfernen, Zeile normalisieren. */
function clean(line: string): string {
  return line
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*(?:[-*•◦○▪►–]|\d+[.)])\s+/, '')
    .replace(/^#+\s*/, '')
    .replace(/[~≈]|\bca\.\s?|\bcirca\s|\betwa\s/gi, '')
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMacros(s: string): ParsedMacros {
  const out: ParsedMacros = {};
  const k = s.match(KCAL_RE) ?? s.match(KCAL_LABEL_RE);
  if (k) out.kcal = toNum(k[1], 'int');
  for (const key of ['protein', 'carbs', 'fat'] as const) {
    for (const re of MACRO_RES[key]) {
      const m = s.match(re);
      if (m) {
        out[key] = toNum(m[1], 'decimal');
        break;
      }
    }
  }
  return out;
}

const hasAny = (m: ParsedMacros) => m.kcal != null || m.protein != null || m.carbs != null || m.fat != null;
const macroCount = (m: ParsedMacros) => [m.protein, m.carbs, m.fat].filter((v) => v != null).length;

/** Name & Menge aus dem Teil vor den Zahlen. */
function splitName(s: string): { name: string; amount: string } {
  let head = s;
  const colon = s.indexOf(':');
  if (colon > 0) head = s.slice(0, colon);
  else {
    const kcalAt = s.search(new RegExp(`${NUM}\\s*(?:kcal|kalorien)`, 'i'));
    const firstNum = kcalAt > 0 ? kcalAt : s.search(new RegExp(`${NUM}\\s*g\\s*(?:protein|eiweiß|eiweiss|kohlenhydrate|kh|carbs|fett|fat)`, 'i'));
    if (firstNum > 0) head = s.slice(0, firstNum);
  }
  head = head.replace(/[|–—=,-]+\s*$/, '').trim();
  let amount = '';
  const par = head.match(/\(([^)]*\d[^)]*)\)\s*$/);
  if (par) {
    amount = par[1].trim();
    head = head.slice(0, par.index).trim();
  } else {
    const tail = head.match(/^(.*?)\s+(\d+(?:[.,]\d+)?\s*(?:g|ml|kg|l|stk\.?|stück|el|tl)\b\.?)\s*$/i);
    const lead = tail ? null : head.match(/^(\d+(?:[.,]\d+)?\s*(?:g|ml|kg|l|stk\.?|stück|el|tl|scheiben?|portion(?:en)?)\b)\s*(.*)$/i);
    if (tail && tail[1]) {
      amount = tail[2];
      head = tail[1];
    } else if (lead && lead[2]) {
      amount = lead[1];
      head = lead[2];
    }
  }
  return { name: head.replace(/^(?:neu|eintrag|\+)\s*:?\s*/i, '').trim(), amount };
}

/** Zellen einer Markdown- oder Tab-Tabelle, sonst null. */
function tableCells(raw: string): string[] | null {
  if (raw.includes('|') && /^\s*\|/.test(raw)) return raw.split('|').map((c) => c.trim()).filter((c, i, a) => !(c === '' && (i === 0 || i === a.length - 1)));
  if (raw.includes('\t')) return raw.split('\t').map((c) => c.trim());
  return null;
}

function metricOf(label: string): keyof ParsedMacros | undefined {
  return METRIC_LABELS[clean(label).toLowerCase().replace(/[:\s]+$/, '')];
}

export function parseNutritionText(input: string): ParsedNutrition {
  const lines = input.replace(/\r/g, '').split('\n');
  const candidates: { food: ParsedFood; structured: boolean; prose: boolean }[] = [];
  const dayTotal: ParsedMacros = {};
  let mealTotal: ParsedMacros | undefined;
  let title: string | undefined;
  let pendingName: { name: string; amount: string } | null = null;
  let pendingMetric: keyof ParsedMacros | null = null;
  let last: ParsedFood | null = null; // für Werte auf Folgezeilen

  const setTotal = (key: keyof ParsedMacros, text: string) => {
    if (dayTotal[key] != null) return;
    const v = key === 'kcal' ? extractMacros(text).kcal ?? toNum((text.match(new RegExp(NUM)) ?? [])[1] ?? '', 'int') : toNum((clean(text).match(new RegExp(NUM)) ?? [])[1] ?? '', 'decimal');
    if (v != null) dayTotal[key] = v;
  };

  for (const raw of lines) {
    if (!raw.trim()) continue;
    // Tabellen
    const cells = tableCells(raw);
    if (cells) {
      if (cells.every((c) => /^:?-{2,}:?$/.test(c) || c === '')) continue;
      const metric = metricOf(cells[0] ?? '');
      if (metric) {
        const valueCell = cells.slice(1).find((c) => /\d/.test(c));
        if (valueCell) setTotal(metric, valueCell);
        last = null;
        continue;
      }
      // Tabelle mit Lebensmitteln: alle Zellen zu einer Zeile zusammenfügen
      const joined = cells.join(' | ');
      if (!/\d/.test(joined)) continue; // Kopfzeile
      processLine(joined);
      continue;
    }
    processLine(raw);
  }

  function processLine(raw: string) {
    const line = clean(raw);
    if (!line) return;
    const macros = extractMacros(line);
    const lower = line.toLowerCase();

    // Kennzahl allein in einer Zeile (aus gerenderter Tabelle kopiert): Wert folgt in der nächsten Zeile
    const metricOnly = metricOf(line);
    if (metricOnly && !/\d/.test(line)) {
      pendingMetric = metricOnly;
      pendingName = null;
      last = null;
      return;
    }
    // Kennzahl + Wert in einer Zeile: "Kalorien ~1.259 kcal 2.500 kcal" / "Protein: 76 g"
    const leadMetric = line.match(/^(kalorien|energie|protein|eiweiß|eiweiss|kohlenhydrate|kh|fett|fette)\s*[:|=]?\s*(\d.*)$/i);
    if (leadMetric) {
      const key = METRIC_LABELS[leadMetric[1].toLowerCase()];
      const value = extractMacros(`${leadMetric[1]} ${leadMetric[2]}`)[key] ?? toNum((leadMetric[2].match(new RegExp(NUM)) ?? [])[1] ?? '', key === 'kcal' ? 'int' : 'decimal');
      // Untereinander stehende Werte eines Lebensmittels ("Tofu (200 g)" / "Kalorien: 240 kcal" / "Protein: 30 g")
      if (pendingName?.name && value != null) {
        const food: ParsedFood = { ...pendingName, [key]: value };
        candidates.push({ food, structured: true, prose: false });
        last = food;
        pendingName = null;
        return;
      }
      if (last && last[key] == null && value != null) {
        last[key] = value;
        return;
      }
      setTotal(key, leadMetric[2]);
      last = null;
      return;
    }
    if (pendingMetric) {
      if (/^\d|^[\d.,\s]+(?:kcal|g)\b/i.test(line)) {
        setTotal(pendingMetric, line);
        pendingMetric = null;
        return;
      }
      pendingMetric = null;
    }
    // Zielwert-Zeilen ("2.500 kcal" direkt nach einem Tageswert) ignorieren
    if (SKIP_RE.test(lower)) {
      last = null;
      return;
    }

    if (!hasAny(macros)) {
      // Überschrift / Name ohne Werte
      const t = line.match(MEAL_TITLE_RE);
      if (t && line.length < 60) title = t[1][0].toUpperCase() + t[1].slice(1).toLowerCase();
      if (line.length <= 70 && !/[.!?]$/.test(line) && !DAY_RE.test(lower)) pendingName = splitName(line);
      else pendingName = null;
      last = null;
      return;
    }

    // Tagesstand oder Mahlzeit-Summe
    if (DAY_RE.test(lower)) {
      for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) if (macros[k] != null && dayTotal[k] == null) dayTotal[k] = macros[k];
      last = null;
      return;
    }
    const { name, amount } = splitName(line);
    if (MEAL_TOTAL_RE.test(name) || MEAL_TOTAL_RE.test(lower) || NAMED_TOTAL_RE.test(name)) {
      mealTotal = { ...(mealTotal ?? {}), ...macros };
      last = null;
      return;
    }

    // Werte ohne Namen → an vorherigen Namen oder vorherigen Posten hängen
    const nameless = !name.replace(/\d+(?:[.,]\d+)?|kcal|kalorien|protein|eiweiß|eiweiss|kohlenhydrate|\bkh\b|fette?|\bg\b|[|,.:~\s-]/gi, '');
    if (nameless) {
      if (pendingName && pendingName.name) {
        const food: ParsedFood = { ...pendingName, ...macros };
        candidates.push({ food, structured: macroCount(macros) > 0 || macros.kcal != null, prose: false });
        last = food;
        pendingName = null;
        return;
      }
      if (last) {
        for (const k of ['kcal', 'protein', 'carbs', 'fat'] as const) if (last[k] == null && macros[k] != null) last[k] = macros[k];
        return;
      }
      return;
    }

    const sentence = /[.!?](\s|$)/.test(line.replace(/\d[.,]\d/g, '0'));
    // Erklärsätze der KI ("Damit liegst du bei rund 1.768 kcal …") sind keine Lebensmittel
    const chatty = /\b(du|dich|dir|dein\w*|damit|liegst|hast|hättest|wärst|insgesamt|rund)\b/i.test(line);
    const prose = line.length > 110 || (sentence && (macroCount(macros) === 0 || chatty));
    const food: ParsedFood = { name, amount, ...macros };
    candidates.push({ food, structured: macroCount(macros) > 0, prose });
    last = food;
    pendingName = null;
  }

  // Fließtext-Sätze ("… liegen sie bei etwa 219 kcal.") nur nutzen, wenn es nichts Strukturiertes gibt
  const anyStructured = candidates.some((c) => c.structured && !c.prose);
  const items = candidates
    .filter((c) => !c.prose && (!anyStructured || c.structured || (c.food.kcal != null && c.food.name.length <= 60)))
    .map((c) => c.food)
    .filter((f) => f.kcal != null || macroCount(f) >= 2);

  return {
    items,
    dayTotal: hasAny(dayTotal) ? dayTotal : undefined,
    mealTotal: mealTotal && hasAny(mealTotal) ? mealTotal : undefined,
    title,
  };
}

/** Fehlende kcal aus Makros schätzen (4/4/9). */
export function completeMacros(m: ParsedMacros): { kcal: number; protein: number; carbs: number; fat: number } {
  const protein = m.protein ?? 0;
  const carbs = m.carbs ?? 0;
  const fat = m.fat ?? 0;
  const kcal = m.kcal ?? Math.round(protein * 4 + carbs * 4 + fat * 9);
  return { kcal: Math.round(kcal), protein: Math.round(protein * 10) / 10, carbs: Math.round(carbs * 10) / 10, fat: Math.round(fat * 10) / 10 };
}
