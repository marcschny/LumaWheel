import { describe, expect, it } from 'vitest';
import type { PhotoAnalysisResult } from '../../types/analyzer';
import colorSpacesSource from '../colorSpaces.ts?raw';
import harmoniesSource from '../harmonies.ts?raw';
import harmonyOptimizerSource from '../harmonyOptimizer.ts?raw';
import hslAnalyzerSource from '../hslAnalyzer.ts?raw';
import imageAnalyzerSource from '../imageAnalyzer.ts?raw';
import recipeGeneratorSource from '../recipeGenerator.ts?raw';
import rgbCurvesSource from '../rgbCurves.ts?raw';
import whiteBalanceSource from '../whiteBalance.ts?raw';
import { hslToRgb } from '../colorSpaces';
import { computeIdealWheels } from '../harmonies';
import { analyzeImagePixels } from '../imageAnalyzer';
import { generateGradingRecipe } from '../recipeGenerator';

function createUniformPhotoAnalysis(
  rows: Array<{ r: number; g: number; b: number; weight: number }>
): PhotoAnalysisResult {
  const width = 20;
  const totalHeight = 40;
  const rgba = new Uint8ClampedArray(width * totalHeight * 4);
  let yCursor = 0;

  for (let idx = 0; idx < rows.length; idx++) {
    const band = rows[idx]!;
    const bandRows =
      idx === rows.length - 1
        ? totalHeight - yCursor
        : Math.max(1, Math.round(totalHeight * band.weight));
    for (let y = yCursor; y < Math.min(totalHeight, yCursor + bandRows); y++) {
      for (let x = 0; x < width; x++) {
        const p = (y * width + x) * 4;
        rgba[p] = band.r;
        rgba[p + 1] = band.g;
        rgba[p + 2] = band.b;
        rgba[p + 3] = 255;
      }
    }
    yCursor += bandRows;
  }

  return analyzeImagePixels(rgba, width, totalHeight, 'ryb');
}

