import { RotateCcw, Sparkles } from 'lucide-react';
import { CURVE_PRESETS } from '../../../data/curvePresets';
import {
  RGB_CHANNEL_META,
  samplePchipCurve,
} from '../../../engine/rgbCurves';
import type { CurvePoint } from '../../../types/recipe';
import type {
  CurveBridgePayload,
  CurvePresetDefinition,
  RgbCurveSet,
} from '../../../types/studio';

interface CurvePresetsCardProps {
  activePresetId: string | null;
  activeSource: 'sandbox' | 'preset' | 'bridge';
  isModified: boolean;
  bridgePayload: CurveBridgePayload | null;
  onSelectPreset: (preset: CurvePresetDefinition) => void;
  onRestoreActivePreset: () => void;
}

function buildMiniPath(
  points: readonly CurvePoint[],
  w: number,
  h: number,
  pad: number
): string {
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const sampled = samplePchipCurve(points, 24);
  return sampled
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${(pad + pt.x * innerW).toFixed(1)} ${(pad + (1 - pt.y) * innerH).toFixed(1)}`
    )
    .join(' ');
}

function PresetMiniSvg({ curves }: { curves: RgbCurveSet }) {
  const w = 62;
  const h = 46;
  const pad = 4;

  return (
    <svg
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      className="block shrink-0 rounded border border-[#3A3A3A] bg-[#1E1E1E]"
      aria-hidden="true"
    >
      <line
        x1={pad}
        y1={h - pad}
        x2={w - pad}
        y2={pad}
        stroke="#9A9A9A"
        strokeOpacity={0.3}
        strokeWidth={0.8}
        strokeDasharray="2 2"
      />
      <path
        d={buildMiniPath(curves.r, w, h, pad)}
        fill="none"
        stroke={RGB_CHANNEL_META.r.strokeHex}
        strokeWidth={1.35}
        strokeLinecap="round"
      />
      <path
        d={buildMiniPath(curves.g, w, h, pad)}
        fill="none"
        stroke={RGB_CHANNEL_META.g.strokeHex}
        strokeWidth={1.35}
        strokeLinecap="round"
      />
      <path
        d={buildMiniPath(curves.b, w, h, pad)}
        fill="none"
        stroke={RGB_CHANNEL_META.b.strokeHex}
        strokeWidth={1.35}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CurvePresetsCard({
  activePresetId,
  activeSource,
  isModified,
  bridgePayload,
  onSelectPreset,
  onRestoreActivePreset,
}: CurvePresetsCardProps) {
  const activePreset =
    activePresetId !== null
      ? (CURVE_PRESETS.find((p) => p.id === activePresetId) ?? null)
      : null;

  return (
    <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
            Kuratierte Rezept-Beispiele
          </h2>
          <p className="mt-0.5 text-[11px] text-[#9A9A9A]">
            Per Klick weich in die Kurve animieren und direkt frei weiterbearbeiten
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {activeSource === 'preset' && isModified && (
            <>
              <span className="rounded border border-[#9A9A9A]/60 bg-[#2F2F2F] px-2 py-0.5 text-[10px] font-medium text-[#E0E0E0]">
                Angepasst (Sandbox)
              </span>
              <button
                type="button"
                onClick={onRestoreActivePreset}
                className="inline-flex items-center gap-1 rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[10px] font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A]/70 hover:bg-[#2F2F2F]"
              >
                <RotateCcw className="h-2.5 w-2.5 text-[#9A9A9A]" strokeWidth={1.8} />
                <span>Beispiel zurücksetzen</span>
              </button>
            </>
          )}
          {activeSource === 'sandbox' && isModified && (
            <span className="rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[10px] font-medium text-[#9A9A9A]">
              Freie Sandbox
            </span>
          )}
        </div>
      </div>

      {/* 6 kuratierte Foto-Kurven */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {CURVE_PRESETS.map((preset) => {
          const isSelected =
            activeSource === 'preset' && activePresetId === preset.id;

          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectPreset(preset)}
              className={`flex items-center gap-2.5 rounded-md border p-2 text-left transition-colors ${
                isSelected
                  ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                  : 'border-[#3A3A3A] bg-[#1E1E1E] hover:border-[#9A9A9A]/60 hover:bg-[#2F2F2F]/65'
              }`}
            >
              <PresetMiniSvg curves={preset.curves} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-xs font-medium text-[#E0E0E0]">
                    {preset.title}
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[#9A9A9A]">
                  {preset.subtitle}
                </p>
                <span className="mt-1 inline-block text-[10px] text-[#9A9A9A]/85">
                  {preset.genreLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Erklärungsbox «Warum wirkt das?» */}
      <div className="mt-3 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-3">
        {activeSource === 'preset' && activePreset ? (
          <>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
                  strokeWidth={1.8}
                />
                <h3 className="text-xs font-semibold text-[#E0E0E0]">
                  Warum wirkt «{activePreset.title}»?
                </h3>
              </div>
              {isModified && (
                <span className="text-[10px] text-[#9A9A9A]">
                  Ausgangsbasis
                </span>
              )}
            </div>
            <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
              {activePreset.explanation}
            </p>
          </>
        ) : activeSource === 'bridge' && bridgePayload ? (
          <>
            <div className="mb-1.5 flex items-center gap-1.5">
              <Sparkles
                className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
                strokeWidth={1.8}
              />
              <h3 className="text-xs font-semibold text-[#E0E0E0]">
                Übernommene Begleiter-Kurve ({bridgePayload.harmonyLabel})
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
              {bridgePayload.rgbCurves.summary}
            </p>
            <p className="mt-1.5 text-[11px] text-[#9A9A9A]">
              Klicke oben auf eines der 6 Beispiele für einen direkten Vergleich
              – dein Begleiter-Rezept lässt sich oben jederzeit mit einem Klick
              wiederherstellen.
            </p>
          </>
        ) : (
          <>
            <div className="mb-1 flex items-center gap-1.5">
              <Sparkles
                className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
                strokeWidth={1.8}
              />
              <h3 className="text-xs font-semibold text-[#E0E0E0]">
                Warum wirkt das?
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-[#9A9A9A]">
              Wähle oben eines der 6 kuratierten Foto-Beispiele, um die
              dazugehörige Kurvenform samt Erklärung zu sehen – oder experimentiere
              links frei im Sandbox-Modus mit den Gegenfarben.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
