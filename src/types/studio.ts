import type { RgbColor, WheelSet, WheelZone } from './color';
import type { CurvePoint, RgbCurveGuidance } from './recipe';

export type NavTabId = 'companion' | 'studio';

export interface NavTabDefinition {
  id: NavTabId;
  label: string;
}

export type StudioModuleId = 'curves-trainer';

export interface StudioModuleDefinition {
  id: StudioModuleId;
  title: string;
  shortTitle: string;
  subtitle: string;
}

export type RgbChannel = 'r' | 'g' | 'b';

export type CurveAnchorIndex = 0 | 1 | 2 | 3 | 4;

export interface RgbCurveSet {
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export interface CurveBridgePayload {
  recipeId: string;
  harmonyLabel: string;
  rgbCurves: RgbCurveGuidance;
  wheels: WheelSet;
  /** Eindeutiger Zeitstempel, damit mehrfaches Öffnen aus dem Begleiter sauber erkannt wird */
  loadedAt?: number;
}

export interface CurvePresetDefinition {
  id: string;
  title: string;
  subtitle: string;
  genreLabel: string;
  explanation: string;
  curves: RgbCurveSet;
}

export interface CurveGradientSample {
  /** Eingangs-Luminanz in [0, 1] */
  t: number;
  neutralHex: string;
  gradedHex: string;
  gradedRgb: RgbColor;
}

export type CurveIntensityLabel = 'Neutral' | 'Fein' | 'Mittel' | 'Deutlich';

export interface CurveZoneEffect {
  zone: WheelZone;
  /** Lightroom-HSL-Winkel [0, 359] oder null bei neutraler Zone */
  hue: number | null;
  colorName: string;
  /** Normierte Farbstärke in [0, 1] für das Mini-Color-Wheel */
  strength: number;
  intensityLabel: CurveIntensityLabel;
  swatchHex: string;
  avgRgb: RgbColor;
}

export interface ChannelDeltaStats {
  /** Stärkste positive Abweichung von der Diagonalen in Prozentpunkten (0..100) */
  maxLift: number;
  /** Stärkste negative Abweichung von der Diagonalen in Prozentpunkten (0..100, positiv gespeichert) */
  maxDrop: number;
  isModified: boolean;
  /** Kompaktes Delta-Label für den Kanal-Tab, z. B. "±0", "+8 %", "+6/−5 %" */
  badgeLabel: string;
}

export interface CurveEvaluationResult {
  gradientSamples: CurveGradientSample[];
  zones: Record<WheelZone, CurveZoneEffect>;
  blackPointLift: number;
  lightroomSummary: string;
  channelStats: Record<RgbChannel, ChannelDeltaStats>;
  isIdentity: boolean;
}
