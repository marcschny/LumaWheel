import { describe, expect, it } from 'vitest';
import {
  analyzeWhiteBalance,
  applyVirtualWhiteBalance,
} from '../whiteBalance';

/**
 * Hilfsfunktion: erzeugt einen synthetischen 3-Zonen-RGBA-Puffer (Tiefen, Mitteltöne, Lichter)
 * mit optionalem globalem Kanal-Multiplikator für realistische Farbstich-Tests.
 */
function createThreeZoneImage(
  rScale: number,
  gScale: number,
  bScale: number,
  size = 30
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const rgba = new Uint8ClampedArray(size * size * 4);
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

  for (let y = 0; y < size; y++) {
    // 3 horizontale Bänder: Tiefen (52), Mitteltöne (132), Lichter (206)
    const base = y < size / 3 ? 52 : y < (2 * size) / 3 ? 132 : 206;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      rgba[idx] = clampByte(base * rScale);
      rgba[idx + 1] = clampByte(base * gScale);
      rgba[idx + 2] = clampByte(base * bScale);
      rgba[idx + 3] = 255;
    }
  }
  return { rgba, width: size, height: size };
}

describe('whiteBalance engine', () => {
  it('erkennt ein farbneutrales 3-Zonen-Bild als neutral ohne Farbstich', () => {
    const { rgba, width, height } = createThreeZoneImage(1, 1, 1);
    const report = analyzeWhiteBalance(rgba, width, height);

    expect(report.hasColorCast).toBe(false);
    expect(report.severity).toBe('neutral');
    expect(Math.abs(report.temperatureShift)).toBeLessThan(0.05);
    expect(Math.abs(report.tintShift)).toBeLessThan(0.05);
    expect(report.gains).toEqual({ r: 1, g: 1, b: 1 });
    expect(report.summary).not.toMatch(/K\b|Kelvin/i);
  });

  it('erkennt einen globalen Warmstich (Gelb/Orange) und reduziert ihn virtuell deutlich', () => {
    const { rgba, width, height } = createThreeZoneImage(1.16, 1.04, 0.78);
    const originalCopy = new Uint8ClampedArray(rgba);

    const before = analyzeWhiteBalance(rgba, width, height);
    expect(before.hasColorCast).toBe(true);
    expect(before.temperatureShift).toBeGreaterThan(0.2);
    expect(before.temperatureLabel).toContain('wärmer');

    const corrected = applyVirtualWhiteBalance(rgba, before.gains);
    // Original-Puffer darf nicht mutiert werden
    expect(rgba).toEqual(originalCopy);

    const after = analyzeWhiteBalance(corrected, width, height);
    expect(Math.abs(after.temperatureShift)).toBeLessThan(
      Math.abs(before.temperatureShift) * 0.25
    );
    expect(after.hasColorCast).toBe(false);
  });

  it('erkennt einen globalen Kaltstich (Blau) und neutralisiert ihn virtuell', () => {
    const { rgba, width, height } = createThreeZoneImage(0.8, 0.96, 1.18);
    const before = analyzeWhiteBalance(rgba, width, height);

    expect(before.hasColorCast).toBe(true);
    expect(before.temperatureShift).toBeLessThan(-0.2);
    expect(before.temperatureLabel).toContain('kühler');

    const corrected = applyVirtualWhiteBalance(rgba, before.gains);
    const after = analyzeWhiteBalance(corrected, width, height);
    expect(Math.abs(after.temperatureShift)).toBeLessThan(
      Math.abs(before.temperatureShift) * 0.25
    );
  });

  it('erkennt Grünstich und Magentastich auf der Tonungs-Achse', () => {
    const greenImg = createThreeZoneImage(0.92, 1.16, 0.92);
    const greenReport = analyzeWhiteBalance(
      greenImg.rgba,
      greenImg.width,
      greenImg.height
    );
    expect(greenReport.hasColorCast).toBe(true);
    expect(greenReport.tintShift).toBeLessThan(-0.18);
    expect(greenReport.tintLabel).toContain('Grün');

    const greenFixed = applyVirtualWhiteBalance(greenImg.rgba, greenReport.gains);
    const greenAfter = analyzeWhiteBalance(
      greenFixed,
      greenImg.width,
      greenImg.height
    );
    expect(Math.abs(greenAfter.tintShift)).toBeLessThan(
      Math.abs(greenReport.tintShift) * 0.3
    );

    const magentaImg = createThreeZoneImage(1.12, 0.86, 1.12);
    const magentaReport = analyzeWhiteBalance(
      magentaImg.rgba,
      magentaImg.width,
      magentaImg.height
    );
    expect(magentaReport.hasColorCast).toBe(true);
    expect(magentaReport.tintShift).toBeGreaterThan(0.18);
    expect(magentaReport.tintLabel).toContain('Magenta');

    const magentaFixed = applyVirtualWhiteBalance(
      magentaImg.rgba,
      magentaReport.gains
    );
    const magentaAfter = analyzeWhiteBalance(
      magentaFixed,
      magentaImg.width,
      magentaImg.height
    );
    expect(Math.abs(magentaAfter.tintShift)).toBeLessThan(
      Math.abs(magentaReport.tintShift) * 0.3
    );
  });

  it('meldet ein bewusstes Split-Toning (kühle Tiefen + warme Lichter) nicht fälschlich als globalen Farbstich', () => {
    const size = 30;
    const rgba = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        if (y < size / 3) {
          // Kühle blaue Tiefen
          rgba[idx] = 36;
          rgba[idx + 1] = 54;
          rgba[idx + 2] = 76;
        } else if (y < (2 * size) / 3) {
          // Neutrale Mitteltöne
          rgba[idx] = 128;
          rgba[idx + 1] = 128;
          rgba[idx + 2] = 128;
        } else {
          // Warme goldene Lichter
          rgba[idx] = 224;
          rgba[idx + 1] = 198;
          rgba[idx + 2] = 154;
        }
        rgba[idx + 3] = 255;
      }
    }

    const report = analyzeWhiteBalance(rgba, size, size);
    expect(report.hasColorCast).toBe(false);
    expect(report.severity).toBe('neutral');
  });

  it('dämpft einzelne knallbunte Ausreisser-Objekte vor neutralem Hintergrund', () => {
    const size = 40;
    const rgba = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        // 15 % hochgesättigtes Rot-Schild, 85 % neutrales Grau
        if (x < 12 && y < 20) {
          rgba[idx] = 240;
          rgba[idx + 1] = 20;
          rgba[idx + 2] = 20;
        } else {
          rgba[idx] = 130;
          rgba[idx + 1] = 130;
          rgba[idx + 2] = 130;
        }
        rgba[idx + 3] = 255;
      }
    }

    const report = analyzeWhiteBalance(rgba, size, size);
    expect(report.hasColorCast).toBe(false);
    expect(Math.abs(report.temperatureShift)).toBeLessThan(0.1);
  });

  it('berechnet ehrliche Korrektur-Richtwerte (ca. K in 50er-Schritten & Tonung) exakt in Korrektur-Richtung sowie 0 bei Neutral', () => {
    const neutralImg = createThreeZoneImage(1, 1, 1);
    const neutralRep = analyzeWhiteBalance(
      neutralImg.rgba,
      neutralImg.width,
      neutralImg.height
    );
    expect(neutralRep.temperatureCorrectionK).toBe(0);
    expect(neutralRep.tintCorrection).toBe(0);
    expect(neutralRep.temperatureCorrectionLabel).toBe('0');
    expect(neutralRep.tintCorrectionLabel).toBe('0');

    // Kühler Blaustich => positiver Korrektur-Richtwert (+K wärmer)
    const coolImg = createThreeZoneImage(0.8, 0.96, 1.18);
    const coolRep = analyzeWhiteBalance(coolImg.rgba, coolImg.width, coolImg.height);
    expect(coolRep.temperatureCorrectionK).toBeGreaterThan(0);
    expect(coolRep.temperatureCorrectionK! % 50).toBe(0);
    expect(coolRep.temperatureCorrectionLabel).toMatch(/^ca\. \+\d+ K$/);

    // Warmer Gelbstich => negativer Korrektur-Richtwert (−K kühler)
    const warmImg = createThreeZoneImage(1.16, 1.04, 0.78);
    const warmRep = analyzeWhiteBalance(warmImg.rgba, warmImg.width, warmImg.height);
    expect(warmRep.temperatureCorrectionK).toBeLessThan(0);
    expect(Math.abs(warmRep.temperatureCorrectionK!) % 50).toBe(0);
    expect(warmRep.temperatureCorrectionLabel).toMatch(/^ca\. −\d+ K$/);

    // Magentastich => negative Tonungs-Korrektur (Richtung Grün)
    const magentaImg = createThreeZoneImage(1.12, 0.86, 1.12);
    const magentaRep = analyzeWhiteBalance(
      magentaImg.rgba,
      magentaImg.width,
      magentaImg.height
    );
    expect(magentaRep.tintCorrection).toBeLessThan(0);
    expect(magentaRep.tintCorrectionLabel).toMatch(/^ca\. −\d+$/);

    // Grünstich => positive Tonungs-Korrektur (Richtung Magenta)
    const greenImg = createThreeZoneImage(0.92, 1.16, 0.92);
    const greenRep = analyzeWhiteBalance(
      greenImg.rgba,
      greenImg.width,
      greenImg.height
    );
    expect(greenRep.tintCorrection).toBeGreaterThan(0);
    expect(greenRep.tintCorrectionLabel).toMatch(/^ca\. \+\d+$/);
  });
});
