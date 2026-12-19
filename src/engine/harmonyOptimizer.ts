import { HARMONY_MAP } from '../data/harmonyDefinitions';
import type {
  HslChannelStats,
  HueSpreadCategory,
  PhotoHarmonySuggestion,
  ZoneStats,
} from '../types/analyzer';
import {
  WHEEL_ZONES,
  WHEEL_ZONE_LABELS,
  type ColorModel,
  type HarmonyId,
  type WheelSet,
  type WheelZone,
} from '../types/color';
import {
  getHueColorName,
  roundHue,
  shortestAngleDelta,
} from './colorSpaces';
import {
  ALL_ZONE_SLOT_ORDERS,
  computeIdealWheelsForSlotOrder,
  getAnchorSlotIndex,
  type ZoneSlotOrder,
} from './harmonies';

export interface HarmonyOptimizerInput {
  zoneStats: Record<WheelZone, ZoneStats>;
  channelStats: HslChannelStats[];
  spreadCategory: HueSpreadCategory;
  dominantHue: number;
  colorModel: ColorModel;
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
  analogous: [14, 20, 26, 34, 42],
  'split-complementary': [16, 22, 28, 36, 44],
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
 * Bewertet eine konkrete Kandidaten-Konfiguration rein nach mathematischer Nähe
 * zu den realen Zonen-Centroids und chromatischen Pixel-Clustern (in Grad; kleiner = besser).
 */
function evaluateCandidateFit(
  candidate: WheelSet,
  harmonyId: HarmonyId,
  zoneStats: Record<WheelZone, ZoneStats>,
  significantChannels: readonly HslChannelStats[],
  spreadCategory: HueSpreadCategory,
  activeZoneSpan: number
): number {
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
      zoneWeightSum += baseWeight * 1.25;
    } else if (stat.isNeutral && !wheel.isNeutral) {
      // Neutrale Zone widerspricht einer sanften Tönung nur moderat
      zoneErrSum += 14 * baseWeight;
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

  // 2. Gewichteter Abstand der realen Pixel-Cluster (8-Kanal-Spektrum) zum nächsten aktiven Handle
  const activeWheelHues = WHEEL_ZONES.filter((z) => !candidate[z].isNeutral).map(
    (z) => candidate[z].idealHue
  );

  let clusterError = zoneError;
  if (significantChannels.length > 0 && activeWheelHues.length > 0) {
    let chErrSum = 0;
    let chWeightSum = 0;

    for (const ch of significantChannels) {
      let nearest = 180;
      for (const targetHue of activeWheelHues) {
        const d = Math.abs(shortestAngleDelta(ch.meanHue, targetHue));
        if (d < nearest) nearest = d;
      }
      const w = ch.chromaticShare;
      chErrSum += nearest * w;
      chWeightSum += w;
    }

    clusterError = chWeightSum > 0 ? chErrSum / chWeightSum : zoneError;
  }

  // Kombinierte mathematische Distanz (62 % Zonen-Treue, 38 % globale Pixel-Cluster-Nähe)
  let fitScore = zoneError * 0.62 + clusterError * 0.38;

  // Feine, transparente Tie-Breaker bei nahezu identischer Distanz:
  // - Monochromatisch nicht über Analog ziehen, wenn reale Zonen bereits klar gespreizt sind
  if (harmonyId === 'monochromatic' && activeZoneSpan >= 35) {
    fitScore += 4;
  }
  // - Triadisch nur wenn tatsächlich genügend Farbvielfalt vorliegt
  if (harmonyId === 'triadic' && spreadCategory === 'low') {
    fitScore += 5;
  }
  // - Dual-Tone leicht begünstigen, wenn tatsächlich mindestens eine Zone neutral ist
  if (
    harmonyId === 'dual-tone' &&
    WHEEL_ZONES.some((z) => zoneStats[z].isNeutral)
  ) {
    fitScore -= 2;
  }
  // - Bei nahezu identischer Distanz klare 2-Zonen-Lösung nicht unnötig von Split-Kompl. überlagern
  if (harmonyId === 'complementary' && activeZoneSpan < 60) {
    fitScore += 2;
  }

  return Math.max(0, fitScore);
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
  wheels: WheelSet,
  spreadAngle: number | undefined
): { title: string; fitNote: string; reason: string } {
  const neutralZone = WHEEL_ZONES.find((z) => wheels[z].isNeutral);
  const shadowColor = wheels.shadows.isNeutral
    ? 'Neutral'
    : `${getHueColorName(wheels.shadows.hue)} (${wheels.shadows.hue}°)`;
  const midColor = wheels.midtones.isNeutral
    ? 'Neutral'
    : `${getHueColorName(wheels.midtones.hue)} (${wheels.midtones.hue}°)`;
  const highlightColor = wheels.highlights.isNeutral
    ? 'Neutral'
    : `${getHueColorName(wheels.highlights.hue)} (${wheels.highlights.hue}°)`;

  let fitNote: string;
  if (fitScore <= 16) {
    fitNote = 'Sehr nah am Original · minimaler HSL-Eingriff';
  } else if (fitScore <= 28) {
    if (harmonyId === 'dual-tone' && neutralZone) {
      fitNote = `Ausgewogener Kontrast · hält ${WHEEL_ZONE_LABELS[neutralZone]} sauber neutral`;
    } else if (harmonyId === 'analogous' || harmonyId === 'monochromatic') {
      fitNote = 'Ausgewogene Ruhe · bündelt benachbarte Farbtöne organisch';
    } else {
      fitNote = 'Ausgewogener Kontrast · gezielte Tiefe und Zonenführung';
    }
  } else {
    fitNote = 'Bewussterer Look · beruhigt abweichende Nebenfarben';
  }

  switch (harmonyId) {
    case 'analogous':
      return {
        title: fitScore <= 18 ? 'Natürliche Farbnähe stärken' : 'Farben ruhig bündeln',
        fitNote,
        reason: `Ordnet Tiefen (${shadowColor}), Mitteltöne (${midColor}) und Lichter (${highlightColor}) bei ${spreadAngle ?? 24}° Spreizung harmonisch aneinander.`,
      };
    case 'dual-tone':
      return {
        title: 'Klare Zwei-Zonen-Struktur',
        fitNote,
        reason: neutralZone
          ? `Hält ${WHEEL_ZONE_LABELS[neutralZone]} bewusst neutral und balanciert die übrigen beiden Zonen sauber gegeneinander.`
          : 'Trennt zwei aktive Helligkeitszonen klar gegeneinander und hält die dritte Zone neutral.',
      };
    case 'split-complementary':
      return {
        title: 'Differenzierter Farbkontrast',
        fitNote,
        reason: `Kombiniert Tiefen (${shadowColor}), Mitteltöne (${midColor}) und Lichter (${highlightColor}) mit ${spreadAngle ?? 26}° Öffnung für organische Spannung.`,
      };
    case 'complementary':
      return {
        title: 'Direkter Warm-/Kalt-Kontrast',
        fitNote,
        reason: `Führt Tiefen (${shadowColor}) und Lichter (${highlightColor}) über klare Gegenfarben zusammen.`,
      };
    case 'monochromatic':
      return {
        title: 'Puristische Tonwert-Ruhe',
        fitNote,
        reason: `Konzentriert alle drei Helligkeitszonen auf ${shadowColor} – maximale Geschlossenheit ohne Nebenfarben.`,
      };
    case 'triadic':
      return {
        title: 'Lebendiger Drei-Zonen-Akzent',
        fitNote,
        reason: `Verteilt Tiefen (${shadowColor}), Mitteltöne (${midColor}) und Lichter (${highlightColor}) auf drei ausgewogene Farb-Anker.`,
      };
    case 'tetradic':
      return {
        title: 'Komplexe Licht-Staffelung',
        fitNote,
        reason: `Staffelt die Zonen über versetzte Kontrastpaare rund um ${shadowColor} und ${highlightColor}.`,
      };
  }
}

/**
 * Optimiert für Modus 1 («Eigenes Foto analysieren») pro Harmonie-Familie den besten Anker,
 * die beste Winkel-Spreizung und die beste aus allen 6 möglichen T/M/L-Permutationen.
 * Gibt die 3 mathematisch nächstliegenden Vorschläge ohne doppelte Harmonie-Familien zurück.
 */
export function optimizePhotoHarmonySuggestions(
  input: HarmonyOptimizerInput
): PhotoHarmonySuggestion[] {
  const { zoneStats, channelStats, spreadCategory, dominantHue, colorModel } = input;

  const anchorCandidates = buildAnchorCandidates(
    zoneStats,
    channelStats,
    dominantHue
  );
  const significantChannels = channelStats.filter(
    (ch) => ch.chromaticShare >= 0.04 && ch.pixelShare >= 0.015
  );
  const activeZoneSpan = computeActiveZoneSpan(zoneStats);

  interface FamilyWinner {
    harmonyId: HarmonyId;
    anchorHue: number;
    spreadAngle?: number;
    slotOrder: ZoneSlotOrder;
    roleRotation: number;
    wheels: WheelSet;
    fitScore: number;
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

          const fitScore = evaluateCandidateFit(
            candidateWheels,
            harmonyId,
            zoneStats,
            significantChannels,
            spreadCategory,
            activeZoneSpan
          );

          if (!best || fitScore < best.fitScore) {
            best = {
              harmonyId,
              anchorHue,
              ...(def.supportsSpread ? { spreadAngle: spread } : {}),
              slotOrder,
              roleRotation: deriveConsistentRoleRotation(harmonyId, slotOrder),
              wheels: candidateWheels,
              fitScore,
            };
          }
        }
      }
    }

    if (best) {
      winners.push(best);
    }
  }

  // Strikt nach mathematischer Nähe sortieren (kleinster fitScore zuerst)
  winners.sort((a, b) => a.fitScore - b.fitScore);

  const topThree = winners.slice(0, 3);

  return topThree.map((winner, index): PhotoHarmonySuggestion => {
    const roundedFit = round1(winner.fitScore);
    const suitability: 1 | 2 | 3 =
      roundedFit <= 20 ? 3 : roundedFit <= 36 ? 2 : index === 0 ? 2 : 1;

    const { title, fitNote, reason } = buildFitCopy(
      winner.harmonyId,
      roundedFit,
      winner.wheels,
      winner.spreadAngle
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
