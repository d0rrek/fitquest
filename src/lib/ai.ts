import type Anthropic from '@anthropic-ai/sdk';
import type { AISettings, Recipe } from '../types';
import type { PreparedImage } from './image';
import { uid } from './util';

// ---------------------------------------------------------------------------
// Öffentliche Ergebnis-Typen
// ---------------------------------------------------------------------------
export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}
export interface MealItem extends Macros {
  name: string;
  amount: string;
}
export interface MealEstimate {
  name: string;
  items: MealItem[];
  total: Macros;
  confidence: 'niedrig' | 'mittel' | 'hoch';
  notes: string;
}
export interface MenuDish extends Macros {
  name: string;
  description: string;
  vegetarian: boolean;
  vegan: boolean;
  fit_score: number;
  reason: string;
  tweak: string;
}
export interface MenuAnalysis {
  summary: string;
  dishes: MenuDish[];
}

export class AIError extends Error {}

// ---------------------------------------------------------------------------
// JSON-Schemas (Structured Outputs → garantiert valides JSON)
// ---------------------------------------------------------------------------
const macroProps = {
  kcal: { type: 'number', description: 'Kilokalorien' },
  protein: { type: 'number', description: 'Protein in Gramm' },
  carbs: { type: 'number', description: 'Kohlenhydrate in Gramm' },
  fat: { type: 'number', description: 'Fett in Gramm' },
} as const;
const macroRequired = ['kcal', 'protein', 'carbs', 'fat'];

const MEAL_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'items', 'total', 'confidence', 'notes'],
  properties: {
    name: { type: 'string', description: 'Kurzer deutscher Name der Mahlzeit' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'amount', ...macroRequired],
        properties: { name: { type: 'string' }, amount: { type: 'string', description: 'Geschätzte Menge, z. B. "150 g"' }, ...macroProps },
      },
    },
    total: { type: 'object', additionalProperties: false, required: macroRequired, properties: macroProps },
    confidence: { type: 'string', enum: ['niedrig', 'mittel', 'hoch'] },
    notes: { type: 'string', description: 'Kurze Hinweise zu Unsicherheiten (z. B. Öl, Saucen), max. 2 Sätze' },
  },
};

const MENU_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'dishes'],
  properties: {
    summary: { type: 'string', description: 'Eine kurze Empfehlung (1–2 Sätze), welches Gericht am besten passt' },
    dishes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'description', ...macroRequired, 'vegetarian', 'vegan', 'fit_score', 'reason', 'tweak'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string', description: 'Kurze Beschreibung laut Karte' },
          ...macroProps,
          vegetarian: { type: 'boolean' },
          vegan: { type: 'boolean' },
          fit_score: { type: 'integer', description: 'Passung zu Zielen und Rest-Makros, 1 (schlecht) bis 10 (perfekt)' },
          reason: { type: 'string', description: 'Warum dieser Score, 1 Satz' },
          tweak: { type: 'string', description: 'Bestell-Tipp, z. B. "Extra Tofu, Dressing separat" – oder leer' },
        },
      },
    },
  },
};

const RECIPE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['recipes'],
  properties: {
    recipes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', ...macroRequired, 'minutes', 'appliance', 'diet', 'ingredients', 'steps', 'tip'],
        properties: {
          title: { type: 'string' },
          ...macroProps,
          minutes: { type: 'integer', description: 'Gesamtzeit in Minuten' },
          appliance: { type: 'string', description: 'z. B. Airfryer, Mikrowelle, Ohne Kochen' },
          diet: { type: 'string', enum: ['vegetarisch', 'vegan'] },
          ingredients: { type: 'array', items: { type: 'string' }, description: 'Mit Mengenangaben für 1 Portion' },
          steps: { type: 'array', items: { type: 'string' } },
          tip: { type: 'string', description: 'Ein kurzer Tipp (Meal-Prep, Protein-Boost, Schichtdienst)' },
        },
      },
    },
  },
};

// ---------------------------------------------------------------------------
// Provider-Aufrufe
// ---------------------------------------------------------------------------
interface CallOptions {
  system: string;
  prompt: string;
  image?: PreparedImage;
  schema: Record<string, unknown>;
  effort: 'low' | 'medium' | 'high';
}

