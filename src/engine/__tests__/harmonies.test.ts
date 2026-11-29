import { describe, expect, it } from 'vitest';
import { HARMONY_DEFINITIONS } from '../../data/harmonyDefinitions';
import { MOODS, SCENARIOS } from '../../data/scenarios';
import { WHEEL_ZONES, type ColorModel } from '../../types/color';
import { shortestAngleDelta } from '../colorSpaces';
import {
  adjustSingleWheel,
  computeIdealWheels,
  getWheelDeviation,
  hasAnyDeviation,
  rankHarmoniesForContext,
  resetSingleWheelToHarmony,
  resetWheelsToHarmony,
  rotateAllWheels,
  rotateWheelRoles,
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
