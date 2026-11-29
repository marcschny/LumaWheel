import { describe, expect, it } from 'vitest';
import {
  getHueColorName,
  hslToHex,
  hslToRgb,
  normalizeHue,
  rgbHueToRybHue,
  roundHue,
  rybHueToRgbHue,
  shortestAngleDelta,
  wheelToSwatchHex,
} from '../colorSpaces';
import { shiftHueInModel } from '../harmonies';

describe('colorSpaces – Winkel-Hilfsfunktionen', () => {
  it('normalisiert beliebige Winkel exakt in [0, 360)', () => {
    expect(normalizeHue(0)).toBe(0);
    expect(normalizeHue(360)).toBe(0);
    expect(normalizeHue(-1)).toBe(359);
    expect(normalizeHue(-360)).toBe(0);
    expect(normalizeHue(725)).toBe(5);
    expect(Object.is(normalizeHue(-0), 0)).toBe(true);
  });

  it('rundet auf ganze Lightroom-Gradzahlen [0, 359]', () => {
    expect(roundHue(359.6)).toBe(0);
    expect(roundHue(218.4)).toBe(218);
    expect(roundHue(-0.4)).toBe(0);
  });

  it('berechnet die kürzeste vorzeichenbehaftete Winkeldifferenz über 0°/360°', () => {
    expect(shortestAngleDelta(355, 5)).toBe(10);
    expect(shortestAngleDelta(5, 355)).toBe(-10);
    expect(shortestAngleDelta(120, 120)).toBe(0);
    expect(shortestAngleDelta(0, 180)).toBe(180);
    expect(shortestAngleDelta(210, 217)).toBe(7);
  });
});

describe('colorSpaces – Glattes RYB ↔ RGB Mapping', () => {
  it('trifft alle kalibrierten Stützstellen exakt', () => {
    expect(rybHueToRgbHue(0)).toBeCloseTo(0, 5);
    expect(rybHueToRgbHue(60)).toBeCloseTo(34, 5);
    expect(rybHueToRgbHue(120)).toBeCloseTo(60, 5);
    expect(rybHueToRgbHue(180)).toBeCloseTo(120, 5);
    expect(rybHueToRgbHue(240)).toBeCloseTo(228, 5);
    expect(rybHueToRgbHue(300)).toBeCloseTo(286, 5);
  });

  it('ist über den gesamten 360°-Kreis streng monoton und sprungfrei', () => {
    let prev = rybHueToRgbHue(0);
    for (let deg = 1; deg < 360; deg += 1) {
      const curr = rybHueToRgbHue(deg);
      const step = curr - prev;
      expect(step).toBeGreaterThan(0.2);
      expect(step).toBeLessThan(2.6);
      prev = curr;
    }
    // Stetiger Übergang über 359° -> 0°
    const wrapStep = shortestAngleDelta(rybHueToRgbHue(359), rybHueToRgbHue(0));
    expect(wrapStep).toBeGreaterThan(0.2);
    expect(wrapStep).toBeLessThan(2.6);
  });

  it('ist präzise invertierbar (RYB -> RGB -> RYB und RGB -> RYB -> RGB)', () => {
    for (let deg = 0; deg < 360; deg += 5) {
      const rgb = rybHueToRgbHue(deg);
      const backToRyb = rgbHueToRybHue(rgb);
      expect(Math.abs(shortestAngleDelta(deg, backToRyb))).toBeLessThan(0.01);

      const ryb = rgbHueToRybHue(deg);
      const backToRgb = rybHueToRgbHue(ryb);
      expect(Math.abs(shortestAngleDelta(deg, backToRgb))).toBeLessThan(0.01);
    }
  });

  it('liefert im RYB-Modus gegenüber von Blau (220°–240°) cinematisches Orange (25°–40°)', () => {
    for (const blueHue of [220, 228, 235, 240]) {
      const complement = shiftHueInModel(blueHue, 180, 'ryb');
      expect(complement).toBeGreaterThanOrEqual(25);
      expect(complement).toBeLessThanOrEqual(40);
    }
  });
});

describe('colorSpaces – HSL-Umrechnung & Hilfsfunktionen', () => {
  it('wandelt Primärfarben korrekt in sRGB und Hex um', () => {
    expect(hslToRgb(0, 100, 50)).toEqual({ r: 255, g: 0, b: 0 });
    expect(hslToRgb(120, 100, 50)).toEqual({ r: 0, g: 255, b: 0 });
    expect(hslToRgb(240, 100, 50)).toEqual({ r: 0, g: 0, b: 255 });
    expect(hslToHex(0, 100, 50)).toBe('#ff0000');
  });

  it('liefert neutrales Grau für ein deaktiviertes Dual-Tone-Wheel', () => {
    expect(wheelToSwatchHex(220, 0, 'midtones', true)).toBe('#2F2F2F');
    expect(wheelToSwatchHex(220, 18, 'shadows', false)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('ordnet Lightroom-Winkeln sinnvolle deutsche Farbbezeichnungen zu', () => {
    expect(getHueColorName(0)).toBe('Rot');
    expect(getHueColorName(34)).toBe('Orange');
    expect(getHueColorName(130)).toBe('Grün');
    expect(getHueColorName(230)).toBe('Blau');
  });
});
