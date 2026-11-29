import type { HarmonyId } from '../types/color';
import type {
  MoodDefinition,
  MoodId,
  ScenarioDefinition,
  ScenarioId,
} from '../types/recipe';

export const SCENARIOS: readonly ScenarioDefinition[] = [
  {
    id: 'nature-forest',
    label: 'Natur / Wald',
    shortLabel: 'Natur / Wald',
    defaultAnchorHue: 145,
    hslTips: [
      'Im Farbmischer (HSL) grelles Gelb-Grün Richtung tieferes Laubgrün verschieben, damit Moos und Blätter ruhig bleiben.',
      'Gelb-Sättigung leicht zähmen, wenn Sonnenflecken im Unterholz zu stark dominieren.',
      'Luminanz von Grün gezielt steuern, um Tiefe im Blätterdach herauszuarbeiten.',
    ],
    calibrationHint:
      'In der Kalibrierung den Primärwert Blau (Farbton leicht negativ) nur dann einsetzen, wenn gelbstichiges Laub organisch Richtung sattes Grün-Orange verdichtet werden soll.',
  },
  {
    id: 'landscape-mountains',
    label: 'Landschaft / Gebirge',
    shortLabel: 'Landschaft',
    defaultAnchorHue: 215,
    hslTips: [
      'Im Farbmischer (HSL) Blautöne im Dunst und Himmel sauber zwischen Blau und Cyan bündeln.',
      'Luminanz von Blau moderat absenken, um Gebirgskämme und Wolkenzeichnung plastischer wirken zu lassen.',
      'Gelb- und Orangetöne auf Felsflanken harmonisch angleichen.',
    ],
    calibrationHint:
      'In der Kalibrierung können die Primärwerte Rot und Blau fein angepasst werden, um kühle Ferne und warmes Streiflicht bereits vor dem Color Grading zu trennen.',
  },
  {
    id: 'street-urban',
    label: 'Street / Kunstlicht',
    shortLabel: 'Street / Urban',
    defaultAnchorHue: 205,
    hslTips: [
      'Im Farbmischer (HSL) gelb-grünes Natriumdampf- und LED-Mischlicht auf einen klaren warmen oder kühlen Schwerpunkt bündeln.',
      'Unruhige Magenta- oder Violett-Reste an Fassaden und Reklamen über die Sättigung beruhigen.',
      'Cyan- und Blautöne in Schattenflächen vereinheitlichen, damit Asphalt und Metallflächen geschlossen wirken.',
    ],
    calibrationHint:
      'Bei starkem Kunstlicht-Mischlicht hilft die Kalibrierung (Primärwert Blau), unruhige Grün-/Gelbstiche global in Richtung sauberer Cyan-/Orange-Achsen zu ordnen.',
  },
  {
    id: 'night-astro',
    label: 'Nacht / Astro',
    shortLabel: 'Nacht / Astro',
    defaultAnchorHue: 225,
    hslTips: [
      'Im Farbmischer (HSL) orange-gelbe Lichtverschmutzung am Horizont über Sättigung und Luminanz gezielt reduzieren.',
      'Violett- und Magentastiche im Nachthimmel Richtung sauberes Tiefblau beruhigen.',
      'Helle Stern- oder Milchstrassenbereiche über die Luminanz von Gelb/Orange nicht überbetonen.',
    ],
    calibrationHint:
      'Bei Astro-Aufnahmen die Kalibrierung meist neutral belassen, um natürliche Sternfarben nicht ungewollt zu kippen.',
  },
  {
    id: 'golden-blue-hour',
    label: 'Goldene / Blaue Stunde',
    shortLabel: 'Goldene / Blaue Std.',
    defaultAnchorHue: 34,
    hslTips: [
      'Im Farbmischer (HSL) Gelb leicht Richtung warmes Orange ziehen, um harte Gelbstiche im Gegenlicht zu vermeiden.',
      'Magenta-Spitzen im Dämmerungshimmel bei Bedarf leicht beruhigen, damit der Übergang zu Blau weich bleibt.',
      'Luminanz von Orange leicht anheben, um den natürlichen Glanz der tiefstehenden Sonne zu unterstützen.',
    ],
    calibrationHint:
      'In der Kalibrierung lässt sich über den Primärwert Rot (+Farbton) und Primärwert Blau (-Farbton) die klassische Warm-/Kalt-Trennung der Dämmerung sehr organisch vorbereiten.',
  },
] as const;

