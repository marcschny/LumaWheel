import { HARMONY_DEFINITIONS, HARMONY_MAP } from '../data/harmonyDefinitions';
import type {
  HslChannelId,
  HslChannelStats,
  HueSpreadCategory,
  LuminanceHistogram,
  PhotoAnalysisResult,
  ReferenceDecodeResult,
  ReferenceZoneSummary,
  VectorscopeBin,
  ZoneStats,
} from '../types/analyzer';
import {
  WHEEL_ZONES,
  type ColorModel,
  type HarmonyId,
  type WheelConfig,
  type WheelSet,
  type WheelZone,
} from '../types/color';
import {
  computeSoftZoneWeights,
  getHueColorName,
  hslToRgb,
  normalizeHue,
  rec709Luminance,
  rgbToHsl,
  roundHue,
  shortestAngleDelta,
} from './colorSpaces';
import { computeIdealWheels } from './harmonies';
import { optimizePhotoHarmonySuggestions } from './harmonyOptimizer';

const HUE_BIN_COUNT = 72; // 5° Auflösung
const SAT_BIN_COUNT = 12;
const TOTAL_BINS = HUE_BIN_COUNT * SAT_BIN_COUNT;
const NEUTRAL_CHROMA_THRESHOLD = 0.055;
const HSL_CHROMATIC_SAT_NORM_THRESHOLD = 0.04;
const HSL_CHROMATIC_SAT_PCT_THRESHOLD = 6;
const HSL_CHROMATIC_MIN_LUMA = 0.03;
const LUMA_HISTOGRAM_BINS = 32;

export interface HslChannelDefinition {
  id: HslChannelId;
  label: string;
  centerHue: number;
  sectorStart: number;
  sectorEnd: number;
}

/**
 * Exakte 8 Adobe-Lightroom-Classic-HSL-Kanäle (Deutsch) gemäss KONZEPT_V2.md Abschnitt 3.1.
 */
export const HSL_CHANNEL_DEFINITIONS: readonly HslChannelDefinition[] = [
  { id: 'red', label: 'Rot', centerHue: 0, sectorStart: 345, sectorEnd: 15 },
  { id: 'orange', label: 'Orange', centerHue: 28, sectorStart: 15, sectorEnd: 42 },
  { id: 'yellow', label: 'Gelb', centerHue: 56, sectorStart: 42, sectorEnd: 72 },
  { id: 'green', label: 'Grün', centerHue: 112, sectorStart: 72, sectorEnd: 152 },
  { id: 'aqua', label: 'Aquamarin', centerHue: 174, sectorStart: 152, sectorEnd: 195 },
  { id: 'blue', label: 'Blau', centerHue: 224, sectorStart: 195, sectorEnd: 252 },
  { id: 'purple', label: 'Lila', centerHue: 270, sectorStart: 252, sectorEnd: 288 },
  { id: 'magenta', label: 'Magenta', centerHue: 316, sectorStart: 288, sectorEnd: 345 },
] as const;

