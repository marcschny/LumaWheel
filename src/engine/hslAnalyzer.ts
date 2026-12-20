import type {
  HarmonyCorridor,
  HslChannelId,
  HslChannelRecommendation,
  HslChannelStats,
  SliderRange,
} from '../types/analyzer';
import {
  WHEEL_ZONES,
  type HarmonyId,
  type WheelSet,
} from '../types/color';
import {
  roundHue,
  shortestAngleDelta,
} from './colorSpaces';

/**
 * Exakte zyklische Nachbarkanäle der 8 Adobe-Lightroom-Classic-HSL-Farbton-Regler:
 * `+` verschiebt immer zum nächsten Nachbarkanal, `-` zum vorherigen.
 */
const LIGHTROOM_HSL_NEIGHBORS: Record<
  HslChannelId,
  { plus: string; minus: string }
> = {
  red: { plus: 'Orange', minus: 'Magenta' },
  orange: { plus: 'Gelb', minus: 'Rot' },
  yellow: { plus: 'Grün', minus: 'Orange' },
  green: { plus: 'Aquamarin', minus: 'Gelb' },
  aqua: { plus: 'Blau', minus: 'Grün' },
  blue: { plus: 'Lila', minus: 'Aquamarin' },
  purple: { plus: 'Magenta', minus: 'Blau' },
  magenta: { plus: 'Rot', minus: 'Lila' },
};

export interface HslAnalyzerInput {
  channelStats: readonly HslChannelStats[];
  wheels: WheelSet;
  harmonyId: HarmonyId;
  spreadAngle?: number;
}

export interface HslAnalysisOutput {
  corridors: HarmonyCorridor[];
  recommendations: HslChannelRecommendation[];
  summary: string;
}

const MIN_PIXEL_SHARE = 0.015;
const MIN_CHROMATIC_SHARE = 0.04;
const MIN_CHANNEL_SATURATION = 10;
const MAX_HUE_SHIFT_REACH_DEG = 65;
const MAX_RECOMMENDED_CHANNELS = 4;

export const CALM_HSL_SUMMARY =
  'Keine störenden Ausreisser – alle vorhandenen Farbbereiche liegen sauber in der gewählten Harmonie.';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function roundTo5(v: number): number {
  return Math.round(v / 5) * 5;
}

/**
 * Erzeugt eine kalibrierte 5er-Spanne { min, max } mit garantiert min <= max
 * und klarem Vorzeichen (kein Überkreuzen von 0).
 */
function buildDirectionalRange(
  rawCenter: number,
  halfSpan: number,
  minBound: number,
  maxBound: number
): SliderRange | undefined {
  if (Math.abs(rawCenter) < 4) {
    return undefined;
  }

  const sign = rawCenter >= 0 ? 1 : -1;
  const clampedCenter = clamp(roundTo5(rawCenter), minBound, maxBound);
  const effectiveCenter =
    clampedCenter === 0 ? sign * 5 : clampedCenter;

  let lo = roundTo5(effectiveCenter - halfSpan);
  let hi = roundTo5(effectiveCenter + halfSpan);

  if (sign > 0) {
    lo = Math.max(5, Math.max(minBound, lo));
    hi = Math.min(maxBound, Math.max(lo, hi));
    // Sicherstellen, dass nach Clamping eine echte Spanne entsteht (sofern Spielraum vorhanden)
    if (lo === hi && hi + 5 <= maxBound) {
      hi += 5;
    } else if (lo === hi && lo - 5 >= Math.max(5, minBound)) {
      lo -= 5;
    }
  } else {
    hi = Math.min(-5, Math.min(maxBound, hi));
    lo = Math.max(minBound, Math.min(hi, lo));
    if (lo === hi && lo - 5 >= minBound) {
      lo -= 5;
    } else if (lo === hi && hi + 5 <= Math.min(-5, maxBound)) {
      hi += 5;
    }
  }

  if (lo > hi) {
    return { min: hi, max: lo };
  }
  return { min: lo, max: hi };
}

/**
 * Bestimmt die aktiven Harmonie-Zielkorridore auf dem 360°-Kreis
 * aus den nicht-neutralen Color-Wheel-Handles.
 */