export function hasKey(ai: AISettings): boolean {
  return ai.provider === 'anthropic' ? ai.anthropicKey.trim().length > 10 : ai.openaiKey.trim().length > 10;
}

/** Server-seitige Fallbacks bei Ablehnungen gibt es für die aktuellen Opus-/Sonnet-/Fable-Modelle. */
function supportsServerFallback(model: string) {
  return /^claude-(opus-5|sonnet-5-5|fable-5)/.test(model);
}

async function callAnthropic(ai: AISettings, opts: CallOptions): Promise<string> {
  // Der Key wird nur lokal gespeichert und direkt (ohne Umweg über einen Server) an api.anthropic.com gesendet.
  const { default: AnthropicSDK } = await import('@anthropic-ai/sdk'); // erst bei Bedarf laden (kleineres Start-Bundle)
  const client = new AnthropicSDK({ apiKey: ai.anthropicKey.trim(), dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 120_000 });
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (opts.image) content.push({ type: 'image', source: { type: 'base64', media_type: opts.image.mediaType, data: opts.image.base64 } });
  content.push({ type: 'text', text: opts.prompt });
  const model = ai.anthropicModel || 'claude-opus-5-5';

  try {
    const response = await client.beta.messages.create({
      model,
      max_tokens: 16000,
      system: opts.system,
      messages: [{ role: 'user', content }],
      output_config: { effort: opts.effort, format: { type: 'json_schema', schema: opts.schema } },
      ...(supportsServerFallback(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    });
    if (response.stop_reason === 'refusal') throw new AIError('Die KI hat diese Anfrage abgelehnt. Versuche ein anderes Foto oder eine andere Formulierung.');
    if (response.stop_reason === 'max_tokens') throw new AIError('Die Antwort wurde abgeschnitten. Bitte erneut versuchen.');
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');
    if (!text) throw new AIError('Leere Antwort von der KI erhalten.');
    return text;
  } catch (err) {
    if (err instanceof AIError) throw err;
    if (err instanceof AnthropicSDK.AuthenticationError) throw new AIError('API-Key ungültig. Bitte in den Einstellungen prüfen.');
    if (err instanceof AnthropicSDK.PermissionDeniedError) throw new AIError('Keine Berechtigung für dieses Modell mit diesem API-Key.');
    if (err instanceof AnthropicSDK.NotFoundError) throw new AIError(`Modell „${model}“ nicht gefunden. Bitte in den Einstellungen ein anderes wählen.`);
    if (err instanceof AnthropicSDK.RateLimitError) throw new AIError('Rate-Limit erreicht – bitte kurz warten und erneut versuchen.');
    if (err instanceof AnthropicSDK.BadRequestError) throw new AIError(`Anfrage abgelehnt: ${err.message}`);
    if (err instanceof AnthropicSDK.APIConnectionTimeoutError) throw new AIError('Zeitüberschreitung – bitte erneut versuchen.');
    if (err instanceof AnthropicSDK.APIConnectionError) throw new AIError('Keine Verbindung zur Anthropic API. Bist du online?');
    if (err instanceof AnthropicSDK.APIError) throw new AIError(`API-Fehler ${err.status ?? ''}: ${err.message}`);
    throw err;
  }
}

async function callOpenAI(ai: AISettings, opts: CallOptions): Promise<string> {
  const model = ai.openaiModel || 'gpt-5-mini';
  const userContent: unknown[] = [{ type: 'text', text: opts.prompt }];
  if (opts.image) userContent.push({ type: 'image_url', image_url: { url: opts.image.dataUrl, detail: 'high' } });
  const isReasoning = /^(gpt-5|o\d)/.test(model);
  let res: Response;
  try {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ai.openaiKey.trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: userContent },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema: opts.schema } },
        max_completion_tokens: 12000,
        ...(isReasoning ? { reasoning_effort: opts.effort === 'high' ? 'medium' : 'low' } : {}),
      }),
    });
  } catch {
    throw new AIError('Keine Verbindung zur OpenAI API. Bist du online?');
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = (await res.json())?.error?.message ?? msg;
    } catch {
      /* ignorieren */
    }
    if (res.status === 401) throw new AIError('OpenAI API-Key ungültig.');
    if (res.status === 429) throw new AIError('OpenAI Rate-Limit/Kontingent erreicht.');
    throw new AIError(`OpenAI-Fehler ${res.status}: ${msg}`);
  }
  const data = await res.json();
  const choice = data?.choices?.[0];
  if (choice?.message?.refusal) throw new AIError(`Abgelehnt: ${choice.message.refusal}`);
  const text = choice?.message?.content;
  if (!text) throw new AIError('Leere Antwort von OpenAI.');
  return text;
}

