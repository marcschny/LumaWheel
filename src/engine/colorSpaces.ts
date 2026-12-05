import type { RgbColor, WheelZone } from '../types/color';

/**
 * Normalisiert jeden Winkel sauber in das halboffene Intervall [0, 360).
 */
export function normalizeHue(deg: number): number {
  const mod = deg % 360;
  const normalized = mod < 0 ? mod + 360 : mod;
  return normalized === 0 || normalized === 360 ? 0 : normalized;
}

/**
 * Rundet einen Winkel auf ganzzahlige Lightroom-HSL-Gradzahlen [0, 359].
 */
export function roundHue(deg: number): number {
  return normalizeHue(Math.round(deg));
}

/**
 * Berechnet die kürzeste vorzeichenbehaftete Winkeldifferenz von fromDeg nach toDeg in (-180, +180].
 */
export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = normalizeHue(toDeg - fromDeg);
  if (diff > 180) {
    diff -= 360;
  }
  return diff === 0 ? 0 : diff;
}

/**
 * Periodische Stützstellen für das künstlerische RYB -> RGB/HSL Mapping.
 * Kalibriert für fotografisches Color Grading:
 * - RYB 0° (Rot)    -> RGB 0° (Rot)
 * - RYB 60° (Orange)-> RGB 34° (cinematisches Orange, exakt gegenüber von Blau)
 * - RYB 120° (Gelb) -> RGB 60° (Gelb)
 * - RYB 180° (Grün) -> RGB 120° (Grün)
 * - RYB 240° (Blau) -> RGB 228° (Tiefblau – Komplementär 60° ergibt 34° Orange)
 * - RYB 300° (Viol.)-> RGB 286° (Violett)
 * - RYB 360° (Rot)  -> RGB 360° (Rot)
 */
const RYB_KNOTS = [0, 60, 120, 180, 240, 300, 360] as const;
const RGB_KNOTS = [0, 34, 60, 120, 228, 286, 360] as const;
const KNOT_STEP = 60;
const SEGMENT_COUNT = 6;

/**
 * Vorberechnete periodische PCHIP-Tangenten (harmonisches Mittel benachbarter Sekanten)
 * garantieren C1-Stetigkeit (inkl. Übergang bei 0°/360°) und strenge Monotonie ohne Überschwinger.
 */
const PCHIP_TANGENTS: readonly number[] = (() => {
  const secants: number[] = [];
  for (let i = 0; i < SEGMENT_COUNT; i++) {
    secants.push((RGB_KNOTS[i + 1]! - RGB_KNOTS[i]!) / KNOT_STEP);
  }
  const tangents: number[] = [];
  for (let i = 0; i <= SEGMENT_COUNT; i++) {
    const prev = secants[(i - 1 + SEGMENT_COUNT) % SEGMENT_COUNT]!;
    const next = secants[i % SEGMENT_COUNT]!;
    // Harmonisches Mittel für gleichmässige Schrittweite KNOT_STEP
    tangents.push((2 * prev * next) / (prev + next));
  }
  return tangents;
})();

function evaluateRybToRgbMonotone(rybDeg: number): number {
  const clamped = Math.max(0, Math.min(360, rybDeg));
  if (clamped === 360) return 360;
  const idx = Math.min(SEGMENT_COUNT - 1, Math.floor(clamped / KNOT_STEP));
  const x0 = RYB_KNOTS[idx]!;
  const y0 = RGB_KNOTS[idx]!;
  const y1 = RGB_KNOTS[idx + 1]!;
  const m0 = PCHIP_TANGENTS[idx]!;
  const m1 = PCHIP_TANGENTS[idx + 1]!;

  const t = (clamped - x0) / KNOT_STEP;
  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return h00 * y0 + h10 * KNOT_STEP * m0 + h01 * y1 + h11 * KNOT_STEP * m1;
}

/**
 * Bildet einen künstlerischen RYB-Winkel [0, 360) glatt und sprungfrei
 * auf die exakte Lightroom-HSL-Skala [0, 360) ab.
 */
export function rybHueToRgbHue(rybDeg: number): number {
  const norm = normalizeHue(rybDeg);
  return normalizeHue(evaluateRybToRgbMonotone(norm));
}

/**
 * Präzise Umkehrfunktion: bildet einen Lightroom-HSL-Winkel [0, 360)
 * auf den künstlerischen RYB-Kreis [0, 360) ab (Bisektion auf streng monotonem Spline).
 */
