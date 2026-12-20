import type {
  WhiteBalanceGains,
  WhiteBalanceReport,
  WhiteBalanceSeverity,
} from '../types/analyzer';
import type { WheelZone } from '../types/color';
import {
  computeSoftZoneWeights,
  linearToSrgb,
  rec709Luminance,
  srgbToLinear,
} from './colorSpaces';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function describeTemperatureShift(shift: number): string {
  const abs = Math.abs(shift);
  if (abs < 0.08) return 'Ausgewogen (neutral)';
  const intensity = abs < 0.22 ? 'leicht' : abs < 0.48 ? 'spürbar' : 'deutlich';
  return shift > 0
    ? `${intensity} wärmer Richtung Gelb`
    : `${intensity} kühler Richtung Blau`;
}

function describeTintShift(shift: number): string {
  const abs = Math.abs(shift);
  if (abs < 0.08) return 'Ausgewogen (neutral)';
  const intensity = abs < 0.22 ? 'leicht' : abs < 0.48 ? 'spürbar' : 'deutlich';
  return shift > 0
    ? `${intensity} Richtung Magenta`
    : `${intensity} Richtung Grün`;
}

/**
 * Ungefährer Lightroom-Korrektur-Richtwert für Temperatur in 50er-Schritten
 * (immer in Korrektur-Richtung, also gegen den gemessenen Farbstich; 0 bei neutral).
 */
function computeTemperatureCorrectionK(
  hasColorCast: boolean,
  tempShift: number
): number {
  if (!hasColorCast || Math.abs(tempShift) < 0.08) {
    return 0;
  }
  const raw = -tempShift * 950;
  const rounded = clamp(Math.round(raw / 50) * 50, -1200, 1200);
  if (rounded === 0) {
    return tempShift < 0 ? 50 : -50;
  }
  return rounded;
}

/**
 * Ungefährer Lightroom-Korrektur-Richtwert für Tonung als ganze Zahl
 * (immer in Korrektur-Richtung; 0 bei neutral).
 */
function computeTintCorrection(hasColorCast: boolean, tintShift: number): number {
  if (!hasColorCast || Math.abs(tintShift) < 0.08) {
    return 0;
  }
  const raw = -tintShift * 26;
  const rounded = clamp(Math.round(raw), -30, 30);
  if (rounded === 0) {
    return tintShift < 0 ? 1 : -1;
  }
  return rounded;
}

function formatTemperatureCorrectionLabel(deltaK: number): string {
  if (deltaK === 0) return '0';
  return deltaK > 0 ? `ca. +${deltaK} K` : `ca. −${Math.abs(deltaK)} K`;
}

function formatTintCorrectionLabel(delta: number): string {
  if (delta === 0) return '0';
  return delta > 0 ? `ca. +${delta}` : `ca. −${Math.abs(delta)}`;
}

function buildSummary(
  hasColorCast: boolean,
  tempShift: number,
  tintShift: number
): string {
  if (!hasColorCast) {
    return 'Weissabgleich wirkt ausgewogen – kein globaler Farbstich erkannt.';
  }
  const parts: string[] = [];
  if (Math.abs(tempShift) >= 0.08) {
    parts.push(describeTemperatureShift(tempShift));
  }
  if (Math.abs(tintShift) >= 0.08) {
    parts.push(describeTintShift(tintShift));
  }
  if (parts.length === 0) {
    return 'Leichte globale Farbverschiebung erkannt.';
  }
  const joined = parts.join(' und ');
  return `Globaler Farbstich erkannt: ${joined}.`;
}

interface ZoneLinearAccumulator {
  r: number;
  g: number;
  b: number;
  w: number;
}

/**
 * Prüft auf linearisierten RGB-Kanälen (Gray-World / chromatische Adaption mit
 * Ausreisser-Dämpfung für hochgesättigte Bereiche), ob alle Helligkeitszonen
 * kollektiv in dieselbe Richtung verschoben sind (globaler Farbstich).
 *
 * Gibt niemals erfundene Kelvin-Zahlen aus, sondern ehrliche Richtungs-/Intensitäts-Achsen
 * für Temperatur (Blau <-> Gelb) und Tonung (Grün <-> Magenta).
 */
