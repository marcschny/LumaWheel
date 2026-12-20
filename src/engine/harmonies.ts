import { HARMONY_MAP } from '../data/harmonyDefinitions';
import { MOOD_MAP, SCENARIO_COMPASS_RULES } from '../data/scenarios';
import {
  WHEEL_ZONES,
  type ColorModel,
  type HarmonyId,
  type Role603010,
  type WheelConfig,
  type WheelSet,
  type WheelZone,
} from '../types/color';
import type {
  CompassRecommendation,
  MoodId,
  ScenarioId,
} from '../types/recipe';
import {
  normalizeHue,
  rgbHueToRybHue,
  roundHue,
  rybHueToRgbHue,
  shortestAngleDelta,
} from './colorSpaces';

/**
 * Verschiebt einen Lightroom-HSL-Winkel um offsetDeg im gewählten Farbmodell (RYB oder RGB)
 * und gibt den resultierenden Lightroom-HSL-Winkel [0, 360) zurück.
 */
export function shiftHueInModel(
  rgbAnchorHue: number,
  offsetDeg: number,
  colorModel: ColorModel
): number {
  const base = normalizeHue(rgbAnchorHue);
  if (offsetDeg === 0) {
    return base;
  }
  if (colorModel === 'rgb') {
    return normalizeHue(base + offsetDeg);
  }
  const rybAnchor = rgbHueToRybHue(base);
  const shiftedRyb = normalizeHue(rybAnchor + offsetDeg);
  return rybHueToRgbHue(shiftedRyb);
}

interface RawSlot {
  offsetDeg: number;
  isNeutral: boolean;
  saturationHint: number;
}

function getHarmonySlots(harmonyId: HarmonyId, spreadAngle: number): [RawSlot, RawSlot, RawSlot] {
  const def = HARMONY_MAP[harmonyId];
  const spread = def.supportsSpread
    ? Math.max(def.minSpread, Math.min(def.maxSpread, spreadAngle))
    : 0;

  switch (harmonyId) {
    case 'monochromatic':
      return [
        { offsetDeg: 0, isNeutral: false, saturationHint: 18 },
        { offsetDeg: 0, isNeutral: false, saturationHint: 8 },
        { offsetDeg: 0, isNeutral: false, saturationHint: 12 },
      ];
    case 'analogous':
      return [
        { offsetDeg: -spread, isNeutral: false, saturationHint: 18 },
        { offsetDeg: 0, isNeutral: false, saturationHint: 10 },
        { offsetDeg: spread, isNeutral: false, saturationHint: 16 },
      ];
    case 'complementary':
      return [
        { offsetDeg: 0, isNeutral: false, saturationHint: 20 },
        { offsetDeg: 0, isNeutral: false, saturationHint: 8 },
        { offsetDeg: 180, isNeutral: false, saturationHint: 16 },
      ];
    case 'split-complementary':
      return [
        { offsetDeg: 0, isNeutral: false, saturationHint: 20 },
        { offsetDeg: 180 - spread, isNeutral: false, saturationHint: 10 },
        { offsetDeg: 180 + spread, isNeutral: false, saturationHint: 16 },
      ];
    case 'triadic':
      return [
        { offsetDeg: 0, isNeutral: false, saturationHint: 18 },
        { offsetDeg: 120, isNeutral: false, saturationHint: 10 },
        { offsetDeg: 240, isNeutral: false, saturationHint: 15 },
      ];
    case 'tetradic':
      return [
        { offsetDeg: 0, isNeutral: false, saturationHint: 18 },
        { offsetDeg: spread, isNeutral: false, saturationHint: 10 },
        { offsetDeg: 180, isNeutral: false, saturationHint: 16 },
      ];
    case 'dual-tone':
      return [
        { offsetDeg: 0, isNeutral: false, saturationHint: 20 },
        { offsetDeg: 0, isNeutral: true, saturationHint: 0 },
        { offsetDeg: 180, isNeutral: false, saturationHint: 16 },
      ];
  }
}

function assignRoles603010(wheels: WheelSet): WheelSet {
  const activeZones = WHEEL_ZONES.filter((z) => !wheels[z].isNeutral);
  const roleMap: Record<WheelZone, Role603010> = {
    shadows: '60',
    midtones: '10',
    highlights: '30',
  };

  if (activeZones.length === 2) {
    const [first, second] = activeZones;
    const neutralZone = WHEEL_ZONES.find((z) => wheels[z].isNeutral)!;
    roleMap[first!] = '60';
    roleMap[second!] = '30';
    roleMap[neutralZone] = '10';
  }

  return {
    shadows: { ...wheels.shadows, role603010: roleMap.shadows },
    midtones: { ...wheels.midtones, role603010: roleMap.midtones },
    highlights: { ...wheels.highlights, role603010: roleMap.highlights },
  };
}