async function callAI<T>(ai: AISettings, opts: CallOptions): Promise<T> {
  if (!hasKey(ai)) throw new AIError('Kein API-Key hinterlegt. Bitte unter Settings → KI einen Key eintragen.');
  const text = ai.provider === 'anthropic' ? await callAnthropic(ai, opts) : await callOpenAI(ai, opts);
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]) as T;
    throw new AIError('Antwort der KI konnte nicht gelesen werden.');
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v * 10) / 10) : 0);
const cleanMacros = (m: Partial<Macros> | undefined): Macros => ({ kcal: Math.round(num(m?.kcal)), protein: num(m?.protein), carbs: num(m?.carbs), fat: num(m?.fat) });

// ---------------------------------------------------------------------------
// Use-Cases
// ---------------------------------------------------------------------------
const NUTRITION_SYSTEM =
  'Du bist ein präziser Ernährungsanalyst für eine Fitness-App. Du schätzt Nährwerte realistisch anhand von Fotos. ' +
  'Nutze Teller (~26 cm), Besteck, Hände oder Verpackungen als Größenreferenz. Unterschätze versteckte Fette (Öl, Butter, Saucen, Dressings) nicht. ' +
  'Wenn Nährwerttabellen oder Verpackungen sichtbar sind, nutze deren Angaben. Antworte ausschließlich auf Deutsch im vorgegebenen JSON-Format.';

export async function analyzeMealPhoto(ai: AISettings, image: PreparedImage, hint: string): Promise<MealEstimate> {
  const prompt =
    'Analysiere die Mahlzeit auf dem Foto. Liste jede erkennbare Komponente mit geschätzter Menge und Makros auf und gib die Summe an. ' +
    'Die Summe muss der Addition der Komponenten entsprechen.' +
    (hint.trim() ? `\n\nZusatzinfo vom Nutzer (hat Vorrang vor deiner Schätzung): ${hint.trim()}` : '');
  const r = await callAI<MealEstimate>(ai, { system: NUTRITION_SYSTEM, prompt, image, schema: MEAL_SCHEMA, effort: 'low' });
  const items = (r.items ?? []).map((i) => ({ name: String(i.name ?? ''), amount: String(i.amount ?? ''), ...cleanMacros(i) }));
  return { name: r.name || 'Mahlzeit', items, total: cleanMacros(r.total), confidence: r.confidence ?? 'mittel', notes: r.notes ?? '' };
}

const TEXT_NUTRITION_SYSTEM =
  'Du bist ein präziser Ernährungsanalyst für eine Fitness-App. Der Nutzer beschreibt in eigenen Worten, was er gegessen hat – oft per Spracheingabe diktiert, ' +
  'also mit Tipp-/Erkennungsfehlern, Umgangssprache und ausgeschriebenen Zahlen („zweihundert Gramm“). Genannte Mengen übernimmst du exakt; fehlt eine Menge, ' +
  'nimmst du eine typische Portion an und schreibst „ca.“ davor. Bei Marken (z. B. Skyr, Proteinriegel) nutzt du typische Herstellerangaben. ' +
  'Unterschätze Öl, Butter, Saucen und Getränke mit Kalorien nicht. Antworte ausschließlich auf Deutsch im vorgegebenen JSON-Format.';

