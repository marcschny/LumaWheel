import type { RgbColor, WheelZone } from '../types/color';
import type { CurvePoint } from '../types/recipe';
import type {
  ChannelDeltaStats,
  CurveAnchorIndex,
  CurveEvaluationResult,
  CurveGradientSample,
  CurveIntensityLabel,
  CurveZoneEffect,
  RgbChannel,
  RgbCurveSet,
} from '../types/studio';
import {
  computeSoftZoneWeights,
  getHueColorName,
  hslToHex,
  rgbToHsl,
  roundHue,
} from './colorSpaces';

/**
 * Fünf feste Lightroom-Ankerpunkte auf der X-Achse (0 % bis 100 %).
 * 1:1 kompatibel mit den 5-Punkt-Kurven aus recipeGenerator.ts.
 */
export const CURVE_ANCHOR_XS = [0, 0.25, 0.5, 0.75, 1] as const;

export const CURVE_ANCHOR_LABELS: readonly [
  string,
  string,
  string,
  string,
  string,
] = ['Schwarzpunkt', 'Tiefen', 'Mitteltöne', 'Lichter', 'Weisspunkt'];

export const CURVE_ANCHOR_SHORT_LABELS: readonly [
  string,
  string,
  string,
  string,
  string,
] = ['0 %', '25 %', '50 %', '75 %', '100 %'];

export const RGB_CHANNELS: readonly RgbChannel[] = ['r', 'g', 'b'] as const;

export interface ChannelMeta {
  id: RgbChannel;
  label: string;
  oppositeLabel: string;
  strokeHex: string;
  oppositeHex: string;
}

/**
 * Entsättigte, simultankontrast-schonende Kanalfarben identisch zu MiniRgbCurve.tsx.
 */
export const RGB_CHANNEL_META: Record<RgbChannel, ChannelMeta> = {
  r: {
    id: 'r',
    label: 'Rot',
    oppositeLabel: 'Cyan',
    strokeHex: '#D66B6B',
    oppositeHex: '#63A8B5',
  },
  g: {
    id: 'g',
    label: 'Grün',
    oppositeLabel: 'Magenta',
    strokeHex: '#6DB87C',
    oppositeHex: '#B672A8',
  },
  b: {
    id: 'b',
    label: 'Blau',
    oppositeLabel: 'Gelb',
    strokeHex: '#6E9ED8',
    oppositeHex: '#C5B165',
  },
};

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function byteToHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

function rgbToHex(rgb: RgbColor): string {
  return `#${byteToHex(rgb.r)}${byteToHex(rgb.g)}${byteToHex(rgb.b)}`;
}

/**
 * Erzeugt eine neutrale Identitätskurve (Diagonale) mit 5 Ankerpunkten.
 */
export function createIdentityChannel(): CurvePoint[] {
  return CURVE_ANCHOR_XS.map((x) => ({ x, y: x }));
}

/**
 * Erzeugt ein neutrales 3-Kanal-Kurvenset (R, G, B auf der Diagonalen).
 */
export function createIdentityCurves(): RgbCurveSet {
  return {
    r: createIdentityChannel(),
    g: createIdentityChannel(),
    b: createIdentityChannel(),
  };
}

/**
 * Klont ein Kurvenset tief und sauber.
 */
export function cloneCurveSet(curves: RgbCurveSet): RgbCurveSet {
  return {
    r: curves.r.map((p) => ({ x: p.x, y: p.y })),
    g: curves.g.map((p) => ({ x: p.x, y: p.y })),
    b: curves.b.map((p) => ({ x: p.x, y: p.y })),
  };
}

/**
 * Normalisiert beliebige Stützpunkte deterministisch auf die 5 festen Ankerpunkte
 * [0, 0.25, 0.5, 0.75, 1] in [0, 1].
 */
