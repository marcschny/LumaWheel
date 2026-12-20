import { HARMONY_MAP } from '../data/harmonyDefinitions';
import { MOOD_MAP, SCENARIO_MAP } from '../data/scenarios';
import type {
  PhotoAnalysisResult,
  WhiteBalanceDecision,
  WhiteBalanceReport,
} from '../types/analyzer';
import type {
  ColorModel,
  HarmonyId,
  SliderRange,
  WheelConfig,
  WheelSet,
  WheelZone,
} from '../types/color';
import type {
  CurvePoint,
  GradingRecipe,
  GradingRefinement,
  MasterCurveAnchorHint,
  MasterCurveGuidance,
  MoodId,
  RgbCurveChannelHint,
  RgbCurveChannelMatrixRow,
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
  /** Optionaler Weissabgleich-Status für den Doppel-Farbstich-Schutz */
  whiteBalanceReport?: WhiteBalanceReport;
  whiteBalanceDecision?: WhiteBalanceDecision;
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
      ? 'Leicht negativ · Schatten weiter in die Mitteltöne ziehen.'
      : clampedBalance > 6
        ? 'Leicht positiv · hellen Tonwerten mehr Raum geben.'
        : 'Nahe 0 belassen · Tiefen und Lichter ausgeglichen gewichten.';

  const blendingHint =
    clampedBlending >= 68
      ? 'Hohe Überblendung · Zonen weich und organisch verbinden.'
      : clampedBlending <= 50
        ? 'Moderater Wert · Tiefen und Lichter klarer trennen.'
        : 'Mittlere Überblendung · klare Trennung bei weichem Verlauf.';

  return {
    balance: clampedBalance,
    blending: clampedBlending,
    balanceHint,
    blendingHint,
  };
}

/**
 * Engine 2.0: Widerspruchsfreie dynamische Sättigungs-Korridore pro Helligkeitszone
 * (grosse Fläche moderater als kleiner Akzent, Mitteltöne am sparsamsten, plus Doppel-Farbstich-Schutz).
 */