export async function analyzeMealText(ai: AISettings, text: string): Promise<MealEstimate> {
  const prompt =
    'Berechne die Nährwerte für diese Beschreibung. Liste jede Komponente mit Menge und Makros auf und gib die Summe an; die Summe muss der Addition der Komponenten entsprechen. ' +
    'Wenn mehrere Mahlzeiten genannt werden, liste alle Komponenten auf und wähle einen Namen, der alles zusammenfasst.\n\n' +
    `Beschreibung:\n"""${text.trim().slice(0, 4000)}"""`;
  const r = await callAI<MealEstimate>(ai, { system: TEXT_NUTRITION_SYSTEM, prompt, schema: MEAL_SCHEMA, effort: 'low' });
  const items = (r.items ?? []).map((i) => ({ name: String(i.name ?? ''), amount: String(i.amount ?? ''), ...cleanMacros(i) }));
  return { name: r.name || 'Mahlzeit', items, total: cleanMacros(r.total), confidence: r.confidence ?? 'mittel', notes: r.notes ?? '' };
}

export async function analyzeMenu(
  ai: AISettings,
  image: PreparedImage,
  ctx: { remaining: Macros; diet: 'vegetarisch' | 'vegan'; hint: string },
): Promise<MenuAnalysis> {
  const prompt =
    `Das Foto zeigt eine Speisekarte. Erfasse die Gerichte (max. 10, bevorzugt ${ctx.diet}e oder leicht ${ctx.diet} anpassbare) und schätze für jedes eine typische Restaurantportion.\n` +
    `Meine Ziele: Gewicht halten/reduzieren bei Muskelaufbau, proteinreich, ${ctx.diet}.\n` +
    `Mir bleiben heute noch: ${Math.round(ctx.remaining.kcal)} kcal, ${Math.round(ctx.remaining.protein)} g Protein, ${Math.round(ctx.remaining.carbs)} g KH, ${Math.round(ctx.remaining.fat)} g Fett.\n` +
    'Bewerte jedes Gericht mit fit_score (1–10) und sortiere absteigend nach fit_score. Gib einen konkreten Bestell-Tipp, wie man es proteinreicher/leichter machen kann.' +
    (ctx.hint.trim() ? `\nZusatzinfo: ${ctx.hint.trim()}` : '');
  const r = await callAI<MenuAnalysis>(ai, { system: NUTRITION_SYSTEM, prompt, image, schema: MENU_SCHEMA, effort: 'low' });
  return {
    summary: r.summary ?? '',
    dishes: (r.dishes ?? [])
      .map((d) => ({ ...d, ...cleanMacros(d), fit_score: Math.max(1, Math.min(10, Math.round(num(d.fit_score)))) }))
      .sort((a, b) => b.fit_score - a.fit_score),
  };
}

export interface RecipeContext {
  remaining: Macros;
  training: string; // z. B. "Push (erledigt)", "Pull (geplant)", "Cardio", "Ruhetag"
  shift: string;
  diet: 'vegetarisch' | 'vegan';
  appliance: string;
  maxMinutes: number;
  mealType: string;
  wish: string;
  count: number;
}

export async function generateRecipes(ai: AISettings, ctx: RecipeContext): Promise<Recipe[]> {
  const system =
    'Du bist Sporternährungs-Coach und Koch für schnelle, alltagstaugliche High-Protein-Küche. ' +
    'Du schreibst Rezepte für eine Person, mit realistischen Nährwerten (Zutaten nachrechnen!) und gut erhältlichen Zutaten aus deutschen Supermärkten. Antworte ausschließlich auf Deutsch im JSON-Format.';
  const prompt =
    `Erstelle ${ctx.count} unterschiedliche ${ctx.diet}e Rezepte (${ctx.mealType}).\n` +
    `Offene Makros für heute: ${Math.round(ctx.remaining.kcal)} kcal, ${Math.round(ctx.remaining.protein)} g Protein, ${Math.round(ctx.remaining.carbs)} g KH, ${Math.round(ctx.remaining.fat)} g Fett.\n` +
    `Training heute: ${ctx.training}. Schicht: ${ctx.shift}.\n` +
    `Geräte: ${ctx.appliance === 'egal' ? 'Airfryer oder Mikrowelle bevorzugt, No-Cook ok' : ctx.appliance}. Maximal ${ctx.maxMinutes} Minuten.\n` +
    'Anforderungen: möglichst hohe Proteindichte (≥ 30 g Protein pro Portion, wenn die Kalorien es zulassen), die Rezepte sollen zusammen nicht über die offenen Kalorien hinausgehen, jedes einzeln soll sinnvoll in den Rest passen. ' +
    'Nach Krafttraining: etwas mehr Kohlenhydrate. Nach Cardio: Kohlenhydrate auffüllen. Bei Nachtschicht: leicht verdaulich, gut vorzubereiten.' +
    (ctx.wish.trim() ? `\nWunsch/Vorräte: ${ctx.wish.trim()}` : '');
  const r = await callAI<{ recipes: Omit<Recipe, 'id' | 'createdAt' | 'saved' | 'source'>[] }>(ai, { system, prompt, schema: RECIPE_SCHEMA, effort: 'medium' });
  return (r.recipes ?? []).map((x) => ({
    ...x,
    ...cleanMacros(x),
    minutes: Math.round(num(x.minutes)),
    ingredients: x.ingredients ?? [],
    steps: x.steps ?? [],
    id: uid(),
    createdAt: new Date().toISOString(),
    saved: false,
    source: 'ki' as const,
  }));
}

