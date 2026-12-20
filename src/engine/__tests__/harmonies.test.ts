import { describe, expect, it } from 'vitest';
import { HARMONY_DEFINITIONS } from '../../data/harmonyDefinitions';
import { MOODS, SCENARIOS } from '../../data/scenarios';
import { WHEEL_ZONES, type ColorModel } from '../../types/color';
import { shortestAngleDelta } from '../colorSpaces';
import {
  ALL_ZONE_SLOT_ORDERS,
  adjustSingleWheel,
  computeIdealWheels,
  computeIdealWheelsForSlotOrder,
  getAnchorHue,
  getAnchorHueForSlotOrder,
  getAnchorZone,
  getAnchorZoneForSlotOrder,
  getWheelDeviation,
  hasAnyDeviation,
  rankHarmoniesForContext,
  resetSingleWheelToHarmony,
  resetWheelsToHarmony,
  roleRotationToSlotOrder,
  rotateAllWheels,
  rotateAllWheelsForSlotOrder,
  rotateWheelRoles,
  swapWheelRoles,
  swapZoneSlotOrder,
  updateSpreadAngle,
  updateSpreadAngleForSlotOrder,
} from '../harmonies';

describe('harmonies – Alle 7 Harmonien (RYB & RGB)', () => {
  const models: ColorModel[] = ['ryb', 'rgb'];

  it('berechnet gültige Lightroom-HSL-Winkel [0, 360) für alle 7 Harmonien in beiden Modi', () => {
    for (const model of models) {
      for (const def of HARMONY_DEFINITIONS) {
        const wheels = computeIdealWheels(def.id, 224, model, def.defaultSpread, 0);
        for (const zone of WHEEL_ZONES) {
          const w = wheels[zone];
          expect(w.hue).toBeGreaterThanOrEqual(0);
          expect(w.hue).toBeLessThan(360);
          expect(w.idealHue).toBe(w.hue);
          expect(w.role603010).toBeDefined();
        }
      }
    }
  });

  it('unterscheidet Komplementär sauber zwischen RYB (Orange) und RGB (geometrisch +180°)', () => {
    const rybWheels = computeIdealWheels('complementary', 228, 'ryb', 0, 0);
    const rgbWheels = computeIdealWheels('complementary', 228, 'rgb', 0, 0);

    expect(rybWheels.shadows.hue).toBe(228);
    expect(rybWheels.highlights.hue).toBe(34);

    expect(rgbWheels.shadows.hue).toBe(228);
    expect(rgbWheels.highlights.hue).toBe(48);
  });

  it('markiert im Dual-Tone-Modus exakt ein Wheel als neutral mit Sättigung 0', () => {
    const wheels = computeIdealWheels('dual-tone', 220, 'ryb', 0, 0);
    expect(wheels.shadows.isNeutral).toBe(false);
    expect(wheels.midtones.isNeutral).toBe(true);
    expect(wheels.midtones.saturationHint).toBe(0);
    expect(wheels.highlights.isNeutral).toBe(false);
  });

  it('wendet den Spreizungswinkel auf Analog, Split-Complementary und Tetradisch an', () => {
    const narrow = computeIdealWheels('analogous', 180, 'rgb', 12, 0);
    const wide = computeIdealWheels('analogous', 180, 'rgb', 40, 0);

    expect(Math.abs(shortestAngleDelta(narrow.shadows.hue, narrow.highlights.hue))).toBe(24);
    expect(Math.abs(shortestAngleDelta(wide.shadows.hue, wide.highlights.hue))).toBe(80);

    const splitNarrow = computeIdealWheels('split-complementary', 200, 'rgb', 15, 0);
    const splitWide = computeIdealWheels('split-complementary', 200, 'rgb', 45, 0);
    expect(
      Math.abs(shortestAngleDelta(splitNarrow.midtones.hue, splitNarrow.highlights.hue))
    ).toBe(30);
    expect(
      Math.abs(shortestAngleDelta(splitWide.midtones.hue, splitWide.highlights.hue))
    ).toBe(90);
  });

  it('berechnet Triadisch im RGB-Modus mit exakten 120°-Abständen', () => {
    const triadic = computeIdealWheels('triadic', 30, 'rgb', 0, 0);
    expect(triadic.shadows.hue).toBe(30);
    expect(triadic.midtones.hue).toBe(150);
    expect(triadic.highlights.hue).toBe(270);
  });
});