function buildDynamicWheels(
  wheels: WheelSet,
  photoAnalysis: PhotoAnalysisResult,
  whiteBalanceReport?: WhiteBalanceReport,
  whiteBalanceDecision?: WhiteBalanceDecision
): WheelSet {
  const { luminanceHistogram, zoneStats } = photoAnalysis;

  const keptCastDirection: 'cool' | 'warm' | null =
    whiteBalanceReport?.hasColorCast &&
    whiteBalanceDecision !== 'virtual-applied'
      ? whiteBalanceReport.temperatureShift <= -0.15
        ? 'cool'
        : whiteBalanceReport.temperatureShift >= 0.15
          ? 'warm'
          : null
      : null;

  const enrichZone = (zone: WheelZone): WheelConfig => {
    const wheel = wheels[zone];
    if (wheel.isNeutral) {
      return {
        ...wheel,
        saturationHint: 0,
        saturationRange: { min: 0, max: 0 },
      };
    }

    const area = luminanceHistogram.zoneAreaShares[zone];
    const baseSat = zoneStats[zone].meanSaturation;
    const areaPct = Math.round(area * 100);

    let center: number;
    let halfSpan: number;

    if (zone === 'midtones') {
      // Mitteltöne grundsätzlich am sparsamsten (schützt Natürlichkeit & Hauttöne)
      center = baseSat >= 48 ? 3 : 5;
      halfSpan = 3;
    } else {
      // Widerspruchsfrei: dominante grosse Fläche vorsichtiger (6–14) als kleiner Akzent (10–18)
      if (area >= 0.48) {
        center = 10;
        halfSpan = 4;
      } else if (area > 0 && area <= 0.15) {
        center = 14;
        halfSpan = 4;
      } else {
        center = 12;
        halfSpan = 3;
      }

      if (baseSat >= 48) {
        center = Math.max(4, center - 5);
        halfSpan = 3;
      } else if (baseSat >= 35) {
        center = Math.max(5, center - 2);
      }
    }

    let min = Math.max(0, center - halfSpan);
    let max = Math.max(min + 3, center + halfSpan);

    const sameDirectionCast =
      (keptCastDirection === 'cool' && isCoolHue(wheel.hue)) ||
      (keptCastDirection === 'warm' && isWarmHue(wheel.hue));

    if (sameDirectionCast) {
      min = Math.max(0, min - 4);
      max = Math.max(min + 4, max - 2);
    }

    const saturationRange: SliderRange = { min, max };
    const saturationHint = Math.round((min + max) / 2);

    let dosageNote: string | undefined;
    if (baseSat >= 48) {
      dosageNote = `Bereits farbstark (~${baseSat} %) · sparsam dosieren`;
    } else if (area >= 0.48) {
      dosageNote = `${areaPct} % Fläche · moderat dosieren`;
    } else if (area > 0 && area <= 0.15) {
      dosageNote = `${areaPct} % Fläche · klarer Akzent möglich`;
    }

    if (sameDirectionCast) {
      const castLabel =
        keptCastDirection === 'cool'
          ? 'Bild bereits kühl · behutsam einsteigen'
          : 'Bild bereits warm · behutsam einsteigen';
      dosageNote = dosageNote ? `${dosageNote} · ${castLabel}` : castLabel;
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
 * Berechnet den maximalen paarweisen Winkelabstand zwischen allen aktiven Wheels.
 */
function computeActiveWheelMaxSpan(wheels: WheelSet): number {
  const activeHues: number[] = [];
  if (!wheels.shadows.isNeutral) activeHues.push(wheels.shadows.hue);
  if (!wheels.midtones.isNeutral) activeHues.push(wheels.midtones.hue);
  if (!wheels.highlights.isNeutral) activeHues.push(wheels.highlights.hue);
  if (activeHues.length < 2) return 0;

  let maxSpan = 0;
  for (let i = 0; i < activeHues.length; i++) {
    for (let j = i + 1; j < activeHues.length; j++) {
      const span = Math.abs(shortestAngleDelta(activeHues[i]!, activeHues[j]!));
      if (span > maxSpan) maxSpan = span;
    }
  }
  return maxSpan;
}

/**
 * Engine 2.0: Dynamischer Abgleich (-100..+100) mit breiterer Entscheidungs-Spanne
 * und echt an den Winkelabstand / spreadAngle gekoppelte Überblendung (0..100).
 */
function buildPhotoRefinement(
  harmonyId: HarmonyId,
  wheels: WheelSet,
  photoAnalysis: PhotoAnalysisResult,
  spreadAngle?: number
): GradingRefinement {
  const { zoneAreaShares, dynamicSpread } = photoAnalysis.luminanceHistogram;
  const shadowShare = zoneAreaShares.shadows;
  const midtoneShare = zoneAreaShares.midtones;
  const highlightShare = zoneAreaShares.highlights;

  const shadowPct = Math.round(shadowShare * 100);
  const highlightPct = Math.round(highlightShare * 100);

  // Abgleich: fachlich verankert am realen Tiefen-/Lichter-Flächenverhältnis
  let rawBalance = (highlightShare - shadowShare) * 52;
  if (wheels.shadows.isNeutral && !wheels.highlights.isNeutral) {
    rawBalance += 10;
  } else if (!wheels.shadows.isNeutral && wheels.highlights.isNeutral) {
    rawBalance -= 10;
  }

  const balanceCenter = clamp(roundTo5(rawBalance), -30, 30);
  const balanceHalfSpan = Math.abs(balanceCenter) >= 20 ? 10 : 5;
  const balanceRange: SliderRange = {
    min: Math.max(-100, balanceCenter - balanceHalfSpan),
    max: Math.min(100, balanceCenter + balanceHalfSpan),
  };

  const balanceHint =
    balanceCenter <= -10
      ? `${shadowPct} % Tiefen vs. ${highlightPct} % Lichter · Schatten betonen.`
      : balanceCenter >= 10
        ? `${highlightPct} % Lichter vs. ${shadowPct} % Tiefen · Lichter stützen.`
        : `${shadowPct} % Tiefen vs. ${highlightPct} % Lichter · nahe 0 belassen.`;

  // Überblendung: dynamisch gekoppelt an den tatsächlichen Winkelabstand der aktiven Wheels + Spreizung
  const maxSpan = computeActiveWheelMaxSpan(wheels);
  let rawBlending: number;

  if (harmonyId === 'monochromatic' || maxSpan <= 10) {
    rawBlending = 80;
  } else if (harmonyId === 'analogous') {
    // Reagiert direkt auf die Winkel-Spreizung: eng (18° -> ~78) bis weit (45° -> ~55)
    const effectiveSpread = spreadAngle ?? maxSpan / 2;
    rawBlending = 88 - effectiveSpread * 0.72;
  } else if (harmonyId === 'split-complementary' || harmonyId === 'tetradic') {
    const effectiveSpread = spreadAngle ?? 26;
    rawBlending = 66 - (effectiveSpread - 12) * 0.55;
  } else if (harmonyId === 'dual-tone') {
    rawBlending = 58 - (maxSpan / 180) * 14;
  } else {
    // Komplementär / Triadisch: über realen Winkelabstand gesteuert
    rawBlending = 72 - (maxSpan / 180) * 24;
  }

  if (midtoneShare >= 0.45) {
    rawBlending += 4;
  }
  if (dynamicSpread < 50) {
    rawBlending += 4;
  }

  const blendingCenter = clamp(roundTo5(rawBlending), 25, 85);
  const blendingRange: SliderRange = {
    min: Math.max(0, blendingCenter - 5),
    max: Math.min(100, blendingCenter + 10),
  };

  const blendingHint =
    blendingCenter >= 68
      ? 'Weiche Übergänge · verwandte Zonen organisch verbinden.'
      : blendingCenter <= 50
        ? 'Klarere Trennung · Tiefen und Lichter sauber abgrenzen.'
        : 'Mittlere Überblendung · ausgewogene Trennung mit weichem Verlauf.';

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
 * Engine 2.0: Helligkeitsbewusste Tonwert-Basis (5-Punkt-RGB-Masterkurve)
 * aus dem Rec.-709-Luminanz-Histogramm (inkl. p50 & Zonenanteilen).
 */
function buildMasterCurveGuidance(
  photoAnalysis: PhotoAnalysisResult
): MasterCurveGuidance {
  const {
    blackClippingShare,
    whiteClippingShare,
    p05,
    p50,
    p95,
    dynamicSpread,
    zoneAreaShares,
  } = photoAnalysis.luminanceHistogram;

  if (blackClippingShare >= 0.08 || (p05 <= 3 && blackClippingShare >= 0.04)) {
    const clipPct = Math.max(1, Math.round(blackClippingShare * 100));
    const anchorHints: MasterCurveAnchorHint[] = [
      { label: 'Schwarzpunkt (0 %)', adjustment: '+4 % anheben' },
      { label: 'Tiefen (25 %)', adjustment: 'Stabil / leicht öffnen' },
    ];
    return {
      status: 'lift-blacks',
      points: [
        { x: 0, y: 0.04 },
        { x: 0.25, y: 0.26 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.75 },
        { x: 1, y: 1 },
      ],
      summary: `${clipPct} % nahe Schwarz · Schwarzpunkt bei 0 % um 3–5 % anheben für offenere Tiefen.`,
      anchorHints,
    };
  }

  if (whiteClippingShare >= 0.06 || (p95 >= 96 && whiteClippingShare >= 0.03)) {
    const clipPct = Math.max(1, Math.round(whiteClippingShare * 100));
    const anchorHints: MasterCurveAnchorHint[] = [
      { label: 'Weisspunkt (100 %)', adjustment: '−4 % absenken' },
      { label: 'Lichter (75 %)', adjustment: 'Stabil belassen' },
    ];
    return {
      status: 'soften-highlights',
      points: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.25 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.745 },
        { x: 1, y: 0.96 },
      ],
      summary: `${clipPct} % nahe Weiss · Weisspunkt bei 100 % um 3–5 % absenken für weichere Lichter.`,
      anchorHints,
    };
  }

  if (dynamicSpread < 52) {
    // Stark dunkle / linkslastige Fotos: Tiefen NICHT absenken, sondern Mitten & Lichter sanft öffnen
    if (zoneAreaShares.shadows >= 0.5 || p50 < 38) {
      const anchorHints: MasterCurveAnchorHint[] = [
        { label: 'Tiefen (25 %)', adjustment: 'Stabil halten' },
        { label: 'Mitteltöne (50 %)', adjustment: '+4 % anheben' },
        { label: 'Lichter (75 %)', adjustment: '+5 % anheben' },
      ];
      return {
        status: 'lift-midtones',
        points: [
          { x: 0, y: 0 },
          { x: 0.25, y: 0.26 },
          { x: 0.5, y: 0.54 },
          { x: 0.75, y: 0.8 },
          { x: 1, y: 1 },
        ],
        summary: `Dunkles, enges Histogramm (Median ${Math.round(p50)} %) · Tiefen stabil halten, Mitten und Lichter sanft öffnen.`,
        anchorHints,
      };
    }

    // Sehr helle / High-Key-Fotos: Lichter schützen und Tiefen sanft verankern
    if (p50 > 68) {
      const anchorHints: MasterCurveAnchorHint[] = [
        { label: 'Tiefen (25 %)', adjustment: '−4 % verankern' },
        { label: 'Lichter (75 %)', adjustment: 'Stabil halten' },
      ];
      return {
        status: 'anchor-shadows',
        points: [
          { x: 0, y: 0 },
          { x: 0.25, y: 0.21 },
          { x: 0.5, y: 0.49 },
          { x: 0.75, y: 0.75 },
          { x: 1, y: 0.98 },
        ],
        summary: `Helles, enges Histogramm (Median ${Math.round(p50)} %) · Lichter schützen und Tiefen sanft verankern.`,
        anchorHints,
      };
    }

    // Ausgeglichene Helligkeit mit flachem Kontrast: klassische sanfte S-Kurve
    const anchorHints: MasterCurveAnchorHint[] = [
      { label: 'Tiefen (25 %)', adjustment: '−3 % absenken' },
      { label: 'Lichter (75 %)', adjustment: '+3 % anheben' },
    ];
    return {
      status: 'gentle-contrast',
      points: [
        { x: 0, y: 0 },
        { x: 0.25, y: 0.225 },
        { x: 0.5, y: 0.5 },
        { x: 0.75, y: 0.775 },
        { x: 1, y: 1 },
      ],
      summary: `Tonwertumfang ${Math.round(dynamicSpread)} % · sanfte S-Kurve (25 % leicht runter, 75 % leicht hoch) für mehr Kontrast.`,
      anchorHints,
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
    summary: 'Ausgewogene Tonwerte · RGB-Masterkurve linear belassen.',
    anchorHints: [{ label: 'Alle Punkte', adjustment: 'Linear belassen' }],
  };
}

function buildNeutralRgbCurves(): RgbCurveGuidance {
  const linearPoints = (): CurvePoint[] => [
    { x: 0, y: 0 },
    { x: 0.25, y: 0.25 },
    { x: 0.5, y: 0.5 },
    { x: 0.75, y: 0.75 },
    { x: 1, y: 1 },
  ];

  return {
    r: linearPoints(),
    g: linearPoints(),
    b: linearPoints(),
    summary: 'Foto per ⌘V einfügen für konkrete Kurven-Empfehlungen.',
    channelHints: [],
    channelMatrix: [
      {
        channel: 'r',
        label: 'Rot',
        opposite: 'Cyan',
        shadows: 0,
        midtones: 0,
        highlights: 0,
      },
      {
        channel: 'g',
        label: 'Grün',
        opposite: 'Magenta',
        shadows: 0,
        midtones: 0,
        highlights: 0,
      },
      {
        channel: 'b',
        label: 'Blau',
        opposite: 'Gelb',
        shadows: 0,
        midtones: 0,
        highlights: 0,
      },
    ],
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
      ? `${parts.join('; ')}.`
      : 'RGB-Kanäle auf der neutralen Diagonalen belassen.';

  const rPoints = makeChannel('r');
  const gPoints = makeChannel('g');
  const bPoints = makeChannel('b');
  const pointsByChannel = { r: rPoints, g: gPoints, b: bPoints } as const;

  const formatDelta = (deltaPct: number, opposite: string): string => {
    const signed = deltaPct > 0 ? `+${deltaPct} %` : `−${Math.abs(deltaPct)} %`;
    return deltaPct < 0 ? `${signed} → ${opposite}` : signed;
  };

  // Strukturierte Kanal-Liste mit konkreten Lightroom-%-Deltas direkt aus den realen Kurvenpunkten
  const channelDefs: ReadonlyArray<{
    key: 'r' | 'g' | 'b';
    label: string;
    opposite: string;
  }> = [
    { key: 'r', label: 'Rot', opposite: 'Cyan' },
    { key: 'g', label: 'Grün', opposite: 'Magenta' },
    { key: 'b', label: 'Blau', opposite: 'Gelb' },
  ];

  const channelHints: RgbCurveChannelHint[] = [];
  const channelMatrix: RgbCurveChannelMatrixRow[] = [];
  for (const ch of channelDefs) {
    const pts = pointsByChannel[ch.key];
    const shadowDelta = Math.round((pts[1]!.y - 0.25) * 100);
    const midDelta = Math.round((pts[2]!.y - 0.5) * 100);
    const highDelta = Math.round((pts[3]!.y - 0.75) * 100);

    const hasShadow = Math.abs(shadowDelta) >= 2;
    const hasHigh = Math.abs(highDelta) >= 2;
    const hasMid = Math.abs(midDelta) >= 2;

    channelMatrix.push({
      channel: ch.key,
      label: ch.label,
      opposite: ch.opposite,
      shadows: hasShadow ? shadowDelta : 0,
      midtones: hasMid ? midDelta : 0,
      highlights: hasHigh ? highDelta : 0,
    });

    let action = '';
    if (hasShadow && hasHigh && shadowDelta === highDelta) {
      // Gleiche Richtung & Stärke sauber bündeln (kein doppeltes «→ Gegenfarbe»)
      action = `Tiefen (25 %) & Lichter (75 %): ${formatDelta(shadowDelta, ch.opposite)}`;
    } else if (hasShadow && hasHigh && shadowDelta < 0 && highDelta < 0) {
      // Beide negativ mit unterschiedlicher Stärke: Gegenfarbe nur einmal am Ende nennen
      action = `Tiefen (25 %): −${Math.abs(shadowDelta)} % · Lichter (75 %): −${Math.abs(highDelta)} % → ${ch.opposite}`;
    } else if (hasShadow && hasHigh) {
      action = `Tiefen (25 %): ${formatDelta(shadowDelta, ch.opposite)} · Lichter (75 %): ${formatDelta(highDelta, ch.opposite)}`;
    } else if (hasShadow) {
      action = `Tiefen (25 %): ${formatDelta(shadowDelta, ch.opposite)}`;
    } else if (hasHigh) {
      action = `Lichter (75 %): ${formatDelta(highDelta, ch.opposite)}`;
    } else if (hasMid) {
      action = `Mitteltöne (50 %): ${formatDelta(midDelta, ch.opposite)}`;
    }

    if (action) {
      channelHints.push({
        channel: ch.key,
        label: ch.label,
        action,
      });
    }
  }

  return {
    r: rPoints,
    g: gPoints,
    b: bPoints,
    summary,
    channelHints,
    channelMatrix,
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
    whiteBalanceReport,
    whiteBalanceDecision,
  } = input;
  const harmonyDef = HARMONY_MAP[harmonyId];

  // Engine 2.0 Foto-Coach nur für Modus 1 (nicht im manuellen Modus und nicht im Referenzfoto-Modus)
  const usePhotoEngineV2 =
    photoAnalysis !== undefined && source !== 'reference-decode';

  const resolvedWheels: WheelSet = usePhotoEngineV2
    ? buildDynamicWheels(
        wheels,
        photoAnalysis,
        whiteBalanceReport,
        whiteBalanceDecision
      )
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
    ? buildPhotoRefinement(harmonyId, resolvedWheels, photoAnalysis, spreadAngle)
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

  const hasPhotoCurves =
    photoAnalysis !== undefined || source === 'reference-decode';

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
    rgbCurves: hasPhotoCurves
      ? buildRgbCurves(resolvedWheels)
      : buildNeutralRgbCurves(),
    ...(masterCurveGuidance ? { masterCurveGuidance } : {}),
  };

  const calibrationHint = buildCalibrationHint(resolvedWheels, harmonyId, scenarioId);
  if (calibrationHint) {
    recipe.calibrationHint = calibrationHint;
  }

  return recipe;
}
