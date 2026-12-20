import { describe, expect, it } from 'vitest';
import type { HslChannelStats, ZoneStats } from '../types/analyzer';
import type { WheelZone } from '../types/color';
import { shortestAngleDelta } from './colorSpaces';
import { getAnchorZone } from './harmonies';
import { optimizePhotoHarmonySuggestions } from './harmonyOptimizer';
import { HSL_CHANNEL_DEFINITIONS } from './imageAnalyzer';

function makeZoneStats(
  config: Record<
    WheelZone,
    {
      pixelShare: number;
      meanHue: number;
      meanSaturation: number;
      chromaStrength: number;
      isNeutral: boolean;
    }
  >
): Record<WheelZone, ZoneStats> {
  const build = (zone: WheelZone): ZoneStats => {
    const c = config[zone];
    const rad = (c.meanHue * Math.PI) / 180;
    return {
      zone,
      ...c,
      centroidX: c.isNeutral ? 0 : Math.cos(rad) * c.chromaStrength,
      centroidY: c.isNeutral ? 0 : Math.sin(rad) * c.chromaStrength,
    };
  };
  return {
    shadows: build('shadows'),
    midtones: build('midtones'),
    highlights: build('highlights'),
  };
}

function makeChannelStats(
  entries: Partial<Record<HslChannelStats['id'], Partial<HslChannelStats>>>
): HslChannelStats[] {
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
    ...(entries[def.id] ?? {}),
  }));
}

