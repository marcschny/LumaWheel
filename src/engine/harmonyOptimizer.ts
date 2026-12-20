import { HARMONY_MAP } from '../data/harmonyDefinitions';
import type {
  HslChannelStats,
  HueSpreadCategory,
  PhotoHarmonySuggestion,
  ZoneStats,
} from '../types/analyzer';
import type {
  ColorModel,
  HarmonyId,
  WheelSet,
  WheelZone,
} from '../types/color';
import { WHEEL_ZONES, WHEEL_ZONE_LABELS } from '../types/color';
import type { MoodId, ScenarioId } from '../types/recipe';
import { roundHue, shortestAngleDelta } from './colorSpaces';
import {
  ALL_ZONE_SLOT_ORDERS,
  computeIdealWheelsForSlotOrder,
  getAnchorSlotIndex,
  rankHarmoniesForContext,
  type ZoneSlotOrder,
} from './harmonies';

export interface HarmonyOptimizerInput {
  zoneStats: Record<WheelZone, ZoneStats>;
  channelStats: HslChannelStats[];
  spreadCategory: HueSpreadCategory;
  dominantHue: number;
  colorModel: ColorModel;
  /** Optionale sekundäre Motiv-/Stimmungs-Gewichtung (leer = 100 % Foto-Analyse) */
  scenarioId?: ScenarioId;
  moodId?: MoodId;
}

const OPTIMIZER_HARMONY_FAMILIES: readonly HarmonyId[] = [
  'analogous',
  'dual-tone',
  'split-complementary',
  'complementary',
  'monochromatic',
  'triadic',
] as const;

const SPREAD_CANDIDATES: Partial<Record<HarmonyId, readonly number[]>> = {
  analogous: [18, 22, 26, 32, 38],
  'split-complementary': [18, 24, 30, 36, 44],
  tetradic: [20, 30, 42, 54],
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Extrahiert eine kompakte, deduplizierte Liste realer Anker-Kandidaten
 * direkt aus den aktiven Zonen-Centroids, dem dominanten Gesamtwinkel
 * und den wichtigsten chromatischen HSL-Kanälen des Fotos.
 */
function buildAnchorCandidates(
  zoneStats: Record<WheelZone, ZoneStats>,
  channelStats: HslChannelStats[],
  dominantHue: number
): number[] {
  const raw: number[] = [];

  for (const zone of WHEEL_ZONES) {
    if (!zoneStats[zone].isNeutral) {
      raw.push(roundHue(zoneStats[zone].meanHue));
    }
  }

  raw.push(roundHue(dominantHue));

  const topChannels = [...channelStats]
    .filter((ch) => ch.chromaticShare >= 0.08 && ch.pixelShare >= 0.02)
    .sort((a, b) => b.chromaticShare - a.chromaticShare)
    .slice(0, 3);

  for (const ch of topChannels) {
    raw.push(roundHue(ch.meanHue));
  }

  const unique: number[] = [];
  for (const hue of raw) {
    if (!unique.some((existing) => Math.abs(shortestAngleDelta(existing, hue)) < 4)) {
      unique.push(hue);
    }
  }

  return unique.length > 0 ? unique : [roundHue(dominantHue)];
}

/**
 * Berechnet den maximalen paarweisen Winkelabstand zwischen aktiven Zonen-Centroids.
 */
function computeActiveZoneSpan(zoneStats: Record<WheelZone, ZoneStats>): number {
  const active = WHEEL_ZONES.filter((z) => !zoneStats[z].isNeutral);
  if (active.length < 2) return 0;
  let maxSpan = 0;
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const span = Math.abs(
        shortestAngleDelta(
          zoneStats[active[i]!].meanHue,
          zoneStats[active[j]!].meanHue
        )
      );
      if (span > maxSpan) maxSpan = span;
    }
  }
  return maxSpan;
}

/**
 * Extrahiert eindeutige Ziel-Farbtöne aller aktiven (nicht-neutralen) Wheels
 * (dedupliziert nur nahezu identische Slots < 8°, z. B. Monochromatisch/Komplementär,
 * damit Split-Arme wie 22° und 38° einzeln auf echte Pixel-Unterstützung geprüft werden).
 */
function extractUniqueTargetHues(candidate: WheelSet): number[] {
  const unique: number[] = [];
  for (const zone of WHEEL_ZONES) {
    const w = candidate[zone];
    if (w.isNeutral) continue;
    if (
      !unique.some((existing) => Math.abs(shortestAngleDelta(existing, w.idealHue)) < 8)
    ) {
      unique.push(w.idealHue);
    }
  }
  return unique;
}

