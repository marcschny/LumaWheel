import {
  WHEEL_ZONES,
  WHEEL_ZONE_LABELS,
  WHEEL_ZONE_SHORT,
} from '../../../types/color';
import type { CurveEvaluationResult } from '../../../types/studio';
import { MiniColorWheel } from './MiniColorWheel';

interface LiveImpactCardProps {
  evaluation: CurveEvaluationResult;
}

export function LiveImpactCard({ evaluation }: LiveImpactCardProps) {
  return (
    <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
            Live-Wirkung · Lightroom-Übersetzung
          </h2>
          <p className="mt-0.5 text-[11px] text-[#9A9A9A]">
            Gekoppeltes Mini-Color-Wheel & direkte Übertragung auf die 3 Color Wheels
          </p>
        </div>
        {evaluation.blackPointLift >= 0.04 && (
          <span className="shrink-0 rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[10px] font-medium text-[#E0E0E0]">
            Matte +{Math.round(evaluation.blackPointLift * 100)} %
          </span>
        )}
      </div>

      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <MiniColorWheel zones={evaluation.zones} />

        <div className="w-full min-w-0 flex-1 space-y-2.5">
          {/* Klartext-Übersetzung */}
          <div className="rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-3 py-2 text-xs leading-relaxed text-[#E0E0E0]">
            {evaluation.lightroomSummary}
          </div>

          {/* Strukturierte 3-Zonen-Übersicht */}
          <div className="space-y-1.5">
            {WHEEL_ZONES.map((zone) => {
              const effect = evaluation.zones[zone];
              const isNeutral = effect.hue === null;

              return (
                <div
                  key={zone}
                  className="flex items-center justify-between gap-2 rounded-md border border-[#3A3A3A]/80 bg-[#1E1E1E] px-2.5 py-1.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#3A3A3A] bg-[#252525] text-[10px] font-semibold text-[#9A9A9A]">
                      {WHEEL_ZONE_SHORT[zone]}
                    </span>
                    <span className="text-xs text-[#9A9A9A]">
                      {WHEEL_ZONE_LABELS[zone]}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-sm border border-[#3A3A3A]"
                      style={{ backgroundColor: effect.swatchHex }}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-xs font-medium tabular-nums ${
                        isNeutral ? 'text-[#9A9A9A]' : 'text-[#E0E0E0]'
                      }`}
                    >
                      {isNeutral
                        ? 'Neutral'
                        : `~${effect.hue}° ${effect.colorName}`}
                    </span>
                    <span className="w-14 text-right text-[10px] text-[#9A9A9A]">
                      {effect.intensityLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
