import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Compass, RotateCcw } from 'lucide-react';
import { CURVE_PRESETS } from '../../../data/curvePresets';
import {
  cloneCurveSet,
  createIdentityCurves,
  evaluateRgbCurves,
  interpolateCurveSets,
  normalizeCurveSet,
  resetAnchorPoint,
  resetChannel,
  updateAnchorPoint,
} from '../../../engine/rgbCurves';
import type {
  CurveAnchorIndex,
  CurveBridgePayload,
  CurvePresetDefinition,
  RgbChannel,
  RgbCurveSet,
} from '../../../types/studio';
import { CurveEditorCard } from './CurveEditorCard';
import { CurvePresetsCard } from './CurvePresetsCard';
import { LiveImpactCard } from './LiveImpactCard';

interface CurvesTrainerViewProps {
  bridgePayload: CurveBridgePayload | null;
  onBackToCompanion: () => void;
}

const ANIMATION_DURATION_MS = 300;

export function CurvesTrainerView({
  bridgePayload,
  onBackToCompanion,
}: CurvesTrainerViewProps) {
  const normalizedBridgeCurves = useMemo(
    () => (bridgePayload ? normalizeCurveSet(bridgePayload.rgbCurves) : null),
    [bridgePayload]
  );

  const [curves, setCurves] = useState<RgbCurveSet>(() =>
    normalizedBridgeCurves
      ? cloneCurveSet(normalizedBridgeCurves)
      : createIdentityCurves()
  );
  const [activeChannel, setActiveChannel] = useState<RgbChannel>('b');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<
    'sandbox' | 'preset' | 'bridge'
  >(() => (normalizedBridgeCurves ? 'bridge' : 'sandbox'));
  const [isModified, setIsModified] = useState(false);

  // Refs für unterbrechungsfreie 300-ms-Animationen (sofortiger Abbruch bei manuellem Eingriff)
  const animFrameRef = useRef<number | null>(null);
  const curvesRef = useRef<RgbCurveSet>(curves);
  curvesRef.current = curves;

  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  useEffect(() => cancelAnimation, [cancelAnimation]);

  const animateToCurves = useCallback(
    (target: RgbCurveSet) => {
      cancelAnimation();
      const startCurves = cloneCurveSet(curvesRef.current);
      const targetCurves = cloneCurveSet(target);
      const startTime = performance.now();

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / ANIMATION_DURATION_MS);
        // Sanftes Cubic-Ease-Out
        const eased = 1 - Math.pow(1 - rawT, 3);
        const frameCurves =
          rawT >= 1
            ? targetCurves
            : interpolateCurveSets(startCurves, targetCurves, eased);

        curvesRef.current = frameCurves;
        setCurves(frameCurves);

        if (rawT < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };

      animFrameRef.current = requestAnimationFrame(step);
    },
    [cancelAnimation]
  );

  // Neue Übergabe aus dem Begleiter zuverlässig übernehmen (über loadedAt-Token)
  const lastBridgeTokenRef = useRef<number | string | null>(
    bridgePayload ? (bridgePayload.loadedAt ?? bridgePayload.recipeId) : null
  );

  useEffect(() => {
    if (!bridgePayload || !normalizedBridgeCurves) return;
    const token = bridgePayload.loadedAt ?? bridgePayload.recipeId;
    if (token === lastBridgeTokenRef.current) return;

    lastBridgeTokenRef.current = token;
    cancelAnimation();
    const next = cloneCurveSet(normalizedBridgeCurves);
    curvesRef.current = next;
    setCurves(next);
    setActiveSource('bridge');
    setActivePresetId(null);
    setIsModified(false);
  }, [bridgePayload, normalizedBridgeCurves, cancelAnimation]);

  const evaluation = useMemo(() => evaluateRgbCurves(curves, 96), [curves]);

  const handleChangeAnchor = useCallback(
    (channel: RgbChannel, index: CurveAnchorIndex, nextY: number) => {
      cancelAnimation();
      setCurves((prev) => updateAnchorPoint(prev, channel, index, nextY));
      setIsModified(true);
    },
    [cancelAnimation]
  );

  const handleResetAnchor = useCallback(
    (channel: RgbChannel, index: CurveAnchorIndex) => {
      cancelAnimation();
      setCurves((prev) => resetAnchorPoint(prev, channel, index));
      setIsModified(true);
    },
    [cancelAnimation]
  );

  const handleResetChannel = useCallback(
    (channel: RgbChannel) => {
      cancelAnimation();
      setCurves((prev) => resetChannel(prev, channel));
      setIsModified(true);
    },
    [cancelAnimation]
  );

  const handleResetAll = useCallback(() => {
    cancelAnimation();
    const identity = createIdentityCurves();
    curvesRef.current = identity;
    setCurves(identity);
    setActivePresetId(null);
    setActiveSource('sandbox');
    setIsModified(false);
  }, [cancelAnimation]);

  const handleSelectPreset = useCallback(
    (preset: CurvePresetDefinition) => {
      setActivePresetId(preset.id);
      setActiveSource('preset');
      setIsModified(false);
      animateToCurves(preset.curves);
    },
    [animateToCurves]
  );

  const handleRestoreActivePreset = useCallback(() => {
    if (!activePresetId) return;
    const preset = CURVE_PRESETS.find((p) => p.id === activePresetId);
    if (!preset) return;
    setActiveSource('preset');
    setIsModified(false);
    animateToCurves(preset.curves);
  }, [activePresetId, animateToCurves]);

  const handleRestoreBridge = useCallback(() => {
    if (!normalizedBridgeCurves) return;
    setActiveSource('bridge');
    setActivePresetId(null);
    setIsModified(false);
    animateToCurves(normalizedBridgeCurves);
  }, [normalizedBridgeCurves, animateToCurves]);

  const bridgeStatusLabel =
    activeSource === 'bridge'
      ? isModified
        ? 'Angepasst'
        : 'Aktiv'
      : 'Im Vergleich';

  return (
    <div className="space-y-3.5">
      {/* Kontext-Brücke vom Begleiter (nur sichtbar, wenn ein Rezept übergeben wurde) */}
      {bridgePayload && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3A3A3A] bg-[#252525] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Compass
              className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
            <span className="truncate text-xs text-[#E0E0E0]">
              Aus Begleiter geladen:{' '}
              <strong className="font-semibold">
                {bridgePayload.harmonyLabel}
              </strong>
            </span>
            <span className="shrink-0 rounded border border-[#3A3A3A] bg-[#1E1E1E] px-1.5 py-0.5 text-[10px] font-medium text-[#9A9A9A]">
              {bridgeStatusLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {(activeSource !== 'bridge' || isModified) && (
              <button
                type="button"
                onClick={handleRestoreBridge}
                className="inline-flex items-center gap-1 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A]/70 hover:bg-[#2F2F2F]"
              >
                <RotateCcw
                  className="h-3 w-3 text-[#9A9A9A]"
                  strokeWidth={1.8}
                />
                <span>Begleiter-Rezept laden</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToCompanion}
              className="inline-flex items-center gap-1 rounded-md border border-[#3A3A3A] bg-[#2F2F2F] px-2.5 py-1 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A]"
            >
              <ArrowLeft
                className="h-3 w-3 text-[#9A9A9A]"
                strokeWidth={1.8}
              />
              <span>Zurück zum Begleiter</span>
            </button>
          </div>
        </div>
      )}

      {/* 2-Spalten-Split (~48 % / 52 % ab 900 px), darunter sauber vertikal gestapelt */}
      <div className="grid grid-cols-1 gap-3.5 desktop:grid-cols-[minmax(360px,48%)_minmax(0,52%)] desktop:items-start desktop:gap-4">
        {/* Linke Spalte: Interaktiver RGB-Kurven-Editor + X-achsbündiger Grauverlauf */}
        <div className="desktop:sticky desktop:top-[60px]">
          <CurveEditorCard
            curves={curves}
            activeChannel={activeChannel}
            channelStats={evaluation.channelStats}
            gradientSamples={evaluation.gradientSamples}
            isIdentity={evaluation.isIdentity}
            onSelectChannel={setActiveChannel}
            onChangeAnchor={handleChangeAnchor}
            onResetAnchor={handleResetAnchor}
            onResetChannel={handleResetChannel}
            onResetAll={handleResetAll}
            onUserInteractionStart={cancelAnimation}
          />
        </div>

        {/* Rechte Spalte: Live-Wirkung oben auf Augenhöhe + dauerhaft sichtbare Rezept-Beispiele */}
        <div className="space-y-3.5">
          <LiveImpactCard evaluation={evaluation} />

          <CurvePresetsCard
            activePresetId={activePresetId}
            activeSource={activeSource}
            isModified={isModified}
            bridgePayload={bridgePayload}
            onSelectPreset={handleSelectPreset}
            onRestoreActivePreset={handleRestoreActivePreset}
          />
        </div>
      </div>
    </div>
  );
}
