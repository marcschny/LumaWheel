import type { ColorModel, HarmonyId, WheelSet } from './color';

export type ScenarioId =
  | 'nature-forest'
  | 'landscape-mountains'
  | 'street-urban'
  | 'night-astro'
  | 'golden-blue-hour';

export type MoodId =
  | 'calm-natural'
  | 'dramatic-cinematic'
  | 'mystic-cool'
  | 'contrast-vivid';

export interface CurvePoint {
  /** Eingangs-Luminanz im Bereich [0, 1] */
  x: number;
  /** Ausgangs-Luminanz im Bereich [0, 1] */
  y: number;
}

export interface GradingRefinement {
  /** Lightroom-Regler Abgleich (-100 bis +100) */
  balance: number;
  /** Lightroom-Regler Überblendung (0 bis 100) */
  blending: number;
  /** Kurze Praxis-Empfehlung für den Abgleich */
  balanceHint: string;
  /** Kurze Praxis-Empfehlung für die Überblendung */
  blendingHint: string;
}

export interface RgbCurveGuidance {
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
  summary: string;
}

/**
 * Kanonisches, serialisierbares GradingRecipe-Datenmodell gemäss KONZEPT.md (Abschnitt 5.3).
 * Vorbereitet für künftige Persistenz (localStorage / JSON-Export in v2).
 */
export interface GradingRecipe {
  id: string;
  version: number;
  createdAt?: string;
  source: 'manual' | 'photo-analysis' | 'reference-decode';
  colorModel: ColorModel;
  harmonyId: HarmonyId;
  scenarioId?: ScenarioId;
  moodId?: MoodId;
  spreadAngle?: number;
  wheels: WheelSet;
  refinement?: GradingRefinement;
  hslGuidance: string[];
  rgbCurves: RgbCurveGuidance;
  calibrationHint?: string;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  label: string;
  shortLabel: string;
  defaultAnchorHue: number;
  hslTips: string[];
  calibrationHint?: string;
}

export interface MoodDefinition {
  id: MoodId;
  label: string;
  shortLabel: string;
  preferredColorModel: ColorModel;
  hslModifierTip: string;
}

export interface CompassRecommendation {
  harmonyId: HarmonyId;
  suitability: 1 | 2 | 3;
  reason: string;
  recommendedAnchorHue: number;
  recommendedSpread?: number;
  recommendedRoleRotation: number;
  recommendedColorModel: ColorModel;
}
