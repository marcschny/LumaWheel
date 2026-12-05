import { HARMONY_DEFINITIONS, HARMONY_MAP } from '../data/harmonyDefinitions';
import type {
  HueSpreadCategory,
  PhotoAnalysisResult,
  PhotoHarmonySuggestion,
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

const HUE_BIN_COUNT = 72; // 5° Auflösung
const SAT_BIN_COUNT = 12;
const TOTAL_BINS = HUE_BIN_COUNT * SAT_BIN_COUNT;
const NEUTRAL_CHROMA_THRESHOLD = 0.055;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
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

function buildSuggestions(
  zoneStats: Record<WheelZone, ZoneStats>,
  spreadCategory: HueSpreadCategory,
  dominantHue: number,
  colorModel: ColorModel
): PhotoHarmonySuggestion[] {
  const shadowStat = zoneStats.shadows;
  const highlightStat = zoneStats.highlights;
  const hasShadowHighlightSplit =
    !shadowStat.isNeutral &&
    !highlightStat.isNeutral &&
    Math.abs(shortestAngleDelta(shadowStat.meanHue, highlightStat.meanHue)) >= 85;

  const anchorHue = !shadowStat.isNeutral
    ? roundHue(shadowStat.meanHue)
    : roundHue(dominantHue);
  const dominantName = getHueColorName(anchorHue);

  interface SuggestionSpec {
    harmonyId: HarmonyId;
    suitability: 1 | 2 | 3;
    title: string;
    reason: string;
    anchorHue: number;
    spreadAngle?: number;
    roleRotation: number;
  }

  const specs: SuggestionSpec[] = [];

  if (spreadCategory === 'high') {
    specs.push(
      {
        harmonyId: 'analogous',
        suitability: 3,
        title: 'Farben beruhigen & bündeln',
        reason: `Reduziert die hohe Farbunruhe und vereint Nebenfarben rund um ${dominantName} (${anchorHue}°).`,
        anchorHue,
        spreadAngle: 22,
        roleRotation: 0,
      },
      {
        harmonyId: 'dual-tone',
        suitability: 3,
        title: 'Klare Tiefen-/Lichter-Struktur',
        reason:
          'Räumt unruhige Mitteltöne bewusst neutral auf und schafft eine klare zweipolige Farbstimmung.',
        anchorHue,
        roleRotation: 0,
      },
      {
        harmonyId: 'split-complementary',
        suitability: 2,
        title: 'Differenzierter Farbkontrast',
        reason:
          'Erhält lebendige Farbtiefe rund um den Hauptton, ohne dass Gegenfarben unkontrolliert konkurrieren.',
        anchorHue,
        spreadAngle: 26,
        roleRotation: 0,
      }
    );
  } else if (spreadCategory === 'medium') {
    specs.push(
      {
        harmonyId: hasShadowHighlightSplit ? 'complementary' : 'dual-tone',
        suitability: 3,
        title: hasShadowHighlightSplit
          ? 'Vorhandenen Farbkontrast präzisieren'
          : 'Gezielte Tiefen-/Lichter-Trennung',
        reason: hasShadowHighlightSplit
          ? `Schärft den natürlichen Kontrast zwischen ${getHueColorName(shadowStat.meanHue)} in den Tiefen und ${getHueColorName(highlightStat.meanHue)} in den Lichtern.`
          : `Setzt auf dem dominanten ${dominantName} (${anchorHue}°) auf und hält die Mitteltöne sauber neutral.`,
        anchorHue,
        roleRotation: 0,
      },
      {
        harmonyId: 'split-complementary',
        suitability: 3,
        title: 'Organische Kontrast-Alternative',
        reason:
          'Bietet fein abgestufte Übergänge zwischen Mitteltönen und Lichtern bei spürbarer Bildspannung.',
        anchorHue,
        spreadAngle: 24,
        roleRotation: 0,
      },
      {
        harmonyId: 'analogous',
        suitability: 2,
        title: 'Ruhige, natürliche Einheit',
        reason: `Zieht benachbarte Töne enger an ${dominantName} (${anchorHue}°) heran für einen geschlossenen Look.`,
        anchorHue,
        spreadAngle: 20,
        roleRotation: 0,
      }
    );
  } else {
    specs.push(
      {
        harmonyId: 'analogous',
        suitability: 3,
        title: 'Ruhigen Grundton veredeln',
        reason: `Unterstützt die bereits sehr geschlossene Farbpalette rund um ${dominantName} (${anchorHue}°) mit sanfter Tiefe.`,
        anchorHue,
        spreadAngle: 18,
        roleRotation: 0,
      },
      {
        harmonyId: 'monochromatic',
        suitability: 2,
        title: 'Puristische Tonwert-Ruhe',
        reason:
          'Verstärkt die feine Farbabstufung ausschliesslich über Helligkeitszonen ohne fremde Farbakzente.',
        anchorHue,
        roleRotation: 0,
      },
      {
        harmonyId: 'dual-tone',
        suitability: 2,
        title: 'Bewusster Gegenfarb-Akzent',
        reason: `Setzt gegenüber von ${dominantName} (${anchorHue}°) einen gezielten Kontrapunkt für mehr Plastizität.`,
        anchorHue,
        roleRotation: 0,
      }
    );
  }

  return specs.map((spec) => {
    const def = HARMONY_MAP[spec.harmonyId];
    const spread = spec.spreadAngle ?? def.defaultSpread;
    return {
      harmonyId: spec.harmonyId,
      suitability: spec.suitability,
      title: spec.title,
      reason: spec.reason,
      anchorHue: spec.anchorHue,
      ...(def.supportsSpread ? { spreadAngle: spread } : {}),
      roleRotation: spec.roleRotation,
      colorModel,
      wheels: computeIdealWheels(
        spec.harmonyId,
        spec.anchorHue,
        colorModel,
        spread,
        spec.roleRotation
      ),
    };
  });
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

  const suggestions = buildSuggestions(
    zoneStats,
    spreadCategory,
    dominantHue,
    colorModel
  );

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
