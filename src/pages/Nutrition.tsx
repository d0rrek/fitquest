import { useEffect, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, ClipboardList, PenLine, Star, Trash2, UtensilsCrossed, ChefHat, Sparkles, ScanLine, Mic, ClipboardPaste } from 'lucide-react';
import type { MealSource } from '../types';
import { useStore } from '../lib/store';
import { useNav } from '../App';
import { Button, Card, EmptyState, IconButton, PageHeader, ProgressBar, Ring, Sheet } from '../components/ui';
import { MealForm, type MealDraft } from '../components/nutrition/MealForm';
import { ScanSheet, type ScanMode } from '../components/nutrition/ScanSheet';
import { RecipeGenerator } from '../components/nutrition/RecipeGenerator';
import { useToast } from '../components/Toast';
import { addDays, formatDayLabel } from '../lib/date';
import { dayTotals } from '../lib/metrics';
import { fmt } from '../lib/util';
import { hasKey } from '../lib/ai';

const SOURCE_ICON: Record<MealSource, typeof Camera> = { foto: Camera, text: Mic, speisekarte: ScanLine, rezept: ChefHat, favorit: Star, manuell: PenLine };

export default function Nutrition() {
  const { state, update, today } = useStore();
  const { intent, consumeIntent } = useNav();
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [form, setForm] = useState<MealDraft | null>(null);
  const [scan, setScan] = useState<ScanMode | null>(null);
  const [favOpen, setFavOpen] = useState(false);
  const aiOn = hasKey(state.ai); // Foto, Speisekarte & Sprache gibt es nur mit API-Key
  const openManual = () => setForm({ name: '', kcal: 0, protein: 0, carbs: 0, fat: 0, source: 'manuell' });

  useEffect(() => {
    if (intent === 'scan-meal') setScan(hasKey(state.ai) ? 'meal' : 'text');
    else if (intent === 'scan-menu' && hasKey(state.ai)) setScan('menu');
    else if (intent === 'text-meal') setScan('text');
    else if (intent === 'add-meal') setForm({ name: '', kcal: 0, protein: 0, carbs: 0, fat: 0, source: 'manuell' });
    if (intent) consumeIntent();
  }, [intent, consumeIntent]);

  const t = dayTotals(state, date);
  const g = state.goals;
  const remainingKcal = g.kcal - t.kcal;
  const remainingProtein = g.protein - t.protein;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Ernährung"
        subtitle={
          <span className="flex items-center gap-1">
            <IconButton label="Vorheriger Tag" className="-ml-2 h-8 w-8" onClick={() => setDate(addDays(date, -1))}>
              <ChevronLeft size={18} />
            </IconButton>
            <span className="min-w-20 text-center font-semibold text-ink">{formatDayLabel(date, today)}</span>
            <IconButton label="Nächster Tag" className="h-8 w-8" onClick={() => setDate(addDays(date, 1))} disabled={date >= today}>
              <ChevronRight size={18} />
            </IconButton>
          </span>
        }
      />

      <Card>
        <div className="flex items-center gap-5">
          <Ring value={t.kcal} max={g.kcal} color="var(--color-kcal)" size={116} stroke={11}>
            <span className="tabular text-2xl font-extrabold">{fmt(Math.abs(remainingKcal))}</span>
            <span className="text-[11px] text-mute">{remainingKcal >= 0 ? 'kcal übrig' : 'kcal drüber'}</span>
          </Ring>
          <div className="flex-1 space-y-2.5">
            {(
              [
                ['Protein', t.protein, g.protein, 'var(--color-protein)'],
                ['Kohlenhydrate', t.carbs, g.carbs, 'var(--color-carbs)'],
                ['Fett', t.fat, g.fat, 'var(--color-fat)'],
              ] as const
            ).map(([label, v, goal, color]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium text-mute">{label}</span>
                  <span className="tabular text-ink">
                    {fmt(v)} / {goal} g
                  </span>
                </div>
                <ProgressBar value={v} max={goal} color={color} height={7} />
              </div>
            ))}
          </div>
        </div>
        <p className="mt-3 text-center text-sm">
          {remainingProtein > 0 ? (
            <span className="text-mute">
              Noch <b className="text-protein">{fmt(remainingProtein)} g Protein</b> bis zum Ziel
            </span>
          ) : (
            <span className="font-semibold text-accent">Proteinziel erreicht! 💪 +50 XP</span>
          )}
        </p>
      </Card>

      {aiOn ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Button variant="primary" size="lg" className="h-20 flex-col gap-1" onClick={() => setScan('meal')}>
              <Camera size={24} />
              Foto scannen
            </Button>
            <Button size="lg" className="h-20 flex-col gap-1" onClick={() => setScan('text')}>
              <Mic size={24} className="text-accent" />
              Sagen / Schreiben
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Button className="h-16 flex-col gap-1 text-sm" onClick={() => setScan('menu')}>
              <ScanLine size={20} className="text-accent2" />
              Speisekarte
            </Button>
            <Button className="h-16 flex-col gap-1 text-sm" onClick={openManual}>
              <PenLine size={20} className="text-accent2" />
              Manuell
            </Button>
            <Button className="h-16 flex-col gap-1 text-sm" onClick={() => setFavOpen(true)}>
              <Star size={20} className="text-carbs" />
              Favoriten
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <Button variant="primary" size="lg" className="h-20 w-full flex-col gap-1" onClick={() => setScan('text')}>
            <ClipboardPaste size={24} />
            Text einfügen (z. B. aus Gemini)
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" className="h-16" onClick={openManual} icon={<PenLine size={20} className="text-accent2" />}>
              Manuell
            </Button>
            <Button size="lg" className="h-16" onClick={() => setFavOpen(true)} icon={<Star size={20} className="text-carbs" />}>
              Favoriten
            </Button>
          </div>
        </div>
      )}

      <Card title={`Mahlzeiten (${t.meals.length})`} icon={<UtensilsCrossed size={18} />}>
        {t.meals.length === 0 ? (
          <EmptyState icon={<ClipboardList size={22} />} title="Noch nichts geloggt" text="Scanne dein Essen oder nutze einen Favoriten. Jede Mahlzeit = +10 XP." />
        ) : (
          <ul className="divide-y divide-line/60">
            {t.meals.map((m) => {
              const Icon = SOURCE_ICON[m.source] ?? PenLine;
              return (
                <li key={m.id}>
                  <button className="flex w-full items-center gap-3 py-3 text-left" onClick={() => setForm({ id: m.id, name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, source: m.source, note: m.note })}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card2 text-mute">
                      <Icon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{m.name}</span>
                      <span className="tabular block text-xs text-mute">
                        {new Date(m.time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · {fmt(m.protein)} g P · {fmt(m.carbs)} g KH · {fmt(m.fat)} g F
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-sm font-bold">{fmt(m.kcal)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <RecipeGenerator date={date} onLog={(d) => setForm(d)} />

      <Card title="Tipps für dein Ziel" icon={<Sparkles size={18} />}>
        <ul className="list-disc space-y-1 pl-5 text-sm text-mute">
          <li>Verteile ~{Math.round(g.protein / 4)} g Protein auf 4 Mahlzeiten – Skyr, Tofu, Seitan, Tempeh, Linsen, Proteinpulver.</li>
          <li>Nachtschicht: Hauptmahlzeit vor Schichtbeginn, nachts Quark/Shake statt Snacks.</li>
          <li>Airfryer-Trick: Tofu pressen + Stärke = knusprig ohne viel Öl.</li>
        </ul>
      </Card>

      <ScanSheet
        open={scan !== null}
        mode={scan ?? 'meal'}
        date={date}
        onClose={() => setScan(null)}
        onResult={(d) => {
          setScan(null);
          setForm(d);
        }}
      />
      <MealForm open={form !== null} initial={form} date={date} onClose={() => setForm(null)} />

      <Sheet open={favOpen} onClose={() => setFavOpen(false)} title="Favoriten">
        {state.favorites.length === 0 ? (
          <EmptyState icon={<Star size={22} />} title="Keine Favoriten" text="Beim Speichern einer Mahlzeit „Als Favorit speichern“ aktivieren." />
        ) : (
          <ul className="space-y-2">
            {state.favorites.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-2xl bg-card2 p-2 pl-3.5">
                <button
                  className="min-w-0 flex-1 py-1.5 text-left"
                  onClick={() => {
                    setFavOpen(false);
                    setForm({ name: f.name, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, source: 'favorit' });
                  }}
                >
                  <span className="block truncate font-semibold">{f.name}</span>
                  <span className="tabular block text-xs text-mute">
                    {fmt(f.kcal)} kcal · {fmt(f.protein)} g P · {fmt(f.carbs)} g KH · {fmt(f.fat)} g F
                  </span>
                </button>
                <IconButton
                  label="Favorit löschen"
                  onClick={() => {
                    update((s) => {
                      s.favorites.splice(i, 1);
                    });
                    toast('Favorit entfernt', 'info');
                  }}
                >
                  <Trash2 size={18} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </div>
  );
}
