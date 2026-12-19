import { HARMONY_MAP } from '../data/harmonyDefinitions';
import { MOOD_MAP, SCENARIO_MAP } from '../data/scenarios';
import type { PhotoAnalysisResult } from '../types/analyzer';
import {
  WHEEL_ZONE_LABELS,
  type ColorModel,
  type HarmonyId,
  type SliderRange,
  type WheelConfig,
  type WheelSet,
  type WheelZone,
} from '../types/color';
import type {
  CurvePoint,
  GradingRecipe,
  GradingRefinement,
  MasterCurveGuidance,
  MoodId,
  RgbCurveGuidance,
  ScenarioId,
} from '../types/recipe';
import { getHueColorName, normalizeHue, shortestAngleDelta } from './colorSpaces';
import { analyzeHslChannels } from './hslAnalyzer';

export interface RecipeGeneratorInput {
  colorModel: ColorModel;
  harmonyId: HarmonyId;
  wheels: WheelSet;
  spreadAngle?: number;
  scenarioId?: ScenarioId;
  moodId?: MoodId;
  source?: GradingRecipe['source'];
  /** Optionale Foto-Analyse (Modus 1) für Engine-2.0-Berechnungen */
  photoAnalysis?: PhotoAnalysisResult;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function roundTo5(v: number): number {
  return Math.round(v / 5) * 5;
}

/**
 * Projiziert einen Lightroom-HSL-Winkel in normierte R-, G-, B-Gegenfarben-Impulse [-1, +1].
 * 0° = +Rot/-Cyan, 120° = +Grün/-Magenta, 240° = +Blau/-Gelb.
 */
function hueToRgbChannelBias(hueDeg: number): { r: number; g: number; b: number } {
  const rad = (normalizeHue(hueDeg) * Math.PI) / 180;
  return {
    r: Math.cos(rad),
    g: Math.cos(rad - (2 * Math.PI) / 3),
    b: Math.cos(rad - (4 * Math.PI) / 3),
  };
}

function isWarmHue(hueDeg: number): boolean {
  const h = normalizeHue(hueDeg);
  return h <= 75 || h >= 315;
}

function isCoolHue(hueDeg: number): boolean {
  const h = normalizeHue(hueDeg);
  return h >= 165 && h <= 270;
}

function buildRefinement(
  harmonyId: HarmonyId,
  wheels: WheelSet,
  moodId?: MoodId
): GradingRefinement {
  let blending = 60;
  let balance = 0;

  if (harmonyId === 'monochromatic' || harmonyId === 'analogous') {
    blending = 76;
  } else if (harmonyId === 'dual-tone') {
    blending = 48;
  } else if (harmonyId === 'complementary' || harmonyId === 'split-complementary') {
    blending = 56;
  } else if (harmonyId === 'triadic' || harmonyId === 'tetradic') {
    blending = 44;
  }

  if (moodId === 'calm-natural') {
    blending = Math.min(85, blending + 10);
  } else if (moodId === 'contrast-vivid') {
    blending = Math.max(30, blending - 10);
  } else if (moodId === 'mystic-cool') {
    balance -= 14;
  }

  // Feinanpassung des Abgleichs anhand der Tiefen-/Lichter-Polarität
  if (!wheels.shadows.isNeutral && !wheels.highlights.isNeutral) {
    if (isCoolHue(wheels.shadows.hue) && isWarmHue(wheels.highlights.hue)) {
      balance += moodId === 'dramatic-cinematic' ? -10 : 6;
    } else if (isWarmHue(wheels.shadows.hue) && isCoolHue(wheels.highlights.hue)) {
      balance += 10;
    }
  } else if (wheels.shadows.isNeutral && !wheels.highlights.isNeutral) {
    balance += 18;
  } else if (!wheels.shadows.isNeutral && wheels.highlights.isNeutral) {
    balance -= 18;
  }

  const clampedBalance = Math.max(-100, Math.min(100, Math.round(balance)));
  const clampedBlending = Math.max(0, Math.min(100, Math.round(blending)));

  const balanceHint =
    clampedBalance < -6
      ? 'Leicht Richtung Tiefen verschieben, damit kühle Schatten weiter in die Mitteltöne tragen.'
      : clampedBalance > 6
        ? 'Leicht Richtung Lichter verschieben, um den hellen Tonwerten etwas mehr Raum zu geben.'
        : 'Nahe 0 belassen für eine ausgewogene Gewichtung zwischen Tiefen und Lichtern.';

  const blendingHint =
    clampedBlending >= 68
      ? 'Weiche Überblendung wählen, damit die Zonen organisch und ohne sichtbare Kanten ineinanderfliessen.'
      : clampedBlending <= 50
        ? 'Moderater bis tiefer Wert hält Tiefen und Lichter klarer getrennt und schützt neutrale Übergänge.'
        : 'Mittlere Überblendung sorgt für klare Farbtrennung bei gleichzeitig natürlichem Verlauf.';

  return {
    balance: clampedBalance,
    blending: clampedBlending,
    balanceHint,
    blendingHint,
  };
}

/**
 * Engine 2.0: Dynamische Sättigungs-Korridore pro Helligkeitszone aus
 * Flächenanteil und vorhandener Grundsättigung (ohne künstliche Obergrenzen).
 */
function buildDynamicWheels(
  wheels: WheelSet,
  photoAnalysis: PhotoAnalysisResult
): WheelSet {
  const { luminanceHistogram, zoneStats } = photoAnalysis;

  const baseTargetByZone: Record<WheelZone, number> = {
    shadows: 14,
    midtones: 8,
    highlights: 12,
  };

  const enrichZone = (zone: WheelZone): WheelConfig => {
    const wheel = wheels[zone];
    if (wheel.isNeutral) {
      return {
        ...wheel,
        saturationHint: 0,
        saturationRange: { min: 0, max: 0 },
        dosageNote: 'Bleibt im Dual-Tone-Modus bewusst neutral.',
      };
    }

    const area = luminanceHistogram.zoneAreaShares[zone];
    const baseSat = zoneStats[zone].meanSaturation;

    const satAdjust = area >= 0.02 ? (28 - baseSat) * 0.16 : 0;
    const areaAdjust = area >= 0.02 ? (0.33 - area) * 8 : 0;
    const center = Math.max(3, Math.round(baseTargetByZone[zone] + satAdjust + areaAdjust));
    const halfSpan = center <= 6 ? 3 : center <= 11 ? 2 : 3;

    const min = Math.max(0, center - halfSpan);
    const max = Math.max(min + 2, center + halfSpan);
    const saturationRange: SliderRange = { min, max };
    const saturationHint = Math.round((min + max) / 2);

    const zoneLabel = WHEEL_ZONE_LABELS[zone];
    const areaPct = Math.round(area * 100);
    let dosageNote: string | undefined;

    if (baseSat >= 48) {
      dosageNote = `${zoneLabel} bereits farbstark (~${baseSat} % Sättigung) – sehr sparsam dosieren.`;
    } else if (area >= 0.48) {
      dosageNote = `Grosser ${zoneLabel}-Anteil (${areaPct} %) – moderat einsteigen, damit die Fläche ruhig bleibt.`;
    } else if (area > 0 && area <= 0.15) {
      dosageNote = `Kompakte ${zoneLabel}-Fläche (${areaPct} %) – verträgt einen klaren Farbakzent.`;
    } else if (baseSat <= 15) {
      dosageNote = `Zurückhaltende Grundsättigung in den ${zoneLabel} – trägt das Grading sauber.`;
    }

    return {
      ...wheel,
      saturationHint,
      saturationRange,
      ...(dosageNote ? { dosageNote } : {}),
    };
  };

  return {
    shadows: enrichZone('shadows'),
    midtones: enrichZone('midtones'),
    highlights: enrichZone('highlights'),
  };
}

/**
 * Engine 2.0: Dynamischer Abgleich (-100..+100) und Überblendung (0..100)
 * direkt aus den realen Zonen-Flächenanteilen und dem Kontrastumfang des Fotos.
 */
function buildPhotoRefinement(
  harmonyId: HarmonyId,
  wheels: WheelSet,
  photoAnalysis: PhotoAnalysisResult
): GradingRefinement {
  const { zoneAreaShares, dynamicSpread } = photoAnalysis.luminanceHistogram;
  const shadowShare = zoneAreaShares.shadows;
  const midtoneShare = zoneAreaShares.midtones;
  const highlightShare = zoneAreaShares.highlights;

  const shadowPct = Math.round(shadowShare * 100);
  const highlightPct = Math.round(highlightShare * 100);

  // Abgleich: Flächenverhältnis Lichter minus Tiefen
  let rawBalance = (highlightShare - shadowShare) * 68;
  if (wheels.shadows.isNeutral && !wheels.highlights.isNeutral) {
    rawBalance += 12;
  } else if (!wheels.shadows.isNeutral && wheels.highlights.isNeutral) {
    rawBalance -= 12;
  }

  const balanceCenter = clamp(roundTo5(rawBalance), -65, 65);
  const balanceRange: SliderRange = {
    min: Math.max(-100, balanceCenter - 5),
    max: Math.min(100, balanceCenter + 5),
  };

  const balanceHint =
    balanceCenter <= -10
      ? `${shadowPct} % Tiefen vs. ${highlightPct} % Lichter – negativer Abgleich gibt den Schatten Raum.`
      : balanceCenter >= 10
        ? `${highlightPct} % Lichter vs. ${shadowPct} % Tiefen – positiver Abgleich stützt die hellen Bildbereiche.`
        : `Ausgewogene Verteilung (${shadowPct} % Tiefen vs. ${highlightPct} % Lichter) – Abgleich nahe 0 belassen.`;

  // Überblendung: Harmonie-Charakter + Weichheit der Helligkeitsübergänge
  let rawBlending = 56;
  if (harmonyId === 'monochromatic' || harmonyId === 'analogous') {
    rawBlending = 74;
  } else if (harmonyId === 'dual-tone') {
    rawBlending = 46;
  } else if (harmonyId === 'complementary' || harmonyId === 'split-complementary') {
    rawBlending = 54;
  } else if (harmonyId === 'triadic' || harmonyId === 'tetradic') {
    rawBlending = 44;
  }

  if (midtoneShare >= 0.45) {
    rawBlending += 6;
  }
  if (dynamicSpread < 50) {
    rawBlending += 5;
  }
  if (!wheels.shadows.isNeutral && !wheels.highlights.isNeutral) {
    const span = Math.abs(shortestAngleDelta(wheels.shadows.hue, wheels.highlights.hue));
    if (span >= 120) {
      rawBlending -= 4;
    }
  }

  const blendingCenter = clamp(roundTo5(rawBlending), 20, 90);
  const blendingRange: SliderRange = {
    min: Math.max(0, blendingCenter - 5),
    max: Math.min(100, blendingCenter + 5),
  };

  const blendingHint =
    blendingCenter >= 68
      ? 'Hohe, weiche Überblendung verbindet die nahe beieinanderliegenden Zonen organisch ohne sichtbare Kanten.'
      : blendingCenter <= 50
        ? 'Moderater bis tiefer Wert hält Tiefen und Lichter sauber getrennt und schützt neutrale Übergänge.'
        : 'Mittlere Überblendung sorgt für klare Farbtrennung bei gleichzeitig weichem Tonwertverlauf.';

  return {
    balance: balanceCenter,
    balanceRange,
    blending: blendingCenter,
    blendingRange,
    balanceHint,
    blendingHint,
  };
}

/**
 * Engine 2.0: Tonwert-Basis (5-Punkt-RGB-Masterkurve) aus dem Rec.-709-Luminanz-Histogramm.
 */
function buildMasterCurveGuidance(
  photoAnalysis: PhotoAnalysisResult
): MasterCurveGuidance {
  const { blackClippingShare, whiteClippingShare, p05, p95, dynamicSpread } =
    photoAnalysis.luminanceHistogram;

  if (blackClippingShare >= 0.08 || (p05 <= 3 && blackClippingShare >= 0.04)) {
    const clipPct = Math.max(1, Math.round(blackClippingShare * 100));
    return {
      status: 'lift-blacks',
      points: [
        { x: 0, y: 0.04 },
        { x: 0.25, y: 0.255 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      summary: `Abgesoffene Tiefen (${clipPct} % nahe Schwarz) – Schwarzpunkt bei 0 % um 3–5 % anheben für weichere, offenere Schatten.`,
    };
  }

  if (whiteClippingShare >= 0.06 || (p95 >= 96 && whiteClippingShare >= 0.03)) {
    const clipPct = Math.max(1, Math.round(whiteClippingShare * 100));
    return {
      status: 'soften-highlights',
      points: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.745 },
        { x: 1, y: 0.96 },
      ],
      summary: `Knappe, harte Lichter (${clipPct} % nahe Weiss) – Weisspunkt bei 100 % sanft um 3–5 % absenken für weicheren Lichter-Rolloff.`,
    };
  }

  if (dynamicSpread < 52) {
    return {
      status: 'gentle-contrast',
      points: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.225 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.775 },
        { x: 1, y: 1 },
      ],
      summary: `Flaches Histogramm (Tonwertumfang ${Math.round(dynamicSpread)} %) – sanfte S-Kurve (Tiefen bei 25 % minimal absenken, Lichter bei 75 % minimal anheben) bringt Kontrast.`,
    };
  }

  return {
    status: 'balanced',
    points: [
      { x: 0, y: 0 },
      { x: 0.25, y: 0.25 },
      { x: 0.5, y: 0.5 },
      { x: 0.75, y: 0.75 },
      { x: 1, y: 1 },
    ],
    summary: 'Tonwertverteilung ausgewogen – RGB-Masterkurve linear belassen.',
  };
}

