export type ColorModel = 'ryb' | 'rgb';

export type WheelZone = 'shadows' | 'midtones' | 'highlights';

/** Exakte Zuordnung der 3 Harmonie-Slots (0, 1, 2) auf [Tiefen, Mitteltöne, Lichter] */
export type ZoneSlotOrder = [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2];

export const WHEEL_ZONES: readonly WheelZone[] = [
  'shadows',
  'midtones',
  'highlights',
] as const;

export const WHEEL_ZONE_LABELS: Record<WheelZone, string> = {
  shadows: 'Tiefen',
  midtones: 'Mitteltöne',
  highlights: 'Lichter',
};

export const WHEEL_ZONE_SHORT: Record<WheelZone, string> = {
  shadows: 'T',
  midtones: 'M',
  highlights: 'L',
};

export type HarmonyId =
  | 'monochromatic'
  | 'analogous'
  | 'complementary'
  | 'split-complementary'
  | 'triadic'
  | 'tetradic'
  | 'dual-tone';

export type Role603010 = '60' | '30' | '10';

/** Kalibrierte Lightroom-Regler-Spanne mit stets min <= max */
export interface SliderRange {
  min: number;
  max: number;
}

export interface WheelConfig {
  /** Aktueller Lightroom-HSL-Farbton in Grad [0, 360) */
  hue: number;
  /** Unverbindlicher Sättigungs-Orientierungswert (keine Obergrenze) */
  saturationHint: number;
  /** Dynamische Orientierungs-Spanne aus der Foto-Analyse (v2) */
  saturationRange?: SliderRange;
  /** Kurze, foto-abhängige Dosier-Begründung für diese Zone (v2) */
  dosageNote?: string;
  /** Mathematisch idealer Harmonie-Farbton in Grad [0, 360) für Ghost Markers */
  idealHue: number;
  /** True, wenn dieses Wheel bewusst neutral bleibt (z. B. Dual-Tone) */
  isNeutral: boolean;
  /** Optionale 60-30-10-Rolle */
  role603010?: Role603010;
}

export interface WheelSet {
  shadows: WheelConfig;
  midtones: WheelConfig;
  highlights: WheelConfig;
}

export interface HarmonyDefinition {
  id: HarmonyId;
  label: string;
  shortLabel: string;
  description: string;
  supportsSpread: boolean;
  defaultSpread: number;
  minSpread: number;
  maxSpread: number;
  isDualTone?: boolean;
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}