describe('recipeGenerator – Kanonisches GradingRecipe', () => {
  it('erzeugt ein vollständiges, JSON-serialisierbares GradingRecipe gemäss KONZEPT.md', () => {
    const wheels = computeIdealWheels('complementary', 228, 'ryb', 0, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'complementary',
      wheels,
      scenarioId: 'landscape-mountains',
      moodId: 'dramatic-cinematic',
    });

    expect(recipe.version).toBe(2);
    expect(recipe.source).toBe('manual');
    expect(recipe.colorModel).toBe('ryb');
    expect(recipe.harmonyId).toBe('complementary');
    expect(recipe.scenarioId).toBe('landscape-mountains');
    expect(recipe.moodId).toBe('dramatic-cinematic');
    expect(recipe.hslGuidance.length).toBeGreaterThanOrEqual(2);
    expect(recipe.calibrationHint).toBeDefined();

    // JSON-Roundtrip ohne Verlust
    const serialized = JSON.stringify(recipe);
    expect(JSON.parse(serialized)).toEqual(recipe);
  });

  it('liefert gültige Lightroom-Refinement-Bereiche für Abgleich & Überblendung', () => {
    const wheels = computeIdealWheels('dual-tone', 222, 'ryb', 0, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'dual-tone',
      wheels,
      moodId: 'mystic-cool',
    });

    expect(recipe.refinement).toBeDefined();
    expect(recipe.refinement!.balance).toBeGreaterThanOrEqual(-100);
    expect(recipe.refinement!.balance).toBeLessThanOrEqual(100);
    expect(recipe.refinement!.blending).toBeGreaterThanOrEqual(0);
    expect(recipe.refinement!.blending).toBeLessThanOrEqual(100);
    expect(recipe.refinement!.balanceHint.length).toBeGreaterThan(10);
    expect(recipe.refinement!.blendingHint.length).toBeGreaterThan(10);
  });

  it('liefert im manuellen Modus ohne Foto eine rein lineare neutrale RGB-Kurve und im Foto-/Referenz-Modus aktive Farb-Split-Kurven', () => {
    const wheels = computeIdealWheels('split-complementary', 210, 'ryb', 26, 0);

    // Manueller Modus ohne Foto: rein lineare Diagonale & 0-Deltas in der 3×3-Matrix
    const manualRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'split-complementary',
      spreadAngle: 26,
      wheels,
    });
    const expectedLinear = [
      { x: 0, y: 0 },
      { x: 0.25, y: 0.25 },
      { x: 0.5, y: 0.5 },
      { x: 0.75, y: 0.75 },
      { x: 1, y: 1 },
    ];
    for (const channel of ['r', 'g', 'b'] as const) {
      expect(manualRecipe.rgbCurves[channel]).toEqual(expectedLinear);
    }
    expect(manualRecipe.rgbCurves.channelHints).toEqual([]);
    expect(manualRecipe.rgbCurves.channelMatrix).toHaveLength(3);
    for (const row of manualRecipe.rgbCurves.channelMatrix!) {
      expect(row.shadows).toBe(0);
      expect(row.midtones).toBe(0);
      expect(row.highlights).toBe(0);
    }
    expect(manualRecipe.rgbCurves.summary).toContain('⌘V');

    // Modus 2 (Referenzfoto): aktive berechnete Farb-Split-Kurven
    const refRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'split-complementary',
      spreadAngle: 26,
      wheels,
      source: 'reference-decode',
    });

    for (const channel of ['r', 'g', 'b'] as const) {
      const pts = refRecipe.rgbCurves[channel];
      expect(pts).toHaveLength(5);
      for (const p of pts) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(1);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(1);
      }
    }
    expect(refRecipe.rgbCurves.summary).toContain('Tiefen');
    expect(refRecipe.rgbCurves.summary).toContain('Lichter');
    expect(
      refRecipe.rgbCurves.channelMatrix!.some(
        (r) => r.shadows !== 0 || r.midtones !== 0 || r.highlights !== 0
      )
    ).toBe(true);
  });

  it('setzt GradingRecipe.source sauber für Foto-Analyse und Referenz-Entschlüsselung', () => {
    const wheels = computeIdealWheels('dual-tone', 218, 'ryb', 0, 0);

    const photoRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'dual-tone',
      wheels,
      source: 'photo-analysis',
    });
    expect(photoRecipe.source).toBe('photo-analysis');
    expect(photoRecipe.id.startsWith('photo-analysis-')).toBe(true);

    const refRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'dual-tone',
      wheels,
      source: 'reference-decode',
    });
    expect(refRecipe.source).toBe('reference-decode');
    expect(refRecipe.id.startsWith('reference-decode-')).toBe(true);
    expect(refRecipe.hslGuidance[0]).toContain('Zielwerte');
  });

  it('hält die gesamte Engine strikt frei von React- oder UI-Imports', () => {
    const engineSources = [
      colorSpacesSource,
      harmoniesSource,
      harmonyOptimizerSource,
      hslAnalyzerSource,
      recipeGeneratorSource,
      rgbCurvesSource,
      whiteBalanceSource,
      imageAnalyzerSource,
    ];
    for (const content of engineSources) {
      expect(content).not.toMatch(/from\s+['"]react/);
      expect(content).not.toMatch(/from\s+['"]lucide-react/);
      expect(content).not.toMatch(/\bdocument\./);
      expect(content).not.toMatch(/\bwindow\./);
    }
  });
});

describe('recipeGenerator – v2: Dynamische Grading-Dosierung, Tonwert-Basis & HSL-Integration', () => {
  it('berechnet dynamische Zonen-Sättigungs-Korridore, Abgleich/Überblendung und HSL-Empfehlungen im Foto-Modus', () => {
    const shadowRgb = hslToRgb(215, 35, 18);
    // Gelb mit L=31 ergibt Rec.-709-Luminanz ~0.50 (echte Mitteltöne bei hoher Sättigung!)
    const vividMidRgb = hslToRgb(62, 82, 31);
    const highlightRgb = hslToRgb(34, 28, 82);

    // Tiefenlastiges Foto (60 % Tiefen, 30 % farbstarke Mitteltöne, 10 % Lichter)
    const analysis = createUniformPhotoAnalysis([
      { ...shadowRgb, weight: 0.6 },
      { ...vividMidRgb, weight: 0.3 },
      { ...highlightRgb, weight: 0.1 },
    ]);

    const wheels = computeIdealWheels('complementary', 215, 'ryb', 0, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'complementary',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: analysis,
    });

    // Dynamische Zonen-Korridore
    expect(recipe.wheels.shadows.saturationRange).toBeDefined();
    expect(recipe.wheels.midtones.saturationRange).toBeDefined();
    expect(recipe.wheels.highlights.saturationRange).toBeDefined();
    expect(recipe.wheels.midtones.saturationRange!.min).toBeLessThanOrEqual(
      recipe.wheels.midtones.saturationRange!.max
    );
    // Bereits farbstarke Mitteltöne erhalten bewusst sehr sparsamen Korridor + Hinweis
    expect(recipe.wheels.midtones.saturationRange!.max).toBeLessThanOrEqual(8);
    expect(recipe.wheels.midtones.dosageNote).toContain('farbstark');

    // Dynamischer Abgleich: tiefenlastiges Foto => negativer Abgleich mit echten Prozentwerten
    expect(recipe.refinement!.balanceRange).toBeDefined();
    expect(recipe.refinement!.balanceRange!.min).toBeLessThanOrEqual(
      recipe.refinement!.balanceRange!.max
    );
    expect(recipe.refinement!.balance).toBeLessThan(0);
    expect(recipe.refinement!.balanceHint).toContain('% Tiefen');

    // Dynamische Überblendung
    expect(recipe.refinement!.blendingRange).toBeDefined();
    expect(recipe.refinement!.blendingRange!.min).toBeLessThanOrEqual(
      recipe.refinement!.blendingRange!.max
    );

    // 8-Kanal-HSL & Harmonie-Korridore eingebunden
    expect(recipe.harmonyCorridors).toBeDefined();
    expect(recipe.harmonyCorridors!.length).toBeGreaterThan(0);
    expect(recipe.hslRecommendations).toBeDefined();
    expect(recipe.hslRecommendations!.some((r) => r.channelId === 'yellow')).toBe(true);
    expect(recipe.hslSummary).toBeDefined();

    // JSON-Roundtrip vollständig serialisierbar
    expect(JSON.parse(JSON.stringify(recipe))).toEqual(recipe);
  });

  it('verschiebt den Abgleich bei hellem High-Key-Foto ins Positive und hält Dual-Tone-Neutralzone exakt bei 0–0', () => {
    const highKeyAnalysis = createUniformPhotoAnalysis([
      { r: 45, g: 55, b: 70, weight: 0.1 },
      { r: 140, g: 140, b: 140, weight: 0.2 },
      { r: 225, g: 215, b: 195, weight: 0.7 },
    ]);

    const dualWheels = computeIdealWheels('dual-tone', 220, 'ryb', 0, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'dual-tone',
      wheels: dualWheels,
      source: 'photo-analysis',
      photoAnalysis: highKeyAnalysis,
    });

    expect(recipe.wheels.midtones.saturationRange).toEqual({ min: 0, max: 0 });
    expect(recipe.wheels.midtones.saturationHint).toBe(0);
    expect(recipe.refinement!.balance).toBeGreaterThan(0);
    expect(recipe.refinement!.balanceRange!.min).toBeGreaterThanOrEqual(0);
  });

  it('erkennt alle 4 Tonwert-Basis-Zustände (lift-blacks, soften-highlights, gentle-contrast, balanced)', () => {
    const wheels = computeIdealWheels('analogous', 180, 'ryb', 24, 0);

    // 1. Abgesoffene Tiefen
    const crushedBlacks = createUniformPhotoAnalysis([
      { r: 2, g: 2, b: 2, weight: 0.3 },
      { r: 120, g: 125, b: 130, weight: 0.5 },
      { r: 205, g: 205, b: 205, weight: 0.2 },
    ]);
    const rBlacks = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: crushedBlacks,
    });
    expect(rBlacks.masterCurveGuidance?.status).toBe('lift-blacks');
    expect(rBlacks.masterCurveGuidance?.points).toHaveLength(5);
    expect(rBlacks.masterCurveGuidance?.points[0]!.y).toBeGreaterThan(0);

    // 2. Knappe/harte Lichter
    const clippedHighlights = createUniformPhotoAnalysis([
      { r: 50, g: 55, b: 60, weight: 0.2 },
      { r: 140, g: 140, b: 140, weight: 0.5 },
      { r: 254, g: 254, b: 254, weight: 0.3 },
    ]);
    const rHighlights = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: clippedHighlights,
    });
    expect(rHighlights.masterCurveGuidance?.status).toBe('soften-highlights');
    expect(rHighlights.masterCurveGuidance?.points[4]!.y).toBeLessThan(1);

    // 3. Flaches Histogramm (geringer dynamicSpread)
    const flatHistogram = createUniformPhotoAnalysis([
      { r: 95, g: 100, b: 105, weight: 0.5 },
      { r: 145, g: 148, b: 150, weight: 0.5 },
    ]);
    const rFlat = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: flatHistogram,
    });
    expect(rFlat.masterCurveGuidance?.status).toBe('gentle-contrast');
    expect(rFlat.masterCurveGuidance?.points[1]!.y).toBeLessThan(0.25);
    expect(rFlat.masterCurveGuidance?.points[3]!.y).toBeGreaterThan(0.75);

    // 4. Ausgewogene Tonwertverteilung
    const balanced = createUniformPhotoAnalysis([
      { r: 35, g: 40, b: 45, weight: 0.25 },
      { r: 125, g: 128, b: 130, weight: 0.5 },
      { r: 215, g: 215, b: 210, weight: 0.25 },
    ]);
    const rBalanced = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: balanced,
    });
    expect(rBalanced.masterCurveGuidance?.status).toBe('balanced');
    expect(rBalanced.masterCurveGuidance?.points).toEqual([
      { x: 0, y: 0 },
      { x: 0.25, y: 0.25 },
      { x: 0.5, y: 0.5 },
      { x: 0.75, y: 0.75 },
      { x: 1, y: 1 },
    ]);
  });

  it('lässt dosageNote bei unauffälligen Standard-Zonen bewusst leer (kein Fülltext)', () => {
    // Ausgewogene Anteile (30 % / 40 % / 30 %) und niedrige/moderate Grundsättigung (~10–25 %)
    const calmAnalysis = createUniformPhotoAnalysis([
      { r: 34, g: 38, b: 44, weight: 0.3 },
      { r: 120, g: 126, b: 132, weight: 0.4 },
      { r: 205, g: 208, b: 212, weight: 0.3 },
    ]);
    const wheels = computeIdealWheels('analogous', 210, 'ryb', 24, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: calmAnalysis,
    });

    expect(recipe.wheels.shadows.dosageNote).toBeUndefined();
    expect(recipe.wheels.midtones.dosageNote).toBeUndefined();
    expect(recipe.wheels.highlights.dosageNote).toBeUndefined();
  });

  it('lässt den Referenzfoto-Modus und den manuellen Modus ohne foto-spezifische Modus-1-Felder', () => {
    const analysis = createUniformPhotoAnalysis([
      { r: 40, g: 70, b: 120, weight: 0.5 },
      { r: 220, g: 165, b: 110, weight: 0.5 },
    ]);
    const wheels = computeIdealWheels('dual-tone', 218, 'ryb', 0, 0);

    const refRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'dual-tone',
      wheels,
      source: 'reference-decode',
      photoAnalysis: analysis,
    });
    expect(refRecipe.hslRecommendations).toBeUndefined();
    expect(refRecipe.harmonyCorridors).toBeUndefined();
    expect(refRecipe.masterCurveGuidance).toBeUndefined();
    expect(refRecipe.refinement?.balanceRange).toBeUndefined();

    const manualRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'dual-tone',
      wheels,
      source: 'manual',
    });
    expect(manualRecipe.hslRecommendations).toBeUndefined();
    expect(manualRecipe.masterCurveGuidance).toBeUndefined();
  });

  it('liefert widerspruchsfreie Sättigungs-Korridore (grosse Fläche <= kleiner Akzent) und Doppel-Farbstich-Schutz', () => {
    // 66 % Tiefen (dominant), 28 % Mitteltöne, 6 % Lichter (kleiner Akzent), jeweils gedämpfte Grundsättigung
    const darkLandscape = createUniformPhotoAnalysis([
      { r: 24, g: 30, b: 38, weight: 0.66 },
      { r: 105, g: 118, b: 132, weight: 0.28 },
      { r: 210, g: 215, b: 220, weight: 0.06 },
    ]);

    const wheels = computeIdealWheels('complementary', 220, 'ryb', 0, 0);
    const neutralWbRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'complementary',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: darkLandscape,
    });

    // Grosse Tiefenfläche (66 %) darf KEINE höhere Sättigungs-Empfehlung erhalten als kleiner Lichter-Akzent (6 %)
    expect(neutralWbRecipe.wheels.shadows.saturationRange!.max).toBeLessThanOrEqual(
      neutralWbRecipe.wheels.highlights.saturationRange!.max
    );
    expect(neutralWbRecipe.wheels.midtones.saturationRange!.max).toBeLessThanOrEqual(8);

    // Breitere Abgleich-Spanne bei starkem Tiefen-Übergewicht (mind. 15 Punkte Spanne, nicht extrem -50..-40)
    const balRange = neutralWbRecipe.refinement!.balanceRange!;
    expect(balRange.max - balRange.min).toBeGreaterThanOrEqual(15);
    expect(balRange.min).toBeGreaterThanOrEqual(-40);

    // Doppel-Farbstich-Schutz: kühler Farbstich belassen + kühle Tiefen -> niedrigere Untergrenze + Hinweis
    const coolCastRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'complementary',
      wheels,
      source: 'photo-analysis',
      photoAnalysis: darkLandscape,
      whiteBalanceReport: {
        hasColorCast: true,
        severity: 'moderate',
        temperatureShift: -0.35,
        tintShift: 0,
        temperatureLabel: 'Kühl (Blau)',
        tintLabel: 'Neutral',
        summary: 'Kühler Farbstich',
        gains: { r: 1.15, g: 1, b: 0.88 },
      },
      whiteBalanceDecision: 'keep-mood',
    });

    expect(coolCastRecipe.wheels.shadows.saturationRange!.min).toBeLessThan(
      neutralWbRecipe.wheels.shadows.saturationRange!.min
    );
    expect(coolCastRecipe.wheels.shadows.dosageNote).toContain('bereits kühl');
  });

  it('koppelt Überblendung spürbar an die Winkel-Spreizung, während Abgleich am Flächenverhältnis bleibt', () => {
    const analysis = createUniformPhotoAnalysis([
      { r: 30, g: 38, b: 48, weight: 0.5 },
      { r: 118, g: 125, b: 132, weight: 0.35 },
      { r: 210, g: 212, b: 215, weight: 0.15 },
    ]);

    const narrowWheels = computeIdealWheels('analogous', 210, 'ryb', 18, 0);
    const wideWheels = computeIdealWheels('analogous', 210, 'ryb', 42, 0);

    const narrowRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      spreadAngle: 18,
      wheels: narrowWheels,
      source: 'photo-analysis',
      photoAnalysis: analysis,
    });
    const wideRecipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      spreadAngle: 42,
      wheels: wideWheels,
      source: 'photo-analysis',
      photoAnalysis: analysis,
    });

    // Engere Spreizung => höhere/weichere Überblendung; weitere Spreizung => niedrigere Überblendung
    expect(narrowRecipe.refinement!.blending).toBeGreaterThan(
      wideRecipe.refinement!.blending
    );
    // Abgleich bleibt unverändert am Tiefen-/Lichter-Flächenverhältnis verankert
    expect(narrowRecipe.refinement!.balance).toBe(wideRecipe.refinement!.balance);
  });

  it('senkt bei dunklem, linkslastigem Histogramm die Tiefen bei 25 % nicht ab (lift-midtones statt S-Kurve)', () => {
    // 65 % dunkle Tiefen (RGB ~35 -> kein Black-Clipping, aber p50 < 38 & dynamicSpread < 52)
    const darkFlatPhoto = createUniformPhotoAnalysis([
      { r: 32, g: 36, b: 42, weight: 0.65 },
      { r: 95, g: 102, b: 110, weight: 0.35 },
    ]);

    const wheels = computeIdealWheels('analogous', 210, 'ryb', 24, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'analogous',
      spreadAngle: 24,
      wheels,
      source: 'photo-analysis',
      photoAnalysis: darkFlatPhoto,
    });

    expect(recipe.masterCurveGuidance?.status).toBe('lift-midtones');
    // Tiefenpunkt (25 %) darf NICHT unter 0.25 abgesenkt werden!
    expect(recipe.masterCurveGuidance?.points[1]!.y).toBeGreaterThanOrEqual(0.25);
    // Mitteltöne (50 %) & Lichter (75 %) werden sanft angehoben
    expect(recipe.masterCurveGuidance?.points[2]!.y).toBeGreaterThan(0.5);
    expect(recipe.masterCurveGuidance?.points[3]!.y).toBeGreaterThan(0.75);
    expect(recipe.masterCurveGuidance?.anchorHints?.length).toBeGreaterThanOrEqual(2);
    expect(recipe.rgbCurves.channelHints).toBeDefined();
    expect(recipe.rgbCurves.channelHints!.length).toBeGreaterThan(0);
    // Konkrete %-Werte pro Kanal & saubere Bündelung ohne doppeltes «→ Gegenfarbe»
    for (const hint of recipe.rgbCurves.channelHints!) {
      expect(hint.action).toMatch(/[+−]\d+\s*%/);
      const arrowMatches = hint.action.match(/→/g) ?? [];
      expect(arrowMatches.length).toBeLessThanOrEqual(1);
    }

    // Bei Monochromatisch im Foto-Modus (identische Richtung/Stärke in Tiefen & Lichtern) sauber gebündelt
    const monoWheels = computeIdealWheels('monochromatic', 180, 'rgb', 0, 0);
    const monoRecipe = generateGradingRecipe({
      colorModel: 'rgb',
      harmonyId: 'monochromatic',
      wheels: monoWheels,
      source: 'photo-analysis',
      photoAnalysis: darkFlatPhoto,
    });
    const redHint = monoRecipe.rgbCurves.channelHints?.find((h) => h.channel === 'r');
    expect(redHint).toBeDefined();
    expect(redHint!.action).toContain('Tiefen (25 %) & Lichter (75 %)');
    expect(redHint!.action).toContain('→ Cyan');
    expect((redHint!.action.match(/→ Cyan/g) ?? []).length).toBe(1);

    // Vollständige 3-Kanal-Matrix (Rot, Grün, Blau immer vorhanden inkl. 0-Spalten)
    expect(monoRecipe.rgbCurves.channelMatrix).toHaveLength(3);
    expect(monoRecipe.rgbCurves.channelMatrix!.map((r) => r.label)).toEqual([
      'Rot',
      'Grün',
      'Blau',
    ]);
    const redRow = monoRecipe.rgbCurves.channelMatrix![0]!;
    expect(redRow.shadows).toBeLessThan(0);
    expect(redRow.highlights).toBeLessThan(0);
    expect(redRow.opposite).toBe('Cyan');
  });
});
