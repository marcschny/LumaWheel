import type {
  ColorModel,
  HarmonyId,
  SliderRange,
  WheelSet,
  WheelZone,
} from './color';
import type { MasterCurveGuidance } from './recipe';

export type { MasterCurveGuidance, SliderRange };

export type HslChannelId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'aqua'
  | 'blue'
  | 'purple'
  | 'magenta';

export interface HslChannelStats {
  id: HslChannelId;
  /** Exakter Lightroom-Classic-Name (Deutsch): Rot, Orange, Gelb, ... */
  label: string;
  /** Kanal-Zentrum in Grad [0, 360) */
  centerHue: number;
  /** Sektor-Beginn in Grad (für Hover-Highlight auf dem Rad) */
  sectorStart: number;
  /** Sektor-Ende in Grad */
  sectorEnd: number;
  /** Anteil an der gesamten Bildfläche [0, 1] */
  pixelShare: number;
  /** Anteil an den farbigen/gesättigten Pixeln [0, 1] */
  chromaticShare: number;
  /** Gewichteter realer Schwerpunkt-Winkel im Kanal [0, 360) */
  meanHue: number;
  /** Mittlere Sättigung [0, 100] */
  meanSaturation: number;
  /** Mittlere Rec.-709-Luminanz [0, 100] */
  meanLuminance: number;
  /** Verteilung dieses Kanals über die 3 Helligkeitszonen (Summe = 1 bei Präsenz) */
  zoneShares: {
    shadows: number;
    midtones: number;
    highlights: number;
  };
}

export interface LuminanceHistogram {
  /** 32 normierte Rec.-709-Helligkeits-Bins (Summe = 1) */
  bins: number[];
  /** Anteil Pixel < 3 % Luminanz */
  blackClippingShare: number;
  /** Anteil Pixel > 97 % Luminanz */
  whiteClippingShare: number;
  /** 5.-Perzentil (0..100) */
  p05: number;
  /** Median (0..100) */
  p50: number;
  /** 95.-Perzentil (0..100) */
  p95: number;
  /** Effektiver Tonwertumfang (p95 - p05) */
  dynamicSpread: number;
  /** Exakte Flächenanteile der 3 Helligkeitszonen (Summe = 1) */
  zoneAreaShares: {
    shadows: number;
    midtones: number;
    highlights: number;
  };
}

export interface HslChannelRecommendation {
  channelId: HslChannelId;
  label: string;
  sectorStart: number;
  sectorEnd: number;
  /** Kalibrierte 5er-Spanne für Farbton (min <= max; + = höhere Gradzahl, - = niedrigere Gradzahl) */
  hueRange?: SliderRange;
  /** Kalibrierte 5er-Spanne für Sättigung (min <= max) */
  saturationRange?: SliderRange;
  /** Kalibrierte 5er-Spanne für Luminanz (min <= max) */
  luminanceRange?: SliderRange;
  /** Sortier-Priorität nach visuellem Einfluss */
  impactScore: number;
  /** Prägnante 1-Satz-Begründung («Warum?») */
  reason: string;
  /** Nur bei aktiver automatischer Empfindlichkeits-Erkennung */
  sensitivityNote?: string;
}

export interface HarmonyCorridor {
  centerHue: number;
  halfWidthDeg: number;
  zone: WheelZone;
}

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
  /** Ungefährer Lightroom-Korrektur-Richtwert in 50er-Kelvin-Schritten (Korrektur-Richtung, 0 bei neutral) */
  temperatureCorrectionK?: number;
  /** Ungefährer Lightroom-Korrektur-Richtwert für Tonung (ganze Zahl, Korrektur-Richtung, 0 bei neutral) */
  tintCorrection?: number;
  /** Formatierter Richtwert (z. B. «ca. +350 K» oder «0») */
  temperatureCorrectionLabel?: string;
  /** Formatierter Richtwert (z. B. «ca. −4» oder «0») */
  tintCorrectionLabel?: string;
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
  /** Gewichtete mathematische Abweichung in Grad (kleiner = näher am Foto, v2) */
  fitScore?: number;
  /** Knapper, ehrlicher Einordnungs-Hinweis zu Charakter & Eingriffsstärke (v2) */
  fitNote?: string;
  /** Exakte Zuordnung der 3 Harmonie-Slots auf [Tiefen, Mitteltöne, Lichter] (v2) */
  zoneSlotOrder?: [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2];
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
  /** 8-Kanal-Farbspektrum nach Adobe Lightroom Classic (v2) */
  channelStats: HslChannelStats[];
  /** Rec.-709-Luminanz-Histogramm und Tonwert-Kennzahlen (v2) */
  luminanceHistogram: LuminanceHistogram;
  /** Gewichteter dominanter Gesamtfarbton [0, 360) für Live-Re-Ranking (v2) */
  dominantHue?: number;
  /** Streuungsmass über den Farbkreis [0, 1] */
  hueSpreadScore: number;
  spreadCategory: HueSpreadCategory;
  diagnosisHeadline: string;
  diagnosisDetail: string;
  suggestions: PhotoHarmonySuggestion[];
  referenceDecode: ReferenceDecodeResult;
}