/**
 * Liefert den Slot-Index (0–2) des stabilen Harmonie-Basis-Ankers (offsetDeg === 0, aktiv).
 * Bei «Analog» liegt dieser Mittelpunkt-Anker auf Slot 1 (Mitteltöne bei roleRotation = 0),
 * bei allen übrigen Harmonien auf Slot 0.
 */
export function getAnchorSlotIndex(harmonyId: HarmonyId): number {
  const slots = getHarmonySlots(harmonyId, HARMONY_MAP[harmonyId].defaultSpread);
  const activeAnchorIdx = slots.findIndex(
    (slot) => slot.offsetDeg === 0 && !slot.isNeutral
  );
  if (activeAnchorIdx >= 0) {
    return activeAnchorIdx;
  }
  const fallbackIdx = slots.findIndex((slot) => slot.offsetDeg === 0);
  return fallbackIdx >= 0 ? fallbackIdx : 0;
}

/**
 * Bestimmt die Helligkeitszone (Tiefen, Mitteltöne oder Lichter), die aktuell
 * den stabilen Harmonie-Basis-Anker (offsetDeg === 0) trägt – auch nach «Rollen tauschen».
 */
export function getAnchorZone(
  harmonyId: HarmonyId,
  roleRotation = 0
): WheelZone {
  const rot = ((roleRotation % 3) + 3) % 3;
  const anchorSlotIdx = getAnchorSlotIndex(harmonyId);
  return WHEEL_ZONES[(anchorSlotIdx + rot) % 3]!;
}

/**
 * Liest den stabilen Basis-Anker-Farbton (idealHue des 0°-Offsets) aus einem WheelSet.
 */
export function getAnchorHue(
  wheels: WheelSet,
  harmonyId: HarmonyId,
  roleRotation = 0
): number {
  const anchorZone = getAnchorZone(harmonyId, roleRotation);
  return wheels[anchorZone].idealHue;
}

/** Exakte Zuordnung der 3 Harmonie-Slots (0, 1, 2) auf [Tiefen, Mitteltöne, Lichter] */
export type ZoneSlotOrder = [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2];

/** Alle 6 möglichen Permutationen für Tiefen, Mitteltöne und Lichter */
export const ALL_ZONE_SLOT_ORDERS: readonly ZoneSlotOrder[] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
] as const;

const ZONE_TO_INDEX: Record<WheelZone, 0 | 1 | 2> = {
  shadows: 0,
  midtones: 1,
  highlights: 2,
};

/**
 * Rechnet eine zyklische roleRotation (0, 1, 2) in die exakte ZoneSlotOrder um.
 */
export function roleRotationToSlotOrder(roleRotation = 0): ZoneSlotOrder {
  const rot = ((roleRotation % 3) + 3) % 3;
  return [
    ((0 - rot + 3) % 3) as 0 | 1 | 2,
    ((1 - rot + 3) % 3) as 0 | 1 | 2,
    ((2 - rot + 3) % 3) as 0 | 1 | 2,
  ];
}

/**
 * Vertauscht zwei Helligkeitszonen in einer ZoneSlotOrder (für alle 6 Permutationen).
 */
export function swapZoneSlotOrder(
  order: ZoneSlotOrder,
  zoneA: WheelZone,
  zoneB: WheelZone
): ZoneSlotOrder {
  const next: ZoneSlotOrder = [order[0], order[1], order[2]];
  if (zoneA === zoneB) {
    return next;
  }
  const idxA = ZONE_TO_INDEX[zoneA];
  const idxB = ZONE_TO_INDEX[zoneB];
  const tmp = next[idxA];
  next[idxA] = next[idxB];
  next[idxB] = tmp;
  return next;
}

/**
 * Bestimmt die Helligkeitszone, die für eine beliebige der 6 Permutationen
 * den stabilen Harmonie-Basis-Anker (offsetDeg === 0) trägt.
 */
export function getAnchorZoneForSlotOrder(
  harmonyId: HarmonyId,
  slotOrder: ZoneSlotOrder
): WheelZone {
  const anchorSlotIdx = getAnchorSlotIndex(harmonyId);
  const zoneIdx = slotOrder.findIndex((slot) => slot === anchorSlotIdx);
  return WHEEL_ZONES[zoneIdx >= 0 ? zoneIdx : 0]!;
}