/**
 * Misst die reale chromatische Pixel-Unterstützung rund um einen Ziel-Winkel
 * aus dem 8-Kanal-Spektrum (strenger 28°-Schutz: volles Gewicht <= 16°, Auslauf bei 28°,
 * damit ein kleiner Gelb-Anteil ~55° kein erfundenes Orange ~32° legitimiert).
 */
function computeHuePixelSupport(
  targetHue: number,
  channels: readonly HslChannelStats[],
  maxRadiusDeg = 28
): number {
  const fullRadius = Math.round(maxRadiusDeg * 0.58);
  const decaySpan = Math.max(1, maxRadiusDeg - fullRadius);
  let support = 0;
  for (const ch of channels) {
    if (ch.chromaticShare <= 0) continue;
    const dist = Math.abs(shortestAngleDelta(ch.meanHue, targetHue));
    if (dist <= fullRadius) {
      support += ch.chromaticShare;
    } else if (dist < maxRadiusDeg) {
      support += ch.chromaticShare * ((maxRadiusDeg - dist) / decaySpan);
    }
  }
  return Math.min(1, support);
}

interface CandidateEvaluation {
  fitScore: number;
  ghostHueCount: number;
}

const MIN_HUE_SUPPORT = 0.12;

/**
 * Bewertet eine konkrete Kandidaten-Konfiguration zweiseitig:
 * 1) Zonen-Treue zu realen Centroids,
 * 2) Pixel-Abdeckung realer chromatischer Kanäle,
 * 3) Geisterfarben-Strafe für aktive Wheels ohne reale Pixel-Unterstützung,
 * 4) Natürliche Einfachheit bei <= 1 aktiven Farbzonen oder geringer Streuung.
 */
