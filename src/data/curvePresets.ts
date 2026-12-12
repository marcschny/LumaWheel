import type { CurvePresetDefinition } from '../types/studio';

/**
 * Deklarative Registry der kuratierten Foto-Kurven für den RGB-Gradationskurven-Trainer.
 * Neue Beispiele lassen sich hier ohne Logik- oder UI-Umbau ergänzen.
 */
export const CURVE_PRESETS: readonly CurvePresetDefinition[] = [
  {
    id: 'teal-orange-split',
    title: 'Teal & Orange Split',
    subtitle: 'Klassisches Kontrast-Grading',
    genreLabel: 'Cinematisch',
    explanation:
      'In den Tiefen senkt die Rot-Kurve leicht ab (Gegenfarbe Cyan) und Blau hebt an – das ergibt kühle Blau-Cyan-Schatten. In den Lichtern kehrt sich das Prinzip um: Weniger Blau erzeugt warmes Gelb, das zusammen mit leichtem Rot-Plus ein cinematisches Orange formt.',
    curves: {
      r: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.2 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.79 },
        { x: 1, y: 1 },
      ],
      g: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      b: [
        { x: 0, y: 0.025 },
        { x: 0.25, y: 0.3 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.69 },
        { x: 1, y: 0.96 },
      ],
    },
  },
  {
    id: 'faded-film-matte',
    title: 'Faded Film / Matte Tiefen',
    subtitle: 'Angehobener Schwarzpunkt mit sanfter Tönung',
    genreLabel: 'Analog-Look',
    explanation:
      'Der Schwarzpunkt bei 0 % wird in allen drei Kanälen deutlich angehoben, sodass tiefstes Schwarz in ein weiches, analoges Mattgrau übergeht. Weil Blau am Schwarzpunkt etwas höher liegt als Rot, erhalten die entsättigten Schatten einen kühlen Film-Hauch, während der abgesenkte Weisspunkt harte Lichter mildert.',
    curves: {
      r: [
        { x: 0, y: 0.065 },
        { x: 0.25, y: 0.235 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.76 },
        { x: 1, y: 0.965 },
      ],
      g: [
        { x: 0, y: 0.085 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 0.955 },
      ],
      b: [
        { x: 0, y: 0.115 },
        { x: 0.25, y: 0.275 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.735 },
        { x: 1, y: 0.93 },
      ],
    },
  },
  {
    id: 'cool-astro-night',
    title: 'Kühle Astro- & Nachtschatten',
    subtitle: 'Sauberes tiefes Blau ohne überfärbte Lichter',
    genreLabel: 'Nacht & Astro',
    explanation:
      'Blau wird gezielt im unteren Viertel angehoben und Rot minimal gedämpft, um dem Nachthimmel eine ruhige, tiefe Kühle zu geben. Da alle drei Kanäle ab den Mitteltönen (50 % bis 100 %) exakt auf der Diagonalen verankert bleiben, behalten helle Sterne und Lichtquellen ihre natürliche Farbe.',
    curves: {
      r: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.215 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      g: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.24 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      b: [
        { x: 0, y: 0.02 },
        { x: 0.25, y: 0.305 },
        { x: 0.5, y: 0.505 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
    },
  },
  {
    id: 'golden-highlights',
    title: 'Goldene Lichter / Warmes Gegenlicht',
    subtitle: 'Sanftes Absenken von Blau in den Lichtern',
    genreLabel: 'Goldene Stunde',
    explanation:
      'Durch das gezielte Absenken von Blau in den Lichtern (75 % bis 100 %) entsteht dessen direkte Gegenfarbe Gelb genau dort, wo das Sonnenlicht auftrifft. Ein zartes Rot-Plus in den oberen Tonwerten wärmt das Gelb in Richtung Gold, während die Tiefen vollkommen sauber und neutral bleiben.',
    curves: {
      r: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.515 },
        { x: 0.75, y: 0.785 },
        { x: 1, y: 1 },
      ],
      g: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.755 },
        { x: 1, y: 0.99 },
      ],
      b: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.485 },
        { x: 0.75, y: 0.675 },
        { x: 1, y: 0.92 },
      ],
    },
  },
  {
    id: 'calm-forest-analog',
    title: 'Ruhiges Wald- & Landschafts-Analog',
    subtitle: 'Subtile Grün-Cyan-Tiefe ohne Grünstich',
    genreLabel: 'Natur & Wald',
    explanation:
      'Statt Grün aggressiv anzuheben, senkt diese Kurve Rot in den Tiefen sanft ab – so entsteht über die Gegenfarbe Cyan eine organische, ruhige Wald-Tiefe ohne künstlichen Grünstich. Ein minimal gedämpftes Blau in den Lichtern hält Sonnenflecken im Laub angenehm warm und ausgewogen.',
    curves: {
      r: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.21 },
        { x: 0.5, y: 0.49 },
        { x: 0.75, y: 0.76 },
        { x: 1, y: 1 },
      ],
      g: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.265 },
        { x: 0.5, y: 0.505 },
        { x: 0.75, y: 0.755 },
        { x: 1, y: 1 },
      ],
      b: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.255 },
        { x: 0.5, y: 0.495 },
        { x: 0.75, y: 0.725 },
        { x: 1, y: 0.975 },
      ],
    },
  },
  {
    id: 'urban-neon-street',
    title: 'Urban Neon & Kunstlicht',
    subtitle: 'Kühle Schatten mit feinem Magenta-Mittelton',
    genreLabel: 'Street & Urban',
    explanation:
      'Abgesenktes Rot und angehobenes Blau formen kühle, dichte Strassen-Schatten für nassen Asphalt und Nachtszenen. Ein gezieltes Absenken der Grün-Kurve in den oberen Mitteltönen bringt über die Gegenfarbe Magenta eine subtile Neon-Atmosphäre ins Bild, ohne die Lichter zu übersteuern.',
    curves: {
      r: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.205 },
        { x: 0.5, y: 0.51 },
        { x: 0.75, y: 0.775 },
        { x: 1, y: 1 },
      ],
      g: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.24 },
        { x: 0.5, y: 0.455 },
        { x: 0.75, y: 0.72 },
        { x: 1, y: 0.98 },
      ],
      b: [
        { x: 0, y: 0.02 },
        { x: 0.25, y: 0.295 },
        { x: 0.5, y: 0.515 },
        { x: 0.75, y: 0.755 },
        { x: 1, y: 1 },
      ],
    },
  },
] as const;

export const CURVE_PRESET_MAP: Record<string, CurvePresetDefinition> =
  Object.fromEntries(CURVE_PRESETS.map((preset) => [preset.id, preset]));
