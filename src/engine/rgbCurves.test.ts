import { describe, expect, it } from 'vitest';
import { CURVE_PRESETS } from '../data/curvePresets';
import { shortestAngleDelta } from './colorSpaces';
import {
  buildPchipEvaluator,
  createIdentityCurves,
  evaluateGrayscaleGradient,
  evaluateRgbCurves,
  interpolateCurveSets,
  normalizeCurveSet,
  resetAnchorPoint,
  resetChannel,
  samplePchipCurve,
  updateAnchorPoint,
} from './rgbCurves';

describe('rgbCurves – Reine PCHIP- & Wirkungs-Engine', () => {
  it('hält die Identitätskurve über alle Stufen exakt neutral', () => {
    const identity = createIdentityCurves();
    const evalR = buildPchipEvaluator(identity.r);

    for (let i = 0; i <= 100; i++) {
      const x = i / 100;
      expect(evalR(x)).toBeCloseTo(x, 6);
    }

    const result = evaluateRgbCurves(identity, 65);
    expect(result.isIdentity).toBe(true);
    expect(result.blackPointLift).toBe(0);

    for (const sample of result.gradientSamples) {
      expect(sample.gradedRgb.r).toBe(sample.gradedRgb.g);
      expect(sample.gradedRgb.g).toBe(sample.gradedRgb.b);
      expect(sample.gradedHex).toBe(sample.neutralHex);
    }

    expect(result.zones.shadows.hue).toBeNull();
    expect(result.zones.shadows.strength).toBe(0);
    expect(result.zones.midtones.hue).toBeNull();
    expect(result.zones.midtones.strength).toBe(0);
    expect(result.zones.highlights.hue).toBeNull();
    expect(result.zones.highlights.strength).toBe(0);
    expect(result.channelStats.r.isModified).toBe(false);
    expect(result.channelStats.g.isModified).toBe(false);
    expect(result.channelStats.b.isModified).toBe(false);
  });

  it('erzeugt beim Absenken von Rot exakt die Gegenfarbe Cyan (~180°)', () => {
    let curves = createIdentityCurves();
    curves = updateAnchorPoint(curves, 'r', 2, 0.35); // Mitteltöne Rot absenken

    const result = evaluateRgbCurves(curves);
    expect(result.zones.midtones.hue).not.toBeNull();
    expect(
      Math.abs(shortestAngleDelta(result.zones.midtones.hue!, 180))
    ).toBeLessThanOrEqual(2);
    expect(result.zones.midtones.colorName).toBe('Cyan');
    expect(result.zones.midtones.strength).toBeGreaterThan(0.25);
  });

  it('erzeugt beim Absenken von Grün exakt die Gegenfarbe Magenta (~300°)', () => {
    let curves = createIdentityCurves();
    curves = updateAnchorPoint(curves, 'g', 2, 0.35);

    const result = evaluateRgbCurves(curves);
    expect(result.zones.midtones.hue).not.toBeNull();
    expect(
      Math.abs(shortestAngleDelta(result.zones.midtones.hue!, 300))
    ).toBeLessThanOrEqual(2);
    expect(result.zones.midtones.colorName).toBe('Magenta');
  });

  it('erzeugt beim Absenken von Blau exakt die Gegenfarbe Gelb (~60°)', () => {
    let curves = createIdentityCurves();
    curves = updateAnchorPoint(curves, 'b', 3, 0.6); // Lichter Blau absenken

    const result = evaluateRgbCurves(curves);
    expect(result.zones.highlights.hue).not.toBeNull();
    expect(
      Math.abs(shortestAngleDelta(result.zones.highlights.hue!, 60))
    ).toBeLessThanOrEqual(2);
    expect(result.zones.highlights.colorName).toBe('Gelb');
  });

  it('erzeugt beim Anheben von R/G/B jeweils Rot (~0°), Grün (~120°) und Blau (~240°)', () => {
    const rUp = evaluateRgbCurves(
      updateAnchorPoint(createIdentityCurves(), 'r', 2, 0.65)
    );
    const gUp = evaluateRgbCurves(
      updateAnchorPoint(createIdentityCurves(), 'g', 2, 0.65)
    );
    const bUp = evaluateRgbCurves(
      updateAnchorPoint(createIdentityCurves(), 'b', 2, 0.65)
    );

    expect(Math.abs(shortestAngleDelta(rUp.zones.midtones.hue!, 0))).toBeLessThanOrEqual(2);
    expect(Math.abs(shortestAngleDelta(gUp.zones.midtones.hue!, 120))).toBeLessThanOrEqual(2);
    expect(Math.abs(shortestAngleDelta(bUp.zones.midtones.hue!, 240))).toBeLessThanOrEqual(2);
  });

  it('trennt Tiefen- und Lichter-Kurvenverbiegungen sauber voneinander', () => {
    let curves = createIdentityCurves();
    // Tiefen kühl (Blau hoch), Lichter warm (Blau runter)
    curves = updateAnchorPoint(curves, 'b', 1, 0.36);
    curves = updateAnchorPoint(curves, 'b', 3, 0.64);

    const result = evaluateRgbCurves(curves);
    expect(result.zones.shadows.hue).not.toBeNull();
    expect(result.zones.highlights.hue).not.toBeNull();

    expect(
      Math.abs(shortestAngleDelta(result.zones.shadows.hue!, 240))
    ).toBeLessThanOrEqual(3);
    expect(
      Math.abs(shortestAngleDelta(result.zones.highlights.hue!, 60))
    ).toBeLessThanOrEqual(3);

    // Mitteltöne bleiben weitgehend neutral
    expect(result.zones.midtones.strength).toBeLessThan(0.08);
    expect(result.lightroomSummary).toContain('Tiefen');
    expect(result.lightroomSummary).toContain('Lichter');
  });

  it('behandelt Faded-Film-Schwarzpunkt-Anhebungen (x = 0) korrekt', () => {
    // 1. Rein neutraler Matte-Lift über alle 3 Kanäle
    let neutralMatte = createIdentityCurves();
    neutralMatte = updateAnchorPoint(neutralMatte, 'r', 0, 0.1);
    neutralMatte = updateAnchorPoint(neutralMatte, 'g', 0, 0.1);
    neutralMatte = updateAnchorPoint(neutralMatte, 'b', 0, 0.1);

    const neutralEval = evaluateRgbCurves(neutralMatte);
    expect(neutralEval.blackPointLift).toBeCloseTo(0.1, 2);
    expect(neutralEval.gradientSamples[0]!.gradedRgb.r).toBeGreaterThanOrEqual(24);
    expect(neutralEval.zones.shadows.hue).toBeNull();
    expect(neutralEval.lightroomSummary).toContain('Matte');

    // 2. Kühler Faded-Film-Preset mit leicht höherem Blau am Schwarzpunkt
    const fadedPreset = CURVE_PRESETS.find((p) => p.id === 'faded-film-matte');
    expect(fadedPreset).toBeDefined();
    const fadedEval = evaluateRgbCurves(fadedPreset!.curves);
    expect(fadedEval.blackPointLift).toBeGreaterThan(0.07);
    expect(fadedEval.zones.shadows.hue).not.toBeNull();
    expect(fadedEval.zones.shadows.hue!).toBeGreaterThanOrEqual(190);
    expect(fadedEval.zones.shadows.hue!).toBeLessThanOrEqual(250);
  });

  it('garantiert PCHIP-Monotonie, exakte Stützstellen und strikte Grenzen [0, 1] ohne Überschwinger', () => {
    // Steiler Sprung: klassische kubische Splines würden hier massiv über 1 bzw. unter 0 schwingen
    const stepPoints = [
      { x: 0, y: 0 },
      { x: 0.25, y: 0 },
      { x: 0.5, y: 1 },
      { x: 0.75, y: 1 },
      { x: 1, y: 1 },
    ];

    const evalStep = buildPchipEvaluator(stepPoints);
    for (const pt of stepPoints) {
      expect(evalStep(pt.x)).toBeCloseTo(pt.y, 6);
    }

    let prev = -1;
    for (let i = 0; i <= 200; i++) {
      const x = i / 200;
      const y = evalStep(x);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
      // Monoton steigend auf monotonen Stützstellen
      expect(y + 1e-9).toBeGreaterThanOrEqual(prev);
      prev = y;
    }

    // Stetigkeit über benachbarte Samples prüfen
    const sampled = samplePchipCurve(stepPoints, 100);
    expect(sampled.length).toBe(101);
    for (const pt of sampled) {
      expect(pt.y).toBeGreaterThanOrEqual(0);
      expect(pt.y).toBeLessThanOrEqual(1);
    }
  });

  it('normalisiert, interpoliert und resettet Kanäle sowie einzelne Ankerpunkte korrekt', () => {
    const custom = normalizeCurveSet({
      r: [
        { x: 0, y: 0.05 },
        { x: 0.5, y: 0.6 },
        { x: 1, y: 0.95 },
      ],
      g: [],
      b: [
        { x: 0, y: -0.2 },
        { x: 1, y: 1.4 },
      ],
    });

    expect(custom.r).toHaveLength(5);
    expect(custom.g).toHaveLength(5);
    expect(custom.b).toHaveLength(5);
    expect(custom.b[0]!.y).toBe(0);
    expect(custom.b[4]!.y).toBe(1);

    const mid = interpolateCurveSets(createIdentityCurves(), custom, 0.5);
    expect(mid.r[2]!.y).toBeCloseTo(0.55, 2);

    const pointReset = resetAnchorPoint(custom, 'r', 2);
    expect(pointReset.r[2]!.y).toBe(0.5);

    const channelReset = resetChannel(custom, 'r');
    expect(channelReset.r.every((pt) => pt.y === pt.x)).toBe(true);
  });

  it('validiert alle 6 kuratierten Rezept-Beispiele in CURVE_PRESETS', () => {
    expect(CURVE_PRESETS.length).toBe(6);

    for (const preset of CURVE_PRESETS) {
      expect(preset.curves.r).toHaveLength(5);
      expect(preset.curves.g).toHaveLength(5);
      expect(preset.curves.b).toHaveLength(5);
      expect(preset.explanation.length).toBeGreaterThan(40);

      const gradient = evaluateGrayscaleGradient(preset.curves, 64);
      expect(gradient).toHaveLength(64);
      for (const sample of gradient) {
        expect(sample.gradedRgb.r).toBeGreaterThanOrEqual(0);
        expect(sample.gradedRgb.r).toBeLessThanOrEqual(255);
        expect(sample.gradedRgb.g).toBeGreaterThanOrEqual(0);
        expect(sample.gradedRgb.g).toBeLessThanOrEqual(255);
        expect(sample.gradedRgb.b).toBeGreaterThanOrEqual(0);
        expect(sample.gradedRgb.b).toBeLessThanOrEqual(255);
      }

      const evaluation = evaluateRgbCurves(preset.curves);
      expect(evaluation.isIdentity).toBe(false);
    }

    // Teal & Orange Split muss kühle Tiefen (Cyan/Blau) & warme Lichter (Orange/Gelb) liefern
    const tealOrange = CURVE_PRESETS.find((p) => p.id === 'teal-orange-split')!;
    const tealOrangeEval = evaluateRgbCurves(tealOrange.curves);
    expect(tealOrangeEval.zones.shadows.hue!).toBeGreaterThanOrEqual(190);
    expect(tealOrangeEval.zones.shadows.hue!).toBeLessThanOrEqual(230);
    expect(tealOrangeEval.zones.highlights.hue!).toBeGreaterThanOrEqual(20);
    expect(tealOrangeEval.zones.highlights.hue!).toBeLessThanOrEqual(55);
  });
});
