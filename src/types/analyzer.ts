import type { ColorModel, HarmonyId, WheelSet, WheelZone } from './color';

export type AnalyzerMode = 'own-photo' | 'reference';

export type VectorscopeIntensity = 'off' | 'subtle' | 'focus';

export type VectorscopeFilter = 'all' | WheelZone;

export type WhiteBalanceDecision = 'pending' | 'virtual-applied' | 'keep-mood';

export type WhiteBalanceSeverity = 'neutral' | 'subtle' | 'moderate' | 'strong';

export type HueSpreadCategory = 'low' | 'medium' | 'high';

export interface WhiteBalanceGains {
  r: number;
  g: number;
  b: number;
}

export interface WhiteBalanceReport {
  hasColorCast: boolean;
  severity: WhiteBalanceSeverity;
  /** Normierte Verschiebung auf der Temperatur-Achse: -1 (Blau/kühl) bis +1 (Gelb/warm) */
  temperatureShift: number;
  /** Normierte Verschiebung auf der Tonungs-Achse: -1 (Grün) bis +1 (Magenta) */
  tintShift: number;
  /** Ehrlicher deutscher Klartext ohne erfundene Kelvin-Zahlen */
  temperatureLabel: string;
  /** Ehrlicher deutscher Klartext für die Grün↔Magenta-Achse */
  tintLabel: string;
  /** Kurze Gesamtzusammenfassung für den Status-Header */
  summary: string;
  /** Lineare RGB-Korrekturfaktoren für die virtuelle Neutralisierung */
  gains: WhiteBalanceGains;
}

export interface VectorscopeBin {
  /** Lightroom-HSL-Winkel [0, 360) */
  hue: number;
  /** Normierte Sättigung / Radius im Einheitskreis [0, 1] */
  saturation: number;
  /** Gesamtzahl Pixel in diesem Bin */
  count: number;
  /** Logarithmisch normiertes Gewicht über alle Zonen in (0, 1] */
  normalizedWeight: number;
  /** Pro Zone normierte Gewichte in [0, 1] für klare Filter-Darstellung */
  zoneNormalized: Record<WheelZone, number>;
  /** Dominante Helligkeitszone in diesem Bin */
  dominantZone: WheelZone;
  /** Gemittelte Darstellungsfarbe (sRGB 0–255) */
  r: number;
  g: number;
  b: number;
}

export interface ZoneStats {
  zone: WheelZone;
  /** Anteil dieser Helligkeitszone am Gesamtbild [0, 1] */
  pixelShare: number;
  /** Gewichteter mittlerer Lightroom-HSL-Farbton [0, 360) */
  meanHue: number;
  /** Mittlere Sättigung in [0, 100] */
  meanSaturation: number;
  /** Effektive Chroma-Stärke (Centroid-Radius) im Einheitskreis [0, 1] */
  chromaStrength: number;
  /** True, wenn die Zone im Wesentlichen farbneutral ist */
  isNeutral: boolean;
  /**
   * Kartesische Centroid-Koordinaten im mathematischen Einheitskreis (0° = +X / 3 Uhr, CCW):
   * Screen-Mapping identisch zu ColorWheel: x = CENTER + centroidX * R, y = CENTER - centroidY * R
   */
  centroidX: number;
  centroidY: number;
}

export interface PhotoHarmonySuggestion {
  harmonyId: HarmonyId;
  suitability: 1 | 2 | 3;
  title: string;
  reason: string;
  anchorHue: number;
  spreadAngle?: number;
  roleRotation: number;
  colorModel: ColorModel;
  wheels: WheelSet;
}

export interface ReferenceZoneSummary {
  hue: number;
  colorName: string;
  saturationHint: number;
  isNeutral: boolean;
}

export interface ReferenceDecodeResult {
  wheels: WheelSet;
  closestHarmonyId: HarmonyId;
  closestColorModel: ColorModel;
  spreadAngle?: number;
  roleRotation: number;
  zoneSummary: Record<WheelZone, ReferenceZoneSummary>;
  disclaimer: string;
}

export interface PhotoAnalysisResult {
  width: number;
  height: number;
  totalPixels: number;
  vectorscopeBins: VectorscopeBin[];
  zoneStats: Record<WheelZone, ZoneStats>;
  /** Streuungsmass über den Farbkreis [0, 1] */
  hueSpreadScore: number;
  spreadCategory: HueSpreadCategory;
  diagnosisHeadline: string;
  diagnosisDetail: string;
  suggestions: PhotoHarmonySuggestion[];
  referenceDecode: ReferenceDecodeResult;
}