export function normalizeChannelPoints(
  points: readonly CurvePoint[]
): CurvePoint[] {
  if (points.length === 0) {
    return createIdentityChannel();
  }

  const sorted = [...points]
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
    .sort((a, b) => a.x - b.x);

  // Deduplizieren identischer X-Werte (letzter gewinnt)
  const unique: CurvePoint[] = [];
  for (const pt of sorted) {
    const last = unique[unique.length - 1];
    if (last && Math.abs(last.x - pt.x) < 1e-6) {
      last.y = pt.y;
    } else {
      unique.push(pt);
    }
  }

  if (
    unique.length === CURVE_ANCHOR_XS.length &&
    unique.every((pt, idx) => Math.abs(pt.x - CURVE_ANCHOR_XS[idx]!) < 1e-4)
  ) {
    return unique.map((pt, idx) => ({
      x: CURVE_ANCHOR_XS[idx]!,
      y: round3(clamp01(pt.y)),
    }));
  }

  const evaluator = buildPchipEvaluator(unique);
  return CURVE_ANCHOR_XS.map((x) => ({
    x,
    y: round3(clamp01(evaluator(x))),
  }));
}

/**
 * Normalisiert ein vollständiges R/G/B-Kurvenset auf die 5 festen Ankerpunkte.
 */
export function normalizeCurveSet(curves: RgbCurveSet): RgbCurveSet {
  return {
    r: normalizeChannelPoints(curves.r),
    g: normalizeChannelPoints(curves.g),
    b: normalizeChannelPoints(curves.b),
  };
}

/**
 * Aktualisiert einen einzelnen Ankerpunkt eines Kanals (Y geklemmt in [0, 1]).
 */
export function updateAnchorPoint(
  curves: RgbCurveSet,
  channel: RgbChannel,
  anchorIndex: CurveAnchorIndex,
  nextY: number
): RgbCurveSet {
  const nextChannel = curves[channel].map((pt, idx) =>
    idx === anchorIndex
      ? { x: CURVE_ANCHOR_XS[anchorIndex], y: round3(clamp01(nextY)) }
      : { ...pt }
  );

  return {
    ...curves,
    [channel]: nextChannel,
  };
}

/**
 * Setzt einen einzelnen Ankerpunkt zurück auf die neutrale Diagonale.
 */
export function resetAnchorPoint(
  curves: RgbCurveSet,
  channel: RgbChannel,
  anchorIndex: CurveAnchorIndex
): RgbCurveSet {
  return updateAnchorPoint(
    curves,
    channel,
    anchorIndex,
    CURVE_ANCHOR_XS[anchorIndex]
  );
}

/**
 * Setzt einen kompletten Farbkanal auf die neutrale Diagonale zurück.
 */
export function resetChannel(
  curves: RgbCurveSet,
  channel: RgbChannel
): RgbCurveSet {
  return {
    ...curves,
    [channel]: createIdentityChannel(),
  };
}

/**
 * Interpoliert zwei 5-Punkt-Kurvensets linear für weiche Preset-Übergänge.
 */
export function interpolateCurveSets(
  from: RgbCurveSet,
  to: RgbCurveSet,
  progress: number
): RgbCurveSet {
  const t = clamp01(progress);
  const lerpChannel = (
    a: readonly CurvePoint[],
    b: readonly CurvePoint[]
  ): CurvePoint[] =>
    CURVE_ANCHOR_XS.map((x, idx) => {
      const yA = a[idx]?.y ?? x;
      const yB = b[idx]?.y ?? x;
      return {
        x,
        y: round3(clamp01(yA + (yB - yA) * t)),
      };
    });

  return {
    r: lerpChannel(from.r, to.r),
    g: lerpChannel(from.g, to.g),
    b: lerpChannel(from.b, to.b),
  };
}

/**
 * Fritsch-Carlson PCHIP (Piecewise Cubic Hermite Interpolating Polynomial).
 * Garantiert C1-Stetigkeit, strenge Formerhaltung auf monotonen Abschnitten
 * und verhindert Überschwingen / Clamping-Artefakte in [0, 1].
 */