export function analyzeWhiteBalance(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): WhiteBalanceReport {
  const pixelCount = Math.min(width * height, Math.floor(rgba.length / 4));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let totalW = 0;

  const zoneAcc: Record<WheelZone, ZoneLinearAccumulator> = {
    shadows: { r: 0, g: 0, b: 0, w: 0 },
    midtones: { r: 0, g: 0, b: 0, w: 0 },
    highlights: { r: 0, g: 0, b: 0, w: 0 },
  };

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const alpha = rgba[idx + 3] ?? 255;
    if (alpha < 128) continue;

    const r255 = rgba[idx] ?? 0;
    const g255 = rgba[idx + 1] ?? 0;
    const b255 = rgba[idx + 2] ?? 0;

    const luma = rec709Luminance(r255, g255, b255);
    // Extrem dunkle und überbelichtete Bereiche ausschliessen
    if (luma < 0.04 || luma > 0.96) continue;

    const r01 = r255 / 255;
    const g01 = g255 / 255;
    const b01 = b255 / 255;

    const rl = srgbToLinear(r01);
    const gl = srgbToLinear(g01);
    const bl = srgbToLinear(b01);

    // Ausreisser-Dämpfung für hochgesättigte Einzelobjekte (z. B. grelles Schild / Laub)
    const maxC = Math.max(r01, g01, b01);
    const minC = Math.min(r01, g01, b01);
    const chroma = maxC - minC;
    const weight = 1 / (1 + Math.pow(chroma * 4.0, 2));

    sumR += rl * weight;
    sumG += gl * weight;
    sumB += bl * weight;
    totalW += weight;

    const zw = computeSoftZoneWeights(luma);
    const ws = weight * zw.shadows;
    const wm = weight * zw.midtones;
    const wh = weight * zw.highlights;

    zoneAcc.shadows.r += rl * ws;
    zoneAcc.shadows.g += gl * ws;
    zoneAcc.shadows.b += bl * ws;
    zoneAcc.shadows.w += ws;

    zoneAcc.midtones.r += rl * wm;
    zoneAcc.midtones.g += gl * wm;
    zoneAcc.midtones.b += bl * wm;
    zoneAcc.midtones.w += wm;

    zoneAcc.highlights.r += rl * wh;
    zoneAcc.highlights.g += gl * wh;
    zoneAcc.highlights.b += bl * wh;
    zoneAcc.highlights.w += wh;
  }

  if (totalW < 1e-6) {
    return {
      hasColorCast: false,
      severity: 'neutral',
      temperatureShift: 0,
      tintShift: 0,
      temperatureLabel: 'Ausgewogen (neutral)',
      tintLabel: 'Ausgewogen (neutral)',
      temperatureCorrectionK: 0,
      tintCorrection: 0,
      temperatureCorrectionLabel: '0',
      tintCorrectionLabel: '0',
      summary: 'Weissabgleich wirkt ausgewogen – kein globaler Farbstich erkannt.',
      gains: { r: 1, g: 1, b: 1 },
    };
  }

  const meanR = sumR / totalW;
  const meanG = sumG / totalW;
  const meanB = sumB / totalW;
  const avgRgb = (meanR + meanG + meanB) / 3;

  if (avgRgb < 1e-5) {
    return {
      hasColorCast: false,
      severity: 'neutral',
      temperatureShift: 0,
      tintShift: 0,
      temperatureLabel: 'Ausgewogen (neutral)',
      tintLabel: 'Ausgewogen (neutral)',
      temperatureCorrectionK: 0,
      tintCorrection: 0,
      temperatureCorrectionLabel: '0',
      tintCorrectionLabel: '0',
      summary: 'Weissabgleich wirkt ausgewogen – kein globaler Farbstich erkannt.',
      gains: { r: 1, g: 1, b: 1 },
    };
  }

  const tempRaw = (meanR - meanB) / avgRgb;
  const tintRaw = (0.5 * (meanR + meanB) - meanG) / avgRgb;

  const temperatureShift = round3(clamp(tempRaw / 0.85, -1, 1));
  const tintShift = round3(clamp(tintRaw / 0.65, -1, 1));

  // Prüfe kollektive Zonen-Konsistenz: absichtliches Split-Toning (z. B. kühle Tiefen
  // + warme Lichter) verschiebt Zonen gegensätzlich und ist KEIN globaler Farbstich.
  const activeZones: Array<{ temp: number; tint: number }> = [];
  for (const zone of ['shadows', 'midtones', 'highlights'] as const) {
    const acc = zoneAcc[zone];
    if (acc.w >= totalW * 0.04) {
      const zr = acc.r / acc.w;
      const zg = acc.g / acc.w;
      const zb = acc.b / acc.w;
      const zAvg = (zr + zg + zb) / 3;
      if (zAvg > 1e-5) {
        activeZones.push({
          temp: clamp((zr - zb) / zAvg / 0.85, -1, 1),
          tint: clamp((0.5 * (zr + zb) - zg) / zAvg / 0.65, -1, 1),
        });
      }
    }
  }

  let isGloballyConsistent = true;
  if (activeZones.length >= 2) {
    const dominantIsTemp = Math.abs(temperatureShift) >= Math.abs(tintShift);
    const values = activeZones.map((z) => (dominantIsTemp ? z.temp : z.tint));
    const globalSign = (dominantIsTemp ? temperatureShift : tintShift) >= 0 ? 1 : -1;
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);

    // Starke Gegenläufigkeit zwischen Zonen (klassisches Split-Toning)
    if (minVal < -0.1 && maxVal > 0.1) {
      isGloballyConsistent = false;
    } else {
      // Mindestens eine Mehrheit muss in globale Richtung zeigen und keine Zone stark dagegen
      const opposing = values.some((v) => v * globalSign < -0.09);
      const agreeingCount = values.filter((v) => v * globalSign > 0.04).length;
      if (opposing || agreeingCount === 0) {
        isGloballyConsistent = false;
      }
    }
  }

  const magnitude = Math.hypot(temperatureShift, tintShift);
  let severity: WhiteBalanceSeverity = 'neutral';
  if (isGloballyConsistent && magnitude >= 0.08) {
    if (magnitude < 0.22) {
      severity = 'subtle';
    } else if (magnitude < 0.48) {
      severity = 'moderate';
    } else {
      severity = 'strong';
    }
  }

  const hasColorCast = severity !== 'neutral';

  // Luminanz-erhaltende lineare RGB-Korrekturfaktoren
  let gains: WhiteBalanceGains = { r: 1, g: 1, b: 1 };
  if (hasColorCast) {
    const targetY = 0.2126 * meanR + 0.7152 * meanG + 0.0722 * meanB;
    const rawR = clamp(targetY / Math.max(1e-5, meanR), 0.55, 1.85);
    const rawG = clamp(targetY / Math.max(1e-5, meanG), 0.55, 1.85);
    const rawB = clamp(targetY / Math.max(1e-5, meanB), 0.55, 1.85);

    const correctedY =
      0.2126 * meanR * rawR + 0.7152 * meanG * rawG + 0.0722 * meanB * rawB;
    const norm = correctedY > 1e-5 ? targetY / correctedY : 1;

    gains = {
      r: round3(clamp(rawR * norm, 0.55, 1.85)),
      g: round3(clamp(rawG * norm, 0.55, 1.85)),
      b: round3(clamp(rawB * norm, 0.55, 1.85)),
    };
  }

  const temperatureCorrectionK = computeTemperatureCorrectionK(
    hasColorCast,
    temperatureShift
  );
  const tintCorrection = computeTintCorrection(hasColorCast, tintShift);

  return {
    hasColorCast,
    severity,
    temperatureShift: hasColorCast ? temperatureShift : round3(temperatureShift * 0.5),
    tintShift: hasColorCast ? tintShift : round3(tintShift * 0.5),
    temperatureLabel: describeTemperatureShift(
      hasColorCast ? temperatureShift : 0
    ),
    tintLabel: describeTintShift(hasColorCast ? tintShift : 0),
    temperatureCorrectionK,
    tintCorrection,
    temperatureCorrectionLabel: formatTemperatureCorrectionLabel(
      temperatureCorrectionK
    ),
    tintCorrectionLabel: formatTintCorrectionLabel(tintCorrection),
    summary: buildSummary(hasColorCast, temperatureShift, tintShift),
    gains,
  };
}

