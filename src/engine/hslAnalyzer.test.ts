import { describe, expect, it } from 'vitest';
import type { HslChannelStats, SliderRange } from '../types/analyzer';
import { computeIdealWheels } from './harmonies';
import {
  analyzeHslChannels,
  CALM_HSL_SUMMARY,
  computeHarmonyCorridors,
} from './hslAnalyzer';
import { HSL_CHANNEL_DEFINITIONS } from './imageAnalyzer';

function buildEmptyChannelStats(): HslChannelStats[] {
  return HSL_CHANNEL_DEFINITIONS.map((def) => ({
    id: def.id,
    label: def.label,
    centerHue: def.centerHue,
    sectorStart: def.sectorStart,
    sectorEnd: def.sectorEnd,
    pixelShare: 0,
    chromaticShare: 0,
    meanHue: def.centerHue,
    meanSaturation: 0,
    meanLuminance: 0,
    zoneShares: { shadows: 0, midtones: 0, highlights: 0 },
  }));
}

function withChannels(
  overrides: Partial<Record<HslChannelStats['id'], Partial<HslChannelStats>>>
): HslChannelStats[] {
  return buildEmptyChannelStats().map((base) => {
    const patch = overrides[base.id];
    return patch ? { ...base, ...patch } : base;
  });
}

function expectValidStep5Range(range: SliderRange | undefined) {
  expect(range).toBeDefined();
  expect(range!.min).toBeLessThanOrEqual(range!.max);
  expect(Math.abs(range!.min) % 5).toBe(0);
  expect(Math.abs(range!.max) % 5).toBe(0);
}

