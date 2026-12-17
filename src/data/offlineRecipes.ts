import type { Recipe } from '../types';

type Base = Omit<Recipe, 'id' | 'createdAt' | 'saved' | 'source'> & { tags: ('push' | 'pull' | 'cardio' | 'rest' | 'snack' | 'fruehstueck')[] };

// Offline-Rezeptbank: funktioniert ohne API-Key. Werte sind realistische Richtwerte.
export const OFFLINE_RECIPES: Base[] = [
  {
    title: 'Knusprige Airfryer-Tofu-Würfel mit Erdnuss-Dip',
    kcal: 520, protein: 42, carbs: 22, fat: 28, minutes: 20, appliance: 'Airfryer', diet: 'vegan', tags: ['push', 'pull', 'rest'],
    ingredients: ['300 g fester Tofu (gepresst)', '1 EL Speisestärke', '1 EL Sojasauce', '1 TL geräuchertes Paprikapulver', '1 EL Erdnussmus', '1 TL Limettensaft, etwas Wasser', 'Frühlingszwiebeln'],
    steps: ['Tofu würfeln, mit Sojasauce, Paprika und Stärke vermengen.', 'Im Airfryer bei 200 °C ca. 14 Min. backen, nach 7 Min. schütteln.', 'Erdnussmus mit Limettensaft und Wasser glatt rühren.', 'Mit Frühlingszwiebeln toppen und dippen.'],
    tip: 'Mit 150 g Reis (gekocht) wird es eine vollwertige Post-Workout-Mahlzeit.',
  },
  {
    title: 'Mikrowellen-Protein-Oats mit Skyr',
    kcal: 540, protein: 48, carbs: 62, fat: 9, minutes: 5, appliance: 'Mikrowelle', diet: 'vegetarisch', tags: ['fruehstueck', 'cardio', 'push', 'pull'],
    ingredients: ['60 g Haferflocken', '200 ml Milch oder Sojadrink', '15 g Proteinpulver (Vanille)', '200 g Skyr', '100 g TK-Beeren', 'Zimt'],
    steps: ['Haferflocken mit Milch in eine große Schüssel geben.', '2 Min. bei 800 W in die Mikrowelle, einmal umrühren.', 'Proteinpulver einrühren (ggf. Schluck Wasser dazu).', 'Mit Skyr, Beeren und Zimt toppen.'],
  },
  {
    title: 'Airfryer-Halloumi-Gemüse-Pfanne (ohne Pfanne)',
    kcal: 610, protein: 38, carbs: 30, fat: 36, minutes: 18, appliance: 'Airfryer', diet: 'vegetarisch', tags: ['rest', 'push'],
    ingredients: ['150 g Light-Halloumi', '1 Zucchini', '1 Paprika', '150 g Kichererbsen (Dose)', '1 TL Olivenöl', 'Za\'atar oder Kräuter'],
    steps: ['Gemüse und Halloumi würfeln, Kichererbsen abtropfen.', 'Alles mit Öl und Gewürzen mischen.', 'Bei 190 °C 14–16 Min. im Airfryer garen, zwischendurch schütteln.'],
    tip: 'Light-Halloumi spart ca. 80 kcal gegenüber normalem.',
  },
  {
    title: 'Schnelles Linsen-Dal aus der Mikrowelle',
    kcal: 560, protein: 34, carbs: 78, fat: 10, minutes: 12, appliance: 'Mikrowelle', diet: 'vegan', tags: ['cardio', 'pull', 'rest'],
    ingredients: ['80 g rote Linsen', '250 ml Gemüsebrühe', '100 g passierte Tomaten', '1 TL Currypulver, ½ TL Kurkuma', '100 g TK-Spinat', '125 g Sojajoghurt (Skyr-Style)'],
    steps: ['Linsen, Brühe, Tomaten und Gewürze in eine hohe Schüssel geben.', 'Abgedeckt 8–9 Min. bei 800 W garen, zweimal umrühren.', 'Spinat unterrühren und 1 Min. weiter erhitzen.', 'Mit Sojajoghurt servieren.'],
  },
  {
    title: 'Seitan-Gyros-Bowl aus dem Airfryer',
    kcal: 640, protein: 58, carbs: 55, fat: 18, minutes: 20, appliance: 'Airfryer', diet: 'vegan', tags: ['push', 'pull'],
    ingredients: ['200 g Seitan (Fertigprodukt)', '1 TL Gyrosgewürz', '1 TL Öl', '150 g Reis (gekocht) oder 1 Pita', 'Gurke, Tomate, rote Zwiebel', '100 g Soja-Skyr + Knoblauch (Tsatsiki)'],
    steps: ['Seitan in dünne Streifen schneiden, mit Öl und Gewürz mischen.', 'Bei 200 °C ca. 10 Min. knusprig backen.', 'Gemüse schneiden, Soja-Skyr mit Knoblauch und Salz verrühren.', 'Alles in einer Bowl anrichten.'],
  },
  {
    title: 'Hüttenkäse-Ofenkartoffel (Mikrowelle + Airfryer)',
    kcal: 480, protein: 36, carbs: 58, fat: 9, minutes: 15, appliance: 'Mikrowelle + Airfryer', diet: 'vegetarisch', tags: ['cardio', 'rest'],
    ingredients: ['1 große Kartoffel (300 g)', '200 g körniger Frischkäse', 'Schnittlauch', '50 g Mais', 'Paprikapulver, Salz, Pfeffer'],
    steps: ['Kartoffel mehrfach einstechen, 6–7 Min. in der Mikrowelle garen.', 'Danach 6 Min. bei 200 °C im Airfryer knusprig machen.', 'Aufschneiden, mit Hüttenkäse, Mais und Schnittlauch füllen.'],
  },
  {
    title: 'Edamame-Tofu-Scramble (Mikrowelle)',
    kcal: 430, protein: 40, carbs: 14, fat: 22, minutes: 8, appliance: 'Mikrowelle', diet: 'vegan', tags: ['fruehstueck', 'rest', 'push'],
    ingredients: ['200 g Tofu natur', '100 g Edamame (TK, geschält)', '½ TL Kurkuma, Kala Namak (Schwarzsalz)', 'Spinat, Tomaten', '1 Scheibe Vollkornbrot'],
    steps: ['Tofu mit der Gabel zerdrücken, mit Gewürzen und Edamame mischen.', '2 Min. bei 800 W erhitzen, umrühren, Spinat und Tomaten dazu.', 'Weitere 1,5 Min. erhitzen. Mit Brot servieren.'],
  },
  {
    title: 'Proteinreicher Quark-Bowl (No-Cook)',
    kcal: 390, protein: 52, carbs: 30, fat: 6, minutes: 3, appliance: 'Ohne Kochen', diet: 'vegetarisch', tags: ['snack', 'push', 'pull', 'rest'],
    ingredients: ['400 g Magerquark', '1 Banane', '10 g Kakao (stark entölt)', 'Süßstoff nach Wahl', '10 g gehackte Nüsse'],
    steps: ['Quark mit Kakao und Süße cremig rühren.', 'Banane in Scheiben schneiden.', 'Mit Nüssen toppen – fertig.'],
    tip: 'Ideal vor dem Schlafen nach der Spätschicht: Casein-reich.',
  },
  {
    title: 'Airfryer-Tempeh mit Ofengemüse & Hummus',
    kcal: 590, protein: 41, carbs: 42, fat: 26, minutes: 20, appliance: 'Airfryer', diet: 'vegan', tags: ['pull', 'push', 'rest'],
    ingredients: ['200 g Tempeh', '1 EL Sojasauce, 1 TL Ahornsirup', '200 g Brokkoli + Karotten', '50 g Hummus', 'Sesam'],
    steps: ['Tempeh in Scheiben schneiden, in Sojasauce + Ahornsirup marinieren.', 'Mit dem Gemüse bei 190 °C ca. 15 Min. im Airfryer garen.', 'Mit Hummus und Sesam servieren.'],
  },
  {
    title: 'Mikrowellen-Chili sin Carne mit Sojahack',
    kcal: 620, protein: 52, carbs: 64, fat: 12, minutes: 12, appliance: 'Mikrowelle', diet: 'vegan', tags: ['pull', 'push', 'cardio'],
    ingredients: ['60 g Sojaschnetzel/-hack (trocken)', '200 g Kidneybohnen (Dose)', '200 g gehackte Tomaten', '80 g Mais', 'Chili, Kreuzkümmel, Paprika, Salz', '150 ml Gemüsebrühe'],
    steps: ['Sojahack mit heißer Brühe 5 Min. quellen lassen.', 'Alle Zutaten in eine große Schüssel geben, gut mischen.', 'Abgedeckt 5–6 Min. bei 800 W erhitzen, zwischendurch umrühren.'],
    tip: 'Perfekt zum Vorkochen für 2–3 Nachtschichten.',
  },
  {
    title: 'Griechischer Joghurt-Protein-Pancake (Airfryer)',
    kcal: 450, protein: 40, carbs: 45, fat: 11, minutes: 15, appliance: 'Airfryer', diet: 'vegetarisch', tags: ['fruehstueck', 'cardio'],
    ingredients: ['2 Eier', '150 g Skyr', '40 g Haferflocken (gemahlen)', '15 g Proteinpulver', '½ TL Backpulver', 'Beeren'],
    steps: ['Alles (außer Beeren) zu einem dicken Teig verrühren.', 'In eine gefettete Airfryer-Form geben, Beeren darauf.', 'Bei 170 °C ca. 10–12 Min. backen.'],
  },
  {
    title: 'Kichererbsen-Thunfisch-Style-Salat (vegan, No-Cook)',
    kcal: 470, protein: 30, carbs: 48, fat: 16, minutes: 7, appliance: 'Ohne Kochen', diet: 'vegan', tags: ['snack', 'cardio', 'rest'],
    ingredients: ['240 g Kichererbsen (Dose)', '100 g Soja-Skyr', '1 TL Senf, Zitronensaft', 'Gewürzgurke, rote Zwiebel', 'Nori-Flocken', '2 Scheiben Vollkornbrot'],
    steps: ['Kichererbsen grob zerdrücken.', 'Mit Soja-Skyr, Senf, Zitrone und gehackten Gurken/Zwiebeln mischen.', 'Mit Nori würzen und aufs Brot geben.'],
  },
];