export const MOODS: readonly MoodDefinition[] = [
  {
    id: 'calm-natural',
    label: 'Ruhig & natürlich',
    shortLabel: 'Ruhig',
    preferredColorModel: 'ryb',
    hslModifierTip:
      'Störende Nebenfarben im Farbmischer (HSL) dezent zurücknehmen, statt die Hauptfarbe stark zu pushen.',
  },
  {
    id: 'dramatic-cinematic',
    label: 'Dramatisch & cinematisch',
    shortLabel: 'Cinematisch',
    preferredColorModel: 'ryb',
    hslModifierTip:
      'Farbtöne konsequent in zwei klare Lager (warm vs. kühl) bündeln und dazwischenliegende Farben im Farbmischer (HSL) beruhigen.',
  },
  {
    id: 'mystic-cool',
    label: 'Mystisch & kühl',
    shortLabel: 'Mystisch',
    preferredColorModel: 'ryb',
    hslModifierTip:
      'Warme Gelb- und Orangetöne im Farbmischer (HSL) kontrolliert dämpfen, damit kühle Tiefen und Nebelstimmung tragen.',
  },
  {
    id: 'contrast-vivid',
    label: 'Kontrastreich & lebendig',
    shortLabel: 'Lebendig',
    preferredColorModel: 'rgb',
    hslModifierTip:
      'Luminanz-Kontraste im Farbmischer (HSL) gezielt nutzen, damit kräftige Farben klar getrennt bleiben und nicht matschig wirken.',
  },
] as const;

export interface CompassRule {
  harmonyId: HarmonyId;
  suitability: 1 | 2 | 3;
  reason: string;
  anchorHue: number;
  spread?: number;
  roleRotation: number;
}

/**
 * Kuratierte Basis-Empfehlungen pro Motiv-Kontext.
 * Werden in der Engine mit der gewählten Stimmung kombiniert.
 */