function getHslChannelIndex(hueDeg: number): number {
  const h = normalizeHue(hueDeg);
  if (h >= 345 || h < 15) return 0; // Rot
  if (h < 42) return 1; // Orange
  if (h < 72) return 2; // Gelb
  if (h < 152) return 3; // Grün
  if (h < 195) return 4; // Aquamarin
  if (h < 252) return 5; // Blau
  if (h < 288) return 6; // Lila
  return 7; // Magenta
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

function computeHistogramPercentile(
  buckets101: Float64Array,
  total: number,
  quantile: number
): number {
  if (total <= 0) return 0;
  const target = total * quantile;
  let cumulative = 0;
  for (let i = 0; i <= 100; i++) {
    cumulative += buckets101[i] ?? 0;
    if (cumulative >= target) {
      return i;
    }
  }
  return 100;
}

/**
 * Berechnet Ziel-Abmessungen für sofortiges client-seitiges Downscaling
 * auf maximal `maxEdge` (Standard: 500 px) lange Kante ohne Upscaling.
 */
export function computeDownscaledDimensions(
  width: number,
  height: number,
  maxEdge = 500
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);

  if (longest <= maxEdge) {
    return { width: safeW, height: safeH };
  }

  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function buildReferenceDecode(
  zoneStats: Record<WheelZone, ZoneStats>,
  dominantHue: number,
  colorModel: ColorModel
): ReferenceDecodeResult {
  const activeZones = WHEEL_ZONES.filter((z) => !zoneStats[z].isNeutral);
  const anchorZone: WheelZone =
    activeZones.length > 0
      ? activeZones.reduce((best, z) =>
          zoneStats[z].chromaStrength > zoneStats[best].chromaStrength ? z : best
        )
      : 'shadows';
  const anchorHue =
    activeZones.length > 0 ? roundHue(zoneStats[anchorZone].meanHue) : roundHue(dominantHue);

  let bestMatch: {
    harmonyId: HarmonyId;
    roleRotation: number;
    spreadAngle: number;
    idealWheels: WheelSet;
    score: number;
  } | null = null;

  for (const def of HARMONY_DEFINITIONS) {
    const candidateSpreads = def.supportsSpread
      ? [
          def.minSpread,
          def.defaultSpread,
          Math.round((def.defaultSpread + def.maxSpread) * 0.5),
          def.maxSpread,
        ]
      : [0];

    for (let rot = 0; rot < 3; rot++) {
      for (const spread of candidateSpreads) {
        const candidate = computeIdealWheels(
          def.id,
          anchorHue,
          colorModel,
          spread,
          rot
        );

        let err = 0;
        let weightSum = 0;

        for (const zone of WHEEL_ZONES) {
          const stat = zoneStats[zone];
          const cw = candidate[zone];

          if (stat.isNeutral && cw.isNeutral) {
            err += 0;
            weightSum += 1;
          } else if (stat.isNeutral !== cw.isNeutral) {
            // Moderate Strafe wenn Dual-Tone-Neutralität nicht zur realen Zone passt
            err += stat.isNeutral ? 28 : 42;
            weightSum += 1;
          } else {
            const w = Math.max(0.25, stat.chromaStrength * 2);
            err += Math.abs(shortestAngleDelta(stat.meanHue, cw.idealHue)) * w;
            weightSum += w;
          }
        }

        const avgErr = weightSum > 0 ? err / weightSum : err;
        // Minimale Komplexitäts-Präferenz, damit bei Gleichstand klarere Harmonien gewinnen
        const tieBreaker =
          def.id === 'tetradic' ? 3 : def.id === 'triadic' ? 2 : 0;
        const totalScore = avgErr + tieBreaker;

        if (!bestMatch || totalScore < bestMatch.score) {
          bestMatch = {
            harmonyId: def.id,
            roleRotation: rot,
            spreadAngle: spread,
            idealWheels: candidate,
            score: totalScore,
          };
        }
      }
    }
  }

  const matched = bestMatch ?? {
    harmonyId: 'complementary' as HarmonyId,
    roleRotation: 0,
    spreadAngle: 24,
    idealWheels: computeIdealWheels('complementary', anchorHue, colorModel, 24, 0),
    score: 0,
  };

  const makeDecodedWheel = (zone: WheelZone): WheelConfig => {
    const stat = zoneStats[zone];
    const ideal = matched.idealWheels[zone];

    if (stat.isNeutral) {
      return {
        hue: ideal.idealHue,
        idealHue: ideal.idealHue,
        saturationHint: 0,
        isNeutral: true,
        role603010: ideal.role603010,
      };
    }

    const satHint = clamp(Math.round(stat.chromaStrength * 62), 6, 48);
    return {
      hue: roundHue(stat.meanHue),
      idealHue: ideal.idealHue,
      saturationHint: satHint,
      isNeutral: false,
      role603010: ideal.role603010,
    };
  };

  const wheels: WheelSet = {
    shadows: makeDecodedWheel('shadows'),
    midtones: makeDecodedWheel('midtones'),
    highlights: makeDecodedWheel('highlights'),
  };

  const makeSummary = (zone: WheelZone): ReferenceZoneSummary => {
    const w = wheels[zone];
    return {
      hue: w.hue,
      colorName: w.isNeutral ? 'Neutral' : getHueColorName(w.hue),
      saturationHint: w.saturationHint,
      isNeutral: w.isNeutral,
    };
  };

  return {
    wheels,
    closestHarmonyId: matched.harmonyId,
    closestColorModel: colorModel,
    ...(HARMONY_MAP[matched.harmonyId].supportsSpread
      ? { spreadAngle: matched.spreadAngle }
      : {}),
    roleRotation: matched.roleRotation,
    zoneSummary: {
      shadows: makeSummary('shadows'),
      midtones: makeSummary('midtones'),
      highlights: makeSummary('highlights'),
    },
    disclaimer:
      'Zielwerte des fertigen Looks – keine RAW-Differenzwerte. Nutze sie als direkte Orientierung für die angestrebte Farbrichtung in Lightroom.',
  };
}

/**
 * Vollständige lokale Bildanalyse auf einem RGBA-Pixelpuffer:
 * - Wahrnehmungsgerechte Rec.-709-Helligkeitszonen mit weichen Übergängen
 * - Polares Vektorskop-Binning (exakte Lightroom-HSL-Winkel 0°–360°, CCW)
 * - Zonen-Schwerpunkte (Centroids)
 * - Farbstreuungs-Diagnose + 3 anklickbare Harmonie-Vorschläge (Modus 1)
 * - Ziel-Farbschema-Extraktion (Modus 2: Referenzfoto entschlüsseln)
 */
export function analyzeImagePixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  colorModel: ColorModel = 'ryb'
): PhotoAnalysisResult {
  const totalPixels = Math.min(width * height, Math.floor(rgba.length / 4));

  const binCount = new Float64Array(TOTAL_BINS);
  const binShadowW = new Float64Array(TOTAL_BINS);
  const binMidW = new Float64Array(TOTAL_BINS);
  const binHighW = new Float64Array(TOTAL_BINS);
  const binR = new Float64Array(TOTAL_BINS);
  const binG = new Float64Array(TOTAL_BINS);
  const binB = new Float64Array(TOTAL_BINS);

  const sectorChroma = new Float64Array(12);

  // v2: 8-Kanal-Farbspektrum (Adobe Lightroom Classic HSL-Kanäle)
  const chPixelCount = new Float64Array(8);
  const chChromaWeight = new Float64Array(8);
  const chCos = new Float64Array(8);
  const chSin = new Float64Array(8);
  const chSatSum = new Float64Array(8);
  const chLumaSum = new Float64Array(8);
  const chShadowW = new Float64Array(8);
  const chMidW = new Float64Array(8);
  const chHighW = new Float64Array(8);
  let totalChromaticPixels = 0;

  // v2: Rec.-709-Luminanz-Histogramm (32 Bins + 101-Stufen-Perzentil-Zähler)
  const lumaBins32 = new Float64Array(LUMA_HISTOGRAM_BINS);
  const lumaBuckets101 = new Float64Array(101);
  let blackClipCount = 0;
  let whiteClipCount = 0;

  const zonePixelW: Record<WheelZone, number> = {
    shadows: 0,
    midtones: 0,
    highlights: 0,
  };
  const zoneCos: Record<WheelZone, number> = {
    shadows: 0,
    midtones: 0,
    highlights: 0,
  };
  const zoneSin: Record<WheelZone, number> = {
    shadows: 0,
    midtones: 0,
    highlights: 0,
  };
  const zoneSatSum: Record<WheelZone, number> = {
    shadows: 0,
    midtones: 0,
    highlights: 0,
  };

  let totalWeight = 0;
  let globalCos = 0;
  let globalSin = 0;
  let globalChromaW = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const alpha = rgba[idx + 3] ?? 255;
    if (alpha < 128) continue;

    const r255 = rgba[idx] ?? 0;
    const g255 = rgba[idx + 1] ?? 0;
    const b255 = rgba[idx + 2] ?? 0;

    const luma = rec709Luminance(r255, g255, b255);
    const zw = computeSoftZoneWeights(luma);
    const { h, s } = rgbToHsl(r255, g255, b255);

    // Effektive Chroma (vermeidet übertriebene Sättigungswerte in sehr dunklen/hellen Pixeln)
    const maxC = Math.max(r255, g255, b255) / 255;
    const minC = Math.min(r255, g255, b255) / 255;
    const chroma = maxC - minC;
    const satNorm = clamp(chroma * 0.72 + (s / 100) * 0.28 * Math.min(1, chroma * 4), 0, 1);

    const rad = (h * Math.PI) / 180;
    const cosH = Math.cos(rad);
    const sinH = Math.sin(rad);

    totalWeight += 1;

    // v2: Rec.-709-Luminanz-Histogramm & Clipping im selben Durchlauf
    const lumaBinIdx = Math.min(
      LUMA_HISTOGRAM_BINS - 1,
      Math.floor(luma * LUMA_HISTOGRAM_BINS)
    );
    lumaBins32[lumaBinIdx] = (lumaBins32[lumaBinIdx] ?? 0) + 1;
    const lumaPctIdx = Math.min(100, Math.round(luma * 100));
    lumaBuckets101[lumaPctIdx] = (lumaBuckets101[lumaPctIdx] ?? 0) + 1;
    if (luma < 0.03) blackClipCount += 1;
    if (luma > 0.97) whiteClipCount += 1;

    // v2: 8-Kanal-Farbspektrum für farbige Pixel (erfasst auch dunkles Tannen-/Waldgrün, schliesst Tiefschwarz aus)
    if (
      luma >= HSL_CHROMATIC_MIN_LUMA &&
      satNorm >= HSL_CHROMATIC_SAT_NORM_THRESHOLD &&
      s >= HSL_CHROMATIC_SAT_PCT_THRESHOLD
    ) {
      const chIdx = getHslChannelIndex(h);
      totalChromaticPixels += 1;
      chPixelCount[chIdx] = (chPixelCount[chIdx] ?? 0) + 1;
      chChromaWeight[chIdx] = (chChromaWeight[chIdx] ?? 0) + satNorm;
      chCos[chIdx] = (chCos[chIdx] ?? 0) + satNorm * cosH;
      chSin[chIdx] = (chSin[chIdx] ?? 0) + satNorm * sinH;
      chSatSum[chIdx] = (chSatSum[chIdx] ?? 0) + s;
      chLumaSum[chIdx] = (chLumaSum[chIdx] ?? 0) + luma * 100;
      chShadowW[chIdx] = (chShadowW[chIdx] ?? 0) + zw.shadows;
      chMidW[chIdx] = (chMidW[chIdx] ?? 0) + zw.midtones;
      chHighW[chIdx] = (chHighW[chIdx] ?? 0) + zw.highlights;
    }

    zonePixelW.shadows += zw.shadows;
    zonePixelW.midtones += zw.midtones;
    zonePixelW.highlights += zw.highlights;

    zoneCos.shadows += zw.shadows * satNorm * cosH;
    zoneSin.shadows += zw.shadows * satNorm * sinH;
    zoneSatSum.shadows += zw.shadows * (s / 100);

    zoneCos.midtones += zw.midtones * satNorm * cosH;
    zoneSin.midtones += zw.midtones * satNorm * sinH;
    zoneSatSum.midtones += zw.midtones * (s / 100);

    zoneCos.highlights += zw.highlights * satNorm * cosH;
    zoneSin.highlights += zw.highlights * satNorm * sinH;
    zoneSatSum.highlights += zw.highlights * (s / 100);

    if (satNorm > 0.04) {
      globalCos += satNorm * cosH;
      globalSin += satNorm * sinH;
      globalChromaW += satNorm;
      const sectorIdx = Math.floor(normalizeHue(h) / 30) % 12;
      sectorChroma[sectorIdx] = (sectorChroma[sectorIdx] ?? 0) + satNorm;
    }

    // Polares Vektorskop-Binning
    const hBin = Math.floor((normalizeHue(h) / 360) * HUE_BIN_COUNT) % HUE_BIN_COUNT;
    const sBin = Math.min(
      SAT_BIN_COUNT - 1,
      Math.floor(satNorm * SAT_BIN_COUNT)
    );
    const binIdx = hBin * SAT_BIN_COUNT + sBin;

    binCount[binIdx] = (binCount[binIdx] ?? 0) + 1;
    binShadowW[binIdx] = (binShadowW[binIdx] ?? 0) + zw.shadows;
    binMidW[binIdx] = (binMidW[binIdx] ?? 0) + zw.midtones;
    binHighW[binIdx] = (binHighW[binIdx] ?? 0) + zw.highlights;
    binR[binIdx] = (binR[binIdx] ?? 0) + r255;
    binG[binIdx] = (binG[binIdx] ?? 0) + g255;
    binB[binIdx] = (binB[binIdx] ?? 0) + b255;
  }

  // Max-Werte pro Ansicht für logarithmische Normierung
  let maxAll = 0;
  let maxShadows = 0;
  let maxMidtones = 0;
  let maxHighlights = 0;

  for (let b = 0; b < TOTAL_BINS; b++) {
    const c = binCount[b] ?? 0;
    if (c <= 0) continue;
    if (c > maxAll) maxAll = c;
    const sw = binShadowW[b] ?? 0;
    const mw = binMidW[b] ?? 0;
    const hw = binHighW[b] ?? 0;
    if (sw > maxShadows) maxShadows = sw;
    if (mw > maxMidtones) maxMidtones = mw;
    if (hw > maxHighlights) maxHighlights = hw;
  }

  const vectorscopeBins: VectorscopeBin[] = [];
  const logMaxAll = Math.log1p(maxAll) || 1;
  const logMaxS = Math.log1p(maxShadows) || 1;
  const logMaxM = Math.log1p(maxMidtones) || 1;
  const logMaxH = Math.log1p(maxHighlights) || 1;

  for (let hBin = 0; hBin < HUE_BIN_COUNT; hBin++) {
    for (let sBin = 0; sBin < SAT_BIN_COUNT; sBin++) {
      const binIdx = hBin * SAT_BIN_COUNT + sBin;
      const c = binCount[binIdx] ?? 0;
      if (c <= 0) continue;

      const sw = binShadowW[binIdx] ?? 0;
      const mw = binMidW[binIdx] ?? 0;
      const hw = binHighW[binIdx] ?? 0;

      const dominantZone: WheelZone =
        sw >= mw && sw >= hw
          ? 'shadows'
          : hw >= mw
            ? 'highlights'
            : 'midtones';

      const hueCenter = (hBin + 0.5) * (360 / HUE_BIN_COUNT);
      const satCenter = (sBin + 0.5) / SAT_BIN_COUNT;

      // Display-Farbe leicht für dunklen Hintergrund (#1E1E1E) lesbar halten
      const avgR = (binR[binIdx] ?? 0) / c;
      const avgG = (binG[binIdx] ?? 0) / c;
      const avgB = (binB[binIdx] ?? 0) / c;
      const avgHsl = rgbToHsl(avgR, avgG, avgB);
      const displayRgb = hslToRgb(
        avgHsl.h,
        Math.max(avgHsl.s, satCenter * 85),
        clamp(avgHsl.l, 48, 66)
      );

      vectorscopeBins.push({
        hue: round3(hueCenter),
        saturation: round3(satCenter),
        count: Math.round(c),
        normalizedWeight: round3(Math.log1p(c) / logMaxAll),
        zoneNormalized: {
          shadows: sw > 0.01 ? round3(Math.log1p(sw) / logMaxS) : 0,
          midtones: mw > 0.01 ? round3(Math.log1p(mw) / logMaxM) : 0,
          highlights: hw > 0.01 ? round3(Math.log1p(hw) / logMaxH) : 0,
        },
        dominantZone,
        r: displayRgb.r,
        g: displayRgb.g,
        b: displayRgb.b,
      });
    }
  }

  const safeTotal = Math.max(1, totalWeight);

  const buildZoneStat = (zone: WheelZone): ZoneStats => {
    const pw = zonePixelW[zone];
    if (pw < 1e-4) {
      return {
        zone,
        pixelShare: 0,
        meanHue: 0,
        meanSaturation: 0,
        chromaStrength: 0,
        isNeutral: true,
        centroidX: 0,
        centroidY: 0,
      };
    }

    const cx = zoneCos[zone] / pw;
    const cy = zoneSin[zone] / pw;
    const radius = clamp(Math.hypot(cx, cy), 0, 1);
    const meanHue =
      radius >= 1e-4 ? normalizeHue((Math.atan2(cy, cx) * 180) / Math.PI) : 0;
    const isNeutral = radius < NEUTRAL_CHROMA_THRESHOLD;

    return {
      zone,
      pixelShare: round3(pw / safeTotal),
      meanHue: roundHue(meanHue),
      meanSaturation: Math.round(clamp((zoneSatSum[zone] / pw) * 100, 0, 100)),
      chromaStrength: round3(radius),
      isNeutral,
      centroidX: round3(cx),
      centroidY: round3(cy),
    };
  };

  const zoneStats: Record<WheelZone, ZoneStats> = {
    shadows: buildZoneStat('shadows'),
    midtones: buildZoneStat('midtones'),
    highlights: buildZoneStat('highlights'),
  };

  const dominantHue =
    globalChromaW > 1e-4
      ? roundHue((Math.atan2(globalSin, globalCos) * 180) / Math.PI)
      : 220;

  // Zirkuläre Streuung & Anzahl aktiver Farbsektoren
  const resultant =
    globalChromaW > 1e-4
      ? clamp(Math.hypot(globalCos, globalSin) / globalChromaW, 0, 1)
      : 1;
  let activeSectors = 0;
  if (globalChromaW > 1e-4) {
    for (let s = 0; s < 12; s++) {
      if ((sectorChroma[s] ?? 0) / globalChromaW >= 0.055) {
        activeSectors++;
      }
    }
  }

  const hueSpreadScore = round3(
    clamp((1 - resultant) * 0.65 + Math.min(1, activeSectors / 8) * 0.35, 0, 1)
  );
  const spreadCategory: HueSpreadCategory =
    hueSpreadScore < 0.32 ? 'low' : hueSpreadScore < 0.58 ? 'medium' : 'high';

  const dominantName = getHueColorName(dominantHue);
  const diagnosisHeadline =
    spreadCategory === 'high'
      ? 'Hohe Farbstreuung – Bündelung empfohlen'
      : spreadCategory === 'medium'
        ? 'Ausgewogene Farbstreuung – Kontrast oder Ruhe wählbar'
        : 'Geschlossene Farbpalette – ruhige Basis';

  const diagnosisDetail =
    spreadCategory === 'high'
      ? `Die Bildfarben verteilen sich über ${activeSectors} Farbsektoren (Schwerpunkt bei ${dominantName}, ${dominantHue}°). Ein klares Harmonie-Konzept beruhigt störende Nebenfarben.`
      : spreadCategory === 'medium'
        ? `Schwerpunkt rund um ${dominantName} (${dominantHue}°) mit moderater Verteilung (${activeSectors} Sektoren). Ideal, um vorhandene Farbkontraste gezielt zu führen.`
        : `Sehr konzentrierte Farbführung rund um ${dominantName} (${dominantHue}°). Sanfte Abstufungen oder ein dezenter Gegenakzent wirken hier besonders präzise.`;

  // v2: 8-Kanal-Farbspektrum finalisieren
  const channelStats: HslChannelStats[] = HSL_CHANNEL_DEFINITIONS.map(
    (def, idx): HslChannelStats => {
      const count = chPixelCount[idx] ?? 0;
      const cw = chChromaWeight[idx] ?? 0;

      if (count <= 0) {
        return {
          id: def.id,
          label: def.label,
          centerHue: def.centerHue,
          sectorStart: def.sectorStart,
          sectorEnd: def.sectorEnd,
          pixelShare: 0,
          chromaticShare: 0,
          meanHue: def.centerHue,
          meanSaturation: 0,
          meanLuminance: 0,
          zoneShares: { shadows: 0, midtones: 0, highlights: 0 },
        };
      }

      const sw = chShadowW[idx] ?? 0;
      const mw = chMidW[idx] ?? 0;
      const hw = chHighW[idx] ?? 0;
      const zSum = sw + mw + hw || 1;
      const sShare = round3(sw / zSum);
      const hShare = round3(hw / zSum);
      const mShare = round3(Math.max(0, 1 - sShare - hShare));

      const meanHue =
        cw > 1e-4
          ? roundHue(
              (Math.atan2(chSin[idx] ?? 0, chCos[idx] ?? 0) * 180) / Math.PI
            )
          : def.centerHue;

      return {
        id: def.id,
        label: def.label,
        centerHue: def.centerHue,
        sectorStart: def.sectorStart,
        sectorEnd: def.sectorEnd,
        pixelShare: round3(count / safeTotal),
        chromaticShare:
          totalChromaticPixels > 0
            ? round3(count / totalChromaticPixels)
            : 0,
        meanHue,
        meanSaturation: Math.round(clamp((chSatSum[idx] ?? 0) / count, 0, 100)),
        meanLuminance: Math.round(clamp((chLumaSum[idx] ?? 0) / count, 0, 100)),
        zoneShares: {
          shadows: sShare,
          midtones: mShare,
          highlights: hShare,
        },
      };
    }
  );

  // v2: Rec.-709-Luminanz-Histogramm finalisieren
  const histogramBins: number[] = [];
  for (let b = 0; b < LUMA_HISTOGRAM_BINS; b++) {
    histogramBins.push(
      totalWeight > 0 ? round4((lumaBins32[b] ?? 0) / totalWeight) : 0
    );
  }
  const p05 = computeHistogramPercentile(lumaBuckets101, totalWeight, 0.05);
  const p50 = computeHistogramPercentile(lumaBuckets101, totalWeight, 0.5);
  const p95 = computeHistogramPercentile(lumaBuckets101, totalWeight, 0.95);
  const zoneTotalW =
    zonePixelW.shadows + zonePixelW.midtones + zonePixelW.highlights || 1;
  const areaS = totalWeight > 0 ? round3(zonePixelW.shadows / zoneTotalW) : 0;
  const areaH =
    totalWeight > 0 ? round3(zonePixelW.highlights / zoneTotalW) : 0;
  const areaM =
    totalWeight > 0 ? round3(Math.max(0, 1 - areaS - areaH)) : 0;

  const luminanceHistogram: LuminanceHistogram = {
    bins: histogramBins,
    blackClippingShare: totalWeight > 0 ? round3(blackClipCount / totalWeight) : 0,
    whiteClippingShare: totalWeight > 0 ? round3(whiteClipCount / totalWeight) : 0,
    p05,
    p50,
    p95,
    dynamicSpread: Math.max(0, p95 - p05),
    zoneAreaShares: {
      shadows: areaS,
      midtones: areaM,
      highlights: areaH,
    },
  };

  const suggestions = optimizePhotoHarmonySuggestions({
    zoneStats,
    channelStats,
    spreadCategory,
    dominantHue,
    colorModel,
  });

  const referenceDecode = buildReferenceDecode(
    zoneStats,
    dominantHue,
    colorModel
  );

  return {
    width,
    height,
    totalPixels,
    vectorscopeBins,
    zoneStats,
    channelStats,
    luminanceHistogram,
    dominantHue,
    hueSpreadScore,
    spreadCategory,
    diagnosisHeadline,
    diagnosisDetail,
    suggestions,
    referenceDecode,
  };
}

