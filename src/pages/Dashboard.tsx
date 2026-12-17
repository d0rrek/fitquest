import { lazy, Suspense, useMemo, useState } from 'react';
import { Check, ChevronRight, ClipboardPaste, Dumbbell, Flame, Footprints, Palette, BookOpen, Moon, Pill, Shield, Sparkles, Swords, Target, Trophy, Zap } from 'lucide-react';
import type { Shift } from '../types';
import { useStore, useGame } from '../lib/store';
import { useNav } from '../App';
import { getLook } from '../components/avatarLook';
import { AvatarEditor } from '../components/AvatarEditor';
import { Questbook } from '../components/Questbook';
import { questsForLevel, questStatus } from '../lib/questbook';
const Avatar3D = lazy(() => import('../components/Avatar3D'));
import { Button, Card, Chip, ProgressBar, Ring, Segmented } from '../components/ui';
import { HealthSheet, importFromClipboard } from '../components/HealthSheet';
import { useToast } from '../components/Toast';
import { addDays, formatDate, greeting, weekdayLong } from '../lib/date';
import { AURA_LABEL, avatarParams, challengeStatus, jokerUsedInWeek, nextUnlock, titleForLevel } from '../lib/gamification';
import { dailyQuests, dayTotals, getDay, shiftFor, SHIFT_LABEL, STREAK_THRESHOLD, stepGoalFor, workoutsOn } from '../lib/metrics';
import { templateForDate } from '../lib/training';
import { applyHealthRecords, describeRecords } from '../lib/health';
import { cx, fmt, vibrate } from '../lib/util';

const SHIFT_TIPS: Record<Shift, string> = {
  frueh: 'Frühschicht: Kreatin & Multi zum Frühstück. Training am Nachmittag – vorher max. 20 Min. Power-Nap.',
  spaet: 'Spätschicht: Training am Vormittag, große Mahlzeit vor Schichtbeginn, danach leichter Protein-Snack (z. B. Quark).',
  nacht: 'Nachtschicht: Hauptmahlzeit vor Schichtbeginn, nachts leichte Proteinsnacks, Koffein nur in der 1. Schichthälfte. Magnesium nach der Schicht.',
  frei: 'Freier Tag: Ideal für längeres Training, Meal-Prep für die nächsten Schichten und 7.000+ Schritte.',
};

function supplementTiming(timing: 'morgens' | 'mittags' | 'abends', shift: Shift) {
  if (shift === 'nacht') return timing === 'abends' ? 'vor dem Schlafen (nach der Schicht)' : timing === 'morgens' ? 'nach dem Aufstehen' : 'zur Schichtpause';
  if (shift === 'spaet' && timing === 'abends') return 'nach der Schicht, vor dem Schlafen';
  return timing;
}