function evaluateCandidateFit(
  candidate: WheelSet,
  harmonyId: HarmonyId,
  spreadAngle: number | undefined,
  zoneStats: Record<WheelZone, ZoneStats>,
  significantChannels: readonly HslChannelStats[],
  spreadCategory: HueSpreadCategory,
  activeZoneSpan: number,
  activeZoneCount: number
): CandidateEvaluation {
  // 1. Gewichteter Abstand zu den realen Zonen-Centroids (T, M, L)
  let zoneErrSum = 0;
  let zoneWeightSum = 0;

  for (const zone of WHEEL_ZONES) {
    const stat = zoneStats[zone];
    const wheel = candidate[zone];

    // Gewichtung aus Flächenanteil und tatsächlicher Farbstärke der Zone
    const baseWeight = Math.max(
      0.18,
      stat.pixelShare * (0.45 + stat.chromaStrength * 2.6)
    );

    if (stat.isNeutral && wheel.isNeutral) {
      // Ideale Übereinstimmung für Dual-Tone auf einer ohnehin neutralen Zone
      zoneErrSum += 0;
      zoneWeightSum += baseWeight * 1.2;
    } else if (stat.isNeutral && !wheel.isNeutral) {
      // Neutrale Zone verträgt dezente Tönung; echte Geisterfarben werden über ghostPenalty bestraft
      zoneErrSum += 10 * baseWeight;
      zoneWeightSum += baseWeight;
    } else if (!stat.isNeutral && wheel.isNeutral) {
      // Starke Strafe wenn Dual-Tone eine deutlich farbige Zone neutralisieren müsste
      const neutralPenalty = 16 + stat.chromaStrength * 72;
      zoneErrSum += neutralPenalty * baseWeight;
      zoneWeightSum += baseWeight;
    } else {
      const angleErr = Math.abs(shortestAngleDelta(stat.meanHue, wheel.idealHue));
      zoneErrSum += angleErr * baseWeight;
      zoneWeightSum += baseWeight;
    }
  }

  const zoneError = zoneWeightSum > 0 ? zoneErrSum / zoneWeightSum : 0;

  // 2. Pixel-Abdeckung & Cluster-Distanz über die realen chromatischen Kanäle
  const activeWheelHues = WHEEL_ZONES.filter((z) => !candidate[z].isNeutral).map(
    (z) => candidate[z].idealHue
  );

  let clusterError = zoneError;
  let uncoveredChromaShare = 0;
  if (significantChannels.length > 0 && activeWheelHues.length > 0) {
    let chErrSum = 0;
    let chWeightSum = 0;
    let coveredWeight = 0;

    for (const ch of significantChannels) {
      let nearest = 180;
      for (const targetHue of activeWheelHues) {
        const d = Math.abs(shortestAngleDelta(ch.meanHue, targetHue));
        if (d < nearest) nearest = d;
      }
      const w = ch.chromaticShare;
      // Ausreisser-robuste Kappung bei 65°: ein kleiner Störfarb-Fleck (z. B. 6 % Gelb im blauen Sturmfoto)
      // ist ein HSL-Aufräumfall und soll ruhige Analog-Harmonien nicht gegenüber Geisterfarben verdrängen.
      chErrSum += Math.min(nearest, 65) * w;
      chWeightSum += w;
      if (nearest <= 26) {
        coveredWeight += w;
      } else if (nearest < 46) {
        coveredWeight += w * ((46 - nearest) / 20);
      }
    }

    clusterError = chWeightSum > 0 ? chErrSum / chWeightSum : zoneError;
    uncoveredChromaShare =
      chWeightSum > 0 ? Math.max(0, 1 - coveredWeight / chWeightSum) : 0;
  }

  // 3. Strengere Geisterfarben-Strafe: aktive Ziel-Farbtöne ohne reale Pixel im Foto abwerten
  // Bei Analog (eine zusammenhängende Nachbarfamilie, inkl. RYB-Dehnung im Blaubereich) reicht
  // weicherer Nachbarschafts-Support (38°); alle Gegenfarben-Harmonien prüfen streng auf 28°.
  const uniqueTargetHues = extractUniqueTargetHues(candidate);
  let ghostPenalty = 0;
  let ghostHueCount = 0;

  if (significantChannels.length > 0) {
    const isSimplePhoto = activeZoneCount <= 1 || spreadCategory === 'low';
    const perGhostWeight = isSimplePhoto ? 28 : 22;
    const supportRadius = harmonyId === 'analogous' ? 38 : 28;

    for (const targetHue of uniqueTargetHues) {
      const support = computeHuePixelSupport(
        targetHue,
        significantChannels,
        supportRadius
      );
      if (support < MIN_HUE_SUPPORT) {
        ghostHueCount += 1;
        const deficit = 1 - support / MIN_HUE_SUPPORT;
        ghostPenalty += deficit * perGhostWeight;
      }
    }
  }

  // Kombinierte Bewertung: Zonen-Treue + reale Pixel-Abdeckung + Geisterfarben-Strafe
  let fitScore =
    zoneError * 0.48 +
    clusterError * 0.34 +
    uncoveredChromaShare * 22 +
    ghostPenalty;

  // 4. Natürliche Einfachheit & fotografische Spreizung:
  // - Bei nur 1 aktiven Farb-Zone oder enger Streuung ruhige Familien klar vor 3-Farben-Splits halten
  if (activeZoneCount <= 1 || spreadCategory === 'low') {
    if (harmonyId === 'triadic') {
      fitScore += 10;
    } else if (harmonyId === 'split-complementary') {
      fitScore += 6;
    } else if (harmonyId === 'complementary') {
      fitScore += 3;
    }
  }

  // - Natürliche fotografische Analog-Spreizung (~20°–30°) bevorzugen, wenn Nachbartöne im Bild liegen
  if (harmonyId === 'analogous' && spreadAngle !== undefined) {
    if (spreadAngle >= 20 && spreadAngle <= 30) {
      fitScore -= significantChannels.length >= 2 ? 1.8 : 0.8;
    }
    if (ghostHueCount === 0 && significantChannels.length >= 2) {
      // Fotografischer Vorzug gegenüber starrem Monochromatisch, sobald feine Nachbarnuancen existieren
      fitScore -= 1.6;
    }
  }

  // - Monochromatisch nicht über Analog ziehen, wenn reale Zonen bereits klar gespreizt sind
  if (harmonyId === 'monochromatic' && activeZoneSpan >= 35) {
    fitScore += 5;
  }

  // - Dual-Tone nur leicht begünstigen, wenn tatsächlich eine Zone neutral ist UND keine Geisterfarbe entsteht
  if (
    harmonyId === 'dual-tone' &&
    ghostHueCount === 0 &&
    WHEEL_ZONES.some((z) => zoneStats[z].isNeutral)
  ) {
    fitScore -= 1.5;
  }

  // - Bei enger realer Zonenspanne Komplementär nicht künstlich bevorzugen
  if (harmonyId === 'complementary' && activeZoneSpan < 60 && activeZoneCount >= 2) {
    fitScore += 2;
  }

  return {
    fitScore: Math.max(0, fitScore),
    ghostHueCount,
  };
}