describe('harmonyOptimizer – 6-Permutationen-Optimierung & mathematische Nähe', () => {
  it('findet nicht-zyklische T/M/L-Permutation (warme Tiefen, neutrale Mitteltöne, kühle Lichter)', () => {
    const zoneStats = makeZoneStats({
      shadows: {
        pixelShare: 0.36,
        meanHue: 34,
        meanSaturation: 52,
        chromaStrength: 0.34,
        isNeutral: false,
      },
      midtones: {
        pixelShare: 0.34,
        meanHue: 0,
        meanSaturation: 4,
        chromaStrength: 0.01,
        isNeutral: true,
      },
      highlights: {
        pixelShare: 0.3,
        meanHue: 226,
        meanSaturation: 48,
        chromaStrength: 0.31,
        isNeutral: false,
      },
    });

    const channelStats = makeChannelStats({
      orange: {
        pixelShare: 0.32,
        chromaticShare: 0.54,
        meanHue: 34,
        meanSaturation: 52,
        meanLuminance: 24,
        zoneShares: { shadows: 0.85, midtones: 0.1, highlights: 0.05 },
      },
      blue: {
        pixelShare: 0.28,
        chromaticShare: 0.46,
        meanHue: 226,
        meanSaturation: 48,
        meanLuminance: 76,
        zoneShares: { shadows: 0.05, midtones: 0.15, highlights: 0.8 },
      },
    });

    const suggestions = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'medium',
      dominantHue: 34,
      colorModel: 'ryb',
    });

    expect(suggestions).toHaveLength(3);

    // Dual-Tone sollte bei neutralen Mitteltönen und komplementären Tiefen/Lichtern sehr weit vorne liegen
    const dualTone = suggestions.find((s) => s.harmonyId === 'dual-tone');
    expect(dualTone).toBeDefined();
    expect(dualTone!.wheels.midtones.isNeutral).toBe(true);
    expect(
      Math.abs(shortestAngleDelta(dualTone!.wheels.shadows.hue, 34))
    ).toBeLessThan(12);
    expect(
      Math.abs(shortestAngleDelta(dualTone!.wheels.highlights.hue, 226))
    ).toBeLessThan(12);
    expect(dualTone!.fitScore).toBeLessThan(12);
  });

  it('legt im Dual-Tone-Modus die Neutral-Zone automatisch auf die farbneutralste Zone (z. B. Lichter)', () => {
    const zoneStats = makeZoneStats({
      shadows: {
        pixelShare: 0.4,
        meanHue: 224,
        meanSaturation: 50,
        chromaStrength: 0.32,
        isNeutral: false,
      },
      midtones: {
        pixelShare: 0.38,
        meanHue: 34,
        meanSaturation: 46,
        chromaStrength: 0.29,
        isNeutral: false,
      },
      highlights: {
        pixelShare: 0.22,
        meanHue: 0,
        meanSaturation: 3,
        chromaStrength: 0.01,
        isNeutral: true,
      },
    });

    const channelStats = makeChannelStats({
      blue: {
        pixelShare: 0.35,
        chromaticShare: 0.55,
        meanHue: 224,
        meanSaturation: 50,
        meanLuminance: 22,
        zoneShares: { shadows: 0.85, midtones: 0.15, highlights: 0 },
      },
      orange: {
        pixelShare: 0.28,
        chromaticShare: 0.45,
        meanHue: 34,
        meanSaturation: 46,
        meanLuminance: 50,
        zoneShares: { shadows: 0.1, midtones: 0.85, highlights: 0.05 },
      },
    });

    const suggestions = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'medium',
      dominantHue: 224,
      colorModel: 'ryb',
    });

    const dualTone = suggestions.find((s) => s.harmonyId === 'dual-tone');
    expect(dualTone).toBeDefined();
    expect(dualTone!.wheels.highlights.isNeutral).toBe(true);
    expect(dualTone!.wheels.shadows.isNeutral).toBe(false);
    expect(dualTone!.wheels.midtones.isNeutral).toBe(false);
  });

  it('optimiert bei Analog sowohl Anker, Spreizung als auch umgekehrte Zonenreihenfolge', () => {
    // Umgekehrte Analog-Reihenfolge: Tiefen 154°, Mitteltöne 120°, Lichter 86° (Spreizung ~34°)
    const zoneStats = makeZoneStats({
      shadows: {
        pixelShare: 0.35,
        meanHue: 154,
        meanSaturation: 48,
        chromaStrength: 0.3,
        isNeutral: false,
      },
      midtones: {
        pixelShare: 0.35,
        meanHue: 120,
        meanSaturation: 45,
        chromaStrength: 0.28,
        isNeutral: false,
      },
      highlights: {
        pixelShare: 0.3,
        meanHue: 86,
        meanSaturation: 44,
        chromaStrength: 0.27,
        isNeutral: false,
      },
    });

    const channelStats = makeChannelStats({
      green: {
        pixelShare: 0.55,
        chromaticShare: 0.72,
        meanHue: 118,
        meanSaturation: 46,
        meanLuminance: 48,
        zoneShares: { shadows: 0.25, midtones: 0.5, highlights: 0.25 },
      },
      aqua: {
        pixelShare: 0.22,
        chromaticShare: 0.28,
        meanHue: 156,
        meanSaturation: 48,
        meanLuminance: 24,
        zoneShares: { shadows: 0.85, midtones: 0.15, highlights: 0 },
      },
    });

    const suggestions = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'low',
      dominantHue: 120,
      colorModel: 'rgb',
    });

    expect(suggestions[0]!.harmonyId).toBe('analogous');
    expect(suggestions[0]!.spreadAngle).toBeGreaterThanOrEqual(26);
    expect(
      Math.abs(shortestAngleDelta(suggestions[0]!.wheels.shadows.hue, 154))
    ).toBeLessThan(10);
    expect(
      Math.abs(shortestAngleDelta(suggestions[0]!.wheels.midtones.hue, 120))
    ).toBeLessThan(6);
    expect(
      Math.abs(shortestAngleDelta(suggestions[0]!.wheels.highlights.hue, 86))
    ).toBeLessThan(10);
  });

  it('liefert stets 3 eindeutige Familien, aufsteigend nach fitScore sortiert, mit ehrlicher fitNote und konsistentem roleRotation', () => {
    const zoneStats = makeZoneStats({
      shadows: {
        pixelShare: 0.45,
        meanHue: 210,
        meanSaturation: 42,
        chromaStrength: 0.25,
        isNeutral: false,
      },
      midtones: {
        pixelShare: 0.35,
        meanHue: 130,
        meanSaturation: 38,
        chromaStrength: 0.22,
        isNeutral: false,
      },
      highlights: {
        pixelShare: 0.2,
        meanHue: 45,
        meanSaturation: 40,
        chromaStrength: 0.24,
        isNeutral: false,
      },
    });

    const channelStats = makeChannelStats({
      blue: {
        pixelShare: 0.35,
        chromaticShare: 0.45,
        meanHue: 210,
        meanSaturation: 42,
        meanLuminance: 25,
        zoneShares: { shadows: 0.8, midtones: 0.2, highlights: 0 },
      },
      green: {
        pixelShare: 0.25,
        chromaticShare: 0.35,
        meanHue: 130,
        meanSaturation: 38,
        meanLuminance: 48,
        zoneShares: { shadows: 0.2, midtones: 0.7, highlights: 0.1 },
      },
      yellow: {
        pixelShare: 0.15,
        chromaticShare: 0.2,
        meanHue: 45,
        meanSaturation: 40,
        meanLuminance: 75,
        zoneShares: { shadows: 0.05, midtones: 0.25, highlights: 0.7 },
      },
    });

    const suggestions = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'high',
      dominantHue: 210,
      colorModel: 'ryb',
    });

    expect(suggestions).toHaveLength(3);
    // Keine doppelten Harmonie-Familien
    const uniqueFamilies = new Set(suggestions.map((s) => s.harmonyId));
    expect(uniqueFamilies.size).toBe(3);

    // Primär nach mathematischer Nähe sortiert
    expect(suggestions[0]!.fitScore!).toBeLessThanOrEqual(suggestions[1]!.fitScore!);
    expect(suggestions[1]!.fitScore!).toBeLessThanOrEqual(suggestions[2]!.fitScore!);

    for (const s of suggestions) {
      expect(s.fitNote).toBeDefined();
      expect(s.fitNote!.length).toBeGreaterThan(10);
      expect(s.zoneSlotOrder).toBeDefined();
      // roleRotation zeigt auf die Zone mit dem Basis-Anker (idealHue === anchorHue)
      const anchorZone = getAnchorZone(s.harmonyId, s.roleRotation);
      expect(s.wheels[anchorZone].idealHue).toBe(s.anchorHue);
    }
  });

  it('straft Geisterfarben beim kühlen Sturmfoto (1 aktive Zone 223° Blau + kleiner Gelb-Anteil) ab und platziert Analog sicher in den Top 3', () => {
    // Reales Sturmfoto-Szenario: Tiefen neutral, Mitteltöne 223° Blau, Lichter neutral, leichter Gelb-Anteil
    const zoneStats = makeZoneStats({
      shadows: {
        pixelShare: 0.52,
        meanHue: 215,
        meanSaturation: 8,
        chromaStrength: 0.04,
        isNeutral: true,
      },
      midtones: {
        pixelShare: 0.42,
        meanHue: 223,
        meanSaturation: 36,
        chromaStrength: 0.24,
        isNeutral: false,
      },
      highlights: {
        pixelShare: 0.06,
        meanHue: 205,
        meanSaturation: 6,
        chromaStrength: 0.03,
        isNeutral: true,
      },
    });

    const channelStats = makeChannelStats({
      blue: {
        pixelShare: 0.36,
        chromaticShare: 0.8,
        meanHue: 223,
        meanSaturation: 38,
        meanLuminance: 42,
        zoneShares: { shadows: 0.25, midtones: 0.7, highlights: 0.05 },
      },
      aqua: {
        pixelShare: 0.04,
        chromaticShare: 0.08,
        meanHue: 186,
        meanSaturation: 26,
        meanLuminance: 46,
        zoneShares: { shadows: 0.2, midtones: 0.7, highlights: 0.1 },
      },
      yellow: {
        pixelShare: 0.05,
        chromaticShare: 0.12,
        meanHue: 58,
        meanSaturation: 32,
        meanLuminance: 54,
        zoneShares: { shadows: 0.1, midtones: 0.85, highlights: 0.05 },
      },
    });

    const suggestions = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'medium',
      dominantHue: 223,
      colorModel: 'ryb',
    });

    expect(suggestions).toHaveLength(3);

    // Analog muss beim kühlen Sturmfoto klar auf Platz 1 mit 3 Punkten und natürlicher Spreizung (>= 18°) landen
    const analogIdx = suggestions.findIndex((s) => s.harmonyId === 'analogous');
    expect(analogIdx).toBe(0);
    expect(suggestions[0]!.suitability).toBe(3);
    expect(suggestions[0]!.spreadAngle).toBeGreaterThanOrEqual(18);

    // Geisterfarben-Triadisch (mit erfundenem Rot ~0°) darf nicht vor Analog stehen
    const triadicIdx = suggestions.findIndex((s) => s.harmonyId === 'triadic');
    if (triadicIdx >= 0) {
      expect(analogIdx).toBeLessThan(triadicIdx);
    }

    // Kontrast-Option mit neuer Gegenfarbe (Dual-Tone) darf nicht 3 volle Punkte erhalten
    const dualTone = suggestions.find((s) => s.harmonyId === 'dual-tone');
    if (dualTone) {
      expect(dualTone.suitability).toBeLessThanOrEqual(2);
    }

    // Streng monotone Eignungspunkte (kein Widerspruch zwischen Rangfolge und Punkten)
    expect(suggestions[0]!.suitability).toBeGreaterThanOrEqual(
      suggestions[1]!.suitability
    );
    expect(suggestions[1]!.suitability).toBeGreaterThanOrEqual(
      suggestions[2]!.suitability
    );

    // Differenzierte Einordnungs-Texte (nicht alle 3 identisch) und knappe Einzeiler
    const uniqueNotes = new Set(suggestions.map((s) => s.fitNote));
    expect(uniqueNotes.size).toBeGreaterThanOrEqual(2);
    for (const s of suggestions) {
      expect(s.fitNote!.length).toBeLessThanOrEqual(75);
    }
  });

  it('berücksichtigt optionale sekundäre Motiv-/Stimmungs-Gewichtung live ohne den Foto-Fit auszuhebeln', () => {
    const zoneStats = makeZoneStats({
      shadows: {
        pixelShare: 0.42,
        meanHue: 215,
        meanSaturation: 36,
        chromaStrength: 0.22,
        isNeutral: false,
      },
      midtones: {
        pixelShare: 0.36,
        meanHue: 185,
        meanSaturation: 12,
        chromaStrength: 0.05,
        isNeutral: true,
      },
      highlights: {
        pixelShare: 0.22,
        meanHue: 40,
        meanSaturation: 34,
        chromaStrength: 0.2,
        isNeutral: false,
      },
    });

    const channelStats = makeChannelStats({
      blue: {
        pixelShare: 0.35,
        chromaticShare: 0.56,
        meanHue: 215,
        meanSaturation: 36,
        meanLuminance: 26,
        zoneShares: { shadows: 0.8, midtones: 0.2, highlights: 0 },
      },
      orange: {
        pixelShare: 0.22,
        chromaticShare: 0.44,
        meanHue: 40,
        meanSaturation: 34,
        meanLuminance: 74,
        zoneShares: { shadows: 0.05, midtones: 0.2, highlights: 0.75 },
      },
    });

    const dramatic = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'medium',
      dominantHue: 215,
      colorModel: 'ryb',
      scenarioId: 'landscape-mountains',
      moodId: 'dramatic-cinematic',
    });

    const calmForest = optimizePhotoHarmonySuggestions({
      zoneStats,
      channelStats,
      spreadCategory: 'medium',
      dominantHue: 215,
      colorModel: 'ryb',
      scenarioId: 'nature-forest',
      moodId: 'calm-natural',
    });

    expect(dramatic).toHaveLength(3);
    expect(calmForest).toHaveLength(3);
    // Dramatisch/Landschaft bevorzugt klaren Zwei-Zonen- oder Komplementär-Kontrast ganz vorne
    expect(['dual-tone', 'complementary']).toContain(dramatic[0]!.harmonyId);
    // Ruhig/Wald hebt ruhigere/organische Familien deutlich an (andere Rangfolge oder andere Scores)
    const dramaticOrder = dramatic.map((s) => `${s.harmonyId}:${s.fitScore}`).join(',');
    const calmOrder = calmForest.map((s) => `${s.harmonyId}:${s.fitScore}`).join(',');
    expect(calmOrder).not.toBe(dramaticOrder);
  });
});
