import { describe, expect, it } from 'vitest';
import {
  computeSoftZoneWeights,
  hslToRgb,
  rec709Luminance,
  shortestAngleDelta,
} from '../colorSpaces';
import {
  analyzeImagePixels,
  buildZonePreviewPixels,
  computeDownscaledDimensions,
} from '../imageAnalyzer';

function createSplitToneTestImage(
  shadowHue: number,
  midHue: number | null,
  highlightHue: number,
  size = 36
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const sRgb = hslToRgb(shadowHue, 70, 22);
  const mRgb = midHue === null ? { r: 128, g: 128, b: 128 } : hslToRgb(midHue, 45, 50);
  const hRgb = hslToRgb(highlightHue, 70, 78);

  for (let y = 0; y < size; y++) {
    const rgb = y < size / 3 ? sRgb : y < (2 * size) / 3 ? mRgb : hRgb;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      rgba[idx] = rgb.r;
      rgba[idx + 1] = rgb.g;
      rgba[idx + 2] = rgb.b;
      rgba[idx + 3] = 255;
    }
  }
  return { rgba, width: size, height: size };
}

describe('imageAnalyzer engine', () => {
  it('berechnet Downscaling auf maximal 500 px lange Kante ohne Upscaling', () => {
    expect(computeDownscaledDimensions(4000, 3000, 500)).toEqual({
      width: 500,
      height: 375,
    });
    expect(computeDownscaledDimensions(1500, 3000, 500)).toEqual({
      width: 250,
      height: 500,
    });
    expect(computeDownscaledDimensions(320, 240, 500)).toEqual({
      width: 320,
      height: 240,
    });
  });

  it('nutzt Rec.-709-Luminanz und normierte weiche Zonen-Übergänge', () => {
    // Reines Grün hat höhere Rec.-709-Luminanz als reines Blau
    const greenY = rec709Luminance(0, 255, 0);
    const blueY = rec709Luminance(0, 0, 255);
    expect(greenY).toBeCloseTo(0.7152, 3);
    expect(blueY).toBeCloseTo(0.0722, 3);

    for (const y of [0, 0.15, 0.35, 0.5, 0.65, 0.85, 1]) {
      const w = computeSoftZoneWeights(y);
      expect(w.shadows + w.midtones + w.highlights).toBeCloseTo(1, 5);
    }

    expect(computeSoftZoneWeights(0.1).shadows).toBeGreaterThan(0.95);
    expect(computeSoftZoneWeights(0.5).midtones).toBeGreaterThan(0.95);
    expect(computeSoftZoneWeights(0.9).highlights).toBeGreaterThan(0.95);
  });

  it('extrahiert exakte Zonen-Centroids, Vektorskop-Bins und Zielwerte für ein Teal-&-Orange-Referenzbild', () => {
    // Tiefen: Blau 215°, Mitteltöne: Neutral, Lichter: Orange 34°
    const { rgba, width, height } = createSplitToneTestImage(215, null, 34);
    const result = analyzeImagePixels(rgba, width, height, 'ryb');

    expect(result.vectorscopeBins.length).toBeGreaterThan(0);
    expect(result.zoneStats.shadows.isNeutral).toBe(false);
    expect(
      Math.abs(shortestAngleDelta(result.zoneStats.shadows.meanHue, 215))
    ).toBeLessThan(8);

    expect(result.zoneStats.midtones.isNeutral).toBe(true);

    expect(result.zoneStats.highlights.isNeutral).toBe(false);
    expect(
      Math.abs(shortestAngleDelta(result.zoneStats.highlights.meanHue, 34))
    ).toBeLessThan(8);

    // Centroid-Koordinaten nutzen exakt 0° = +X, CCW (wie ColorWheel)
    // 34° liegt im 1. Quadranten (+X, +Y); 215° liegt im 3. Quadranten (-X, -Y)
    expect(result.zoneStats.highlights.centroidX).toBeGreaterThan(0);
    expect(result.zoneStats.highlights.centroidY).toBeGreaterThan(0);
    expect(result.zoneStats.shadows.centroidX).toBeLessThan(0);
    expect(result.zoneStats.shadows.centroidY).toBeLessThan(0);

    // Modus 1: 3 gültige Harmonie-Vorschläge
    expect(result.suggestions).toHaveLength(3);
    for (const s of result.suggestions) {
      expect(s.reason.length).toBeGreaterThan(10);
      expect(s.wheels.shadows.hue).toBeGreaterThanOrEqual(0);
      expect(s.wheels.shadows.hue).toBeLessThan(360);
    }

    // Modus 2: Referenzfoto-Entschlüsselung
    const ref = result.referenceDecode;
    expect(ref.disclaimer).toContain('Zielwerte');
    expect(ref.disclaimer).toContain('RAW');
    expect(ref.wheels.midtones.isNeutral).toBe(true);
    expect(
      Math.abs(shortestAngleDelta(ref.wheels.shadows.hue, 215))
    ).toBeLessThan(8);
    expect(
      Math.abs(shortestAngleDelta(ref.wheels.highlights.hue, 34))
    ).toBeLessThan(8);
  });

  it('unterscheidet geringe und hohe Farbstreuung zuverlässig', () => {
    // Geringe Streuung: einheitliches Waldgrün
    const lowImg = createSplitToneTestImage(135, 140, 145);
    const lowRes = analyzeImagePixels(lowImg.rgba, lowImg.width, lowImg.height, 'ryb');
    expect(lowRes.spreadCategory).toBe('low');

    // Hohe Streuung: 6 verschiedene gesättigte Sektoren rund um den Farbkreis
    const size = 36;
    const highRgba = new Uint8ClampedArray(size * size * 4);
    const hues = [0, 60, 120, 180, 240, 300];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const hue = hues[Math.floor((x / size) * hues.length)]!;
        const rgb = hslToRgb(hue, 80, 50);
        const idx = (y * size + x) * 4;
        highRgba[idx] = rgb.r;
        highRgba[idx + 1] = rgb.g;
        highRgba[idx + 2] = rgb.b;
        highRgba[idx + 3] = 255;
      }
    }
    const highRes = analyzeImagePixels(highRgba, size, size, 'ryb');
    expect(highRes.spreadCategory).toBe('high');
    expect(highRes.hueSpreadScore).toBeGreaterThan(lowRes.hueSpreadScore);
  });

  it('färbt in der Zonen-Falschfarben-Maske Tiefen blau, Lichter amber und lässt Mitteltöne neutral', () => {
    const rgba = new Uint8ClampedArray([
      // Pixel 0: Tiefen (dunkelgrau 30)
      30, 30, 30, 255,
      // Pixel 1: Mitteltöne (neutralgrau 128)
      128, 128, 128, 255,
      // Pixel 2: Lichter (hellgrau 225)
      225, 225, 225, 255,
    ]);

    const preview = buildZonePreviewPixels(rgba, 3, 1);

    // Tiefen: Blaukanal deutlich über Rotkanal
    expect(preview[2]!).toBeGreaterThan(preview[0]! + 30);

    // Mitteltöne: praktisch unverändertes Original
    expect(preview[4]).toBe(128);
    expect(preview[5]).toBe(128);
    expect(preview[6]).toBe(128);

    // Lichter: Amber/Gelb -> Rotkanal deutlich über Blaukanal
    expect(preview[8]!).toBeGreaterThan(preview[10]! + 30);
  });

  it('v2: berechnet das 8-Kanal-Farbspektrum inkl. Rot-Übergang (345°–15°) und Ausschluss neutraler Grauflächen', () => {
    // 1/3 Rot bei 355°, 1/3 Rot bei 5°, 1/3 neutrales Grau (darf nicht als Rot gezählt werden!)
    const size = 30;
    const rgba = new Uint8ClampedArray(size * size * 4);
    const redLeft = hslToRgb(355, 75, 45);
    const redRight = hslToRgb(5, 75, 45);

    for (let y = 0; y < size; y++) {
      const rgb =
        y < 10
          ? redLeft
          : y < 20
            ? redRight
            : { r: 128, g: 128, b: 128 };
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        rgba[idx] = rgb.r;
        rgba[idx + 1] = rgb.g;
        rgba[idx + 2] = rgb.b;
        rgba[idx + 3] = 255;
      }
    }

    const res = analyzeImagePixels(rgba, size, size, 'ryb');
    expect(res.channelStats).toHaveLength(8);
    expect(res.channelStats.map((c) => c.label)).toEqual([
      'Rot',
      'Orange',
      'Gelb',
      'Grün',
      'Aquamarin',
      'Blau',
      'Lila',
      'Magenta',
    ]);

    const red = res.channelStats.find((c) => c.id === 'red')!;
    expect(red.pixelShare).toBeCloseTo(2 / 3, 2);
    expect(red.chromaticShare).toBeCloseTo(1, 2);
    // Zirkulärer Mittelwert von 355° und 5° liegt bei ~0° (nicht bei 180°!)
    expect(Math.abs(shortestAngleDelta(red.meanHue, 0))).toBeLessThan(3);
    expect(
      red.zoneShares.shadows + red.zoneShares.midtones + red.zoneShares.highlights
    ).toBeCloseTo(1, 2);

    // Reines Neutralgrau-Bild darf keinen Kanal füllen
    const grayRgba = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 0; i < 16 * 16; i++) {
      grayRgba[i * 4] = 120;
      grayRgba[i * 4 + 1] = 120;
      grayRgba[i * 4 + 2] = 120;
      grayRgba[i * 4 + 3] = 255;
    }
    const grayRes = analyzeImagePixels(grayRgba, 16, 16, 'ryb');
    for (const ch of grayRes.channelStats) {
      expect(ch.pixelShare).toBe(0);
      expect(ch.chromaticShare).toBe(0);
    }
  });

  it('v2: berechnet das Rec.-709-Luminanz-Histogramm mit 32 Bins, Clipping-Anteilen und Perzentilen', () => {
    const size = 20;
    const rgba = new Uint8ClampedArray(size * size * 4);
    // 25 % Schwarz (luma 0), 50 % Mittelgrau (~50 %), 25 % Weiss (luma 1)
    for (let y = 0; y < size; y++) {
      const val = y < 5 ? 2 : y < 15 ? 128 : 253;
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        rgba[idx] = val;
        rgba[idx + 1] = val;
        rgba[idx + 2] = val;
        rgba[idx + 3] = 255;
      }
    }

    const res = analyzeImagePixels(rgba, size, size, 'ryb');
    const hist = res.luminanceHistogram;

    expect(hist.bins).toHaveLength(32);
    const binSum = hist.bins.reduce((acc, v) => acc + v, 0);
    expect(binSum).toBeCloseTo(1, 2);
    expect(hist.blackClippingShare).toBeCloseTo(0.25, 2);
    expect(hist.whiteClippingShare).toBeCloseTo(0.25, 2);
    expect(hist.p05).toBeLessThanOrEqual(hist.p50);
    expect(hist.p50).toBeLessThanOrEqual(hist.p95);
    expect(hist.p50).toBeGreaterThanOrEqual(45);
    expect(hist.p50).toBeLessThanOrEqual(55);
    expect(hist.dynamicSpread).toBe(hist.p95 - hist.p05);
    expect(
      hist.zoneAreaShares.shadows +
        hist.zoneAreaShares.midtones +
        hist.zoneAreaShares.highlights
    ).toBeCloseTo(1, 2);
  });

  it('v2: erfasst dunkles, gedämpftes Tannen-/Waldgrün sauber im Grün-Kanal ohne Tiefschwarz zu verrauschen', () => {
    const size = 20;
    const rgba = new Uint8ClampedArray(size * size * 4);
    // 50 % dunkles, gedämpftes Waldgrün (RGB ~24, 38, 26 -> luma ~0.13, sat ~22 %, chroma ~0.055)
    // 50 % tiefes Schwarz (RGB 2, 3, 2 -> luma < 0.03, muss ausgeschlossen bleiben)
    for (let y = 0; y < size; y++) {
      const rgb = y < 10 ? { r: 24, g: 38, b: 26 } : { r: 2, g: 3, b: 2 };
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        rgba[idx] = rgb.r;
        rgba[idx + 1] = rgb.g;
        rgba[idx + 2] = rgb.b;
        rgba[idx + 3] = 255;
      }
    }

    const res = analyzeImagePixels(rgba, size, size, 'ryb');
    const green = res.channelStats.find((c) => c.id === 'green')!;
    expect(green.pixelShare).toBeCloseTo(0.5, 2);
    expect(green.chromaticShare).toBeGreaterThan(0.9);
    expect(res.dominantHue).toBeDefined();
  });
});