/**
 * Erzeugt die optionale Zonen-Falschfarben-Maske gemäss freigegebener Farbcodierung:
 * - Tiefen: gedämpftes Blau (#3B6EA5), weich überblendet nach Tiefen-Gewicht
 * - Mitteltöne: transparentes / unverändertes Original (Motiv bleibt klar erkennbar)
 * - Lichter: gedämpftes Amber/Gelb (#C29848), weich überblendet nach Lichter-Gewicht
 */
export function buildZonePreviewPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  const pixelCount = Math.min(width * height, Math.floor(rgba.length / 4));

  // Gedämpftes Blau (#3B6EA5) für Tiefen & gedämpftes Amber (#C29848) für Lichter
  const SHADOW_R = 59;
  const SHADOW_G = 110;
  const SHADOW_B = 165;

  const HIGHLIGHT_R = 194;
  const HIGHLIGHT_G = 152;
  const HIGHLIGHT_B = 72;

  const MAX_OVERLAY_ALPHA = 0.62;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const r = rgba[idx] ?? 0;
    const g = rgba[idx + 1] ?? 0;
    const b = rgba[idx + 2] ?? 0;
    const a = rgba[idx + 3] ?? 255;

    const luma = rec709Luminance(r, g, b);
    const zw = computeSoftZoneWeights(luma);

    const shadowAlpha = zw.shadows * MAX_OVERLAY_ALPHA;
    const highlightAlpha = zw.highlights * MAX_OVERLAY_ALPHA;
    const origWeight = Math.max(0, 1 - shadowAlpha - highlightAlpha);

    out[idx] = Math.round(
      clamp(r * origWeight + SHADOW_R * shadowAlpha + HIGHLIGHT_R * highlightAlpha, 0, 255)
    );
    out[idx + 1] = Math.round(
      clamp(g * origWeight + SHADOW_G * shadowAlpha + HIGHLIGHT_G * highlightAlpha, 0, 255)
    );
    out[idx + 2] = Math.round(
      clamp(b * origWeight + SHADOW_B * shadowAlpha + HIGHLIGHT_B * highlightAlpha, 0, 255)
    );
    out[idx + 3] = a;
  }

  return out;
}