export const SCENARIO_COMPASS_RULES: Record<ScenarioId, readonly CompassRule[]> = {
  'nature-forest': [
    {
      harmonyId: 'analogous',
      suitability: 3,
      reason:
        'Hält Grün-, Moos- und sanfte Goldtöne organisch zusammen, ohne künstliches Komplementär-Magenta zu erzwingen.',
      anchorHue: 142,
      spread: 22,
      roleRotation: 0,
    },
    {
      harmonyId: 'split-complementary',
      suitability: 3,
      reason:
        'Verbindet kühle Waldschatten (Grün-Cyan) mit warmem Sonnenlicht auf Blättern, bleibt aber deutlich natürlicher als reines Komplementär.',
      anchorHue: 158,
      spread: 26,
      roleRotation: 0,
    },
    {
      harmonyId: 'dual-tone',
      suitability: 2,
      reason:
        'Tiefen kühl-moosig und Lichter warm-golden, während die Mitteltöne neutral bleiben – ideal bei dichtem Laub.',
      anchorHue: 185,
      roleRotation: 0,
    },
    {
      harmonyId: 'monochromatic',
      suitability: 2,
      reason:
        'Unterstreicht neblige, ruhige Waldszenen über feine Helligkeits- und Sättigungsabstufungen einer Farbfamilie.',
      anchorHue: 155,
      roleRotation: 0,
    },
  ],
  'landscape-mountains': [
    {
      harmonyId: 'dual-tone',
      suitability: 3,
      reason:
        'Klassische Trennung zwischen kühlen Bergschatten und warmem Gipfellicht – hält neutrale Fels-Mitteltöne sauber.',
      anchorHue: 218,
      roleRotation: 0,
    },
    {
      harmonyId: 'complementary',
      suitability: 3,
      reason:
        'Schafft maximale räumliche Tiefe zwischen kaltem Atmosphärenblau in den Tiefen und warmem Streiflicht.',
      anchorHue: 222,
      roleRotation: 0,
    },
    {
      harmonyId: 'analogous',
      suitability: 2,
      reason:
        'Sehr stimmig bei bedecktem Himmel, Hochgebirgsnebel oder minimalistischen Winterlandschaften.',
      anchorHue: 208,
      spread: 20,
      roleRotation: 0,
    },
    {
      harmonyId: 'split-complementary',
      suitability: 2,
      reason:
        'Erlaubt differenzierte Lichter (Gold bis Apricot) gegen kühle Tal- und Wolkenschatten.',
      anchorHue: 215,
      spread: 24,
      roleRotation: 0,
    },
  ],
  'street-urban': [
    {
      harmonyId: 'complementary',
      suitability: 3,
      reason:
        'Bündelt urbanes Kunstlicht (Orange/Amber) und kühle Schatten (Cyan/Blau) zu einem aufgeräumten cinematischen Look.',
      anchorHue: 204,
      roleRotation: 0,
    },
    {
      harmonyId: 'split-complementary',
      suitability: 3,
      reason:
        'Ideal für nächtliche Strassen mit Neon-Akzenten: ein kühler Anker gegen zwei warme oder magenta-angehauchte Lichtquellen.',
      anchorHue: 198,
      spread: 28,
      roleRotation: 0,
    },
    {
      harmonyId: 'triadic',
      suitability: 2,
      reason:
        'Fängt vielfältige Stadtfarben (Reklamen, Ampeln, Fassaden) strukturiert ein, wenn Lebendigkeit gewünscht ist.',
      anchorHue: 205,
      roleRotation: 0,
    },
    {
      harmonyId: 'tetradic',
      suitability: 2,
      reason:
        'Bietet Raum für komplexe Mehrfach-Lichtquellen im Nacht-Street-Bereich bei kontrollierter Rollenverteilung.',
      anchorHue: 210,
      spread: 34,
      roleRotation: 0,
    },
  ],
  'night-astro': [
    {
      harmonyId: 'dual-tone',
      suitability: 3,
      reason:
        'Hält den Nachthimmel in tiefem Blau-Cyan und gibt hellen Stern- oder Vordergrundlichtern eine feine Wärme, ohne Mitteltöne zu kippen.',
      anchorHue: 226,
      roleRotation: 0,
    },
    {
      harmonyId: 'monochromatic',
      suitability: 3,
      reason:
        'Bewahrt die ruhige, authentische Nachtstimmung über reine Tiefblau- bis Schiefer-Nuancen ohne künstliche Gegenfarbe.',
      anchorHue: 224,
      roleRotation: 0,
    },
    {
      harmonyId: 'analogous',
      suitability: 2,
      reason:
        'Verbindet tiefes Nachtblau mit sanftem Cyan oder leichtem Indigo – ideal für Milchstrasse und Polarlicht-Anklänge.',
      anchorHue: 220,
      spread: 22,
      roleRotation: 0,
    },
    {
      harmonyId: 'complementary',
      suitability: 2,
      reason:
        'Stark, wenn eine warme Hütte, Stirnlampe oder warmes Horizontglühen gezielt gegen den kalten Nachthimmel gesetzt wird.',
      anchorHue: 228,
      roleRotation: 0,
    },
  ],
  'golden-blue-hour': [
    {
      harmonyId: 'complementary',
      suitability: 3,
      reason:
        'Spiegelt exakt das natürliche Warm-Kalt-Gleichgewicht zwischen tiefstehender Sonne und kühlem Dämmerungsschatten.',
      anchorHue: 224,
      roleRotation: 0,
    },
    {
      harmonyId: 'dual-tone',
      suitability: 3,
      reason:
        'Verstärkt gezielt warme Lichter und kühle Tiefen, während natürliche Übergänge in den Mitteltönen unangetastet bleiben.',
      anchorHue: 222,
      roleRotation: 0,
    },
    {
      harmonyId: 'analogous',
      suitability: 2,
      reason:
        'Ideal für pure Goldene Stunde (Bernstein, Gold, weiches Rot) oder pure Blaue Stunde ohne starke Gegenfarbe.',
      anchorHue: 34,
      spread: 24,
      roleRotation: 0,
    },
    {
      harmonyId: 'split-complementary',
      suitability: 2,
      reason:
        'Fängt sowohl goldene Lichter als auch zarte Dämmerungs-Rosatöne harmonisch gegen kühle Schatten ab.',
      anchorHue: 220,
      spread: 26,
      roleRotation: 0,
    },
  ],
};

export const SCENARIO_MAP: Record<ScenarioId, ScenarioDefinition> =
  SCENARIOS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ScenarioId, ScenarioDefinition>
  );

export const MOOD_MAP: Record<MoodId, MoodDefinition> = MOODS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<MoodId, MoodDefinition>
);