/**
 * Leitet den konsistenten roleRotation-Index (0..2) aus der gewählten Slot-Permutation ab,
 * sodass getAnchorZone(harmonyId, roleRotation) exakt auf die Zone des 0°-Anker-Slots zeigt.
 */
function deriveConsistentRoleRotation(
  harmonyId: HarmonyId,
  slotOrder: ZoneSlotOrder
): number {
  const anchorSlotIdx = getAnchorSlotIndex(harmonyId);
  const anchorZoneIdx = slotOrder.findIndex((slot) => slot === anchorSlotIdx);
  if (anchorZoneIdx < 0) return 0;
  return (anchorZoneIdx - anchorSlotIdx + 3) % 3;
}

function buildFitCopy(
  harmonyId: HarmonyId,
  fitScore: number,
  ghostHueCount: number,
  wheels: WheelSet
): { title: string; fitNote: string; reason: string } {
  const neutralZone = WHEEL_ZONES.find((z) => wheels[z].isNeutral);
  const neutralLabel = neutralZone ? WHEEL_ZONE_LABELS[neutralZone] : 'eine Zone';

  let fitNote: string;
  if (ghostHueCount === 0 && fitScore <= 16) {
    if (harmonyId === 'dual-tone') {
      fitNote = `Nah am Original · hält ${neutralLabel} sauber neutral`;
    } else if (harmonyId === 'analogous') {
      fitNote = 'Nah am Original · bündelt vorhandene Töne organisch';
    } else if (harmonyId === 'monochromatic') {
      fitNote = 'Sehr ruhig · bündelt das Bild auf eine Farbwelt';
    } else {
      fitNote = 'Nah am Original · minimaler HSL-Eingriff';
    }
  } else if (ghostHueCount === 0 && fitScore <= 28) {
    if (harmonyId === 'dual-tone') {
      fitNote = `Klarer Kontrast · hält ${neutralLabel} neutral`;
    } else if (harmonyId === 'analogous') {
      fitNote = 'Ruhige Farbbündelung · sanfter HSL-Eingriff';
    } else if (harmonyId === 'monochromatic') {
      fitNote = 'Puristische Ruhe · reduziert Nebenfarben klar';
    } else {
      fitNote = 'Ausgewogener Kontrast · gezielte Zonenführung';
    }
  } else if (ghostHueCount > 0 && fitScore <= 34) {
    if (harmonyId === 'dual-tone') {
      fitNote = `Gezielter Kontrast · ergänzt Gegenfarbe, ${neutralLabel} neutral`;
    } else {
      fitNote = 'Gezielter Kontrast · mehr HSL-Steuerung nötig';
    }
  } else {
    fitNote =
      ghostHueCount > 0
        ? 'Bewusster Stil-Kontrast · führt neue Gegenfarbe über HSL ein'
        : 'Bewussterer Look · beruhigt abweichende Nebenfarben';
  }

  const titleByHarmony: Record<HarmonyId, string> = {
    analogous: 'Natürliche Farbnähe',
    'dual-tone': 'Zwei-Zonen-Struktur',
    'split-complementary': 'Differenzierter Kontrast',
    complementary: 'Warm-/Kalt-Kontrast',
    monochromatic: 'Tonwert-Ruhe',
    triadic: 'Drei-Zonen-Akzent',
    tetradic: 'Versetzte Licht-Staffelung',
  };

  return {
    title: titleByHarmony[harmonyId],
    fitNote,
    reason: fitNote,
  };
}

/**
 * Optimiert für Modus 1 («Eigenes Foto analysieren») pro Harmonie-Familie den besten Anker,
 * die beste Winkel-Spreizung und die beste aus allen 6 möglichen T/M/L-Permutationen.
 * Gibt die 3 mathematisch nächstliegenden Vorschläge ohne doppelte Harmonie-Familien zurück.
 */
