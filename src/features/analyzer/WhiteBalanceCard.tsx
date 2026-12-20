import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { InfoPopover } from '../../components/InfoPopover';
import type {
  AnalyzerMode,
  WhiteBalanceDecision,
  WhiteBalanceReport,
} from '../../types/analyzer';

interface WhiteBalanceCardProps {
  report: WhiteBalanceReport;
  decision: WhiteBalanceDecision;
  mode: AnalyzerMode;
  onDecisionChange: (decision: WhiteBalanceDecision) => void;
}

function shiftToPercent(shift: number): number {
  return Math.max(4, Math.min(96, ((shift + 1) / 2) * 100));
}

export function WhiteBalanceCard({
  report,
  decision,
  mode,
  onDecisionChange,
}: WhiteBalanceCardProps) {
  // Auto-Collapse bei neutralem Befund, nach Nutzer-Entscheidung oder im Referenz-Modus
  const shouldAutoCollapse =
    mode === 'reference' ||
    !report.hasColorCast ||
    decision === 'virtual-applied' ||
    decision === 'keep-mood';

  const [manualOpen, setManualOpen] = useState(!shouldAutoCollapse);

  useEffect(() => {
    setManualOpen(!shouldAutoCollapse);
  }, [shouldAutoCollapse, report]);

  const isExpanded = manualOpen;

  const statusText =
    mode === 'reference'
      ? 'Referenz-Modus · Originalfarben unverändert'
      : !report.hasColorCast
        ? 'Neutral · kein globaler Farbstich'
        : decision === 'virtual-applied'
          ? 'Virtuell neutralisiert'
          : decision === 'keep-mood'
            ? 'Stimmung gewollt (unverändert)'
            : 'Farbstich erkannt';

  return (
    <section
      aria-label="Schritt 1: Weissabgleich"
      className="rounded-lg border border-[#3A3A3A] bg-[#252525]"
    >
      {/* Kompakte Kopfzeile */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setManualOpen((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[#E0E0E0]"
        >
          {isExpanded ? (
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
          ) : (
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
          )}

          {report.hasColorCast && decision === 'pending' && (
            <Sliders
              className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
          )}

          <span className="shrink-0 text-xs font-semibold tracking-wide text-[#E0E0E0]">
            1 · Weissabgleich
          </span>

          <span className="truncate rounded bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-normal text-[#9A9A9A]">
            {statusText}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!isExpanded &&
            mode === 'own-photo' &&
            report.hasColorCast &&
            decision === 'virtual-applied' && (
              <button
                type="button"
                onClick={() => onDecisionChange('pending')}
                className="inline-flex items-center gap-1 rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:bg-[#2F2F2F]"
              >
                <RotateCcw className="h-3 w-3 text-[#9A9A9A]" strokeWidth={1.8} />
                <span>Rückgängig</span>
              </button>
            )}

          <InfoPopover topicId="whiteBalance" align="right" />
        </div>
      </div>

      {/* Aufgeklappter Check mit ehrlichen Temperatur- & Tonungs-Achsen (ohne Kelvin) */}
      {isExpanded && (
        <div className="space-y-3 border-t border-[#3A3A3A] px-3.5 py-3">
          <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
            {mode === 'reference'
              ? 'Bei Referenzfotos bleibt der Original-Look unverändert, da die Farbstimmung Teil des Ziel-Gradings ist.'
              : report.summary}
          </p>

          {/* Zwei kompakte Lightroom-Achsen mit ehrlichen Korrektur-Richtwerten */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* Temperatur */}
            <div className="rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#E0E0E0]">Temperatur</span>
                <span
                  className={`tabular-nums ${
                    report.temperatureCorrectionK
                      ? 'font-medium text-[#E0E0E0]'
                      : 'text-[#9A9A9A]'
                  }`}
                >
                  Richtwert {report.temperatureCorrectionLabel ?? '0'}
                </span>
              </div>
              <div
                className="relative h-2 w-full rounded-full border border-[#3A3A3A]"
                style={{
                  background:
                    'linear-gradient(90deg, #4A7BA7 0%, #2F2F2F 50%, #B89B49 100%)',
                }}
                aria-hidden="true"
              >
                <div className="absolute left-1/2 top-0 h-full w-px bg-[#9A9A9A]/60" />
                <div
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1E1E1E] bg-[#E0E0E0]"
                  style={{ left: `${shiftToPercent(report.temperatureShift)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#9A9A9A]">
                {report.temperatureLabel}
              </p>
            </div>

            {/* Tonung */}
            <div className="rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#E0E0E0]">Tonung</span>
                <span
                  className={`tabular-nums ${
                    report.tintCorrection
                      ? 'font-medium text-[#E0E0E0]'
                      : 'text-[#9A9A9A]'
                  }`}
                >
                  Richtwert {report.tintCorrectionLabel ?? '0'}
                </span>
              </div>
              <div
                className="relative h-2 w-full rounded-full border border-[#3A3A3A]"
                style={{
                  background:
                    'linear-gradient(90deg, #4E8C62 0%, #2F2F2F 50%, #9E5689 100%)',
                }}
                aria-hidden="true"
              >
                <div className="absolute left-1/2 top-0 h-full w-px bg-[#9A9A9A]/60" />
                <div
                  className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1E1E1E] bg-[#E0E0E0]"
                  style={{ left: `${shiftToPercent(report.tintShift)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-[#9A9A9A]">
                {report.tintLabel}
              </p>
            </div>
          </div>

          {/* Vollbreites 2-teiliges Segmented-Control ohne Vorauswahl bei pending */}
          {mode === 'own-photo' && report.hasColorCast && (
            <div
              role="group"
              aria-label="Weissabgleich-Entscheidung"
              className="grid w-full grid-cols-1 gap-1 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-0.5 sm:grid-cols-2"
            >
              <button
                type="button"
                aria-pressed={decision === 'virtual-applied'}
                onClick={() =>
                  onDecisionChange(
                    decision === 'virtual-applied' ? 'pending' : 'virtual-applied'
                  )
                }
                className={`rounded px-3 py-1.5 text-center text-xs transition-colors ${
                  decision === 'virtual-applied'
                    ? 'border border-[#9A9A9A]/60 bg-[#2F2F2F] font-medium text-[#E0E0E0]'
                    : 'border border-transparent bg-[#1E1E1E] font-normal text-[#9A9A9A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0]'
                }`}
              >
                Korrektur virtuell anwenden
              </button>

              <button
                type="button"
                aria-pressed={decision === 'keep-mood'}
                onClick={() => onDecisionChange('keep-mood')}
                className={`rounded px-3 py-1.5 text-center text-xs transition-colors ${
                  decision === 'keep-mood'
                    ? 'border border-[#9A9A9A]/60 bg-[#2F2F2F] font-medium text-[#E0E0E0]'
                    : 'border border-transparent bg-[#1E1E1E] font-normal text-[#9A9A9A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0]'
                }`}
              >
                So belassen (Stimmung gewollt)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