describe('harmonies – Fine-Tuning, Ghost Markers & Rollen-Tausch', () => {
  it('verfolgt Abweichungen nach entkoppeltem Verschieben und stellt die Harmonie wieder her', () => {
    const initial = computeIdealWheels('complementary', 228, 'ryb', 0, 0);
    expect(hasAnyDeviation(initial)).toBe(false);

    const adjusted = adjustSingleWheel(initial, 'highlights', initial.highlights.hue + 7);
    expect(hasAnyDeviation(adjusted)).toBe(true);
    expect(getWheelDeviation(adjusted.highlights)).toBe(7);
    expect(getWheelDeviation(adjusted.shadows)).toBe(0);
    expect(adjusted.highlights.idealHue).toBe(initial.highlights.idealHue);

    const resetOne = resetSingleWheelToHarmony(adjusted, 'highlights');
    expect(hasAnyDeviation(resetOne)).toBe(false);

    const adjustedTwo = adjustSingleWheel(
      adjustSingleWheel(initial, 'shadows', 220),
      'highlights',
      42
    );
    expect(hasAnyDeviation(adjustedTwo)).toBe(true);
    const resetAll = resetWheelsToHarmony(adjustedTwo);
    expect(hasAnyDeviation(resetAll)).toBe(false);
    expect(resetAll.shadows.hue).toBe(228);
    expect(resetAll.highlights.hue).toBe(34);
  });

  it('dreht im gekoppelten Modus alle Wheels synchron und bewahrt bestehende Ghost-Abweichungen', () => {
    const initial = computeIdealWheels('triadic', 30, 'rgb', 0, 0);
    const nudged = adjustSingleWheel(initial, 'highlights', 278); // +8° Abweichung

    const rotated = rotateAllWheels(nudged, 15, 'triadic', 'rgb', 0, 0);
    expect(rotated.shadows.idealHue).toBe(45);
    expect(rotated.shadows.hue).toBe(45);
    expect(rotated.midtones.hue).toBe(165);
    expect(rotated.highlights.idealHue).toBe(285);
    expect(rotated.highlights.hue).toBe(293);
    expect(getWheelDeviation(rotated.highlights)).toBe(8);
  });

  it('tauscht die Rollen zyklisch durch und nimmt Neutral-Flags sauber mit', () => {
    const dual = computeIdealWheels('dual-tone', 220, 'ryb', 0, 0);
    expect(dual.midtones.isNeutral).toBe(true);

    const rot1 = rotateWheelRoles(dual);
    expect(rot1.highlights.isNeutral).toBe(true);
    expect(rot1.shadows.hue).toBe(dual.highlights.hue);
    expect(rot1.midtones.hue).toBe(dual.shadows.hue);

    const rot2 = rotateWheelRoles(rot1);
    expect(rot2.shadows.isNeutral).toBe(true);

    const rot3 = rotateWheelRoles(rot2);
    expect(rot3.midtones.isNeutral).toBe(true);
    expect(rot3.shadows.hue).toBe(dual.shadows.hue);
    expect(rot3.highlights.hue).toBe(dual.highlights.hue);
  });
});

describe('harmonies – Harmonie-Kompass Ranking', () => {
  it('liefert für alle Motiv-/Stimmungskombinationen absteigend sortierte Empfehlungen', () => {
    for (const scenario of SCENARIOS) {
      for (const mood of MOODS) {
        const recs = rankHarmoniesForContext(scenario.id, mood.id);
        expect(recs.length).toBeGreaterThanOrEqual(3);
        for (let i = 1; i < recs.length; i++) {
          expect(recs[i - 1]!.suitability).toBeGreaterThanOrEqual(recs[i]!.suitability);
        }
        expect(recs[0]!.reason.length).toBeGreaterThan(15);
      }
    }
  });

  it('liefert auch ohne Motiv-Auswahl sinnvolle Empfehlungen', () => {
    const recs = rankHarmoniesForContext(undefined, 'dramatic-cinematic');
    expect(recs.length).toBeGreaterThanOrEqual(3);
    expect(recs[0]!.suitability).toBe(3);
  });
});