export function optimizePhotoHarmonySuggestions(
  input: HarmonyOptimizerInput
): PhotoHarmonySuggestion[] {
  const {
    zoneStats,
    channelStats,
    spreadCategory,
    dominantHue,
    colorModel,
    scenarioId,
    moodId,
  } = input;

  const anchorCandidates = buildAnchorCandidates(
    zoneStats,
    channelStats,
    dominantHue
  );
  const significantChannels = channelStats.filter(
    (ch) => ch.chromaticShare >= 0.04 && ch.pixelShare >= 0.015
  );
  const activeZoneSpan = computeActiveZoneSpan(zoneStats);
  const activeZoneCount = WHEEL_ZONES.filter((z) => !zoneStats[z].isNeutral).length;

  // Optionale sekundäre Motiv-/Stimmungs-Gewichtung (32 % Kontext, 68 % Foto-Fit)
  const hasContextFilter = Boolean(scenarioId || moodId);
  const contextSuitabilityMap = new Map<HarmonyId, number>();
  if (hasContextFilter) {
    const contextRecs = rankHarmoniesForContext(scenarioId, moodId);
    for (const rec of contextRecs) {
      contextSuitabilityMap.set(rec.harmonyId, rec.suitability);
    }
  }

  interface FamilyWinner {
    harmonyId: HarmonyId;
    anchorHue: number;
    spreadAngle?: number;
    slotOrder: ZoneSlotOrder;
    roleRotation: number;
    wheels: WheelSet;
    fitScore: number;
    rankingScore: number;
    ghostHueCount: number;
  }

  const winners: FamilyWinner[] = [];

  for (const harmonyId of OPTIMIZER_HARMONY_FAMILIES) {
    const def = HARMONY_MAP[harmonyId];
    const spreads = def.supportsSpread
      ? (SPREAD_CANDIDATES[harmonyId] ?? [def.defaultSpread])
      : [0];

    let best: FamilyWinner | null = null;

    for (const anchorHue of anchorCandidates) {
      for (const spread of spreads) {
        for (const slotOrder of ALL_ZONE_SLOT_ORDERS) {
          const candidateWheels = computeIdealWheelsForSlotOrder(
            harmonyId,
            anchorHue,
            colorModel,
            spread,
            slotOrder
          );

          const evaluation = evaluateCandidateFit(
            candidateWheels,
            harmonyId,
            def.supportsSpread ? spread : undefined,
            zoneStats,
            significantChannels,
            spreadCategory,
            activeZoneSpan,
            activeZoneCount
          );

          if (!best || evaluation.fitScore < best.fitScore) {
            const contextSuit = contextSuitabilityMap.get(harmonyId) ?? 1.4;
            const contextError = (3 - contextSuit) * 18;
            const rankingScore = hasContextFilter
              ? evaluation.fitScore * 0.68 + contextError * 0.32
              : evaluation.fitScore;

            best = {
              harmonyId,
              anchorHue,
              ...(def.supportsSpread ? { spreadAngle: spread } : {}),
              slotOrder,
              roleRotation: deriveConsistentRoleRotation(harmonyId, slotOrder),
              wheels: candidateWheels,
              fitScore: evaluation.fitScore,
              rankingScore,
              ghostHueCount: evaluation.ghostHueCount,
            };
          }
        }
      }
    }

    if (best) {
      winners.push(best);
    }
  }

  // Sortierung nach rankingScore (ohne Filter 100 % Foto-Fit, mit Filter ~68 % Foto + ~32 % Motiv/Stimmung)
  winners.sort((a, b) => a.rankingScore - b.rankingScore);

  const topThree = winners.slice(0, 3);
  let maxAllowedSuitability: 1 | 2 | 3 = 3;

  return topThree.map((winner, index): PhotoHarmonySuggestion => {
    const roundedFit = round1(winner.rankingScore);
    const rawSuitability: 1 | 2 | 3 =
      winner.ghostHueCount === 0 && winner.fitScore <= 18
        ? 3
        : winner.fitScore <= 32 || (index === 0 && winner.fitScore <= 38)
          ? 2
          : 1;
    // Streng monotone Eignungspunkte entlang der Sortierung (Rang 3 hat nie mehr Punkte als Rang 1/2)
    const suitability = Math.min(maxAllowedSuitability, rawSuitability) as 1 | 2 | 3;
    maxAllowedSuitability = suitability;

    const { title, fitNote, reason } = buildFitCopy(
      winner.harmonyId,
      round1(winner.fitScore),
      winner.ghostHueCount,
      winner.wheels
    );

    return {
      harmonyId: winner.harmonyId,
      suitability,
      title,
      reason,
      anchorHue: winner.anchorHue,
      ...(winner.spreadAngle !== undefined
        ? { spreadAngle: winner.spreadAngle }
        : {}),
      roleRotation: winner.roleRotation,
      colorModel,
      wheels: winner.wheels,
      fitScore: roundedFit,
      fitNote,
      zoneSlotOrder: winner.slotOrder,
    };
  });
}