/**
 * Liest den stabilen Basis-Anker-Farbton (idealHue des 0°-Offsets) für eine beliebige ZoneSlotOrder.
 */
export function getAnchorHueForSlotOrder(
  wheels: WheelSet,
  harmonyId: HarmonyId,
  slotOrder: ZoneSlotOrder
): number {
  const anchorZone = getAnchorZoneForSlotOrder(harmonyId, slotOrder);
  return wheels[anchorZone].idealHue;
}

/**
 * Berechnet ein vollständiges WheelSet für eine beliebige der 6 möglichen
 * Slot-auf-Zonen-Permutationen [Tiefen, Mitteltöne, Lichter].
 */
export function computeIdealWheelsForSlotOrder(
  harmonyId: HarmonyId,
  anchorHue: number,
  colorModel: ColorModel,
  spreadAngle: number,
  slotOrder: ZoneSlotOrder
): WheelSet {
  const slots = getHarmonySlots(harmonyId, spreadAngle);

  const makeWheel = (slot: RawSlot): WheelConfig => {
    const idealHue = roundHue(shiftHueInModel(anchorHue, slot.offsetDeg, colorModel));
    return {
      hue: idealHue,
      idealHue,
      saturationHint: slot.isNeutral ? 0 : slot.saturationHint,
      isNeutral: slot.isNeutral,
    };
  };

  return assignRoles603010({
    shadows: makeWheel(slots[slotOrder[0]]!),
    midtones: makeWheel(slots[slotOrder[1]]!),
    highlights: makeWheel(slots[slotOrder[2]]!),
  });
}

/**
 * Berechnet ein vollständiges WheelSet mit idealen Lightroom-HSL-Winkeln
 * für alle 7 Harmonien inkl. Spreizung und Rollen-Rotation.
 */
export function computeIdealWheels(
  harmonyId: HarmonyId,
  anchorHue: number,
  colorModel: ColorModel,
  spreadAngle: number,
  roleRotation = 0
): WheelSet {
  return computeIdealWheelsForSlotOrder(
    harmonyId,
    anchorHue,
    colorModel,
    spreadAngle,
    roleRotationToSlotOrder(roleRotation)
  );
}

/**
 * Aktualisiert die Winkel-Spreizung unter exakter Beibehaltung des Basis-Ankers
 * und einer beliebigen der 6 Zonen-Permutationen.
 */
export function updateSpreadAngleForSlotOrder(
  current: WheelSet,
  harmonyId: HarmonyId,
  colorModel: ColorModel,
  nextSpread: number,
  slotOrder: ZoneSlotOrder
): WheelSet {
  const anchor = getAnchorHueForSlotOrder(current, harmonyId, slotOrder);
  return computeIdealWheelsForSlotOrder(
    harmonyId,
    anchor,
    colorModel,
    nextSpread,
    slotOrder
  );
}

/**
 * Aktualisiert die Winkel-Spreizung (Analog, Split-Complementary, Tetradisch)
 * unter exakter Beibehaltung des stabilen Basis-Ankers (0°-Offset).
 */
export function updateSpreadAngle(
  current: WheelSet,
  harmonyId: HarmonyId,
  colorModel: ColorModel,
  nextSpread: number,
  roleRotation = 0
): WheelSet {
  return updateSpreadAngleForSlotOrder(
    current,
    harmonyId,
    colorModel,
    nextSpread,
    roleRotationToSlotOrder(roleRotation)
  );
}

/**
 * Gekoppelte Rotation für eine beliebige der 6 Zonen-Permutationen:
 * dreht alle drei Color Wheels synchron um deltaDeg und bewahrt Ghost-Offsets.
 */
export function rotateAllWheelsForSlotOrder(
  current: WheelSet,
  deltaDeg: number,
  harmonyId: HarmonyId,
  colorModel: ColorModel,
  spreadAngle: number,
  slotOrder: ZoneSlotOrder
): WheelSet {
  const currentAnchorIdeal = getAnchorHueForSlotOrder(current, harmonyId, slotOrder);
  const nextAnchor = normalizeHue(currentAnchorIdeal + deltaDeg);

  const nextIdeal = computeIdealWheelsForSlotOrder(
    harmonyId,
    nextAnchor,
    colorModel,
    spreadAngle,
    slotOrder
  );

  const applyPreservedDeviation = (zone: WheelZone): WheelConfig => {
    const prevWheel = current[zone];
    const targetWheel = nextIdeal[zone];
    if (targetWheel.isNeutral) {
      return targetWheel;
    }
    const prevDelta = shortestAngleDelta(prevWheel.idealHue, prevWheel.hue);
    return {
      ...targetWheel,
      hue: roundHue(targetWheel.idealHue + prevDelta),
    };
  };

  return assignRoles603010({
    shadows: applyPreservedDeviation('shadows'),
    midtones: applyPreservedDeviation('midtones'),
    highlights: applyPreservedDeviation('highlights'),
  });
}