export function computeHarmonyCorridors(
  wheels: WheelSet,
  harmonyId: HarmonyId,
  spreadAngle?: number
): HarmonyCorridor[] {
  let halfWidthDeg = 20;

  switch (harmonyId) {
    case 'monochromatic':
      halfWidthDeg = 18;
      break;
    case 'analogous':
      halfWidthDeg = clamp(Math.round((spreadAngle ?? 24) * 0.72), 16, 24);
      break;
    case 'complementary':
    case 'dual-tone':
      halfWidthDeg = 22;
      break;
    case 'split-complementary':
      halfWidthDeg = 20;
      break;
    case 'triadic':
    case 'tetradic':
      halfWidthDeg = 18;
      break;
  }

  const corridors: HarmonyCorridor[] = [];
  for (const zone of WHEEL_ZONES) {
    const wheel = wheels[zone];
    if (wheel.isNeutral) continue;
    corridors.push({
      centerHue: roundHue(wheel.hue),
      halfWidthDeg,
      zone,
    });
  }

  return corridors;
}

/**
 * Signal 1 – Warme Mitteltöne (Rot / Orange, ~15°–38°):
 * Typische Signatur für Hauttöne, warmes Licht oder Holz.
 * Wirkt ausschliesslich im betroffenen Rot-/Orange-Kanal.
 */
function hasWarmMidtoneSensitivity(ch: HslChannelStats): boolean {
  if (ch.id !== 'orange' && ch.id !== 'red') {
    return false;
  }
  const inWarmBand = ch.meanHue >= 12 && ch.meanHue <= 40;
  const strongMidtones = ch.zoneShares.midtones >= 0.35;
  const relevantPresence = ch.pixelShare >= 0.03 || ch.chromaticShare >= 0.1;
  const naturalModerateSat =
    ch.meanSaturation >= 15 && ch.meanSaturation <= 75;

  return inWarmBand && strongMidtones && relevantPresence && naturalModerateSat;
}

/**
 * Signal 2 – Empfindliche Lichter-Verläufe (Blau / Aquamarin):
 * Typische Signatur für helle Himmelsverläufe, bei denen stark negative Luminanz
 * in Lightroom zu Tonwertabrissen / Banding führt.
 */
function hasBrightSkyLuminanceSensitivity(ch: HslChannelStats): boolean {
  if (ch.id !== 'blue' && ch.id !== 'aqua') {
    return false;
  }
  const brightPresence =
    ch.zoneShares.highlights + ch.zoneShares.midtones >= 0.65 &&
    (ch.meanLuminance >= 52 || ch.zoneShares.highlights >= 0.25);
  const relevantArea = ch.pixelShare >= 0.04 || ch.chromaticShare >= 0.12;

  return brightPresence && relevantArea;
}

function buildChannelReason(
  ch: HslChannelStats,
  excessDeg: number,
  hueRange: SliderRange | undefined,
  saturationRange: SliderRange | undefined,
  luminanceRange: SliderRange | undefined
): string {
  const hueRounded = Math.round(ch.meanHue);
  const shiftNeighbor = hueRange
    ? hueRange.min > 0
      ? LIGHTROOM_HSL_NEIGHBORS[ch.id].plus
      : LIGHTROOM_HSL_NEIGHBORS[ch.id].minus
    : null;

  if (hueRange && shiftNeighbor && saturationRange && luminanceRange && luminanceRange.max < 0) {
    return `Zieht ${ch.label} (~${hueRounded}°) Richtung ${shiftNeighbor}, beruhigt die Sättigung und dichtet die Tiefen ab.`;
  }
  if (hueRange && shiftNeighbor && saturationRange) {
    return `Zieht ${ch.label} (~${hueRounded}°) Richtung ${shiftNeighbor} und beruhigt den Ausläufer.`;
  }
  if (hueRange && shiftNeighbor) {
    return `Zieht ${ch.label} (~${hueRounded}°) gezielt Richtung ${shiftNeighbor} für einen geschlossenen Farbfluss.`;
  }
  if (saturationRange && excessDeg >= 4) {
    return `Beruhigt den abseits liegenden ${ch.label}-Anteil (~${hueRounded}°), damit die gewählte Harmonie ohne Konkurrenz trägt.`;
  }
  if (saturationRange && ch.meanSaturation >= 70) {
    return `Zähmt die hohe Grundsättigung im ${ch.label}-Kanal (~${ch.meanSaturation} %) für eine ruhigere, natürlichere Wirkung.`;
  }
  if (luminanceRange && luminanceRange.max < 0) {
    return `Dunkelt den dominanten ${ch.label}-Bereich kontrolliert ab für mehr Tiefe und klarere Tonwerttrennung.`;
  }
  if (luminanceRange && luminanceRange.min > 0) {
    return `Hebt den ${ch.label}-Akzent in den Lichtern sanft an, damit helle Bildbereiche klarer atmen.`;
  }
  return `Feinjustiert den ${ch.label}-Kanal (~${hueRounded}°) passend zur aktiven Harmonie.`;
}

