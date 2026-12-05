import { HARMONY_MAP } from '../data/harmonyDefinitions';
import { MOOD_MAP, SCENARIO_MAP } from '../data/scenarios';
import type { ColorModel, HarmonyId, WheelSet } from '../types/color';
import type {
  CurvePoint,
  GradingRecipe,
  GradingRefinement,
  MoodId,
  RgbCurveGuidance,
  ScenarioId,
} from '../types/recipe';
import { getHueColorName, normalizeHue, shortestAngleDelta } from './colorSpaces';

export interface RecipeGeneratorInput {
  colorModel: ColorModel;
  harmonyId: HarmonyId;
  wheels: WheelSet;
  spreadAngle?: number;
  scenarioId?: ScenarioId;
  moodId?: MoodId;
  source?: GradingRecipe['source'];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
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
  } = input;
  const harmonyDef = HARMONY_MAP[harmonyId];

  const idParts = [
    source,
    colorModel,
    harmonyId,
    wheels.shadows.isNeutral ? 'n' : String(Math.round(wheels.shadows.hue)),
    wheels.midtones.isNeutral ? 'n' : String(Math.round(wheels.midtones.hue)),
    wheels.highlights.isNeutral ? 'n' : String(Math.round(wheels.highlights.hue)),
  ];

  const hslGuidance = buildHslGuidance(wheels, harmonyId, scenarioId, moodId);
  if (source === 'reference-decode') {
    hslGuidance.unshift(
      'Referenz-Hinweis: Die Winkel zeigen Zielwerte des fertigen Looks – gleiche im Farbmischer (HSL) zuerst abweichende Grundfarben deines eigenen Fotos an.'
    );
  }

  const recipe: GradingRecipe = {
    id: idParts.join('-'),
    version: 1,
    source,
    colorModel,
    harmonyId,
    ...(scenarioId ? { scenarioId } : {}),
    ...(moodId ? { moodId } : {}),
    ...(harmonyDef.supportsSpread && spreadAngle !== undefined
      ? { spreadAngle: Math.round(spreadAngle) }
      : {}),
    wheels: {
      shadows: { ...wheels.shadows },
      midtones: { ...wheels.midtones },
      highlights: { ...wheels.highlights },
    },
    refinement: buildRefinement(harmonyId, wheels, moodId),
    hslGuidance,
    rgbCurves: buildRgbCurves(wheels),
  };

  const calibrationHint = buildCalibrationHint(wheels, harmonyId, scenarioId);
  if (calibrationHint) {
    recipe.calibrationHint = calibrationHint;
  }

  return recipe;
}