/**
 * Gekoppelte Rotation: dreht alle drei Color Wheels synchron um deltaDeg,
 * während eventuelle vorherige Entkopplungs-Abweichungen (Ghost-Offsets)
 * sauber erhalten bleiben.
 */
export function rotateAllWheels(
  current: WheelSet,
  deltaDeg: number,
  harmonyId: HarmonyId,
  colorModel: ColorModel,
  spreadAngle: number,
  roleRotation = 0
): WheelSet {
  return rotateAllWheelsForSlotOrder(
    current,
    deltaDeg,
    harmonyId,
    colorModel,
    spreadAngle,
    roleRotationToSlotOrder(roleRotation)
  );
}

/**
 * Entkoppeltes Feintuning: verschiebt exakt einen Handle auf nextHue,
 * lässt den mathematischen Idealwinkel (Ghost Marker) unverändert.
 */
export function adjustSingleWheel(
  current: WheelSet,
  zone: WheelZone,
  nextHue: number
): WheelSet {
  const target = current[zone];
  if (target.isNeutral) {
    return current;
  }
  return {
    ...current,
    [zone]: {
      ...target,
      hue: roundHue(nextHue),
    },
  };
}

/**
 * Berechnet die vorzeichenbehaftete Abweichung eines Wheels vom Ghost Marker in Grad.
 */
export function getWheelDeviation(wheel: WheelConfig): number {
  if (wheel.isNeutral) {
    return 0;
  }
  return Math.round(shortestAngleDelta(wheel.idealHue, wheel.hue));
}

/**
 * Prüft, ob mindestens ein aktives Wheel vom mathematischen Harmonie-Winkel abweicht.
 */
export function hasAnyDeviation(wheels: WheelSet): boolean {
  return WHEEL_ZONES.some((zone) => getWheelDeviation(wheels[zone]) !== 0);
}

/**
 * Setzt ein einzelnes Wheel zurück auf seine exakte Ghost-Marker-Position.
 */
export function resetSingleWheelToHarmony(
  current: WheelSet,
  zone: WheelZone
): WheelSet {
  const target = current[zone];
  return {
    ...current,
    [zone]: {
      ...target,
      hue: target.idealHue,
    },
  };
}

/**
 * Stellt alle drei Wheels auf ihre exakten theoretischen Harmonie-Positionen zurück.
 */
export function resetWheelsToHarmony(current: WheelSet): WheelSet {
  return {
    shadows: { ...current.shadows, hue: current.shadows.idealHue },
    midtones: { ...current.midtones, hue: current.midtones.idealHue },
    highlights: { ...current.highlights, hue: current.highlights.idealHue },
  };
}

/**
 * Tauscht die Zuordnung zwischen Tiefen, Mitteltönen und Lichtern zyklisch durch.
 */
export function rotateWheelRoles(current: WheelSet): WheelSet {
  return assignRoles603010({
    shadows: { ...current.highlights },
    midtones: { ...current.shadows },
    highlights: { ...current.midtones },
  });
}

/**
 * Vertauscht gezielt zwei beliebige Helligkeitszonen (T ↔ M, M ↔ L oder T ↔ L)
 * und nimmt dabei hue, idealHue, saturationHint, isNeutral und role603010 sauber mit.
 */
export function swapWheelRoles(
  current: WheelSet,
  zoneA: WheelZone,
  zoneB: WheelZone
): WheelSet {
  if (zoneA === zoneB) {
    return {
      shadows: { ...current.shadows },
      midtones: { ...current.midtones },
      highlights: { ...current.highlights },
    };
  }

  return {
    shadows: { ...current.shadows },
    midtones: { ...current.midtones },
    highlights: { ...current.highlights },
    [zoneA]: { ...current[zoneB] },
    [zoneB]: { ...current[zoneA] },
  };
}

/**
 * Erstellt gerankte Harmonie-Empfehlungen für den Harmonie-Kompass
 * basierend auf Motiv-Kontext und gewünschter Stimmung.
 */