/**
 * Analysiert alle 8 Adobe-Lightroom-Classic-HSL-Kanäle gegen die aktuellen
 * Ziel-Handles auf dem Color Wheel.
 *
 * Exakte Lightroom-Vorzeichenkonvention für Farbton-Regler:
 * - `+` = Richtung höherer Gradzahl (z. B. Gelb ~56° → Grün ~112° ist positiv)
 * - `-` = Richtung niedrigerer Gradzahl (z. B. Blau ~230° → Aquamarin ~180° ist negativ)
 */
export function analyzeHslChannels(input: HslAnalyzerInput): HslAnalysisOutput {
  const { channelStats, wheels, harmonyId, spreadAngle } = input;
  const corridors = computeHarmonyCorridors(wheels, harmonyId, spreadAngle);

  if (corridors.length === 0) {
    return {
      corridors,
      recommendations: [],
      summary: CALM_HSL_SUMMARY,
    };
  }

  const candidates: HslChannelRecommendation[] = [];

  for (const ch of channelStats) {
    // Visuell irrelevante Kanäle konsequent überspringen
    const isPresent =
      ch.pixelShare >= MIN_PIXEL_SHARE || ch.chromaticShare >= MIN_CHROMATIC_SHARE;
    if (!isPresent || ch.meanSaturation < MIN_CHANNEL_SATURATION) {
      continue;
    }

    // Kürzeste vorzeichenbehaftete Winkeldifferenz zum nächstgelegenen aktiven Ziel-Korridor:
    // shortestAngleDelta(ch.meanHue, target) > 0 => Ziel liegt bei höherer Gradzahl (+)
    // shortestAngleDelta(ch.meanHue, target) < 0 => Ziel liegt bei niedrigerer Gradzahl (-)
    let nearestCorridor = corridors[0]!;
    let nearestDelta = shortestAngleDelta(ch.meanHue, nearestCorridor.centerHue);
    let nearestAbs = Math.abs(nearestDelta);

    for (let i = 1; i < corridors.length; i++) {
      const candidate = corridors[i]!;
      const delta = shortestAngleDelta(ch.meanHue, candidate.centerHue);
      const absDelta = Math.abs(delta);
      if (absDelta < nearestAbs) {
        nearestCorridor = candidate;
        nearestDelta = delta;
        nearestAbs = absDelta;
      }
    }

    const excessDeg = Math.max(0, nearestAbs - nearestCorridor.halfWidthDeg);
    const isOutlier = excessDeg >= 4;

    // Automatische Empfindlichkeits-Erkennung (lokal je Kanal, keine pauschale Handbremse)
    const warmMidtoneSensitive = hasWarmMidtoneSensitivity(ch);
    const brightSkySensitive = hasBrightSkyLuminanceSensitivity(ch);

    // 1. Farbton-Empfehlung (exakte Lightroom-Vorzeichenkonvention)
    const isNaturalFoliage = ch.id === 'yellow' || ch.id === 'green';
    let hueRange: SliderRange | undefined;
    if (isOutlier && nearestAbs <= MAX_HUE_SHIFT_REACH_DEG) {
      // Proportionaler Shift Richtung nächstem Zielwinkel, realistisch für Lightroom-HSL-Regler
      const sign = nearestDelta >= 0 ? 1 : -1;
      const desiredDeg = Math.min(nearestAbs * 0.85, excessDeg + 14);
      const rawSlider = sign * desiredDeg * 1.1;

      const maxHueMag = warmMidtoneSensitive ? 15 : 55;
      hueRange = buildDirectionalRange(
        rawSlider,
        5,
        -maxHueMag,
        maxHueMag
      );
    } else if (isOutlier && isNaturalFoliage) {
      // Naturfarben (Gelb/Grün) auch bei weiter entfernter kühler Harmonie nicht leblos entsättigen,
      // sondern organisch Richtung Zielseite ziehen (z. B. Gelb +10..+25 ins Grün, Grün +15..+30 ins Tannengrün)
      const sign = nearestDelta >= 0 ? 1 : -1;
      const basePull = ch.id === 'green' ? 22 : 18;
      const rawSlider = sign * clamp(basePull + (ch.meanSaturation >= 40 ? 3 : -2), 12, 26);
      const maxHueMag = ch.id === 'green' ? 30 : 25;
      hueRange = buildDirectionalRange(rawSlider, 5, -maxHueMag, maxHueMag);
    }

    // 2. Sättigungs-Empfehlung
    let saturationRange: SliderRange | undefined;
    if (isOutlier) {
      const satFactor = clamp((ch.meanSaturation - 12) / 55, 0.35, 1.35);
      if (isNaturalFoliage && nearestAbs > MAX_HUE_SHIFT_REACH_DEG) {
        // Natürlichere Sättigungs-Reduktion in Kombination mit gezieltem Farbton-Zug (kein totes Grau)
        const rawSat = -clamp(
          (12 + Math.min(excessDeg, 50) * 0.28) * satFactor,
          10,
          30
        );
        saturationRange = buildDirectionalRange(rawSat, 5, -35, -5);
      } else {
        // Weit entfernte Störfarben ohne Farbton-Option stärker beruhigen
        const distanceBoost = nearestAbs > MAX_HUE_SHIFT_REACH_DEG ? 1.25 : 1;
        const rawSat = -clamp(
          (8 + excessDeg * 0.55) * satFactor * distanceBoost,
          8,
          55
        );
        const minSatBound = warmMidtoneSensitive ? -20 : -55;
        saturationRange = buildDirectionalRange(rawSat, 5, minSatBound, -5);
      }
    } else if (ch.meanSaturation >= 72) {
      // Auch innerhalb des Korridors extrem knallige Grundsättigung sanft beruhigen
      const rawSat = -clamp((ch.meanSaturation - 65) * 0.8, 8, 25);
      const minSatBound = warmMidtoneSensitive ? -15 : -25;
      saturationRange = buildDirectionalRange(rawSat, 5, minSatBound, -5);
    }

    // 3. Luminanz-Empfehlung: fokussiert auf tiefenlastige dunkle Kanäle & wirklich grelle/dominante Ausreisser
    let luminanceRange: SliderRange | undefined;
    let skyBandingGuardTriggered = false;

    if (
      isOutlier &&
      ch.zoneShares.shadows >= 0.45 &&
      ch.meanLuminance >= 8 &&
      ch.meanLuminance < 48 &&
      (ch.pixelShare >= 0.03 || ch.chromaticShare >= 0.06)
    ) {
      // Tiefenlastiger dunkler Ausreisser (z. B. Waldgrün in den Schatten) → sanft abdunkeln für mehr Dichte
      const rawLum = -clamp(7 + ch.zoneShares.shadows * 6, 8, 15);
      const minLumBound =
        brightSkySensitive || warmMidtoneSensitive ? -10 : -15;
      luminanceRange = buildDirectionalRange(rawLum, 5, minLumBound, -5);
    } else if (
      isOutlier &&
      excessDeg >= 10 &&
      (ch.meanLuminance >= 64 ||
        (ch.meanLuminance >= 56 &&
          ch.meanSaturation >= 58 &&
          ch.pixelShare >= 0.1))
    ) {
      // Wirklich grelle, helle Störfarbe etwas abdunkeln (z. B. knalliger Himmel/Akzent)
      const rawLum = -clamp(10 + excessDeg * 0.2 + (ch.meanLuminance - 56) * 0.2, 10, 25);
      const minLumBound = brightSkySensitive
        ? -15
        : warmMidtoneSensitive
          ? -15
          : -25;
      if (brightSkySensitive && rawLum < -15) {
        skyBandingGuardTriggered = true;
      }
      luminanceRange = buildDirectionalRange(rawLum, 5, minLumBound, -5);
    } else if (
      (isOutlier || ch.meanSaturation >= 64) &&
      ch.pixelShare >= 0.12 &&
      ch.meanLuminance >= 42 &&
      (ch.zoneShares.shadows + ch.zoneShares.midtones >= 0.65 || brightSkySensitive)
    ) {
      // Dominanter, kräftiger Bereich → kontrolliert für mehr Dichte abdunkeln
      const rawLum = -clamp(10 + (ch.meanLuminance - 42) * 0.25, 10, 20);
      const minLumBound = brightSkySensitive
        ? -15
        : warmMidtoneSensitive
          ? -15
          : -20;
      if (brightSkySensitive && rawLum < -15) {
        skyBandingGuardTriggered = true;
      }
      luminanceRange = buildDirectionalRange(rawLum, 5, minLumBound, -5);
    } else if (
      !isOutlier &&
      nearestCorridor.zone === 'highlights' &&
      ch.zoneShares.highlights >= 0.35 &&
      ch.meanLuminance < 48 &&
      ch.pixelShare >= 0.03
    ) {
      // Unterbelichteter Lichter-Akzent im Zielkorridor → dezent anheben
      const rawLum = clamp((52 - ch.meanLuminance) * 0.45, 8, 15);
      const maxLumBound = warmMidtoneSensitive ? 10 : 15;
      luminanceRange = buildDirectionalRange(rawLum, 5, 5, maxLumBound);
    }

    // Nur wirklich betroffene Kanäle aufnehmen
    if (!hueRange && !saturationRange && !luminanceRange) {
      continue;
    }

    const maxSliderMag = Math.max(
      hueRange ? Math.max(Math.abs(hueRange.min), Math.abs(hueRange.max)) : 0,
      saturationRange
        ? Math.max(Math.abs(saturationRange.min), Math.abs(saturationRange.max))
        : 0,
      luminanceRange
        ? Math.max(Math.abs(luminanceRange.min), Math.abs(luminanceRange.max))
        : 0
    );

    const presenceWeight = ch.pixelShare * 0.55 + ch.chromaticShare * 0.45;
    const impactScore = round3(
      presenceWeight * (1 + excessDeg / 20 + maxSliderMag / 35)
    );

    let sensitivityNote: string | undefined;
    if (warmMidtoneSensitive) {
      sensitivityNote = 'Hoher Anteil in warmen Mitteltönen – behutsam dosiert.';
    } else if (
      brightSkySensitive &&
      (skyBandingGuardTriggered || (luminanceRange !== undefined && luminanceRange.min < 0))
    ) {
      sensitivityNote =
        'Stark in hellen Bereichen vertreten – Luminanz behutsam gegen Tonwertabrisse dosiert.';
    }

    candidates.push({
      channelId: ch.id,
      label: ch.label,
      sectorStart: ch.sectorStart,
      sectorEnd: ch.sectorEnd,
      ...(hueRange ? { hueRange } : {}),
      ...(saturationRange ? { saturationRange } : {}),
      ...(luminanceRange ? { luminanceRange } : {}),
      impactScore,
      reason: buildChannelReason(
        ch,
        excessDeg,
        hueRange,
        saturationRange,
        luminanceRange
      ),
      ...(sensitivityNote ? { sensitivityNote } : {}),
    });
  }

  candidates.sort((a, b) => b.impactScore - a.impactScore);
  const recommendations = candidates.slice(0, MAX_RECOMMENDED_CHANNELS);

  const summary =
    recommendations.length === 0
      ? CALM_HSL_SUMMARY
      : recommendations.length === 1
        ? '1 Farbkanal weicht spürbar von der Harmonie ab – gezielte Korrektur empfohlen.'
        : `${recommendations.length} Farbkanäle weichen spürbar von der Harmonie ab – gezielte Korrektur empfohlen.`;

  return {
    corridors,
    recommendations,
    summary,
  };
}