function buildRgbCurves(wheels: WheelSet): RgbCurveGuidance {
  const sBias = wheels.shadows.isNeutral
    ? { r: 0, g: 0, b: 0 }
    : hueToRgbChannelBias(wheels.shadows.hue);
  const mBias = wheels.midtones.isNeutral
    ? { r: 0, g: 0, b: 0 }
    : hueToRgbChannelBias(wheels.midtones.hue);
  const hBias = wheels.highlights.isNeutral
    ? { r: 0, g: 0, b: 0 }
    : hueToRgbChannelBias(wheels.highlights.hue);

  // Feine fotografische Kurven-Amplituden (stets kontrolliert, keine harten Abrisse)
  const makeChannel = (channel: 'r' | 'g' | 'b'): CurvePoint[] => {
    const s = sBias[channel] * 0.048;
    const m = mBias[channel] * 0.022;
    const h = hBias[channel] * 0.045;

    return [
      { x: 0, y: round3(clamp01(0 + Math.max(0, s * 0.55))) },
      { x: 0.25, y: round3(clamp01(0.25 + s)) },
      { x: 0.5, y: round3(clamp01(0.5 + m)) },
      { x: 0.75, y: round3(clamp01(0.75 + h)) },
      { x: 1, y: round3(clamp01(1 + Math.min(0, h * 0.45))) },
    ];
  };

  const describeZoneChannel = (
    bias: { r: number; g: number; b: number },
    zoneLabel: string
  ): string => {
    const entries: Array<{ name: string; opposite: string; val: number }> = [
      { name: 'Rot', opposite: 'Cyan', val: bias.r },
      { name: 'Grün', opposite: 'Magenta', val: bias.g },
      { name: 'Blau', opposite: 'Gelb', val: bias.b },
    ].sort((a, b) => Math.abs(b.val) - Math.abs(a.val));

    const top = entries[0]!;
    if (Math.abs(top.val) < 0.2) {
      return `${zoneLabel} weitgehend neutral auf der Diagonalen halten`;
    }
    return top.val > 0
      ? `${top.name} in den ${zoneLabel} leicht anheben`
      : `${top.name} in den ${zoneLabel} leicht absenken (${top.opposite}-Tendenz)`;
  };

  const parts: string[] = [];
  if (!wheels.shadows.isNeutral) {
    parts.push(describeZoneChannel(sBias, 'Tiefen'));
  }
  if (!wheels.highlights.isNeutral) {
    parts.push(describeZoneChannel(hBias, 'Lichtern'));
  }
  if (parts.length === 0 && !wheels.midtones.isNeutral) {
    parts.push(describeZoneChannel(mBias, 'Mitteltönen'));
  }

  const summary =
    parts.length > 0
      ? `${parts.join('; ')} – die Gegenfarben stützen das Color Grading subtil.`
      : 'Alle RGB-Kanäle auf der neutralen Diagonalen belassen.';

  return {
    r: makeChannel('r'),
    g: makeChannel('g'),
    b: makeChannel('b'),
    summary,
  };
}