export function pickOfflineRecipes(opts: {
  remainingKcal: number;
  remainingProtein: number;
  context: 'push' | 'pull' | 'cardio' | 'rest';
  diet: 'vegetarisch' | 'vegan';
  maxMinutes: number;
  appliance: 'egal' | 'Airfryer' | 'Mikrowelle';
  count?: number;
}): Recipe[] {
  const { remainingKcal, remainingProtein, context, diet, maxMinutes, appliance, count = 3 } = opts;
  const scored = OFFLINE_RECIPES.filter((r) => (diet === 'vegan' ? r.diet === 'vegan' : true))
    .filter((r) => r.minutes <= maxMinutes || maxMinutes >= 60)
    .filter((r) => appliance === 'egal' || r.appliance.includes(appliance) || r.appliance === 'Ohne Kochen')
    .map((r) => {
      const kcalTarget = Math.max(300, Math.min(remainingKcal, 900));
      const kcalFit = 1 - Math.min(1, Math.abs(r.kcal - kcalTarget) / 600);
      const proteinDensity = (r.protein * 4) / r.kcal; // Anteil Proteinkalorien
      const proteinNeed = remainingProtein > 0 ? Math.min(1, r.protein / Math.max(25, remainingProtein)) : 0.3;
      const ctx = r.tags.includes(context) ? 0.35 : 0;
      return { r, score: kcalFit * 0.8 + proteinDensity * 1.6 + proteinNeed * 0.6 + ctx + Math.random() * 0.15 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
  return scored.map(({ r }) => {
    const { tags: _tags, ...rest } = r;
    void _tags;
    return { ...rest, id: crypto.randomUUID(), createdAt: new Date().toISOString(), saved: false, source: 'offline' as const };
  });
}
