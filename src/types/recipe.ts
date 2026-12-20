import type {
  HarmonyCorridor,
  HslChannelRecommendation,
} from './analyzer';
import type { ColorModel, HarmonyId, SliderRange, WheelSet } from './color';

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
  /** Dynamische 5er-Spanne für Abgleich im Foto-Modus (v2) */
  balanceRange?: SliderRange;
  /** Lightroom-Regler Überblendung (0 bis 100) */
  blending: number;
  /** Dynamische 5er-Spanne für Überblendung im Foto-Modus (v2) */
  blendingRange?: SliderRange;
  /** Kurze Praxis-Empfehlung für den Abgleich */
  balanceHint: string;
  /** Kurze Praxis-Empfehlung für die Überblendung */
  blendingHint: string;
}

export interface RgbCurveChannelHint {
  channel: 'r' | 'g' | 'b';
  label: string;
  action: string;
}

export interface RgbCurveChannelMatrixRow {
  channel: 'r' | 'g' | 'b';
  label: string;
  opposite: string;
  /** Gerundetes Lightroom-%-Delta bei 25 % (Tiefen) */
  shadows: number;
  /** Gerundetes Lightroom-%-Delta bei 50 % (Mitteltöne) */
  midtones: number;
  /** Gerundetes Lightroom-%-Delta bei 75 % (Lichter) */
  highlights: number;
}

export interface RgbCurveGuidance {
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
  summary: string;
  /** Strukturierte Kanal-Liste für die kompakte Kurven-Anzeige (nur aktive Kanäle) */
  channelHints?: RgbCurveChannelHint[];
  /** Vollständige 3-Kanal × 3-Zonen-Matrix (Rot, Grün, Blau) in ganzen % */
  channelMatrix?: RgbCurveChannelMatrixRow[];
}

export type MasterCurveStatus =
  | 'balanced'
  | 'lift-blacks'
  | 'gentle-contrast'
  | 'lift-midtones'
  | 'soften-highlights'
  | 'anchor-shadows';

export interface MasterCurveAnchorHint {
  label: string;
  adjustment: string;
}

export interface MasterCurveGuidance {
  /** 5 Punkte (0 %, 25 %, 50 %, 75 %, 100 %) für die RGB-Masterkurve */
  points: CurvePoint[];
  status: MasterCurveStatus;
  /** Konkreter deutscher Lightroom-Hinweis */
  summary: string;
  /** Strukturierte Ankerpunkt-Zeilen (nur geänderte / relevante Stützpunkte) */
  anchorHints?: MasterCurveAnchorHint[];
}

/**
 * Kanonisches, serialisierbares GradingRecipe-Datenmodell gemäss KONZEPT.md & KONZEPT_V2.md.
 * Version 2 bleibt vollständig abwärtskompatibel zu allen v1-Feldern.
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
  /** Foto-basierte 8-Kanal-HSL-Empfehlungen (nur wirklich betroffene Kanäle, v2) */
  hslRecommendations?: HslChannelRecommendation[];
  /** Ruhige Gesamteinordnung der 8-Kanal-HSL-Analyse (v2) */
  hslSummary?: string;
  /** Aktive Harmonie-Zielkorridore für das Color Wheel (v2) */
  harmonyCorridors?: HarmonyCorridor[];
  rgbCurves: RgbCurveGuidance;
  /** Tonwert-Basis (RGB-Masterkurve) aus dem Luminanz-Histogramm (v2) */
  masterCurveGuidance?: MasterCurveGuidance;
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