export function buildPchipEvaluator(
  points: readonly CurvePoint[]
): (x: number) => number {
  if (points.length === 0) {
    return (x: number) => clamp01(x);
  }
  if (points.length === 1) {
    const yConst = clamp01(points[0]!.y);
    return () => yConst;
  }

  const pts = [...points]
    .map((p) => ({ x: clamp01(p.x), y: clamp01(p.y) }))
    .sort((a, b) => a.x - b.x);

  const n = pts.length;
  const h: number[] = new Array(n - 1);
  const d: number[] = new Array(n - 1);

  for (let k = 0; k < n - 1; k++) {
    const dx = pts[k + 1]!.x - pts[k]!.x;
    h[k] = dx > 1e-9 ? dx : 1e-9;
    d[k] = (pts[k + 1]!.y - pts[k]!.y) / h[k]!;
  }

  if (n === 2) {
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    const slope = d[0]!;
    return (x: number) => {
      const clampedX = clamp01(x);
      if (clampedX <= p0.x) return clamp01(p0.y);
      if (clampedX >= p1.x) return clamp01(p1.y);
      return clamp01(p0.y + slope * (clampedX - p0.x));
    };
  }

  const m: number[] = new Array(n).fill(0);

  // Innere Knoten: gewichtetes harmonisches Mittel der benachbarten Sekanten
  for (let k = 1; k < n - 1; k++) {
    const dPrev = d[k - 1]!;
    const dNext = d[k]!;
    if (dPrev === 0 || dNext === 0 || dPrev * dNext < 0) {
      m[k] = 0;
    } else {
      const w1 = 2 * h[k]! + h[k - 1]!;
      const w2 = h[k]! + 2 * h[k - 1]!;
      m[k] = (w1 + w2) / (w1 / dPrev + w2 / dNext);
    }
  }

  // Linker Endknoten (einseitige Fritsch-Carlson-Schätzung mit Monotonie-Begrenzung)
  let m0 = ((2 * h[0]! + h[1]!) * d[0]! - h[0]! * d[1]!) / (h[0]! + h[1]!);
  if (Math.sign(m0) !== Math.sign(d[0]!)) {
    m0 = 0;
  } else if (Math.abs(m0) > 3 * Math.abs(d[0]!)) {
    m0 = 3 * d[0]!;
  }
  m[0] = m0;

  // Rechter Endknoten
  const last = n - 2;
  let mn =
    ((2 * h[last]! + h[last - 1]!) * d[last]! - h[last]! * d[last - 1]!) /
    (h[last]! + h[last - 1]!);
  if (Math.sign(mn) !== Math.sign(d[last]!)) {
    mn = 0;
  } else if (Math.abs(mn) > 3 * Math.abs(d[last]!)) {
    mn = 3 * d[last]!;
  }
  m[n - 1] = mn;

  return (x: number) => {
    const clampedX = clamp01(x);
    if (clampedX <= pts[0]!.x) return clamp01(pts[0]!.y);
    if (clampedX >= pts[n - 1]!.x) return clamp01(pts[n - 1]!.y);

    // Segment finden
    let seg = 0;
    while (seg < n - 2 && clampedX > pts[seg + 1]!.x) {
      seg += 1;
    }

    const x0 = pts[seg]!.x;
    const hk = h[seg]!;
    const t = (clampedX - x0) / hk;
    const t2 = t * t;
    const t3 = t2 * t;

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    const y =
      h00 * pts[seg]!.y +
      h10 * hk * m[seg]! +
      h01 * pts[seg + 1]!.y +
      h11 * hk * m[seg + 1]!;

    return clamp01(y);
  };
}

/**
 * Erzeugt dichte (x, y)-Stützpunkte entlang der exakten PCHIP-Kurve für
 * konsistentes SVG-Rendering.
 */
export function samplePchipCurve(
  points: readonly CurvePoint[],
  segments = 64
): CurvePoint[] {
  const count = Math.max(8, Math.round(segments));
  const evaluator = buildPchipEvaluator(points);
  const result: CurvePoint[] = [];

  for (let i = 0; i <= count; i++) {
    const x = i / count;
    result.push({ x, y: evaluator(x) });
  }
  return result;
}

/**
 * Berechnet den live eingefärbten Grauverlauf (0 % Schwarz -> 100 % Weiss)
 * anhand der drei PCHIP-Kanalkurven.
 */