describe('hslAnalyzer – 8-Kanal-HSL-Engine & Lightroom-Vorzeichenkonvention', () => {
  it('hält exakt das Adobe-Lightroom-Classic-Vorzeichen für Farbton-Regler und min <= max ein', () => {
    // Fall A: Gelb (~56°) Richtung Grün (~112°) => höhere Gradzahl => POSITIV (+)
    const greenTargetWheels = computeIdealWheels('monochromatic', 112, 'rgb', 0, 0);
    const yellowStats = withChannels({
      yellow: {
        pixelShare: 0.22,
        chromaticShare: 0.55,
        meanHue: 56,
        meanSaturation: 58,
        meanLuminance: 54,
        zoneShares: { shadows: 0.15, midtones: 0.65, highlights: 0.2 },
      },
      green: {
        pixelShare: 0.18,
        chromaticShare: 0.45,
        meanHue: 112,
        meanSaturation: 42,
        meanLuminance: 42,
        zoneShares: { shadows: 0.4, midtones: 0.5, highlights: 0.1 },
      },
    });

    const yellowResult = analyzeHslChannels({
      channelStats: yellowStats,
      wheels: greenTargetWheels,
      harmonyId: 'monochromatic',
    });

    const yellowRec = yellowResult.recommendations.find((r) => r.channelId === 'yellow');
    expect(yellowRec).toBeDefined();
    expectValidStep5Range(yellowRec!.hueRange);
    expect(yellowRec!.hueRange!.min).toBeGreaterThan(0);
    expect(yellowRec!.hueRange!.max).toBeGreaterThan(0);

    // Fall B: Blau (~230°) Richtung Aquamarin (~180°) => niedrigere Gradzahl => NEGATIV (-)
    const aquaTargetWheels = computeIdealWheels('monochromatic', 180, 'rgb', 0, 0);
    const blueStats = withChannels({
      blue: {
        pixelShare: 0.25,
        chromaticShare: 0.6,
        meanHue: 230,
        meanSaturation: 52,
        meanLuminance: 36,
        zoneShares: { shadows: 0.55, midtones: 0.35, highlights: 0.1 },
      },
      aqua: {
        pixelShare: 0.16,
        chromaticShare: 0.4,
        meanHue: 180,
        meanSaturation: 40,
        meanLuminance: 44,
        zoneShares: { shadows: 0.3, midtones: 0.5, highlights: 0.2 },
      },
    });

    const blueResult = analyzeHslChannels({
      channelStats: blueStats,
      wheels: aquaTargetWheels,
      harmonyId: 'monochromatic',
    });

    const blueRec = blueResult.recommendations.find((r) => r.channelId === 'blue');
    expect(blueRec).toBeDefined();
    expectValidStep5Range(blueRec!.hueRange);
    expect(blueRec!.hueRange!.min).toBeLessThan(0);
    expect(blueRec!.hueRange!.max).toBeLessThan(0);
    expectValidStep5Range(blueRec!.saturationRange);
    expect(blueRec!.saturationRange!.min).toBeLessThan(0);
    expect(blueRec!.saturationRange!.max).toBeLessThan(0);

    // Fall C: Rot-Übergang über 360°/0° (Rot 355° Richtung Orange 30° => positiv)
    const orangeTargetWheels = computeIdealWheels('monochromatic', 30, 'rgb', 0, 0);
    const redWrapStats = withChannels({
      red: {
        pixelShare: 0.18,
        chromaticShare: 0.5,
        meanHue: 355,
        meanSaturation: 55,
        meanLuminance: 42,
        zoneShares: { shadows: 0.6, midtones: 0.25, highlights: 0.15 },
      },
    });

    const redWrapResult = analyzeHslChannels({
      channelStats: redWrapStats,
      wheels: orangeTargetWheels,
      harmonyId: 'monochromatic',
    });

    const redRec = redWrapResult.recommendations.find((r) => r.channelId === 'red');
    expect(redRec).toBeDefined();
    expectValidStep5Range(redRec!.hueRange);
    expect(redRec!.hueRange!.min).toBeGreaterThan(0);
  });

  it('Sturmfoto-Szenario: erkennt Gelb-Oliv-Ausläufer neben kühler Analog-Harmonie gezielt', () => {
    // Kühle Analog-Harmonie rund um Blau-Cyan/Grün (z. B. 142°, 166°, 190°)
    const stormWheels = computeIdealWheels('analogous', 166, 'rgb', 24, 0);
    const stormStats = withChannels({
      blue: {
        pixelShare: 0.34,
        chromaticShare: 0.42,
        meanHue: 196,
        meanSaturation: 36,
        meanLuminance: 32,
        zoneShares: { shadows: 0.62, midtones: 0.3, highlights: 0.08 },
      },
      aqua: {
        pixelShare: 0.22,
        chromaticShare: 0.28,
        meanHue: 170,
        meanSaturation: 32,
        meanLuminance: 46,
        zoneShares: { shadows: 0.25, midtones: 0.55, highlights: 0.2 },
      },
      yellow: {
        pixelShare: 0.14,
        chromaticShare: 0.2,
        meanHue: 66,
        meanSaturation: 56,
        meanLuminance: 58,
        zoneShares: { shadows: 0.15, midtones: 0.6, highlights: 0.25 },
      },
      green: {
        pixelShare: 0.08,
        chromaticShare: 0.1,
        meanHue: 98,
        meanSaturation: 50,
        meanLuminance: 45,
        zoneShares: { shadows: 0.3, midtones: 0.55, highlights: 0.15 },
      },
    });

    const result = analyzeHslChannels({
      channelStats: stormStats,
      wheels: stormWheels,
      harmonyId: 'analogous',
      spreadAngle: 24,
    });

    expect(result.corridors).toHaveLength(3);
    expect(result.recommendations.length).toBeGreaterThanOrEqual(1);

    const ids = result.recommendations.map((r) => r.channelId);
    expect(ids).toContain('yellow');
    expect(ids).not.toContain('aqua');

    const yellowRec = result.recommendations.find((r) => r.channelId === 'yellow')!;
    expectValidStep5Range(yellowRec.saturationRange);
    expect(yellowRec.saturationRange!.min).toBeLessThan(0);
    expect(yellowRec.reason).toContain('Gelb');
    // Kein falscher Warmton-Mittelton-Dämpfer im reinen Sturmfoto
    expect(yellowRec.sensitivityNote).toBeUndefined();

    // Grün-Oliv (~98° Richtung ~142°) => positiv (+)
    const greenRec = result.recommendations.find((r) => r.channelId === 'green');
    if (greenRec?.hueRange) {
      expectValidStep5Range(greenRec.hueRange);
      expect(greenRec.hueRange.min).toBeGreaterThan(0);
    }
  });

  it('Signal 1: dämpft warme Mitteltöne (Rot/Orange ~15°–38°) gezielt ohne andere Kanäle zu bremsen', () => {
    // Zielharmonie: kühles Dual-Tone (Blau 215° + Cyan 175° oder kühles Analog)
    const coolWheels = computeIdealWheels('analogous', 195, 'rgb', 22, 0);

    const portraitStats = withChannels({
      orange: {
        pixelShare: 0.2,
        chromaticShare: 0.45,
        meanHue: 26,
        meanSaturation: 42,
        meanLuminance: 54,
        zoneShares: { shadows: 0.15, midtones: 0.68, highlights: 0.17 },
      },
      magenta: {
        pixelShare: 0.16,
        chromaticShare: 0.35,
        meanHue: 318,
        meanSaturation: 66,
        meanLuminance: 50,
        zoneShares: { shadows: 0.25, midtones: 0.55, highlights: 0.2 },
      },
      blue: {
        pixelShare: 0.12,
        chromaticShare: 0.2,
        meanHue: 205,
        meanSaturation: 34,
        meanLuminance: 36,
        zoneShares: { shadows: 0.5, midtones: 0.4, highlights: 0.1 },
      },
    });

    const result = analyzeHslChannels({
      channelStats: portraitStats,
      wheels: coolWheels,
      harmonyId: 'analogous',
      spreadAngle: 22,
    });

    const orangeRec = result.recommendations.find((r) => r.channelId === 'orange');
    expect(orangeRec).toBeDefined();
    expect(orangeRec!.sensitivityNote).toBeDefined();
    expect(orangeRec!.sensitivityNote).toContain('warmen Mitteltönen');

    // Gedämpfte Spannen nur für Orange
    if (orangeRec!.hueRange) {
      expectValidStep5Range(orangeRec!.hueRange);
      expect(Math.abs(orangeRec!.hueRange.min)).toBeLessThanOrEqual(15);
      expect(Math.abs(orangeRec!.hueRange.max)).toBeLessThanOrEqual(15);
    }
    if (orangeRec!.saturationRange) {
      expectValidStep5Range(orangeRec!.saturationRange);
      expect(orangeRec!.saturationRange.min).toBeGreaterThanOrEqual(-20);
    }

    // Magenta im selben Bild darf NICHT den Warmton-Dämpfer bekommen
    const magentaRec = result.recommendations.find((r) => r.channelId === 'magenta');
    expect(magentaRec).toBeDefined();
    expect(magentaRec!.sensitivityNote).toBeUndefined();
    expect(magentaRec!.saturationRange!.min).toBeLessThan(-20);
  });

  it('Signal 2: schützt helle Blau-/Aquamarin-Lichter gegen starke negative Luminanz (Tonwertabrisse)', () => {
    // Warme Harmonie, sodass der helle blaue Himmel stark abweicht und abgedunkelt würde
    const warmWheels = computeIdealWheels('analogous', 36, 'rgb', 20, 0);

    const skyStats = withChannels({
      blue: {
        pixelShare: 0.38,
        chromaticShare: 0.65,
        meanHue: 214,
        meanSaturation: 58,
        meanLuminance: 76,
        zoneShares: { shadows: 0.05, midtones: 0.35, highlights: 0.6 },
      },
      orange: {
        pixelShare: 0.2,
        chromaticShare: 0.35,
        meanHue: 34,
        meanSaturation: 44,
        meanLuminance: 42,
        zoneShares: { shadows: 0.45, midtones: 0.45, highlights: 0.1 },
      },
    });

    const result = analyzeHslChannels({
      channelStats: skyStats,
      wheels: warmWheels,
      harmonyId: 'analogous',
      spreadAngle: 20,
    });

    const blueRec = result.recommendations.find((r) => r.channelId === 'blue');
    expect(blueRec).toBeDefined();
    expectValidStep5Range(blueRec!.luminanceRange);
    // Banding-Schutz: niemals stärker als -15 abdunkeln
    expect(blueRec!.luminanceRange!.min).toBeGreaterThanOrEqual(-15);
    expect(blueRec!.luminanceRange!.max).toBeLessThan(0);
    expect(blueRec!.sensitivityNote).toBeDefined();
    expect(blueRec!.sensitivityNote).toContain('Tonwertabrisse');
  });

  it('liefert eine ruhige Bestätigung ohne Karten, wenn alle Kanäle sauber in der Harmonie liegen', () => {
    const wheels = computeIdealWheels('dual-tone', 220, 'ryb', 0, 0);
    const corridors = computeHarmonyCorridors(wheels, 'dual-tone');
    expect(corridors).toHaveLength(2); // Mitteltöne sind neutral

    const harmoniousStats = withChannels({
      blue: {
        pixelShare: 0.35,
        chromaticShare: 0.6,
        meanHue: wheels.shadows.hue,
        meanSaturation: 36,
        meanLuminance: 28,
        zoneShares: { shadows: 0.75, midtones: 0.2, highlights: 0.05 },
      },
      orange: {
        pixelShare: 0.24,
        chromaticShare: 0.4,
        meanHue: wheels.highlights.hue,
        meanSaturation: 34,
        meanLuminance: 72,
        zoneShares: { shadows: 0.08, midtones: 0.27, highlights: 0.65 },
      },
    });

    const result = analyzeHslChannels({
      channelStats: harmoniousStats,
      wheels,
      harmonyId: 'dual-tone',
    });

    expect(result.recommendations).toHaveLength(0);
    expect(result.summary).toBe(CALM_HSL_SUMMARY);
  });

  it('zieht Naturfarben (Gelb & tiefenlastiges Grün) bei kühler Harmonie per Farbton Richtung Zielseite statt sie tot zu entsättigen und dichtet Schatten-Grün per Luminanz ab', () => {
    // Kühle Analog-Harmonie um Blau (196°, 220°, 244°) -> Abstand zu Gelb (58°) und Grün (108°) ist > 65°!
    const coolAnalog = computeIdealWheels('analogous', 220, 'rgb', 24, 0);
    const natureStats = withChannels({
      blue: {
        pixelShare: 0.42,
        chromaticShare: 0.62,
        meanHue: 220,
        meanSaturation: 36,
        meanLuminance: 42,
        zoneShares: { shadows: 0.3, midtones: 0.6, highlights: 0.1 },
      },
      yellow: {
        pixelShare: 0.08,
        chromaticShare: 0.18,
        meanHue: 58,
        meanSaturation: 46,
        meanLuminance: 50,
        zoneShares: { shadows: 0.2, midtones: 0.65, highlights: 0.15 },
      },
      green: {
        pixelShare: 0.12,
        chromaticShare: 0.2,
        meanHue: 108,
        meanSaturation: 34,
        meanLuminance: 24,
        zoneShares: { shadows: 0.72, midtones: 0.28, highlights: 0 },
      },
    });

    const result = analyzeHslChannels({
      channelStats: natureStats,
      wheels: coolAnalog,
      harmonyId: 'analogous',
      spreadAngle: 24,
    });

    const yellowRec = result.recommendations.find((r) => r.channelId === 'yellow');
    const greenRec = result.recommendations.find((r) => r.channelId === 'green');
    expect(yellowRec).toBeDefined();
    expect(greenRec).toBeDefined();

    // Gelb (~58° Richtung kühl 196° -> +) erhält positiven Farbton-Zug + moderate Sättigung (kein -50)
    // und nennt im Text den realen Lightroom-Nachbarkanal «Grün» (nicht «Blau»/«Cyan»)
    expectValidStep5Range(yellowRec!.hueRange);
    expect(yellowRec!.hueRange!.min).toBeGreaterThan(0);
    expectValidStep5Range(yellowRec!.saturationRange);
    expect(yellowRec!.saturationRange!.min).toBeGreaterThanOrEqual(-35);
    expect(yellowRec!.reason).toContain('Richtung Grün');
    expect(yellowRec!.reason).not.toContain('Richtung Blau');
    expect(yellowRec!.reason).not.toContain('Richtung Cyan');
    // Moderater, nicht-grellem Gelb-Ausläufer keine unnötige Tiefen-Luminanz aufdrücken
    expect(yellowRec!.luminanceRange).toBeUndefined();

    // Dunkles Waldgrün (~108° in Tiefen) erhält positiven Farbton-Zug Richtung «Aquamarin» + negative Luminanz für Dichte
    expectValidStep5Range(greenRec!.hueRange);
    expect(greenRec!.hueRange!.min).toBeGreaterThan(0);
    expect(greenRec!.reason).toContain('Richtung Aquamarin');
    expectValidStep5Range(greenRec!.luminanceRange);
    expect(greenRec!.luminanceRange!.max).toBeLessThan(0);
  });
});
