import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, RotateCcw, Sparkles, Leaf, KeyRound, Mic, Square, ClipboardPaste, FileText, CalendarCheck } from 'lucide-react';
import type { DateKey } from '../../types';
import { useStore } from '../../lib/store';
import { useNav } from '../../App';
import { Button, Chip, Field, Sheet, TextInput } from '../ui';
import { prepareImage, type PreparedImage } from '../../lib/image';
import { analyzeMealPhoto, analyzeMealText, analyzeMenu, hasKey, type MealEstimate, type MenuAnalysis } from '../../lib/ai';
import { dayTotals } from '../../lib/metrics';
import { cx, fmt } from '../../lib/util';
import { useSpeechInput } from '../../lib/speech';
import { completeMacros, parseNutritionText } from '../../lib/mealText';
import { useToast } from '../Toast';
import type { MealDraft } from './MealForm';

export type ScanMode = 'meal' | 'menu' | 'text';

export function ScanSheet({ open, mode, onClose, date, onResult }: { open: boolean; mode: ScanMode; onClose: () => void; date: DateKey; onResult: (d: MealDraft) => void }) {
  const { state } = useStore();
  const { go } = useNav();
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [hint, setHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [meal, setMeal] = useState<MealEstimate | null>(null);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [menu, setMenu] = useState<MenuAnalysis | null>(null);
  const [text, setText] = useState('');
  const speech = useSpeechInput(setText);
  const keyOk = hasKey(state.ai);
  const isText = mode === 'text';
  const toast = useToast();
  const [offline, setOffline] = useState(false);
  const parsed = useMemo(() => (isText ? parseNutritionText(text) : null), [isText, text]);
  const parsedHas = !!parsed && (parsed.items.length > 0 || !!parsed.mealTotal || !!parsed.dayTotal);

  /** Werte aus eingefügtem Text (z. B. Gemini) direkt übernehmen – ohne KI. */
  const takeParsed = () => {
    if (!parsed) return;
    speech.stop();
    setError('');
    const items = parsed.items.length
      ? parsed.items.map((i) => ({ name: i.name || 'Lebensmittel', amount: i.amount, ...completeMacros(i) }))
      : parsed.mealTotal
        ? [{ name: parsed.title ?? 'Mahlzeit', amount: '', ...completeMacros(parsed.mealTotal) }]
        : [];
    if (!items.length) {
      setOffline(true);
      setMeal({ name: 'Tagesstand', items: [], total: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, confidence: 'hoch', notes: '' });
      return;
    }
    const sum = items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
    const name = items.length === 1 ? items[0].name : parsed.title ?? items.slice(0, 2).map((i) => i.name).join(' & ') + (items.length > 2 ? ' …' : '');
    setOffline(true);
    setExcluded(new Set());
    setMeal({ name, items, total: sum, confidence: 'hoch', notes: '' });
  };

  const today = dayTotals(state, date);
  const dayDiff = parsed?.dayTotal
    ? {
        kcal: Math.max(0, Math.round((parsed.dayTotal.kcal ?? today.kcal) - today.kcal)),
        protein: Math.max(0, Math.round(((parsed.dayTotal.protein ?? today.protein) - today.protein) * 10) / 10),
        carbs: Math.max(0, Math.round(((parsed.dayTotal.carbs ?? today.carbs) - today.carbs) * 10) / 10),
        fat: Math.max(0, Math.round(((parsed.dayTotal.fat ?? today.fat) - today.fat) * 10) / 10),
      }
    : null;
  const syncDay = () => {
    if (!dayDiff) return;
    if (dayDiff.kcal <= 0 && dayDiff.protein <= 0) {
      toast('Schon auf Stand', 'info', 'In FitQuest ist für diesen Tag schon mindestens so viel eingetragen.');
      return;
    }
    onResult({ name: 'Nachtrag (Tagesstand)', ...dayDiff, source: 'text', note: 'Differenz zum eingefügten Tagesstand' });
  };

  useEffect(() => {
    if (!open) {
      setImage(null);
      setHint('');
      setText('');
      setOffline(false);
      speech.stop();
      setMeal(null);
      setMenu(null);
      setError('');
      setExcluded(new Set());
      setLoading(false);
    }
  }, [open]);

  const onFile = async (file?: File) => {
    if (!file) return;
    setError('');
    setMeal(null);
    setMenu(null);
    try {
      setImage(await prepareImage(file, mode === 'menu' ? 1600 : 1280));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const analyze = async () => {
    if (isText ? !text.trim() : !image) return;
    speech.stop();
    setLoading(true);
    setError('');
    try {
      if (isText) {
        setOffline(false);
        setMeal(await analyzeMealText(state.ai, text));
        setExcluded(new Set());
      } else if (mode === 'meal' && image) {
        setMeal(await analyzeMealPhoto(state.ai, image, hint));
        setExcluded(new Set());
      } else if (image) {
        const t = dayTotals(state, date);
        const remaining = {
          kcal: Math.max(0, state.goals.kcal - t.kcal),
          protein: Math.max(0, state.goals.protein - t.protein),
          carbs: Math.max(0, state.goals.carbs - t.carbs),
          fat: Math.max(0, state.goals.fat - t.fat),
        };
        setMenu(await analyzeMenu(state.ai, image, { remaining, diet: state.profile.diet, hint }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const includedItems = meal ? meal.items.filter((_, i) => !excluded.has(i)) : [];
  const total = meal
    ? meal.items.length
      ? includedItems.reduce((a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 })
      : meal.total
    : null;

  const title = isText ? (keyOk ? 'Essen beschreiben' : 'Text einfügen') : mode === 'meal' ? 'Mahlzeit scannen' : 'Speisekarte scannen';

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        {!keyOk && !isText && (
          <div className="rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-warn">
              <KeyRound size={16} /> Kein API-Key hinterlegt
            </p>
            <p className="mt-1 text-mute">Für die {isText ? 'Berechnung aus Text' : 'Foto-Analyse'} brauchst du einen eigenen Claude- oder OpenAI-Key. Er bleibt nur auf diesem Gerät.</p>
            <Button
              size="sm"
              className="mt-3"
              onClick={() => {
                onClose();
                go('settings');
              }}
            >
              Zu den Einstellungen
            </Button>
          </div>
        )}

        <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => {
            onFile(e.target.files?.[0] ?? undefined);
            e.target.value = '';
          }} />
        <input ref={galRef} type="file" accept="image/*" className="hidden" onChange={(e) => {
            onFile(e.target.files?.[0] ?? undefined);
            e.target.value = '';
          }} />

        {isText ? (
          !meal && (
            <div className="space-y-3">
              <div className="relative">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={6}
                  aria-label="Was hast du gegessen?"
                  placeholder={keyOk ? 'z. B. 250 g Skyr mit 40 g Haferflocken und einer Banane, dazu ein Cappuccino mit Hafermilch' : 'Antwort aus Gemini oder ChatGPT hier einfügen – oder selbst schreiben, z. B. „Skyr (250 g): 158 kcal | 27 g Protein“'}
                  className="w-full resize-none rounded-2xl border border-line bg-card2 px-4 py-3 pb-16 text-base text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const clip = await navigator.clipboard.readText();
                      if (!clip.trim()) throw new Error('leer');
                      setText((t) => (t.trim() ? `${t.trim()}\n${clip}` : clip));
                    } catch {
                      toast('Einfügen nicht möglich', 'error', 'Tippe lange ins Textfeld und wähle „Einsetzen“.');
                    }
                  }}
                  className="absolute bottom-3 left-3 flex h-12 items-center gap-2 rounded-full bg-card3 px-4 text-sm font-semibold text-ink active:scale-95"
                >
                  <ClipboardPaste size={18} /> Einfügen
                </button>
                {keyOk && speech.supported && (
                  <button
                    type="button"
                    onClick={() => (speech.listening ? speech.stop() : speech.start(text))}
                    aria-label={speech.listening ? 'Spracheingabe stoppen' : 'Spracheingabe starten'}
                    className={cx(
                      'absolute bottom-3 right-3 flex h-12 items-center gap-2 rounded-full px-4 font-semibold active:scale-95',
                      speech.listening ? 'animate-pulse bg-bad text-white' : 'bg-accent text-black',
                    )}
                  >
                    {speech.listening ? <Square size={18} fill="currentColor" /> : <Mic size={20} />}
                    {speech.listening ? 'Stopp' : 'Sprechen'}
                  </button>
                )}
              </div>
              {speech.listening && <p className="text-sm text-accent">Ich höre zu … erzähl einfach, was du gegessen hast.</p>}
              {speech.error && <p className="text-xs text-warn">{speech.error}</p>}
              <p className="text-xs text-faint">
                {keyOk ? 'Mit Mengen wird’s genauer („200 g“, „ein Esslöffel“). Text mit fertigen Werten (z. B. aus Gemini) liest die App auch ohne KI aus.' : 'In Gemini unter der Antwort auf „Kopieren“ tippen, dann hier auf „Einfügen“.'}
              </p>
              {parsedHas && parsed && (
                <div className="rounded-2xl border border-accent/30 bg-accent/5 p-3 text-sm">
                  <p className="flex items-center gap-2 font-semibold text-accent">
                    <FileText size={16} /> Werte im Text gefunden
                  </p>
                  <p className="mt-1 text-mute">
                    {[
                      parsed.items.length ? `${parsed.items.length} Lebensmittel (${fmt(parsed.items.reduce((a, i) => a + completeMacros(i).kcal, 0))} kcal)` : parsed.mealTotal ? `Mahlzeit (${fmt(completeMacros(parsed.mealTotal).kcal)} kcal)` : '',
                      parsed.dayTotal ? `Tagesstand${parsed.dayTotal.kcal != null ? ` (${fmt(parsed.dayTotal.kcal)} kcal)` : ''}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}
              {parsedHas && (
                <Button variant="primary" size="lg" className="w-full" onClick={takeParsed} icon={<FileText size={20} />}>
                  Werte übernehmen
                </Button>
              )}
              {keyOk ? (
                <Button variant={parsedHas ? 'secondary' : 'primary'} size="lg" className="w-full" onClick={analyze} disabled={loading || !text.trim()} icon={loading ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} />}>
                  {loading ? 'KI rechnet …' : parsedHas ? 'Lieber mit KI berechnen' : 'Kalorien berechnen'}
                </Button>
              ) : (
                !parsedHas &&
                text.trim().length > 3 && (
                  <p className="rounded-2xl bg-card2 px-4 py-3 text-xs text-mute">
                    <KeyRound size={13} className="mr-1 inline" />
                    Keine Kalorienangaben gefunden. Die App braucht Text mit Werten, z. B. „Kartoffeln (235 g): 219 kcal | 5 g Protein | 47 g Kohlenhydrate | 0 g Fett“.
                  </p>
                )
              )}
            </div>
          )
        ) : !image ? (
          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => camRef.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-accent/40 bg-accent/5 text-accent active:scale-[0.98]">
              <Camera size={36} />
              <span className="font-semibold">Kamera</span>
            </button>
            <button onClick={() => galRef.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-line bg-card2 text-mute active:scale-[0.98]">
              <ImagePlus size={36} />
              <span className="font-semibold">Galerie</span>
            </button>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-3xl">
            <img src={image.dataUrl} alt="Ausgewähltes Foto" className="max-h-72 w-full object-cover" />
            <button onClick={() => setImage(null)} className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/70 px-3 py-1.5 text-xs font-semibold backdrop-blur">
              <RotateCcw size={14} /> Neu
            </button>
          </div>
        )}

        {!isText && image && !meal && !menu && (
          <>
            <Field label="Zusatzinfo (optional)" hint={mode === 'meal' ? 'Hilft der KI: Mengen, Zutaten, Marke …' : 'z. B. „Ich will unter 700 kcal bleiben“'}>
              <TextInput value={hint} onChange={(e) => setHint(e.target.value)} placeholder={mode === 'meal' ? 'z. B. 200 g Tofu, 1 TL Öl' : 'z. B. scharf ist ok'} />
            </Field>
            <Button variant="primary" size="lg" className="w-full" onClick={analyze} disabled={loading || !keyOk} icon={loading ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} />}>
              {loading ? 'KI analysiert …' : 'Mit KI analysieren'}
            </Button>
          </>
        )}

        {error && <p className="rounded-2xl bg-bad/10 px-4 py-3 text-sm text-[#ff8b8b]">{error}</p>}

        {/* Ergebnis Mahlzeit */}
        {meal && total && (
          <div className="space-y-3">
            <div className={cx('flex items-start justify-between gap-2', offline && meal.items.length === 0 && 'hidden')}>
              <div>
                <p className="text-lg font-bold">{meal.name}</p>
                <p className="text-xs text-mute">{offline ? 'Aus deinem Text übernommen' : `Sicherheit: ${meal.confidence}`}</p>
              </div>
              <Chip color="var(--color-kcal)">{fmt(total.kcal)} kcal</Chip>
            </div>
            <div className={cx('grid grid-cols-3 gap-2 text-center', offline && meal.items.length === 0 && 'hidden')}>
              {[
                ['Protein', total.protein, 'var(--color-protein)'],
                ['KH', total.carbs, 'var(--color-carbs)'],
                ['Fett', total.fat, 'var(--color-fat)'],
              ].map(([l, v, c]) => (
                <div key={l as string} className="rounded-2xl bg-card2 p-2.5">
                  <p className="tabular text-lg font-bold" style={{ color: c as string }}>
                    {fmt(v as number)} g
                  </p>
                  <p className="text-[11px] text-mute">{l}</p>
                </div>
              ))}
            </div>
            {meal.items.length > 0 && (
              <ul className="space-y-1.5">
                {meal.items.map((it, i) => {
                  const off = excluded.has(i);
                  return (
                    <li key={i}>
                      <button
                        onClick={() => {
                          const n = new Set(excluded);
                          if (off) n.delete(i);
                          else n.add(i);
                          setExcluded(n);
                        }}
                        className={cx('flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm', off ? 'bg-card2/40 text-faint line-through' : 'bg-card2')}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{it.name}</span>
                          <span className="block text-xs text-faint">{it.amount}</span>
                        </span>
                        <span className="tabular shrink-0 text-xs text-mute">
                          {fmt(it.kcal)} kcal · {fmt(it.protein)} g P
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {meal.items.length > 1 && <p className="text-[11px] text-faint">Tippe eine Zutat an, um sie aus der Summe zu nehmen.</p>}
            {meal.notes && <p className="text-xs text-mute">💡 {meal.notes}</p>}
            {isText && (
              <button onClick={() => setMeal(null)} className="flex items-center gap-1.5 text-sm font-semibold text-accent2">
                <RotateCcw size={14} /> Text ändern
              </button>
            )}
            {offline && dayDiff && parsed?.dayTotal && (
              <div className="rounded-2xl border border-line bg-card2 p-3 text-sm">
                <p className="flex items-center gap-2 font-semibold">
                  <CalendarCheck size={16} className="text-accent2" /> Tagesstand im Text
                </p>
                <p className="tabular mt-1 text-mute">
                  Laut Text: {fmt(parsed.dayTotal.kcal ?? 0)} kcal{parsed.dayTotal.protein != null ? ` · ${fmt(parsed.dayTotal.protein)} g Protein` : ''}
                  <br />
                  In FitQuest: {fmt(today.kcal)} kcal · {fmt(today.protein)} g Protein
                </p>
                <p className="mt-1 text-xs text-faint">
                  {meal.items.length > 0
                    ? 'Entweder oben die Mahlzeit speichern – oder, wenn die bisherigen Mahlzeiten von heute noch nicht in FitQuest stehen, den ganzen Tagesstand übernehmen. Es wird nur die Differenz eingetragen, nichts zählt doppelt.'
                    : 'Trägt nur die Differenz zu dem ein, was in FitQuest schon steht – nichts zählt doppelt.'}
                </p>
                <Button className="mt-2 w-full" onClick={syncDay} disabled={dayDiff.kcal <= 0 && dayDiff.protein <= 0}>
                  {dayDiff.kcal <= 0 && dayDiff.protein <= 0 ? 'Schon auf Stand' : `${meal.items.length > 0 ? 'Stattdessen Tagesstand' : 'Tagesstand'} übernehmen (+${fmt(dayDiff.kcal)} kcal)`}
                </Button>
              </div>
            )}
            {(meal.items.length > 0 || !offline) && (
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={() => {
                onResult({ name: meal.name, ...total, source: isText ? 'text' : 'foto', note: includedItems.map((i) => `${i.name} (${i.amount})`).join(', ') });
              }}
            >
              Prüfen & speichern
            </Button>
            )}
          </div>
        )}

        {/* Ergebnis Speisekarte */}
        {menu && (
          <div className="space-y-3">
            {menu.summary && <p className="rounded-2xl bg-accent/10 px-4 py-3 text-sm text-ink">✨ {menu.summary}</p>}
            {menu.dishes.map((d, i) => (
              <button
                key={i}
                onClick={() => onResult({ name: d.name, kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat, source: 'speisekarte', note: d.tweak || undefined })}
                className="w-full rounded-2xl border border-line bg-card2 p-3.5 text-left active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{d.name}</p>
                  <span className={cx('tabular shrink-0 rounded-lg px-2 py-0.5 text-sm font-bold', d.fit_score >= 8 ? 'bg-accent text-black' : d.fit_score >= 5 ? 'bg-card3 text-ink' : 'bg-bad/20 text-[#ff8b8b]')}>{d.fit_score}/10</span>
                </div>
                {d.description && <p className="mt-0.5 text-xs text-faint">{d.description}</p>}
                <p className="tabular mt-2 text-xs text-mute">
                  {fmt(d.kcal)} kcal · {fmt(d.protein)} g P · {fmt(d.carbs)} g KH · {fmt(d.fat)} g F
                </p>
                <p className="mt-1 text-xs text-mute">{d.reason}</p>
                {d.tweak && <p className="mt-1 text-xs text-accent">Tipp: {d.tweak}</p>}
                <div className="mt-2 flex gap-1.5">
                  {d.vegan ? (
                    <Chip color="var(--color-good)">
                      <Leaf size={11} /> vegan
                    </Chip>
                  ) : d.vegetarian ? (
                    <Chip color="var(--color-good)">vegetarisch</Chip>
                  ) : (
                    <Chip color="var(--color-warn)">nicht vegetarisch</Chip>
                  )}
                </div>
              </button>
            ))}
            <p className="text-center text-[11px] text-faint">Gericht antippen → Werte prüfen → speichern</p>
          </div>
        )}
      </div>
    </Sheet>
  );
}