export async function testConnection(ai: AISettings): Promise<string> {
  const r = await callAI<{ ok: boolean; message: string }>(ai, {
    system: 'Antworte im JSON-Format.',
    prompt: 'Verbindungstest: setze ok auf true und message auf einen motivierenden Fitness-Satz auf Deutsch (max. 10 Wörter).',
    schema: { type: 'object', additionalProperties: false, required: ['ok', 'message'], properties: { ok: { type: 'boolean' }, message: { type: 'string' } } },
    effort: 'low',
  });
  return r.message || 'Verbindung erfolgreich.';
}

// ---------------------------------------------------------------------------
// Avatar aus Selfie
// ---------------------------------------------------------------------------
export interface AvatarSuggestion {
  skin: string;
  hairStyle: string;
  hairColor: string;
  beard: string;
  glasses: string;
  eyeColor: string;
  build: string;
  figure: string;
  summary: string;
}

const hex = { type: 'string', description: 'Farbe als #rrggbb' } as const;

export async function analyzeAvatarPhoto(
  ai: AISettings,
  image: PreparedImage,
  options: { hairStyles: string[]; beards: string[]; glasses: string[]; skinTones: string[]; hairColors: string[]; eyeColors: string[] },
): Promise<AvatarSuggestion> {
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['skin', 'hairStyle', 'hairColor', 'beard', 'glasses', 'eyeColor', 'build', 'figure', 'summary'],
    properties: {
      skin: hex,
      hairStyle: { type: 'string', enum: options.hairStyles },
      hairColor: hex,
      beard: { type: 'string', enum: options.beards },
      glasses: { type: 'string', enum: options.glasses },
      eyeColor: hex,
      build: { type: 'string', enum: ['schmal', 'mittel', 'breit'] },
      figure: { type: 'string', enum: ['gerade', 'kurvig'] },
      summary: { type: 'string', description: 'Ein kurzer freundlicher Satz, was übernommen wurde' },
    },
  };
  const prompt =
    'Der Nutzer möchte, dass sein stilisierter Comic-Avatar in einer Fitness-App ihm ähnlich sieht, und hat dafür ein Foto von sich hochgeladen. ' +
    'Beschreibe nur sichtbare äußere Merkmale für den Avatar – keine Rückschlüsse auf Identität, Alter oder andere persönliche Eigenschaften.\n' +
    `Hautton: wähle den ähnlichsten aus ${options.skinTones.join(', ')}.\n` +
    `Haarfarbe: wähle die ähnlichste aus ${options.hairColors.join(', ')}.\n` +
    `Augenfarbe: wähle die ähnlichste aus ${options.eyeColors.join(', ')} (unsicher → die erste).\n` +
    'Frisur, Bart und Brille: die passendste Option. Statur (schmal/mittel/breit) und Körperform (gerade/kurvig) nur grob nach dem sichtbaren Oberkörper; ist er nicht zu sehen, nimm "mittel" und "gerade".';
  return callAI<AvatarSuggestion>(ai, {
    system: 'Du hilfst beim Gestalten eines Avatars. Antworte ausschließlich auf Deutsch im vorgegebenen JSON-Format.',
    prompt,
    image,
    schema,
    effort: 'low',
  });
}