export function evaluateGrayscaleGradient(
  curves: RgbCurveSet,
  steps = 96
): CurveGradientSample[] {
  const count = Math.max(8, Math.round(steps));
  const evalR = buildPchipEvaluator(curves.r);
  const evalG = buildPchipEvaluator(curves.g);
  const evalB = buildPchipEvaluator(curves.b);

  const samples: CurveGradientSample[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const neutralByte = Math.round(t * 255);
    const neutralRgb: RgbColor = {
      r: neutralByte,
      g: neutralByte,
      b: neutralByte,
    };

    const gradedRgb: RgbColor = {
      r: Math.round(evalR(t) * 255),
      g: Math.round(evalG(t) * 255),
      b: Math.round(evalB(t) * 255),
    };

    samples.push({
      t,
      neutralHex: rgbToHex(neutralRgb),
      gradedHex: rgbToHex(gradedRgb),
      gradedRgb,
    });
  }

  return samples;
}

/**
 * Berechnet maximale positive/negative Abweichungen eines Kanals von der Diagonalen.
 */
export function computeChannelDeltaStats(
  points: readonly CurvePoint[]
): ChannelDeltaStats {
  let maxLift = 0;
  let maxDrop = 0;

  for (const pt of points) {
    const deltaPct = (pt.y - pt.x) * 100;
    if (deltaPct > maxLift) maxLift = deltaPct;
    if (deltaPct < -maxDrop) maxDrop = -deltaPct;
  }

  const liftRounded = Math.round(maxLift);
  const dropRounded = Math.round(maxDrop);
  const isModified = maxLift >= 0.4 || maxDrop >= 0.4;

  let badgeLabel = '±0';
  if (liftRounded > 0 && dropRounded > 0) {
    badgeLabel = `+${liftRounded}/−${dropRounded}`;
  } else if (liftRounded > 0) {
    badgeLabel = `+${liftRounded}%`;
  } else if (dropRounded > 0) {
    badgeLabel = `−${dropRounded}%`;
  } else if (isModified) {
    badgeLabel = 'Fein';
  }

  return {
    maxLift: liftRounded,
    maxDrop: dropRounded,
    isModified,
    badgeLabel,
  };
}

function classifyIntensity(strength: number): CurveIntensityLabel {
  if (strength < 0.04) return 'Neutral';
  if (strength < 0.28) return 'Fein';
  if (strength < 0.62) return 'Mittel';
  return 'Deutlich';
}

function buildZoneSwatchHex(
  hue: number | null,
  strength: number,
  zone: WheelZone
): string {
  if (hue === null || strength < 0.04) {
    return '#2F2F2F';
  }
  const lightnessByZone: Record<WheelZone, number> = {
    shadows: 40,
    midtones: 48,
    highlights: 58,
  };
  const sat = Math.max(36, Math.min(82, 34 + strength * 48));
  return hslToHex(hue, sat, lightnessByZone[zone]);
}

/**
 * Vollständige Auswertung eines R/G/B-Kurvensets:
 * - Grauverlauf-Stufen (0 % -> 100 %)
 * - Zonen-Farbtöne & Stärken (Tiefen, Mitteltöne, Lichter) für das Mini-Color-Wheel
 * - Deutsche Lightroom-Klartext-Übersetzung
 * - Kanal-Aktivitätsstatistiken
 */