/**
 * Weicher Highlight-Rolloff im linearen Raum gegen harte 8-Bit-Abrisse in hellen Bereichen.
 */
function softRollOffLinear(value: number): number {
  if (value <= 0.9) return Math.max(0, value);
  return 0.9 + 0.1 * Math.tanh((value - 0.9) / 0.1);
}

/**
 * Wendet die berechnete virtuelle Weissabgleich-Neutralisierung rein rechnerisch
 * auf lineare RGB-Kanäle an (< 10 ms bei <= 500 px). Mutiert den Eingabe-Puffer nicht.
 */
export function applyVirtualWhiteBalance(
  rgba: Uint8ClampedArray,
  gains: WhiteBalanceGains
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  const { r: gR, g: gG, b: gB } = gains;

  const isIdentity =
    Math.abs(gR - 1) < 1e-4 &&
    Math.abs(gG - 1) < 1e-4 &&
    Math.abs(gB - 1) < 1e-4;

  if (isIdentity) {
    out.set(rgba);
    return out;
  }

  for (let i = 0; i < rgba.length; i += 4) {
    const rl = srgbToLinear((rgba[i] ?? 0) / 255) * gR;
    const gl = srgbToLinear((rgba[i + 1] ?? 0) / 255) * gG;
    const bl = srgbToLinear((rgba[i + 2] ?? 0) / 255) * gB;

    out[i] = Math.round(clamp(linearToSrgb(softRollOffLinear(rl)), 0, 1) * 255);
    out[i + 1] = Math.round(clamp(linearToSrgb(softRollOffLinear(gl)), 0, 1) * 255);
    out[i + 2] = Math.round(clamp(linearToSrgb(softRollOffLinear(bl)), 0, 1) * 255);
    out[i + 3] = rgba[i + 3] ?? 255;
  }

  return out;
}