describe('harmonies – Regression: Stabiler Basis-Anker bei Winkel-Spreizung, Modell- & Harmoniewechsel', () => {
  it('hält bei Analog den Mittelpunkt-Anker über mehrfache spreadAngle-Änderungen (24° → 25° → 27° → 23° → 24°) exakt stabil', () => {
    const models: ColorModel[] = ['ryb', 'rgb'];
    const steps = [25, 27, 23, 24];

    for (const model of models) {
      const initial = computeIdealWheels('analogous', 171, model, 24, 0);
      expect(initial.midtones.hue).toBe(171);

      let current = initial;
      for (const nextSpread of steps) {
        current = updateSpreadAngle(current, 'analogous', model, nextSpread, 0);
        // Zentraler 0°-Anker (Mitteltöne) darf sich keinen einzigen Grad verschieben
        expect(current.midtones.hue).toBe(171);
        expect(current.midtones.idealHue).toBe(171);
        expect(getAnchorHue(current, 'analogous', 0)).toBe(171);
      }

      // Bei Rückkehr auf 24° müssen exakt dieselben Winkel wie zu Beginn entstehen
      expect(current.shadows.hue).toBe(initial.shadows.hue);
      expect(current.midtones.hue).toBe(initial.midtones.hue);
      expect(current.highlights.hue).toBe(initial.highlights.hue);
    }
  });

  it('hält bei Analog, Split-Complementary und Tetradisch den 0°-Basis-Anker auch nach «Rollen tauschen» stabil', () => {
    const spreadHarmonies = [
      { id: 'analogous' as const, start: 24, steps: [25, 27, 23, 24] },
      { id: 'split-complementary' as const, start: 26, steps: [28, 34, 20, 26] },
      { id: 'tetradic' as const, start: 34, steps: [36, 48, 22, 34] },
    ];
    const models: ColorModel[] = ['ryb', 'rgb'];

    for (const { id, start, steps } of spreadHarmonies) {
      for (const model of models) {
        let wheels = computeIdealWheels(id, 171, model, start, 0);

        for (let rot = 0; rot < 3; rot++) {
          const baseline = wheels;
          const anchorZone = getAnchorZone(id, rot);
          expect(baseline[anchorZone].hue).toBe(171);

          let current = baseline;
          for (const nextSpread of steps) {
            current = updateSpreadAngle(current, id, model, nextSpread, rot);
            expect(current[anchorZone].hue).toBe(171);
            expect(current[anchorZone].idealHue).toBe(171);
          }

          // Rückkehr auf Start-Spreizung reproduziert exakt die ursprünglichen Winkel
          expect(current.shadows.hue).toBe(baseline.shadows.hue);
          expect(current.midtones.hue).toBe(baseline.midtones.hue);
          expect(current.highlights.hue).toBe(baseline.highlights.hue);

          // Nächste Rollen-Rotation für den nächsten Durchlauf
          wheels = rotateWheelRoles(current);
        }
      }
    }
  });

  it('bewahrt den stabilen Basis-Anker bei RYB ↔ RGB Umschaltung und Harmonie-Wechseln', () => {
    // Start in Analog (Anker liegt bei roleRotation = 0 in den Mitteltönen)
    const start = computeIdealWheels('analogous', 171, 'ryb', 24, 0);

    // RYB -> RGB -> RYB
    const anchorToRgb = getAnchorHue(start, 'analogous', 0);
    const inRgb = computeIdealWheels('analogous', anchorToRgb, 'rgb', 24, 0);
    expect(inRgb.midtones.hue).toBe(171);

    const anchorBackRyb = getAnchorHue(inRgb, 'analogous', 0);
    const backRyb = computeIdealWheels('analogous', anchorBackRyb, 'ryb', 24, 0);
    expect(backRyb.shadows.hue).toBe(start.shadows.hue);
    expect(backRyb.midtones.hue).toBe(start.midtones.hue);
    expect(backRyb.highlights.hue).toBe(start.highlights.hue);

    // Harmonie-Wechsel: Analog -> Split-Complementary -> Tetradisch -> Analog
    const split = computeIdealWheels(
      'split-complementary',
      getAnchorHue(backRyb, 'analogous', 0),
      'ryb',
      26,
      0
    );
    expect(split.shadows.hue).toBe(171);

    const tetradic = computeIdealWheels(
      'tetradic',
      getAnchorHue(split, 'split-complementary', 0),
      'ryb',
      34,
      0
    );
    expect(tetradic.shadows.hue).toBe(171);

    const backAnalog = computeIdealWheels(
      'analogous',
      getAnchorHue(tetradic, 'tetradic', 0),
      'ryb',
      24,
      0
    );
    expect(backAnalog.shadows.hue).toBe(start.shadows.hue);
    expect(backAnalog.midtones.hue).toBe(171);
    expect(backAnalog.highlights.hue).toBe(start.highlights.hue);
  });

  it('dreht Analog im gekoppelten Modus exakt um deltaDeg ohne Sprung auf den -spread-Handle', () => {
    const initial = computeIdealWheels('analogous', 171, 'rgb', 24, 0);
    const rotated = rotateAllWheels(initial, 1, 'analogous', 'rgb', 24, 0);

    expect(rotated.shadows.hue).toBe(148);
    expect(rotated.midtones.hue).toBe(172);
    expect(rotated.highlights.hue).toBe(196);

    // Auch nach Rollen-Tausch (roleRotation = 1 -> Anker liegt in den Lichtern)
    const roleSwapped = rotateWheelRoles(initial);
    const rotatedSwapped = rotateAllWheels(
      roleSwapped,
      5,
      'analogous',
      'rgb',
      24,
      1
    );
    expect(rotatedSwapped.highlights.hue).toBe(176);
    expect(rotatedSwapped.midtones.hue).toBe(152);
    expect(rotatedSwapped.shadows.hue).toBe(200);
  });
});

