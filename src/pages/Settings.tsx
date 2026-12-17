import { useRef, useState } from 'react';
import { Apple, Calculator, Copy, Download, Eye, EyeOff, HardDrive, KeyRound, Loader2, Pill, Plus, Smartphone, Target, Trash2, Upload, User, Wand2, Clock, Dumbbell } from 'lucide-react';
import type { AIProvider, Shift, Supplement } from '../types';
import { useStore } from '../lib/store';
import { useToast } from '../components/Toast';
import { Button, Card, Field, NumberInput, PageHeader, Segmented, Sheet, TextInput, Toggle, inputClass } from '../components/ui';
import { HealthSheet } from '../components/HealthSheet';
import { SKIN_TONES } from '../components/skinTones';
import { ANTHROPIC_MODELS } from '../data/defaults';
import { createDefaultState } from '../data/defaults';
import { exportBackup, parseBackup } from '../lib/storage';
import { testConnection } from '../lib/ai';
import { SHIFT_LABEL } from '../lib/metrics';
import { cx, uid } from '../lib/util';

function appBaseUrl() {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  return u.toString();
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function Settings() {
  const { state, update, replace, today } = useStore();
  const toast = useToast();
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetText, setResetText] = useState('');
  const [includeKeys, setIncludeKeys] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const p = state.profile;
  const g = state.goals;
  const ai = state.ai;
  const customModel = !ANTHROPIC_MODELS.some((m) => m.id === ai.anthropicModel);
  const shortcutUrl = `${appBaseUrl()}?steps=6500&sleep=7.5&date=${today}`;

  const autoMacros = () =>
    update((d) => {
      const fat = Math.round((d.goals.kcal * 0.28) / 9);
      const carbs = Math.max(0, Math.round((d.goals.kcal - d.goals.protein * 4 - fat * 9) / 4));
      d.goals.fat = fat;
      d.goals.carbs = carbs;
    });

  const runTest = async () => {
    setTesting(true);
    try {
      const msg = await testConnection(state.ai);
      toast('Verbindung erfolgreich ✓', 'success', msg);
    } catch (e) {
      toast('Verbindung fehlgeschlagen', 'error', (e as Error).message);
    } finally {
      setTesting(false);
    }
  };

  const doExport = async () => {
    try {
      const how = await exportBackup(state, includeKeys);
      update((d) => {
        d.settings.lastBackupAt = new Date().toISOString();
      });
      toast(how === 'shared' ? 'Backup geteilt' : 'Backup heruntergeladen', 'success');
    } catch (e) {
      if ((e as DOMException)?.name !== 'AbortError') toast('Export fehlgeschlagen', 'error', (e as Error).message);
    }
  };

  const doImport = async (file?: File) => {
    if (!file) return;
    try {
      const imported = parseBackup(await file.text());
      // Lokale API-Keys behalten, wenn das Backup keine enthält
      if (!imported.ai.anthropicKey) imported.ai.anthropicKey = state.ai.anthropicKey;
      if (!imported.ai.openaiKey) imported.ai.openaiKey = state.ai.openaiKey;
      replace(imported);
      toast('Backup importiert', 'success', `${imported.meals.length} Mahlzeiten · ${imported.workouts.length} Workouts`);
    } catch (e) {
      toast('Import fehlgeschlagen', 'error', (e as Error).message);
    }
  };

  const setSupp = (i: number, patch: Partial<Supplement>) =>
    update((d) => {
      Object.assign(d.supplements[i], patch);
    });

  const backupAge = state.settings.lastBackupAt ? Math.floor((Date.now() - new Date(state.settings.lastBackupAt).getTime()) / 86_400_000) : null;
  const isStandalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone;

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" subtitle="Alles bleibt lokal auf deinem Gerät" />

      {/* Profil */}
      <Card title="Profil" icon={<User size={18} />}>
        <div className="space-y-3">
          <Field label="Name">
            <TextInput value={p.name} onChange={(e) => update((d) => void (d.profile.name = e.target.value))} placeholder="Dein Vorname" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Größe">
              <NumberInput value={p.heightCm} onChange={(v) => update((d) => void (d.profile.heightCm = v ?? 180))} unit="cm" decimal={false} />
            </Field>
            <Field label="Startgewicht">
              <NumberInput value={p.startWeight} onChange={(v) => update((d) => void (d.profile.startWeight = v ?? 80))} unit="kg" />
            </Field>
            <Field label="Zielgewicht">
              <NumberInput value={p.goalWeight} onChange={(v) => update((d) => void (d.profile.goalWeight = v ?? 80))} unit="kg" />
            </Field>
          </div>
          <Field label="Ernährungsstil">
            <Segmented
              value={p.diet}
              onChange={(v) => update((d) => void (d.profile.diet = v))}
              options={[
                { value: 'vegetarisch', label: 'Vegetarisch' },
                { value: 'vegan', label: 'Vegan' },
              ]}
            />
          </Field>
          <Field label="Avatar-Hautton">
            <div className="flex gap-3">
              {SKIN_TONES.map((c, i) => (
                <button
                  key={c}
                  aria-label={`Hautton ${i + 1}`}
                  aria-pressed={state.settings.avatarSkin === i}
                  onClick={() => update((d) => void (d.settings.avatarSkin = i))}
                  className={cx('h-10 w-10 rounded-full border-2 transition', state.settings.avatarSkin === i ? 'scale-110 border-accent' : 'border-transparent')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </Field>
        </div>
      </Card>

      {/* Ziele */}
      <Card
        title="Tagesziele"
        icon={<Target size={18} />}
        action={
          <Button size="sm" variant="ghost" onClick={autoMacros} icon={<Calculator size={16} />}>
            KH/Fett berechnen
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kalorien">
            <NumberInput value={g.kcal} onChange={(v) => update((d) => void (d.goals.kcal = v ?? 2500))} unit="kcal" decimal={false} />
          </Field>
          <Field label="Protein">
            <NumberInput value={g.protein} onChange={(v) => update((d) => void (d.goals.protein = v ?? 180))} unit="g" decimal={false} />
          </Field>
          <Field label="Kohlenhydrate">
            <NumberInput value={g.carbs} onChange={(v) => update((d) => void (d.goals.carbs = v ?? 250))} unit="g" decimal={false} />
          </Field>
          <Field label="Fett">
            <NumberInput value={g.fat} onChange={(v) => update((d) => void (d.goals.fat = v ?? 75))} unit="g" decimal={false} />
          </Field>
          <Field label="Schritte Arbeitstag">
            <NumberInput value={g.stepsWork} onChange={(v) => update((d) => void (d.goals.stepsWork = v ?? 5000))} decimal={false} />
          </Field>
          <Field label="Schritte frei">
            <NumberInput value={g.stepsOff} onChange={(v) => update((d) => void (d.goals.stepsOff = v ?? 7000))} decimal={false} />
          </Field>
          <Field label="Schlaf">
            <NumberInput value={g.sleepHours} onChange={(v) => update((d) => void (d.goals.sleepHours = v ?? 7.5))} unit="h" />
          </Field>
        </div>
        <p className="mt-3 text-xs text-faint">
          Protein: {(g.protein / Math.max(1, p.startWeight)).toLocaleString('de-DE', { maximumFractionDigits: 1 })} g/kg Körpergewicht – für Muskelaufbau im Defizit sind 1,8–2,2 g/kg sinnvoll.
        </p>
      </Card>

      {/* Schichtdienst */}
      <Card title="Schichtdienst" icon={<Clock size={18} />}>
        <div className="space-y-3">
          <Field label="Standard-Schicht (wenn für einen Tag nichts gewählt ist)">
            <Segmented<Shift> value={state.defaultShift} onChange={(v) => update((d) => void (d.defaultShift = v))} options={(['frueh', 'spaet', 'nacht', 'frei'] as Shift[]).map((s) => ({ value: s, label: SHIFT_LABEL[s] }))} />
          </Field>
          <Field label="Tageswechsel" hint="Alles vor dieser Uhrzeit zählt noch zum Vortag – ideal für Nachtschichten (Snack um 2 Uhr = gestriger Tag).">
            <select className={inputClass} value={state.settings.dayStartHour} onChange={(e) => update((d) => void (d.settings.dayStartHour = Number(e.target.value)))}>
              {[0, 2, 3, 4, 5, 6, 8].map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00 Uhr
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      {/* Supplements */}
      <Card title="Supplements" icon={<Pill size={18} />}>
        <div className="space-y-3">
          {state.supplements.map((s, i) => (
            <div key={s.id} className="space-y-2 rounded-2xl bg-card2 p-3">
              <div className="flex gap-2">
                <TextInput value={s.name} onChange={(e) => setSupp(i, { name: e.target.value })} aria-label="Name" className="flex-1" />
                <Button
                  variant="danger"
                  aria-label="Supplement entfernen"
                  icon={<Trash2 size={18} />}
                  onClick={() =>
                    update((d) => {
                      d.supplements.splice(i, 1);
                    })
                  }
                >
                  {''}
                </Button>
              </div>
              <div className="flex gap-2">
                <TextInput value={s.dose} onChange={(e) => setSupp(i, { dose: e.target.value })} aria-label="Dosis" className="flex-1" placeholder="Dosis" />
                <select value={s.timing} onChange={(e) => setSupp(i, { timing: e.target.value as Supplement['timing'] })} className={cx(inputClass, 'w-32')} aria-label="Zeitpunkt">
                  <option value="morgens">morgens</option>
                  <option value="mittags">mittags</option>
                  <option value="abends">abends</option>
                </select>
              </div>
            </div>
          ))}
          <Button
            variant="outline"
            className="w-full"
            icon={<Plus size={18} />}
            onClick={() =>
              update((d) => {
                d.supplements.push({ id: uid(), name: 'Neues Supplement', dose: '1 Portion', timing: 'morgens' });
              })
            }
          >
            Supplement hinzufügen
          </Button>
        </div>
      </Card>

      {/* KI */}
      <Card title="KI (Foto-Analyse & Rezepte)" icon={<KeyRound size={18} />}>
        <div className="space-y-3">
          <Segmented<AIProvider>
            value={ai.provider}
            onChange={(v) => update((d) => void (d.ai.provider = v))}
            options={[
              { value: 'anthropic', label: 'Claude (Anthropic)' },
              { value: 'openai', label: 'OpenAI' },
            ]}
          />
          <Field label={ai.provider === 'anthropic' ? 'Anthropic API-Key' : 'OpenAI API-Key'} hint={ai.provider === 'anthropic' ? 'Erstellen unter console.anthropic.com → API Keys' : 'Erstellen unter platform.openai.com → API keys'}>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                className={cx(inputClass, 'pr-12 font-mono text-sm')}
                placeholder={ai.provider === 'anthropic' ? 'sk-ant-…' : 'sk-…'}
                value={ai.provider === 'anthropic' ? ai.anthropicKey : ai.openaiKey}
                onChange={(e) =>
                  update((d) => {
                    if (d.ai.provider === 'anthropic') d.ai.anthropicKey = e.target.value.trim();
                    else d.ai.openaiKey = e.target.value.trim();
                  })
                }
              />
              <button type="button" aria-label={showKey ? 'Key verbergen' : 'Key anzeigen'} onClick={() => setShowKey(!showKey)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-mute">
                {showKey ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>
          {ai.provider === 'anthropic' ? (
            <Field label="Modell">
              <select className={inputClass} value={customModel ? 'custom' : ai.anthropicModel} onChange={(e) => update((d) => void (d.ai.anthropicModel = e.target.value === 'custom' ? '' : e.target.value))}>
                {ANTHROPIC_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
                <option value="custom">Anderes Modell …</option>
              </select>
              {customModel && <TextInput className="mt-2 font-mono text-sm" value={ai.anthropicModel} placeholder="Modell-ID" onChange={(e) => update((d) => void (d.ai.anthropicModel = e.target.value.trim()))} />}
            </Field>
          ) : (
            <Field label="Modell (muss Bilder unterstützen)">
              <TextInput className="font-mono text-sm" value={ai.openaiModel} onChange={(e) => update((d) => void (d.ai.openaiModel = e.target.value.trim()))} />
            </Field>
          )}
          <Button className="w-full" onClick={runTest} disabled={testing} icon={testing ? <Loader2 size={18} className="animate-spin" /> : <Wand2 size={18} />}>
            Verbindung testen
          </Button>
          <p className="text-xs leading-relaxed text-faint">
            🔒 Der Key wird ausschließlich in diesem Browser gespeichert und nur direkt an {ai.provider === 'anthropic' ? 'api.anthropic.com' : 'api.openai.com'} gesendet – es gibt keinen FitQuest-Server. Kosten pro Foto-Analyse: wenige Cent. Tipp: Setze im Anbieter-Dashboard ein Ausgabenlimit.
          </p>
        </div>
      </Card>

      {/* Apple Health */}
      <Card title="Apple Watch / Health" icon={<Apple size={18} />}>
        <div className="space-y-3 text-sm">
          <p className="text-mute">Ein iOS-Kurzbefehl liest Schritte & Schlaf aus Apple Health und übergibt sie an FitQuest – per Zwischenablage (empfohlen für die Home-Bildschirm-App) oder per Link.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={() => setHealthOpen(true)}>
              Daten importieren
            </Button>
            <Button
              onClick={async () => {
                const ok = await copy(shortcutUrl);
                toast(ok ? 'Link kopiert' : 'Kopieren nicht möglich', ok ? 'success' : 'error');
              }}
              icon={<Copy size={16} />}
            >
              Link kopieren
            </Button>
          </div>
          <div className="rounded-2xl bg-card2 p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-mute">Link-Format</p>
            <code className="block break-all font-mono text-xs text-accent">{shortcutUrl}</code>
            <p className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-mute">Zwischenablage-Format (JSON)</p>
            <code className="block break-all font-mono text-xs text-accent">{`{"steps": 6500, "sleep": 7.5, "date": "${today}"}`}</code>
            <p className="mt-2 text-xs text-faint">Schlaf darf in Stunden, Minuten oder Sekunden kommen (wird automatisch erkannt), Zahlen auch mit Komma. Optional: "weight". Mehrere Tage als JSON-Array.</p>
          </div>
          <details className="rounded-2xl bg-card2 p-3">
            <summary className="cursor-pointer font-semibold">Anleitung: Kurzbefehl bauen</summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-mute">
              <li>
                App <b className="text-ink">Kurzbefehle</b> → <b className="text-ink">+</b> → Name „FitQuest Sync“.
              </li>
              <li>
                Aktion <b className="text-ink">Health-Samples suchen</b>: Typ <i>Schritte</i>, Startdatum <i>ist heute</i>, <b className="text-ink">Gruppieren nach: Tag</b> (verhindert doppelte Zählung iPhone + Watch).
              </li>
              <li>
                <b className="text-ink">Statistik berechnen</b> → <i>Summe</i> der Health-Samples. (Variable „Schritte“)
              </li>
              <li>
                Erneut <b className="text-ink">Health-Samples suchen</b>: Typ <i>Schlafanalyse</i>, Startdatum <i>in den letzten 1 Tag(en)</i>, Filter <i>Wert ist nicht „Wach“</i> und <i>Wert ist nicht „Im Bett“</i>.
              </li>
              <li>
                <b className="text-ink">Details von Health-Samples abrufen</b> → <i>Dauer</i>, dann <b className="text-ink">Statistik berechnen</b> → <i>Summe</i>. (Variable „Schlaf“ – Einheit egal)
              </li>
              <li>
                <b className="text-ink">Text</b>: <code className="text-accent">{'{"steps": [Schritte], "sleep": [Schlaf], "date": "[Aktuelles Datum]"}'}</code> → <b className="text-ink">In Zwischenablage kopieren</b>. (Datum: Format <i>Kurz</i>, Uhrzeit <i>Ohne</i> – so landet der Import auch am nächsten Morgen beim richtigen Tag.)
              </li>
              <li>
                Optional: <b className="text-ink">Mitteilung anzeigen</b> „Health-Daten bereit – FitQuest öffnen“. In der App dann <i>„Health aus Zwischenablage“</i> tippen.
              </li>
              <li>
                Automatisieren: Tab <b className="text-ink">Automation</b> → <i>Tageszeit</i> (z. B. 21:30 oder nach Schichtende) → „Sofort ausführen“.
              </li>
            </ol>
            <p className="mt-3 text-xs text-faint">
              Alternative per Link: Statt Zwischenablage die Aktion <b>URL öffnen</b> mit <code>{appBaseUrl()}?steps=[Schritte]&amp;sleep=[Schlaf]</code>. Hinweis: iOS öffnet Links immer in Safari – die Home-Bildschirm-App hat einen getrennten Speicher. Der Link-Weg passt daher, wenn du FitQuest in Safari nutzt.
            </p>
          </details>
        </div>
      </Card>

      {/* Training */}
      <Card title="Training" icon={<Dumbbell size={18} />}>
        <div className="flex items-center justify-between">
          <span className="text-sm">
            Satzpausen-Timer
            <span className="block text-xs text-mute">Startet automatisch nach jedem abgehakten Satz</span>
          </span>
          <Toggle checked={state.settings.restTimer} onChange={(v) => update((d) => void (d.settings.restTimer = v))} label="Satzpausen-Timer" />
        </div>
      </Card>

      {/* Daten */}
      <Card title="Daten & Backup" icon={<HardDrive size={18} />}>
        <div className="space-y-3">
          <p className={cx('text-sm', backupAge == null || backupAge > 14 ? 'text-warn' : 'text-mute')}>
            {backupAge == null ? 'Noch kein Backup erstellt.' : backupAge === 0 ? 'Letztes Backup: heute.' : `Letztes Backup: vor ${backupAge} Tag${backupAge === 1 ? '' : 'en'}.`} Daten liegen nur auf diesem Gerät – sichere regelmäßig (z. B. in iCloud Drive).
          </p>
          <div className="flex items-center justify-between rounded-2xl bg-card2 px-4 py-3">
            <span className="text-sm">API-Keys mit exportieren</span>
            <Toggle checked={includeKeys} onChange={setIncludeKeys} label="API-Keys mit exportieren" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" onClick={doExport} icon={<Download size={18} />}>
              Export (JSON)
            </Button>
            <Button onClick={() => fileRef.current?.click()} icon={<Upload size={18} />}>
              Import
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              doImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button variant="danger" className="w-full" onClick={() => setResetOpen(true)} icon={<Trash2 size={18} />}>
            Alle Daten löschen
          </Button>
        </div>
      </Card>

      {/* Installation */}
      <Card title="Als App installieren" icon={<Smartphone size={18} />}>
        {isStandalone ? (
          <p className="text-sm text-accent">✓ FitQuest läuft als Home-Bildschirm-App.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-mute">
            <li>Diese Seite in Safari öffnen.</li>
            <li>
              Teilen-Symbol <b className="text-ink">⬆︎</b> antippen.
            </li>
            <li>
              <b className="text-ink">Zum Home-Bildschirm</b> wählen → Hinzufügen.
            </li>
          </ol>
        )}
        <p className="mt-3 text-xs text-faint">FitQuest v1.0 · funktioniert offline · keine Blutwerte, kein Tracking, kein Server.</p>
      </Card>

      <HealthSheet open={healthOpen} onClose={() => setHealthOpen(false)} date={today} />

      <Sheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Alle Daten löschen?"
        footer={
          <Button
            variant="danger"
            className="w-full"
            disabled={resetText.trim().toUpperCase() !== 'LÖSCHEN'}
            onClick={() => {
              replace(createDefaultState());
              setResetOpen(false);
              setResetText('');
              toast('Alle Daten gelöscht', 'info');
            }}
          >
            Endgültig löschen
          </Button>
        }
      >
        <p className="mb-3 text-sm text-mute">Mahlzeiten, Workouts, XP, Einstellungen und API-Keys werden von diesem Gerät entfernt. Erstelle vorher ein Backup. Tippe zur Bestätigung LÖSCHEN.</p>
        <TextInput value={resetText} onChange={(e) => setResetText(e.target.value)} placeholder="LÖSCHEN" autoCapitalize="characters" />
      </Sheet>
    </div>
  );
}