function buildHslGuidance(
  wheels: WheelSet,
  harmonyId: HarmonyId,
  scenarioId?: ScenarioId,
  moodId?: MoodId
): string[] {
  const tips: string[] = [];

  if (scenarioId) {
    const scenario = SCENARIO_MAP[scenarioId];
    tips.push(...scenario.hslTips.slice(0, 2));
  } else {
    const shadowName = wheels.shadows.isNeutral
      ? null
      : getHueColorName(wheels.shadows.hue);
    const highlightName = wheels.highlights.isNeutral
      ? null
      : getHueColorName(wheels.highlights.hue);

    if (shadowName && highlightName && shadowName !== highlightName) {
      tips.push(
        `Im Farbmischer (HSL) störende Nebenfarben ausserhalb von ${shadowName} und ${highlightName} sanft bündeln oder in der Sättigung beruhigen.`
      );
    } else if (shadowName || highlightName) {
      const main = shadowName ?? highlightName;
      tips.push(
        `Im Farbmischer (HSL) benachbarte Farbtöne leicht Richtung ${main} ziehen, damit ein geschlossener Grundton entsteht.`
      );
    }

    if (harmonyId === 'analogous' || harmonyId === 'monochromatic') {
      tips.push(
        'Luminanz-Regler im Farbmischer (HSL) nutzen, um trotz enger Farbverwandtschaft klare Tonwerttrennung zu bewahren.'
      );
    } else {
      tips.push(
        'Hochgesättigte Zufallsfarben im Hintergrund (z. B. grelles Gelb-Grün oder Magenta) im Farbmischer (HSL) zuerst zähmen, bevor das Color Grading greift.'
      );
    }
  }

  if (moodId) {
    tips.push(MOOD_MAP[moodId].hslModifierTip);
  }

  return tips;
}