export function rankHarmoniesForContext(
  scenarioId?: ScenarioId,
  moodId?: MoodId
): CompassRecommendation[] {
  const mood = moodId ? MOOD_MAP[moodId] : undefined;
  const preferredModel: ColorModel = mood?.preferredColorModel ?? 'ryb';

  if (!scenarioId) {
    // Fallback ohne Motiv-Auswahl, rein nach Stimmung gerankt
    const baseMoodRules: CompassRecommendation[] = [
      {
        harmonyId: 'analogous',
        suitability: moodId === 'calm-natural' || moodId === 'mystic-cool' ? 3 : 2,
        reason:
          'Benachbarte Farbtöne erzeugen einen ruhigen, natürlichen Bildfluss ohne harte Brüche.',
        recommendedAnchorHue: moodId === 'mystic-cool' ? 212 : 165,
        recommendedSpread: 22,
        recommendedRoleRotation: 0,
        recommendedColorModel: preferredModel,
      },
      {
        harmonyId: 'dual-tone',
        suitability:
          moodId === 'dramatic-cinematic' || moodId === 'mystic-cool' ? 3 : 2,
        reason:
          'Klare Tiefen-/Lichter-Trennung bei sauberen, neutralen Mitteltönen – universell und praxisnah.',
        recommendedAnchorHue: 220,
        recommendedRoleRotation: 0,
        recommendedColorModel: preferredModel,
      },
      {
        harmonyId: 'complementary',
        suitability:
          moodId === 'dramatic-cinematic' || moodId === 'contrast-vivid' ? 3 : 2,
        reason:
          'Direkter Warm-/Kalt-Kontrast für markante Bildspannung und klare Tiefenstaffelung.',
        recommendedAnchorHue: 222,
        recommendedRoleRotation: 0,
        recommendedColorModel: preferredModel,
      },
      {
        harmonyId: 'split-complementary',
        suitability: moodId === 'contrast-vivid' ? 3 : 2,
        reason:
          'Hoher Farbkontrast mit weicheren, differenzierteren Übergängen als beim reinen Komplementär.',
        recommendedAnchorHue: 205,
        recommendedSpread: 26,
        recommendedRoleRotation: 0,
        recommendedColorModel: preferredModel,
      },
    ];
    return baseMoodRules.sort((a, b) => b.suitability - a.suitability);
  }

  const rules = SCENARIO_COMPASS_RULES[scenarioId];

  const scored = rules.map((rule): CompassRecommendation => {
    let score: number = rule.suitability;
    let anchorHue = rule.anchorHue;
    let spread = rule.spread;

    if (moodId === 'calm-natural') {
      if (rule.harmonyId === 'analogous' || rule.harmonyId === 'monochromatic') {
        score = Math.min(3, score + 1);
      }
      if (rule.harmonyId === 'triadic' || rule.harmonyId === 'tetradic') {
        score = Math.max(1, score - 1);
      }
      if (spread !== undefined) {
        spread = Math.max(14, spread - 4);
      }
    } else if (moodId === 'dramatic-cinematic') {
      if (
        rule.harmonyId === 'complementary' ||
        rule.harmonyId === 'dual-tone' ||
        rule.harmonyId === 'split-complementary'
      ) {
        score = Math.min(3, score + 1);
      }
    } else if (moodId === 'mystic-cool') {
      if (
        rule.harmonyId === 'monochromatic' ||
        rule.harmonyId === 'dual-tone' ||
        rule.harmonyId === 'analogous'
      ) {
        score = Math.min(3, score + 1);
      }
      // Ziehe den Anker sanft in den kühlen Bereich, falls sehr warm
      if (anchorHue < 90 || anchorHue > 300) {
        anchorHue = 216;
      }
    } else if (moodId === 'contrast-vivid') {
      if (
        rule.harmonyId === 'triadic' ||
        rule.harmonyId === 'split-complementary' ||
        rule.harmonyId === 'complementary'
      ) {
        score = Math.min(3, score + 1);
      }
      if (spread !== undefined) {
        spread = Math.min(44, spread + 6);
      }
    }

    return {
      harmonyId: rule.harmonyId,
      suitability: Math.max(1, Math.min(3, score)) as 1 | 2 | 3,
      reason: rule.reason,
      recommendedAnchorHue: normalizeHue(anchorHue),
      recommendedSpread: spread,
      recommendedRoleRotation: rule.roleRotation,
      recommendedColorModel: preferredModel,
    };
  });

  return scored.sort((a, b) => b.suitability - a.suitability);
}