describe('harmonies – v2: Gezielter Einzel-Zonen-Tausch (swapWheelRoles) & 6 Permutationen', () => {
  it('vertauscht alle 3 Zonen-Paare (T↔M, M↔L, T↔L) sauber inkl. hue, idealHue, saturationHint, isNeutral und role603010', () => {
    const initial = computeIdealWheels('split-complementary', 210, 'ryb', 26, 0);
    const nudged = adjustSingleWheel(initial, 'shadows', 217);

    // T ↔ M
    const tm = swapWheelRoles(nudged, 'shadows', 'midtones');
    expect(tm.shadows).toEqual(nudged.midtones);
    expect(tm.midtones).toEqual(nudged.shadows);
    expect(tm.highlights).toEqual(nudged.highlights);
    // Doppelter Tausch ist exakt reversibel
    expect(swapWheelRoles(tm, 'shadows', 'midtones')).toEqual(nudged);

    // M ↔ L
    const ml = swapWheelRoles(nudged, 'midtones', 'highlights');
    expect(ml.midtones).toEqual(nudged.highlights);
    expect(ml.highlights).toEqual(nudged.midtones);
    expect(ml.shadows).toEqual(nudged.shadows);

    // T ↔ L
    const tl = swapWheelRoles(nudged, 'shadows', 'highlights');
    expect(tl.shadows).toEqual(nudged.highlights);
    expect(tl.highlights).toEqual(nudged.shadows);
    expect(tl.midtones).toEqual(nudged.midtones);

    // Identische Zone gibt unveränderte Kopie zurück
    expect(swapWheelRoles(nudged, 'shadows', 'shadows')).toEqual(nudged);
  });

  it('nimmt im Dual-Tone-Modus das isNeutral-Flag und role603010 exakt mit', () => {
    const dual = computeIdealWheels('dual-tone', 220, 'ryb', 0, 0);
    expect(dual.midtones.isNeutral).toBe(true);
    expect(dual.midtones.saturationHint).toBe(0);

    // M ↔ L: Lichter werden neutral, Mitteltöne übernehmen den warmen Lichter-Winkel
    const ml = swapWheelRoles(dual, 'midtones', 'highlights');
    expect(ml.highlights.isNeutral).toBe(true);
    expect(ml.highlights.saturationHint).toBe(0);
    expect(ml.highlights.role603010).toBe(dual.midtones.role603010);
    expect(ml.midtones.isNeutral).toBe(false);
    expect(ml.midtones.hue).toBe(dual.highlights.hue);
    expect(ml.midtones.role603010).toBe(dual.highlights.role603010);
    expect(ml.shadows).toEqual(dual.shadows);

    // T ↔ L auf dem Ausgangs-Dual-Tone: Mitteltöne bleiben neutral, T und L tauschen
    const tl = swapWheelRoles(dual, 'shadows', 'highlights');
    expect(tl.midtones.isNeutral).toBe(true);
    expect(tl.shadows.hue).toBe(dual.highlights.hue);
    expect(tl.highlights.hue).toBe(dual.shadows.hue);
  });

  it('erzeugt über computeIdealWheelsForSlotOrder alle 6 eindeutigen Permutationen für Analog', () => {
    const signatures = new Set<string>();
    for (const order of ALL_ZONE_SLOT_ORDERS) {
      const w = computeIdealWheelsForSlotOrder('analogous', 180, 'rgb', 24, order);
      signatures.add(`${w.shadows.hue}-${w.midtones.hue}-${w.highlights.hue}`);
    }
    expect(signatures.size).toBe(6);
  });

  it('bewahrt nach nicht-zyklischem Einzel-Zonen-Tausch die exakte Permutation beim Drehen und Spreizen', () => {
    // Analog Start [0, 1, 2]: T=156, M=180 (Anker), L=204
    let order = roleRotationToSlotOrder(0);
    let wheels = computeIdealWheelsForSlotOrder('analogous', 180, 'rgb', 24, order);

    // T ↔ M -> [1, 0, 2] (nicht-zyklisch! Anker wandert in Tiefen)
    order = swapZoneSlotOrder(order, 'shadows', 'midtones');
    wheels = swapWheelRoles(wheels, 'shadows', 'midtones');
    expect(order).toEqual([1, 0, 2]);
    expect(getAnchorZoneForSlotOrder('analogous', order)).toBe('shadows');
    expect(getAnchorHueForSlotOrder(wheels, 'analogous', order)).toBe(180);

    // Gekoppeltes Drehen um +10° hält die nicht-zyklische T/M/L-Zuordnung exakt aufrecht
    const rotated = rotateAllWheelsForSlotOrder(
      wheels,
      10,
      'analogous',
      'rgb',
      24,
      order
    );
    expect(rotated.shadows.hue).toBe(190);
    expect(rotated.midtones.hue).toBe(166);
    expect(rotated.highlights.hue).toBe(214);

    // Spreizung ändern hält Anker (Tiefen = 190°) stabil und spreizt M/L symmetrisch
    const spreadUpdated = updateSpreadAngleForSlotOrder(
      rotated,
      'analogous',
      'rgb',
      30,
      order
    );
    expect(spreadUpdated.shadows.hue).toBe(190);
    expect(spreadUpdated.midtones.hue).toBe(160);
    expect(spreadUpdated.highlights.hue).toBe(220);

    // Dual-Tone T ↔ L (nicht-zyklisch [2, 1, 0]): Mitteltöne bleiben neutral beim Drehen
    let dualOrder = roleRotationToSlotOrder(0);
    let dualWheels = computeIdealWheelsForSlotOrder('dual-tone', 220, 'rgb', 0, dualOrder);
    dualOrder = swapZoneSlotOrder(dualOrder, 'shadows', 'highlights');
    dualWheels = swapWheelRoles(dualWheels, 'shadows', 'highlights');
    expect(dualOrder).toEqual([2, 1, 0]);
    const dualRotated = rotateAllWheelsForSlotOrder(
      dualWheels,
      15,
      'dual-tone',
      'rgb',
      0,
      dualOrder
    );
    expect(dualRotated.midtones.isNeutral).toBe(true);
    expect(dualRotated.highlights.hue).toBe(235);
    expect(dualRotated.shadows.hue).toBe(55);
  });
});