export function rgbHueToRybHue(rgbDeg: number): number {
  const target = normalizeHue(rgbDeg);
  if (target === 0) return 0;

  let lo = 0;
  let hi = 360;
  for (let i = 0; i < 42; i++) {
    const mid = (lo + hi) * 0.5;
    if (evaluateRybToRgbMonotone(mid) < target) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return normalizeHue((lo + hi) * 0.5);
}

/**
 * Wandelt HSL (h in [0, 360), s & l in [0, 100]) in sRGB [0, 255] um.
 */
export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hue = normalizeHue(h);
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (hue < 60) {
    rPrime = c;
    gPrime = x;
  } else if (hue < 120) {
    rPrime = x;
    gPrime = c;
  } else if (hue < 180) {
    gPrime = c;
    bPrime = x;
  } else if (hue < 240) {
    gPrime = x;
    bPrime = c;
  } else if (hue < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  return {
    r: Math.round((rPrime + m) * 255),
    g: Math.round((gPrime + m) * 255),
    b: Math.round((bPrime + m) * 255),
  };
}

function byteToHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Wandelt HSL in einen Hex-Farbstring (#rrggbb) um.
 */
export function hslToHex(h: number, s: number, l: number): string {
  const { r, g, b } = hslToRgb(h, s, l);
  return `#${byteToHex(r)}${byteToHex(g)}${byteToHex(b)}`;
}

/**
 * Liefert einen wahrnehmungsgerechten Farbvorschau-Swatch für ein Color Wheel
 * passend zur jeweiligen Helligkeitszone.
 */
export function wheelToSwatchHex(
  hue: number,
  saturationHint: number,
  zone: WheelZone,
  isNeutral: boolean
): string {
  if (isNeutral) {
    return '#2F2F2F';
  }
  const lightnessByZone: Record<WheelZone, number> = {
    shadows: 40,
    midtones: 48,
    highlights: 58,
  };
  const displaySat = Math.max(42, Math.min(82, 42 + saturationHint * 1.4));
  return hslToHex(hue, displaySat, lightnessByZone[zone]);
}

/**
 * Gibt eine prägnante deutsche Farbbezeichnung für einen Lightroom-HSL-Winkel zurück.
 */
export function getHueColorName(hueDeg: number): string {
  const h = normalizeHue(hueDeg);
  if (h < 15 || h >= 345) return 'Rot';
  if (h < 42) return 'Orange';
  if (h < 56) return 'Goldgelb';
  if (h < 75) return 'Gelb';
  if (h < 105) return 'Gelb-Grün';
  if (h < 150) return 'Grün';
  if (h < 172) return 'Grün-Cyan';
  if (h < 195) return 'Cyan';
  if (h < 218) return 'Blau-Cyan';
  if (h < 250) return 'Blau';
  if (h < 275) return 'Indigo';
  if (h < 298) return 'Violett';
  if (h < 325) return 'Magenta';
  return 'Purpur';
}

/**
 * Konvertiert einen sRGB-Kanalwert in [0, 1] in lineares Licht (IEC 61966-2-1).
 */
export function srgbToLinear(channel01: number): number {
  const c = Math.max(0, Math.min(1, channel01));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Konvertiert einen linearen RGB-Kanalwert in [0, 1] zurück nach sRGB [0, 1].
 */
export function linearToSrgb(linear01: number): number {
  const c = Math.max(0, Math.min(1, linear01));
  return c <= 0.0031308
    ? 12.92 * c
    : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/**
 * Wahrnehmungsgerechte relative Luminanz gemäss Rec. 709 in [0, 1].
 */
export function rec709Luminance(r255: number, g255: number, b255: number): number {
  const r = Math.max(0, Math.min(255, r255)) / 255;
  const g = Math.max(0, Math.min(255, g255)) / 255;
  const b = Math.max(0, Math.min(255, b255)) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Weiche Helligkeitszonen-Gewichtung (Tiefen / Mitteltöne / Lichter)
 * auf Basis der Rec.-709-Luminanz ohne harte Sprünge. Summe ist stets 1.
 */
export function computeSoftZoneWeights(luma01: number): {
  shadows: number;
  midtones: number;
  highlights: number;
} {
  const y = Math.max(0, Math.min(1, luma01));
  const shadows = 1 - smoothstep(0.24, 0.46, y);
  const highlights = smoothstep(0.54, 0.76, y);
  const midtones = Math.max(0, 1 - shadows - highlights);
  const sum = shadows + midtones + highlights || 1;
  return {
    shadows: shadows / sum,
    midtones: midtones / sum,
    highlights: highlights / sum,
  };
}

/**
 * Wandelt sRGB [0, 255] in exakte Lightroom-HSL-Werte um
 * (h in [0, 360), s & l in [0, 100]).
 */
export function rgbToHsl(
  r255: number,
  g255: number,
  b255: number
): { h: number; s: number; l: number } {
  const r = Math.max(0, Math.min(255, r255)) / 255;
  const g = Math.max(0, Math.min(255, g255)) / 255;
  const b = Math.max(0, Math.min(255, b255)) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) * 0.5;

  if (delta === 0) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const s = delta / (1 - Math.abs(2 * l - 1));
  let hDeg = 0;

  if (max === r) {
    hDeg = 60 * (((g - b) / delta) % 6);
  } else if (max === g) {
    hDeg = 60 * ((b - r) / delta + 2);
  } else {
    hDeg = 60 * ((r - g) / delta + 4);
  }

  return {
    h: normalizeHue(hDeg),
    s: Math.max(0, Math.min(100, s * 100)),
    l: Math.max(0, Math.min(100, l * 100)),
  };
}