function buildCalibrationHint(
  wheels: WheelSet,
  harmonyId: HarmonyId,
  scenarioId?: ScenarioId
): string | undefined {
  if (scenarioId && SCENARIO_MAP[scenarioId].calibrationHint) {
    return SCENARIO_MAP[scenarioId].calibrationHint;
  }

  if (
    !wheels.shadows.isNeutral &&
    !wheels.highlights.isNeutral &&
    (harmonyId === 'complementary' ||
      harmonyId === 'dual-tone' ||
      harmonyId === 'split-complementary')
  ) {
    const span = Math.abs(shortestAngleDelta(wheels.shadows.hue, wheels.highlights.hue));
    if (span >= 120) {
      return 'Optionales Fundament vor dem Color Grading: In der Kalibrierung den Primärwert Blau (Farbton leicht negativ) und Primärwert Rot (Farbton fein anpassen) testen, um Warm-/Kalt-Trennung organisch vorzubereiten.';
    }
  }

  return undefined;
}

/**
 * Erzeugt das kanonische, vollständig JSON-serialisierbare GradingRecipe-Objekt
 * gemäss KONZEPT.md Abschnitt 5.3.
 */
export function generateGradingRecipe(input: RecipeGeneratorInput): GradingRecipe {
  const {
    colorModel,
    harmonyId,
    wheels,
    spreadAngle,
    scenarioId,
    moodId,
    source = 'manual',
    photoAnalysis,
  } = input;
  const harmonyDef = HARMONY_MAP[harmonyId];

  // Engine 2.0 Foto-Coach nur für Modus 1 (nicht im manuellen Modus und nicht im Referenzfoto-Modus)
  const usePhotoEngineV2 =
    photoAnalysis !== undefined && source !== 'reference-decode';

  const resolvedWheels: WheelSet = usePhotoEngineV2
    ? buildDynamicWheels(wheels, photoAnalysis)
    : {
        shadows: { ...wheels.shadows },
        midtones: { ...wheels.midtones },
        highlights: { ...wheels.highlights },
      };

  const idParts = [
    source,
    colorModel,
    harmonyId,
    resolvedWheels.shadows.isNeutral
      ? 'n'
      : String(Math.round(resolvedWheels.shadows.hue)),
    resolvedWheels.midtones.isNeutral
      ? 'n'
      : String(Math.round(resolvedWheels.midtones.hue)),
    resolvedWheels.highlights.isNeutral
      ? 'n'
      : String(Math.round(resolvedWheels.highlights.hue)),
  ];

  const hslGuidance = buildHslGuidance(resolvedWheels, harmonyId, scenarioId, moodId);
  if (source === 'reference-decode') {
    hslGuidance.unshift(
      'Referenz-Hinweis: Die Winkel zeigen Zielwerte des fertigen Looks – gleiche im Farbmischer (HSL) zuerst abweichende Grundfarben deines eigenen Fotos an.'
    );
  }

  const refinement = usePhotoEngineV2
    ? buildPhotoRefinement(harmonyId, resolvedWheels, photoAnalysis)
    : buildRefinement(harmonyId, resolvedWheels, moodId);

  const hslAnalysis = usePhotoEngineV2
    ? analyzeHslChannels({
        channelStats: photoAnalysis.channelStats,
        wheels: resolvedWheels,
        harmonyId,
        spreadAngle,
      })
    : undefined;

  const masterCurveGuidance = usePhotoEngineV2
    ? buildMasterCurveGuidance(photoAnalysis)
    : undefined;

  const recipe: GradingRecipe = {
    id: idParts.join('-'),
    version: 2,
    source,
    colorModel,
    harmonyId,
    ...(scenarioId ? { scenarioId } : {}),
    ...(moodId ? { moodId } : {}),
    ...(harmonyDef.supportsSpread && spreadAngle !== undefined
      ? { spreadAngle: Math.round(spreadAngle) }
      : {}),
    wheels: resolvedWheels,
    refinement,
    hslGuidance,
    ...(hslAnalysis
      ? {
          hslRecommendations: hslAnalysis.recommendations,
          hslSummary: hslAnalysis.summary,
          harmonyCorridors: hslAnalysis.corridors,
        }
      : {}),
    rgbCurves: buildRgbCurves(resolvedWheels),
    ...(masterCurveGuidance ? { masterCurveGuidance } : {}),
  };

  const calibrationHint = buildCalibrationHint(resolvedWheels, harmonyId, scenarioId);
  if (calibrationHint) {
    recipe.calibrationHint = calibrationHint;
  }

  return recipe;
}