export default function Dashboard({ flexSignal }: { flexSignal: number }) {
  const { state, update, today } = useStore();
  const game = useGame();
  const { go } = useNav();
  const toast = useToast();
  const [healthOpen, setHealthOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const bookInfo = useMemo(() => {
    let open = 0;
    let ready = 0;
    for (let l = 1; l <= game.level.level; l++)
      for (const qq of questsForLevel(l)) {
        const st = questStatus(state, qq, today);
        if (st.done && !st.claimed) ready++;
        else if (!st.claimed) open++;
      }
    return { open, ready };
  }, [state, today, game.level.level]);

  const shift = shiftFor(state, today);
  const day = getDay(state, today);
  const totals = dayTotals(state, today);
  const stepGoal = stepGoalFor(state, today);
  const quests = dailyQuests(state, today);
  const questsDone = quests.filter((q) => q.done).length;
  const planned = templateForDate(state, today);
  const doneToday = workoutsOn(state, today);
  const challenges = useMemo(() => challengeStatus(state, today), [state, today]);
  const params = useMemo(() => avatarParams(state, today, game.level.level, game.streak.current), [state, today, game.level.level, game.streak.current]);
  const nu = nextUnlock(game.level.level);
  const jokerUsed = jokerUsedInWeek(state, today);
  const yesterday = addDays(today, -1);
  const jokerUsedYesterdayWeek = jokerUsedInWeek(state, yesterday);
  const todayXp = game.ledger.filter((e) => e.date === today);

  const setShift = (s: Shift) =>
    update((d) => {
      d.shifts[today] = s;
    });

  const toggleSupp = (id: string) => {
    vibrate(15);
    update((d) => {
      const dl = (d.days[today] ??= { date: today, supplements: {} });
      dl.supplements[id] = !dl.supplements[id];
    });
  };

  const applyJoker = (date: string) => {
    update((d) => {
      if (!d.jokers.includes(date)) d.jokers.push(date);
    });
    toast('Schicht-Joker eingesetzt', 'info', 'Deine Serie bleibt erhalten. Nächster Joker ab Montag.');
  };

  const quickClipboard = async () => {
    try {
      const records = await importFromClipboard(today);
      update((d) => applyHealthRecords(d, records, 'shortcut'));
      toast('Health-Daten importiert', 'success', describeRecords(records));
    } catch (err) {
      toast('Zwischenablage leer?', 'error', (err as Error).message);
      setHealthOpen(true);
    }
  };

  return (
    <div className="space-y-4">
      <header className="pt-safe flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-mute">
            {weekdayLong(today)}, {formatDate(today, { day: 'numeric', month: 'long' })}
          </p>
          <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight">
            {greeting()}
            {state.profile.name ? `, ${state.profile.name}` : ''}
          </h1>
        </div>
        <div className={cx('flex items-center gap-1.5 rounded-2xl px-3 py-2', game.streak.current > 0 ? 'bg-kcal/15 text-kcal' : 'bg-card2 text-faint')} aria-label={`Streak ${game.streak.current} Tage`}>
          <Flame size={20} fill={game.streak.current > 0 ? 'currentColor' : 'none'} />
          <span className="tabular text-lg font-extrabold">{game.streak.current}</span>
        </div>
      </header>

      {/* Avatar */}
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-line/70 bg-[radial-gradient(ellipse_at_50%_35%,#1d2a12_0%,#121417_55%,#0e0f12_100%)]">
        <Suspense fallback={<div className="flex h-80 w-full items-center justify-center text-sm text-faint">Avatar lädt …</div>}>
          <Avatar3D params={params} look={getLook(state.settings)} flexSignal={flexSignal} className="h-80 w-full" />
        </Suspense>
        <div className="pointer-events-none absolute left-4 top-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-mute">Level</p>
          <p className="text-glow font-display text-5xl font-black leading-none text-accent">{game.level.level}</p>
          <p className="mt-1 text-sm font-semibold">{titleForLevel(game.level.level)}</p>
        </div>
        <div className="pointer-events-none absolute right-4 top-4 flex flex-col items-end gap-1.5 text-right">
          <Chip color="var(--color-accent2)">
            <Shield size={12} /> {AURA_LABEL[params.aura].split(' (')[0]}
          </Chip>
          <Chip>{params.unlocks.length} Unlocks</Chip>
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="pointer-events-auto mt-1 flex h-10 items-center gap-1.5 rounded-full bg-black/55 px-3 text-xs font-semibold text-ink backdrop-blur active:scale-95"
          >
            <Palette size={15} className="text-accent" /> Anpassen
          </button>
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-4 pt-10">
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="font-semibold text-ink">
              {fmt(game.level.current)} / {fmt(game.level.needed)} XP
            </span>
            <span className="text-mute">{fmt(game.xp)} XP gesamt</span>
          </div>
          <ProgressBar value={game.level.current} max={game.level.needed} height={10} glow />
          <p className="mt-2 text-xs text-mute">
            {nu ? (
              <>
                Nächstes Unlock bei Level {nu.level}: <span className="font-semibold text-ink">{nu.name}</span>
              </>
            ) : (
              'Alle Unlocks freigeschaltet – Legende!'
            )}
            <span className="text-faint"> · Wischen zum Drehen, Tippen zum Flexen</span>
          </p>
        </div>
      </section>

      {/* Schicht */}
      <Card title="Heutige Schicht" icon={<Zap size={18} />}>
        <Segmented<Shift>
          value={shift}
          onChange={setShift}
          options={(['frueh', 'spaet', 'nacht', 'frei'] as Shift[]).map((s) => ({ value: s, label: SHIFT_LABEL[s] }))}
        />
        <p className="mt-3 text-sm leading-relaxed text-mute">{SHIFT_TIPS[shift]}</p>
        {shift === 'nacht' && planned && !doneToday.length && (
          <button onClick={() => go('training')} className="mt-2 flex w-full items-center justify-between rounded-xl bg-warn/10 px-3 py-2.5 text-left text-sm text-warn">
            <span>Nachtschicht am {planned.name}-Tag – Training verschieben?</span>
            <ChevronRight size={18} />
          </button>
        )}
      </Card>

      {/* Tagesringe */}
      <Card title="Heute" icon={<Target size={18} />} action={<span className="text-xs text-mute">Schrittziel {SHIFT_LABEL[shift] === 'Frei' ? 'freier Tag' : 'Arbeitstag'}</span>}>
        <div className="grid grid-cols-4 gap-2">
          <button onClick={() => go('nutrition')} className="flex flex-col items-center gap-1.5">
            <Ring value={totals.kcal} max={state.goals.kcal} color="var(--color-kcal)" size={72}>
              <span className="tabular text-sm font-bold">{fmt(totals.kcal)}</span>
            </Ring>
            <span className="text-[11px] text-mute">kcal / {fmt(state.goals.kcal)}</span>
          </button>
          <button onClick={() => go('nutrition')} className="flex flex-col items-center gap-1.5">
            <Ring value={totals.protein} max={state.goals.protein} color="var(--color-protein)" size={72}>
              <span className="tabular text-sm font-bold">{fmt(totals.protein)}</span>
            </Ring>
            <span className="text-[11px] text-mute">Protein / {state.goals.protein} g</span>
          </button>
          <button onClick={() => setHealthOpen(true)} className="flex flex-col items-center gap-1.5">
            <Ring value={day.steps ?? 0} max={stepGoal} color="var(--color-steps)" size={72}>
              <Footprints size={14} className="text-steps" />
              <span className="tabular text-xs font-bold">{day.steps != null ? fmt(day.steps) : '–'}</span>
            </Ring>
            <span className="text-[11px] text-mute">/ {fmt(stepGoal)}</span>
          </button>
          <button onClick={() => setHealthOpen(true)} className="flex flex-col items-center gap-1.5">
            <Ring value={day.sleepHours ?? 0} max={state.goals.sleepHours} color="var(--color-sleep)" size={72}>
              <Moon size={14} className="text-sleep" />
              <span className="tabular text-xs font-bold">{day.sleepHours != null ? `${fmt(day.sleepHours, 1)} h` : '–'}</span>
            </Ring>
            <span className="text-[11px] text-mute">/ {fmt(state.goals.sleepHours, 1)} h</span>
          </button>
        </div>
        {day.steps == null && (
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" size="sm" icon={<ClipboardPaste size={16} />} onClick={quickClipboard}>
              Health aus Zwischenablage
            </Button>
            <Button className="flex-1" size="sm" variant="outline" onClick={() => setHealthOpen(true)}>
              Manuell eintragen
            </Button>
          </div>
        )}
        {day.healthImportedAt && <p className="mt-3 text-[11px] text-faint">Apple-Health-Import: {new Date(day.healthImportedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</p>}
      </Card>

      {/* Daily Quests */}
      <Card
        title="Tages-Quests"
        icon={<Swords size={18} />}
        action={
          <Chip color={questsDone >= STREAK_THRESHOLD ? 'var(--color-accent)' : undefined}>
            {questsDone}/{quests.length} {questsDone >= STREAK_THRESHOLD ? '· Streak sicher' : `· ${STREAK_THRESHOLD} für Streak`}
          </Chip>
        }
      >
        <ul className="space-y-1.5">
          {quests.map((q) => (
            <li key={q.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
              <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2', q.done ? 'border-accent bg-accent text-black' : 'border-card3')}>{q.done && <Check size={14} strokeWidth={3} />}</span>
              <span className={cx('flex-1 text-sm', q.done ? 'text-ink' : 'text-mute')}>{q.label}</span>
              <span className="tabular text-xs text-faint">{q.detail}</span>
            </li>
          ))}
        </ul>
      </Card>

      {/* Supplements */}
      <Card title="Supplements" icon={<Pill size={18} />} action={<span className="text-xs text-mute">+5 XP je Haken</span>}>
        <div className="space-y-2">
          {state.supplements.map((s) => {
            const on = !!day.supplements[s.id];
            return (
              <button
                key={s.id}
                onClick={() => toggleSupp(s.id)}
                className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3.5 text-left transition active:scale-[0.99]', on ? 'border-accent/50 bg-accent/10' : 'border-line bg-card2')}
                aria-pressed={on}
              >
                <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2', on ? 'border-accent bg-accent text-black' : 'border-card3')}>{on && <Check size={16} strokeWidth={3} />}</span>
                <span className="flex-1">
                  <span className={cx('block text-[15px] font-semibold', on && 'text-accent')}>{s.name}</span>
                  <span className="block text-xs text-mute">
                    {s.dose} · {supplementTiming(s.timing, shift)}
                  </span>
                </span>
              </button>
            );
          })}
          {!state.supplements.length && <p className="text-sm text-mute">Keine Supplements angelegt (Settings).</p>}
        </div>
      </Card>

      {/* Training heute */}
      <Card title="Training heute" icon={<Dumbbell size={18} />}>
        {doneToday.length ? (
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent">
              <Check size={24} strokeWidth={3} />
            </div>
            <div className="flex-1">
              <p className="font-semibold">{doneToday.map((w) => w.name).join(' + ')} erledigt</p>
              <p className="text-sm text-mute">Stark! Erholung & Protein nicht vergessen.</p>
            </div>
          </div>
        ) : planned ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-lg font-bold">{planned.name}</p>
                <p className="text-sm text-mute">
                  {planned.exerciseIds.length} Übung{planned.exerciseIds.length === 1 ? '' : 'en'} · ca. {planned.durationMin} Min.
                </p>
              </div>
              <Chip color="var(--color-accent)">+100 XP</Chip>
            </div>
            <Button variant="primary" size="lg" className="w-full" onClick={() => go('training', 'start-workout')} icon={<Dumbbell size={20} />}>
              {state.activeWorkout ? 'Workout fortsetzen' : 'Training starten'}
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-mute">Ruhetag laut Plan. Lockere Schritte helfen bei der Regeneration.</p>
            <Button size="sm" variant="outline" onClick={() => go('training')}>
              Plan
            </Button>
          </div>
        )}
      </Card>

      {/* Streak & Joker */}
      <Card title="Streak & Schicht-Joker" icon={<Flame size={18} />}>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-card2 p-3">
            <p className="tabular text-2xl font-extrabold text-kcal">{game.streak.current}</p>
            <p className="text-[11px] text-mute">aktuelle Serie</p>
          </div>
          <div className="rounded-2xl bg-card2 p-3">
            <p className="tabular text-2xl font-extrabold">{game.streak.best}</p>
            <p className="text-[11px] text-mute">Rekord</p>
          </div>
          <div className="rounded-2xl bg-card2 p-3">
            <p className="text-2xl">{jokerUsed ? '🃏' : '🎴'}</p>
            <p className="text-[11px] text-mute">{jokerUsed ? 'Joker genutzt' : 'Joker bereit'}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-mute">Ein Streak-Tag zählt, wenn du mind. {STREAK_THRESHOLD} Tages-Quests erfüllst. Der Schicht-Joker pausiert die Serie 1× pro Woche – z. B. nach einer harten Nachtschicht.</p>
        {game.streak.rescuable > 0 && !jokerUsedYesterdayWeek && (
          <Button variant="primary" className="mt-3 w-full" onClick={() => applyJoker(yesterday)} icon={<Sparkles size={18} />}>
            Gestern verpasst – {game.streak.rescuable}-Tage-Serie mit Joker retten
          </Button>
        )}
        {!game.streak.todayDone && !game.streak.todayJoker && !jokerUsed && (
          <Button variant="outline" className="mt-3 w-full" onClick={() => applyJoker(today)}>
            🃏 Heute pausieren (Schicht-Joker)
          </Button>
        )}
        {game.streak.todayJoker && <p className="mt-3 rounded-xl bg-accent2/10 px-3 py-2 text-sm text-accent2">Heute ist pausiert – deine Serie ist sicher. Erholung zählt auch!</p>}
      </Card>

      {/* Questbuch */}
      <button
        type="button"
        onClick={() => setBookOpen(true)}
        className={cx('flex w-full items-center gap-3 rounded-[var(--radius-card)] border p-4 text-left active:scale-[0.99]', bookInfo.ready ? 'border-accent/60 bg-accent/10' : 'border-line/70 bg-card')}
      >
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-card3 text-accent">
          <BookOpen size={24} />
          {bookInfo.ready > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-extrabold text-black">{bookInfo.ready}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Questbuch</span>
          <span className="block text-sm text-mute">
            Kapitel {game.level.level} · {bookInfo.ready > 0 ? `${bookInfo.ready} Belohnung${bookInfo.ready === 1 ? '' : 'en'} abholbereit` : `${bookInfo.open} offene Quest${bookInfo.open === 1 ? '' : 's'}`}
          </span>
        </span>
        <ChevronRight size={20} className="text-faint" />
      </button>

      {/* Challenges */}
      <Card title="Wochen-Challenges" icon={<Trophy size={18} />} action={<span className="text-xs text-mute">neu jeden Montag</span>}>
        <div className="space-y-4">
          {challenges.map((c) => (
            <div key={c.def.id}>
              <div className="mb-1.5 flex items-start justify-between gap-2">
                <div>
                  <p className={cx('text-sm font-semibold', c.done && 'text-accent')}>
                    {c.done && '✓ '}
                    {c.def.title}
                  </p>
                  <p className="text-xs text-mute">{c.def.description}</p>
                </div>
                <Chip color={c.done ? 'var(--color-accent)' : undefined}>+{c.def.xp} XP</Chip>
              </div>
              <ProgressBar value={c.value} max={c.def.target} color={c.done ? 'var(--color-accent)' : 'var(--color-accent2)'} />
              <p className="tabular mt-1 text-right text-[11px] text-faint">
                {fmt(Math.min(c.value, c.def.target))} / {fmt(c.def.target)} {c.def.unit}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {/* XP heute */}
      {todayXp.length > 0 && (
        <Card title="XP heute" icon={<Sparkles size={18} />} action={<span className="tabular text-sm font-bold text-accent">+{fmt(todayXp.reduce((s, e) => s + e.amount, 0))}</span>}>
          <ul className="space-y-1.5">
            {todayXp
              .slice(-8)
              .reverse()
              .map((e) => (
                <li key={e.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate text-mute">{e.label}</span>
                  <span className="tabular shrink-0 font-semibold text-accent">+{e.amount}</span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      <HealthSheet open={healthOpen} onClose={() => setHealthOpen(false)} date={today} />
      <AvatarEditor open={editorOpen} onClose={() => setEditorOpen(false)} />
      <Questbook open={bookOpen} onClose={() => setBookOpen(false)} />
    </div>
  );
}
