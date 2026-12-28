# FitQuest ⚡

Persönliche, mobile-first PWA für Training, Ernährung, Schlaf & Schritte – mit 3D-Avatar, XP, Streaks und Schicht-Joker.
Läuft komplett im Browser, ohne Backend. Alle Daten bleiben auf dem Gerät (`localStorage`), Backup als JSON.

## Schnellstart

```bash
npm install
npm run dev        # Entwicklungsserver (auch im WLAN erreichbar: http://<deine-IP>:5173)
npm run build      # Produktions-Build nach dist/ (inkl. Service Worker)
npm run preview    # Build lokal testen
npm run typecheck  # nur TypeScript prüfen
```

Voraussetzung: Node.js ≥ 20.

## Aufs iPhone bringen

Service Worker und „Zum Home-Bildschirm“ brauchen **HTTPS**. Am einfachsten:

- **GitHub Pages:** Repo anlegen, pushen, unter *Settings → Pages → Source* „GitHub Actions“ wählen – der Workflow in `.github/workflows/deploy.yml` baut und veröffentlicht automatisch.
- **Netlify / Vercel / Cloudflare Pages:** Build-Befehl `npm run build`, Ausgabeordner `dist`.

Die App nutzt relative Pfade (`base: './'`) und läuft daher auch in Unterordnern (z. B. `https://name.github.io/fitquest/`).

Dann in **Safari** öffnen → Teilen → **Zum Home-Bildschirm**.

> Wichtig: Die Home-Bildschirm-App hat einen **eigenen Speicher**, getrennt von Safari.
> Nutze die App am besten nur über das Home-Bildschirm-Icon und mach regelmäßig ein Backup (Settings → Backup).

## Funktionen

| Tab | Inhalt |
|---|---|
| **Start** | 3D-Avatar (drehbar, Tippen = Pose, Aussehen anpassbar – auch per KI aus einem Selfie), Level & XP, Schicht-Umschalter, Tagesringe, Quests, Supplements, Streak & Schicht-Joker, Wochen-Challenges |
| **Quests** | Questbuch: optionale Quests je Level für extra XP |
| **Ernährung** | KI-Foto-Scanner für Mahlzeiten & Speisekarten, Essen beschreiben per Text oder Sprache (KI berechnet die Nährwerte), manuelles Loggen, Favoriten, KI-Rezepte nach Rest-Makros (offline-Rezepte ohne API-Key) |
| **Training** | Wochenplan (Mo Push · Mi Cardio · Fr Pull) mit Schicht-Konflikt-Erkennung, Workout-Logging, Pausentimer, Progressive-Overload-Vorschläge, PB-Erkennung |
| **Fortschritt** | Gewicht + 7-Tage-Schnitt, e1RM & Volumen je Übung, Kalorien/Protein, Schritte, Schlaf, XP pro Woche (7/30/90 Tage, jeweils auch als Tabelle) |
| **Settings** | Profil & Ziele, Schichten & Tageswechsel, Supplements, KI-Anbieter & API-Key, Apple-Health-Import, Backup |

## KI (optional)

In *Settings → KI* eigenen API-Key hinterlegen (Anthropic oder OpenAI). Der Key wird nur in `localStorage` gespeichert und
direkt vom Gerät an den gewählten Anbieter gesendet – nie an einen anderen Server. Im Backup ist er nur enthalten, wenn du das ausdrücklich einschaltest.

Standardmodell: Claude Opus 5.5 (`claude-opus-5-5`); Sonnet 5.5 und Haiku 5.5 sind wählbar. Für Opus/Sonnet ist die serverseitige
Fallback-Option bei Ablehnungen aktiv.

## Apple Health / Apple Watch

Eine Web-App kann Apple Health nicht direkt lesen. Ein iOS-Kurzbefehl übergibt die Werte:

- **Zwischenablage (empfohlen für die Home-Bildschirm-App):** Kurzbefehl kopiert
  `{"steps": 6500, "sleep": 7.5, "date": "17.12.26"}` → in FitQuest „Health aus Zwischenablage“ tippen.
- **Link (für Safari):** `https://…/fitquest/?steps=6500&sleep=7.5&date=2026-12-17`

Erkannt werden u. a. `steps`/`schritte`, `sleep`/`schlaf` (Stunden, Minuten oder Sekunden – automatisch), `sleepmin`, `weight`/`gewicht`, `date`/`datum`
(ISO oder deutsch), deutsche Zahlenformate und mehrere Tage als JSON-Array. Die Schritt-für-Schritt-Anleitung steht in der App unter *Settings → Apple Health*.

## Ordnerstruktur

```
fitquest/
├── index.html                 iOS-Meta-Tags, Manifest, Touch-Icon
├── vite.config.ts             Vite + Tailwind + Precache-Plugin für den Service Worker
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js                  Offline-Cache (Shell cache-first, Navigation network-first)
│   └── icons/                 App-Icons (192, 512, maskable, apple-touch)
└── src/
    ├── main.tsx / App.tsx     Einstieg, Navigation, Health-URL-Import, Level-up
    ├── types.ts               Datenmodell
    ├── index.css              Dark-Theme-Tokens (Tailwind v4 @theme)
    ├── data/                  Standardwerte (Ziele, Übungen, Plan, Supplements), Offline-Rezepte
    ├── lib/
    │   ├── store.tsx          State (immer) + Auto-Speichern, abgeleitete XP/Level/Streak
    │   ├── storage.ts         localStorage, Migration, Backup Export/Import
    │   ├── gamification.ts    XP, Level, Unlocks, Streak & Joker, Challenges
    │   ├── training.ts        e1RM, Volumen, PBs, Progressive Overload
    │   ├── metrics.ts         Tageswerte, Quests, Zielerreichung
    │   ├── health.ts          Parser für Kurzbefehl-/URL-/JSON-Import
    │   ├── ai.ts              Anthropic SDK & OpenAI: Foto, Speisekarte, Rezepte
    │   └── date.ts, util.ts, image.ts
    ├── components/            UI-Bausteine, Avatar3D (Three.js), Charts, Sheets
    │   ├── nutrition/         Mahlzeit-Formular, Scanner, Rezept-Generator
    │   └── training/          Aktives Workout, Übungs-Editor
    └── pages/                 Dashboard, Nutrition, Training, Progress, Settings
```

## Plank-Challenge

`public/plank/` ist eine eigenständige Seite (`https://<name>.github.io/fitquest/plank/`): ein gemeinsamer Tracker für zwei, mit Timer, Kalender und Vergleich.
Der Stand liegt in einer Firebase Realtime Database. Einrichtung:

1. In der [Firebase-Konsole](https://console.firebase.google.com) ein Projekt anlegen, dann eine **Realtime Database** im gesperrten Modus erstellen.
2. Den Inhalt von `firebase/plank.rules.json` unter *Regeln* einfügen und veröffentlichen.
3. Die Adresse der Datenbank in `public/plank/index.html` bei `DB_URL` eintragen.

Der Schlüssel zur Challenge steht nur im Link hinter dem `#`. Wer den Link hat, kann mitlesen und eintragen – also nicht öffentlich posten.

## Datenschutz

Dieser Abschnitt gilt für FitQuest selbst, nicht für die Plank-Challenge.


Kein Server, kein Tracking, keine Blutwerte. Daten liegen ausschließlich im Browser-Speicher des Geräts.
Nur bei aktiver KI-Nutzung geht das jeweilige Foto bzw. der Rezept-Kontext direkt an den von dir gewählten Anbieter.
