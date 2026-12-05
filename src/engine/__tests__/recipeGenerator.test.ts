import { describe, expect, it } from 'vitest';
import colorSpacesSource from '../colorSpaces.ts?raw';
import harmoniesSource from '../harmonies.ts?raw';
import imageAnalyzerSource from '../imageAnalyzer.ts?raw';
import recipeGeneratorSource from '../recipeGenerator.ts?raw';
import whiteBalanceSource from '../whiteBalance.ts?raw';
import { computeIdealWheels } from '../harmonies';
import { generateGradingRecipe } from '../recipeGenerator';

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

    expect(recipe.version).toBe(1);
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

  it('erzeugt 5 normierte Kontrollpunkte pro RGB-Kanal inkl. deutscher Zusammenfassung', () => {
    const wheels = computeIdealWheels('split-complementary', 210, 'ryb', 26, 0);
    const recipe = generateGradingRecipe({
      colorModel: 'ryb',
      harmonyId: 'split-complementary',
      spreadAngle: 26,
      wheels,
    });

    for (const channel of ['r', 'g', 'b'] as const) {
      const pts = recipe.rgbCurves[channel];
      expect(pts).toHaveLength(5);
      for (const p of pts) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(1);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(1);
      }
    }
    expect(recipe.rgbCurves.summary).toContain('Tiefen');
    expect(recipe.rgbCurves.summary).toContain('Lichter');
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

  it('hält die Engine strikt frei von React- oder UI-Imports', () => {
    const engineSources = [
      colorSpacesSource,
      harmoniesSource,
      recipeGeneratorSource,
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
