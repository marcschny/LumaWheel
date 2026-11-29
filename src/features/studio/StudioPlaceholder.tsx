import { ArrowLeft, BookOpen } from 'lucide-react';
import type { CurveBridgePayload } from '../../types/studio';
import { MiniRgbCurve } from '../companion/MiniRgbCurve';

interface StudioPlaceholderProps {
  bridgePayload: CurveBridgePayload | null;
  onBackToCompanion: () => void;
}

export function StudioPlaceholder({
  bridgePayload,
  onBackToCompanion,
}: StudioPlaceholderProps) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-6">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A]">
            <BookOpen className="h-4 w-4" strokeWidth={1.8} />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-[#E0E0E0]">
              Lern-Studio · Phase 3
            </h1>
            <p className="text-xs text-[#9A9A9A]">
              Interaktiver RGB-Gradationskurven-Trainer (folgt nach Phase 2)
            </p>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
          Dieser Bereich ist bewusst vom produktiven Begleiter getrennt und wird
          in Phase 3 mit dem interaktiven RGB-Gradationskurven-Trainer
          (Sandbox-Modus mit Live-Grauverlauf, Mini-Color-Wheel und kuratierten
          Rezept-Beispielen) ausgebaut.
        </p>

        {bridgePayload && (
          <div className="mt-5 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#9A9A9A]">
              Übergebene Kurven-Vorschau ({bridgePayload.harmonyLabel})
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <MiniRgbCurve curves={bridgePayload.rgbCurves} />
              <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
                {bridgePayload.rgbCurves.summary}
              </p>
            </div>
          </div>
        )}

        <div className="mt-5">
          <button
            type="button"
            onClick={onBackToCompanion}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3A3A3A] bg-[#2F2F2F] px-3 py-1.5 text-xs font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#9A9A9A]" strokeWidth={1.8} />
            <span>Zurück zum Begleiter</span>
          </button>
        </div>
      </section>
    </div>
  );
}
