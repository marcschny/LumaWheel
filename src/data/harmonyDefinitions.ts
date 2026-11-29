import type { HarmonyDefinition, HarmonyId } from '../types/color';

export const HARMONY_DEFINITIONS: readonly HarmonyDefinition[] = [
  {
    id: 'monochromatic',
    label: 'Monochromatisch',
    shortLabel: 'Mono',
    description:
      'Feine Nuancen rund um einen gemeinsamen Hauptfarbton über Tiefen, Mitteltöne und Lichter hinweg.',
    supportsSpread: false,
    defaultSpread: 0,
    minSpread: 0,
    maxSpread: 0,
  },
  {
    id: 'analogous',
    label: 'Analog',
    shortLabel: 'Analog',
    description:
      'Benachbarte Farbtöne auf dem Farbkreis – ruhig, natürlich und besonders stark bei Wald und Landschaft.',
    supportsSpread: true,
    defaultSpread: 24,
    minSpread: 10,
    maxSpread: 45,
  },
  {
    id: 'complementary',
    label: 'Komplementär',
    shortLabel: 'Komplementär',
    description:
      'Zwei gegenüberliegende Farbtöne für klare Warm-/Kalt-Trennung und starke Bildspannung.',
    supportsSpread: false,
    defaultSpread: 0,
    minSpread: 0,
    maxSpread: 0,
  },
  {
    id: 'split-complementary',
    label: 'Split-Complementary',
    shortLabel: 'Split-Kompl.',
    description:
      'Ein Hauptton kombiniert mit zwei benachbarten Tönen seiner Gegenfarbe – kontrastreich, aber ausgewogener als hartes Komplementär.',
    supportsSpread: true,
    defaultSpread: 26,
    minSpread: 12,
    maxSpread: 48,
  },
  {
    id: 'triadic',
    label: 'Triadisch',
    shortLabel: 'Triadisch',
    description:
      'Drei gleichmässig im 120°-Abstand verteilte Farbtöne – lebendig und wirkungsvoll bei urbanen Motiven.',
    supportsSpread: false,
    defaultSpread: 0,
    minSpread: 0,
    maxSpread: 0,
  },
  {
    id: 'tetradic',
    label: 'Tetradisch',
    shortLabel: 'Tetradisch',
    description:
      'Zwei versetzte Komplementärpaare (abgebildet auf 3 Zonen plus variabler Öffnungswinkel) für komplexe Lichtsituationen.',
    supportsSpread: true,
    defaultSpread: 34,
    minSpread: 15,
    maxSpread: 60,
  },
  {
    id: 'dual-tone',
    label: 'Dual-Tone / Split-Toning',
    shortLabel: 'Dual-Tone',
    description:
      'Praxis-Spezialmodus: Nur zwei Color Wheels sind aktiv (z. B. Tiefen & Lichter), das dritte bleibt bewusst neutral.',
    supportsSpread: false,
    defaultSpread: 0,
    minSpread: 0,
    maxSpread: 0,
    isDualTone: true,
  },
] as const;

export const HARMONY_MAP: Record<HarmonyId, HarmonyDefinition> =
  HARMONY_DEFINITIONS.reduce(
    (acc, def) => {
      acc[def.id] = def;
      return acc;
    },
    {} as Record<HarmonyId, HarmonyDefinition>
  );