export function evaluateRgbCurves(
  curves: RgbCurveSet,
  gradientSteps = 96
): CurveEvaluationResult {
  const evalR = buildPchipEvaluator(curves.r);
  const evalG = buildPchipEvaluator(curves.g);
  const evalB = buildPchipEvaluator(curves.b);

  const gradientSamples = evaluateGrayscaleGradient(curves, gradientSteps);

  // Gewichtete Zonen-Aggregation über 65 Stufen auf Basis der weichen Zonen-Gewichte
  const zoneAccum: Record<
    WheelZone,
    { r: number; g: number; b: number; w: number }
  > = {
    shadows: { r: 0, g: 0, b: 0, w: 0 },
    midtones: { r: 0, g: 0, b: 0, w: 0 },
    highlights: { r: 0, g: 0, b: 0, w: 0 },
  };

  const sampleCount = 65;
  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const r = evalR(t);
    const g = evalG(t);
    const b = evalB(t);
    const weights = computeSoftZoneWeights(t);

    zoneAccum.shadows.r += r * weights.shadows;
    zoneAccum.shadows.g += g * weights.shadows;
    zoneAccum.shadows.b += b * weights.shadows;
    zoneAccum.shadows.w += weights.shadows;

    zoneAccum.midtones.r += r * weights.midtones;
    zoneAccum.midtones.g += g * weights.midtones;
    zoneAccum.midtones.b += b * weights.midtones;
    zoneAccum.midtones.w += weights.midtones;

    zoneAccum.highlights.r += r * weights.highlights;
    zoneAccum.highlights.g += g * weights.highlights;
    zoneAccum.highlights.b += b * weights.highlights;
    zoneAccum.highlights.w += weights.highlights;
  }

  const buildZoneEffect = (zone: WheelZone): CurveZoneEffect => {
    const acc = zoneAccum[zone];
    const w = acc.w || 1;
    const avgR = acc.r / w;
    const avgG = acc.g / w;
    const avgB = acc.b / w;

    const avgRgb: RgbColor = {
      r: Math.round(avgR * 255),
      g: Math.round(avgG * 255),
      b: Math.round(avgB * 255),
    };

    const chroma = Math.max(avgR, avgG, avgB) - Math.min(avgR, avgG, avgB);

    // Unterhalb 0.007 Kanaldifferenz ist die Zone visuell neutral
    if (chroma < 0.007) {
      return {
        zone,
        hue: null,
        colorName: 'Neutral',
        strength: 0,
        intensityLabel: 'Neutral',
        swatchHex: '#2F2F2F',
        avgRgb,
      };
    }

    const hsl = rgbToHsl(avgR * 255, avgG * 255, avgB * 255);
    const hue = roundHue(hsl.h);
    const strength = clamp01((chroma - 0.005) / 0.16);
    const intensityLabel = classifyIntensity(strength);

    return {
      zone,
      hue,
      colorName: getHueColorName(hue),
      strength: round3(strength),
      intensityLabel,
      swatchHex: buildZoneSwatchHex(hue, strength, zone),
      avgRgb,
    };
  };

  const zones: Record<WheelZone, CurveZoneEffect> = {
    shadows: buildZoneEffect('shadows'),
    midtones: buildZoneEffect('midtones'),
    highlights: buildZoneEffect('highlights'),
  };

  const blackPointLift = round3((evalR(0) + evalG(0) + evalB(0)) / 3);

  const channelStats: Record<RgbChannel, ChannelDeltaStats> = {
    r: computeChannelDeltaStats(curves.r),
    g: computeChannelDeltaStats(curves.g),
    b: computeChannelDeltaStats(curves.b),
  };

  const isIdentity =
    !channelStats.r.isModified &&
    !channelStats.g.isModified &&
    !channelStats.b.isModified;

  // Deutsche Lightroom-Klartext-Übersetzung
  const zoneParts: string[] = [];
  if (zones.shadows.hue !== null) {
    zoneParts.push(
      `Tiefen ~${zones.shadows.hue}° (${zones.shadows.colorName})`
    );
  }
  if (zones.midtones.hue !== null && zones.midtones.strength >= 0.14) {
    zoneParts.push(
      `Mitteltöne ~${zones.midtones.hue}° (${zones.midtones.colorName})`
    );
  }
  if (zones.highlights.hue !== null) {
    zoneParts.push(
      `Lichter ~${zones.highlights.hue}° (${zones.highlights.colorName})`
    );
  }

  let lightroomSummary: string;
  if (zoneParts.length > 0) {
    const matteNote =
      blackPointLift >= 0.04 ? ' · Schwarzpunkt matt angehoben' : '';
    lightroomSummary = `Wirkung entspricht ungefähr: ${zoneParts.join(' | ')}${matteNote}`;
  } else if (blackPointLift >= 0.03) {
    lightroomSummary =
      'Neutraler Matte-Look: Schwarzpunkt gleichmässig über alle drei Kanäle angehoben (keine Farbtönung).';
  } else if (!isIdentity) {
    lightroomSummary =
      'Gleichmässige Luminanz-Anpassung über alle drei Kanäle – Farbbalance bleibt neutral.';
  } else {
    lightroomSummary =
      'Alle Kanäle auf der neutralen Diagonalen – ziehe einen Kontrollpunkt, um die Farbwirkung live zu sehen.';
  }

  return {
    gradientSamples,
    zones,
    blackPointLift,
    lightroomSummary,
    channelStats,
    isIdentity,
  };
}
