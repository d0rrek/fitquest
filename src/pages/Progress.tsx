import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Dumbbell, Moon, Scale, Sparkles, UtensilsCrossed } from 'lucide-react';
import { useGame, useStore } from '../lib/store';
import { Button, Card, NumberInput, PageHeader, Segmented, inputClass } from '../components/ui';
import { CHART, ChartCard, ChartTooltip, LegendDots, StatTile, axisProps } from '../components/charts';
import { useToast } from '../components/Toast';
import { formatDate, lastNDays, weekdayShort } from '../lib/date';
import { dayTotals, getDay, kcalInRange, movingAverage, proteinReached, sleepReached, stepGoalFor } from '../lib/metrics';
import { exerciseHistory, fmtKg } from '../lib/training';
import { fmt } from '../lib/util';

type Range = '7' | '30' | '90';

export default function Progress() {
  const { state, update, today } = useStore();
  const game = useGame();
  const toast = useToast();
  const [range, setRange] = useState<Range>('30');
  const n = Number(range);
  const days = useMemo(() => lastNDays(today, n), [today, n]);
  const tickFmt = (d: string) => (n <= 7 ? weekdayShort(d) : formatDate(d));
  const fullLabel = (d: string) => formatDate(d, { weekday: 'short', day: '2-digit', month: '2-digit' });

  // ---------- Gewicht ----------
  const [weightInput, setWeightInput] = useState<number | undefined>(getDay(state, today).weight);
  const weightAll = useMemo(() => {
    const extra = 6; // Vorlauf für gleitenden Durchschnitt
    const span = lastNDays(today, n + extra);
    const vals = span.map((d) => state.days[d]?.weight);
    const ma = movingAverage(vals, 7);
    return span.map((d, i) => ({ date: d, weight: vals[i], avg: vals.slice(0, i + 1).some((v) => v != null) ? ma[i] : undefined })).slice(extra);
  }, [state.days, today, n]);
  const weightPoints = weightAll.filter((p) => p.weight != null);
  const lastAvg = [...weightAll].reverse().find((p) => p.avg != null)?.avg;
  const firstAvg = weightAll.find((p) => p.avg != null)?.avg;
  const hasWeight = weightPoints.length > 0;

  // ---------- Kraft ----------
  const strengthExercises = state.exercises.filter((e) => e.type === 'kraft' && exerciseHistory(state, e.id).length > 0);
  const [exId, setExId] = useState<string>('');
  const selectedEx = strengthExercises.find((e) => e.id === exId) ?? strengthExercises[0];
  const strength = useMemo(() => (selectedEx ? exerciseHistory(state, selectedEx.id).map((h) => ({ date: h.date, e1rm: Math.round(h.e1rm * 10) / 10, volume: Math.round(h.volume), top: h.topWeight })) : []), [state, selectedEx]);

  // ---------- Ernährung ----------
  const nutrition = useMemo(
    () =>
      days.map((d) => {
        const t = dayTotals(state, d);
        return { date: d, kcal: t.meals.length ? Math.round(t.kcal) : undefined, protein: t.meals.length ? Math.round(t.protein) : undefined, logged: t.meals.length > 0, pOk: t.meals.length > 0 && proteinReached(state, t.protein), kOk: t.meals.length > 0 && kcalInRange(state, t.kcal) };
      }),
    [state, days],
  );
  const loggedDays = nutrition.filter((x) => x.logged);
  const avgKcal = loggedDays.length ? loggedDays.reduce((s, x) => s + (x.kcal ?? 0), 0) / loggedDays.length : 0;
  const avgProtein = loggedDays.length ? loggedDays.reduce((s, x) => s + (x.protein ?? 0), 0) / loggedDays.length : 0;

  // ---------- Schlaf & Schritte ----------
  const health = useMemo(
    () =>
      days.map((d) => {
        const day = getDay(state, d);
        return { date: d, steps: day.steps, goal: stepGoalFor(state, d), sleep: day.sleepHours, sOk: (day.steps ?? 0) >= stepGoalFor(state, d), slOk: sleepReached(state, day.sleepHours) };
      }),
    [state, days],
  );
  const stepDays = health.filter((h) => h.steps != null);
  const sleepDays = health.filter((h) => h.sleep != null);

  // ---------- XP pro Woche ----------
  const xpWeeks = useMemo(() => {
    const out: { label: string; xp: number }[] = [];
    for (let w = 7; w >= 0; w--) {
      const span = lastNDays(today, 7 + w * 7).slice(0, 7);
      const xp = game.ledger.filter((e) => e.date >= span[0] && e.date <= span[6]).reduce((s, e) => s + e.amount, 0);
      out.push({ label: formatDate(span[0]), xp });
    }
    return out;
  }, [game.ledger, today]);

  const saveWeight = () => {
    if (!weightInput) return;
    update((d) => {
      const day = (d.days[today] ??= { date: today, supplements: {} });
      day.weight = weightInput;
    });
    toast('Gewicht gespeichert', 'success', `${fmtKg(weightInput)} kg`);
  };

  const barSize = n <= 7 ? 18 : n <= 30 ? 7 : 3;

  return (
    <div className="space-y-4">
      <PageHeader title="Fortschritt" subtitle={`Level ${game.level.level} · ${fmt(game.xp)} XP`} />
      <Segmented<Range>
        value={range}
        onChange={setRange}
        options={[
          { value: '7', label: '7 Tage' },
          { value: '30', label: '30 Tage' },
          { value: '90', label: '90 Tage' },
        ]}
      />

      {/* Gewicht */}
      <ChartCard
        title="Gewicht"
        icon={<Scale size={18} />}
        table={{ head: ['Datum', 'Gewicht', 'Ø 7 Tage'], rows: weightAll.filter((p) => p.weight != null).reverse().map((p) => [fullLabel(p.date), `${fmtKg(p.weight!)} kg`, p.avg != null ? `${fmtKg(p.avg)} kg` : '–']) }}
        footer={
          <div className="mt-3 flex gap-2">
            <NumberInput value={weightInput} onChange={setWeightInput} unit="kg" placeholder="Heute wiegen" className="flex-1" ariaLabel="Gewicht heute" />
            <Button variant="primary" onClick={saveWeight} disabled={!weightInput}>
              Eintragen
            </Button>
          </div>
        }
      >
        <div className="mb-3 grid grid-cols-3 gap-2">
          <StatTile label="Ø 7 Tage" value={lastAvg != null ? `${fmtKg(lastAvg)}` : '–'} sub="kg" />
          <StatTile label={`Veränderung (${n} T.)`} value={lastAvg != null && firstAvg != null ? `${lastAvg - firstAvg > 0 ? '+' : ''}${fmtKg(Math.round((lastAvg - firstAvg) * 10) / 10)}` : '–'} sub="kg" />
          <StatTile label="bis Zielgewicht" value={lastAvg != null ? fmtKg(Math.round(Math.max(0, lastAvg - state.profile.goalWeight) * 10) / 10) : '–'} sub={`Ziel ${fmtKg(state.profile.goalWeight)} kg`} />
        </div>
        {hasWeight ? (
          <>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={weightAll} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis dataKey="date" tickFormatter={tickFmt} {...axisProps} minTickGap={18} />
                  <YAxis domain={[(min: number) => Math.floor(Math.min(min, state.profile.goalWeight) - 0.5), (max: number) => Math.ceil(Math.max(max, state.profile.goalWeight) + 0.5)]} {...axisProps} width={42} tickFormatter={(v: number) => fmtKg(Math.round(v))} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip unit={{ weight: ' kg', avg: ' kg' }} labelFormatter={fullLabel} />} cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }} />
                  <ReferenceLine y={state.profile.goalWeight} stroke={CHART.goal} strokeDasharray="4 4" label={{ value: 'Ziel', fill: CHART.goal, fontSize: 11, position: 'right' }} />
                  <Line dataKey="weight" name="Tageswert" stroke="none" dot={{ r: 3.5, fill: CHART.weightRaw, stroke: '#15171b', strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} connectNulls={false} />
                  <Line dataKey="avg" name="Ø 7 Tage" stroke={CHART.weightAvg} strokeWidth={2} dot={false} connectNulls type="monotone" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <LegendDots
              items={[
                { label: 'Tageswert', color: CHART.weightRaw },
                { label: 'Gleitender Ø (7 Tage)', color: CHART.weightAvg, shape: 'line' },
                { label: 'Zielgewicht', color: CHART.goal, shape: 'dash' },
              ]}
            />
          </>
        ) : (
          <p className="py-6 text-center text-sm text-mute">Noch keine Gewichtswerte – trag unten dein heutiges Gewicht ein (am besten morgens nüchtern).</p>
        )}
      </ChartCard>

      {/* Kraft */}
      <ChartCard
        title="Kraftentwicklung"
        icon={<Dumbbell size={18} />}
        table={{ head: ['Datum', 'e1RM', 'Volumen', 'Top-Gewicht'], rows: [...strength].reverse().map((s) => [fullLabel(s.date), `${fmtKg(s.e1rm)} kg`, `${fmt(s.volume)} kg`, `${fmtKg(s.top)} kg`]) }}
      >
        {selectedEx ? (
          <>
            <select className={`${inputClass} mb-3`} value={selectedEx.id} onChange={(e) => setExId(e.target.value)} aria-label="Übung wählen">
              {strengthExercises.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <div className="mb-3 grid grid-cols-3 gap-2">
              <StatTile label="Bestes e1RM" value={fmtKg(Math.max(...strength.map((s) => s.e1rm)))} sub="kg" />
              <StatTile label="Letztes e1RM" value={fmtKg(strength[strength.length - 1]?.e1rm ?? 0)} sub="kg" />
              <StatTile label="Einheiten" value={strength.length} />
            </div>
            <p className="mb-1 text-xs font-semibold text-mute">Geschätztes 1RM (Epley){selectedEx.bodyweight ? ' – inkl. Körpergewicht' : ''}</p>
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={strength} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis dataKey="date" tickFormatter={(d: string) => formatDate(d)} {...axisProps} minTickGap={18} />
                  <YAxis domain={['dataMin - 5', 'dataMax + 5']} {...axisProps} width={42} allowDecimals={false} tickFormatter={(v: number) => fmt(v)} />
                  <Tooltip content={<ChartTooltip unit={{ e1rm: ' kg' }} labelFormatter={fullLabel} />} cursor={{ stroke: CHART.axis, strokeDasharray: '3 3' }} />
                  <Line dataKey="e1rm" name="e1RM" stroke={CHART.strength} strokeWidth={2} dot={{ r: 4, fill: CHART.strength, stroke: '#15171b', strokeWidth: 2 }} activeDot={{ r: 6 }} type="monotone" isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="mb-1 mt-4 text-xs font-semibold text-mute">Gesamtvolumen pro Einheit (kg × Wdh.)</p>
            <div className="h-32">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={strength} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis dataKey="date" tickFormatter={(d: string) => formatDate(d)} {...axisProps} minTickGap={18} />
                  <YAxis {...axisProps} width={42} tickFormatter={(v: number) => (v >= 1000 ? `${fmt(v / 1000, 1)}k` : fmt(v))} />
                  <Tooltip content={<ChartTooltip unit={{ volume: ' kg' }} labelFormatter={fullLabel} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                  <Bar dataKey="volume" name="Volumen" fill={CHART.volume} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <p className="py-6 text-center text-sm text-mute">Sobald du Workouts loggst, siehst du hier e1RM und Volumen pro Übung.</p>
        )}
      </ChartCard>

      {/* Ernährung */}
      <ChartCard
        title="Kalorien & Protein"
        icon={<UtensilsCrossed size={18} />}
        table={{ head: ['Datum', 'kcal', 'Protein', 'Ziele'], rows: [...nutrition].reverse().filter((x) => x.logged).map((x) => [fullLabel(x.date), fmt(x.kcal), `${fmt(x.protein)} g`, `${x.pOk ? '✓ P' : '✗ P'} · ${x.kOk ? '✓ kcal' : '✗ kcal'}`]) }}
      >
        <div className="mb-3 grid grid-cols-3 gap-2">
          <StatTile label="Proteinziel" value={`${nutrition.filter((x) => x.pOk).length}/${n}`} sub="Tage erreicht" />
          <StatTile label="Ø Kalorien" value={fmt(avgKcal)} sub={`Ziel ${fmt(state.goals.kcal)}`} />
          <StatTile label="Ø Protein" value={`${fmt(avgProtein)} g`} sub={`Ziel ${state.goals.protein} g`} />
        </div>
        <p className="mb-1 text-xs font-semibold text-mute">Kalorien pro Tag</p>
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={nutrition} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="date" tickFormatter={tickFmt} {...axisProps} minTickGap={14} />
              <YAxis {...axisProps} width={42} tickFormatter={(v: number) => fmt(v)} />
              <Tooltip content={<ChartTooltip unit={{ kcal: ' kcal' }} labelFormatter={fullLabel} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <ReferenceLine y={state.goals.kcal} stroke={CHART.goal} strokeDasharray="4 4" label={{ value: 'Ziel', fill: CHART.goal, fontSize: 11, position: 'right' }} />
              <Bar dataKey="kcal" name="Kalorien" fill={CHART.kcal} radius={[4, 4, 0, 0]} barSize={barSize} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mb-1 mt-4 text-xs font-semibold text-mute">Protein pro Tag</p>
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={nutrition} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="date" tickFormatter={tickFmt} {...axisProps} minTickGap={14} />
              <YAxis {...axisProps} width={42} />
              <Tooltip content={<ChartTooltip unit={{ protein: ' g' }} labelFormatter={fullLabel} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <ReferenceLine y={state.goals.protein} stroke={CHART.goal} strokeDasharray="4 4" label={{ value: 'Ziel', fill: CHART.goal, fontSize: 11, position: 'right' }} />
              <Bar dataKey="protein" name="Protein" fill={CHART.protein} radius={[4, 4, 0, 0]} barSize={barSize} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* Schlaf & Schritte */}
      <ChartCard
        title="Schritte & Schlaf"
        icon={<Activity size={18} />}
        table={{ head: ['Datum', 'Schritte', 'Ziel', 'Schlaf'], rows: [...health].reverse().filter((h) => h.steps != null || h.sleep != null).map((h) => [fullLabel(h.date), h.steps != null ? fmt(h.steps) : '–', fmt(h.goal), h.sleep != null ? `${fmt(h.sleep, 1)} h` : '–']) }}
      >
        <div className="mb-3 grid grid-cols-3 gap-2">
          <StatTile label="Ø Schritte" value={stepDays.length ? fmt(stepDays.reduce((s, h) => s + (h.steps ?? 0), 0) / stepDays.length) : '–'} sub={`${health.filter((h) => h.sOk).length} Tage Ziel`} />
          <StatTile label="Ø Schlaf" value={sleepDays.length ? `${fmt(sleepDays.reduce((s, h) => s + (h.sleep ?? 0), 0) / sleepDays.length, 1)} h` : '–'} sub={`${health.filter((h) => h.slOk).length} Tage Ziel`} />
          <StatTile label="Daten" value={`${stepDays.length}/${n}`} sub="Tage erfasst" />
        </div>
        <p className="mb-1 text-xs font-semibold text-mute">Schritte (Ziel je nach Arbeits-/freiem Tag)</p>
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={health} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="date" tickFormatter={tickFmt} {...axisProps} minTickGap={14} />
              <YAxis {...axisProps} width={42} tickFormatter={(v: number) => (v >= 1000 ? `${fmt(v / 1000)}k` : fmt(v))} />
              <Tooltip content={<ChartTooltip labelFormatter={fullLabel} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey="steps" name="Schritte" fill={CHART.steps} radius={[4, 4, 0, 0]} barSize={barSize} isAnimationActive={false} />
              <Line dataKey="goal" name="Ziel" stroke={CHART.goal} strokeDasharray="4 4" strokeWidth={1.5} dot={false} type="stepAfter" isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <LegendDots
          items={[
            { label: 'Schritte', color: CHART.steps },
            { label: 'Tagesziel', color: CHART.goal, shape: 'dash' },
          ]}
        />
        <p className="mb-1 mt-4 flex items-center gap-1.5 text-xs font-semibold text-mute">
          <Moon size={12} /> Schlaf in Stunden
        </p>
        <div className="h-36">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={health} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="date" tickFormatter={tickFmt} {...axisProps} minTickGap={14} />
              <YAxis {...axisProps} width={42} domain={[0, (max: number) => Math.max(10, Math.ceil(max))]} allowDecimals={false} />
              <Tooltip content={<ChartTooltip unit={{ sleep: ' h' }} labelFormatter={fullLabel} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <ReferenceLine y={state.goals.sleepHours} stroke={CHART.goal} strokeDasharray="4 4" label={{ value: 'Ziel', fill: CHART.goal, fontSize: 11, position: 'right' }} />
              <Bar dataKey="sleep" name="Schlaf" fill={CHART.sleep} radius={[4, 4, 0, 0]} barSize={barSize} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      {/* XP */}
      <Card title="XP pro Woche" icon={<Sparkles size={18} />}>
        <div className="h-32">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={xpWeeks} margin={{ top: 10, right: 34, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} width={42} />
              <Tooltip content={<ChartTooltip unit={{ xp: ' XP' }} labelFormatter={(l) => `Woche ab ${l}`} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Bar dataKey="xp" name="XP" fill={CHART.protein} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
