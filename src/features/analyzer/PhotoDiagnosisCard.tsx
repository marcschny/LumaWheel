import { ArrowRight, Info, RotateCcw, ScanSearch, Sparkles } from 'lucide-react';
import { HARMONY_MAP } from '../../data/harmonyDefinitions';
import { getHueColorName, wheelToSwatchHex } from '../../engine/colorSpaces';
import type {
  AnalyzerMode,
  PhotoAnalysisResult,
  PhotoHarmonySuggestion,
} from '../../types/analyzer';
import {
  WHEEL_ZONES,
  WHEEL_ZONE_LABELS,
  WHEEL_ZONE_SHORT,
  type HarmonyId,
  type WheelZone,
} from '../../types/color';

interface PhotoDiagnosisCardProps {
  mode: AnalyzerMode;
  analysis: PhotoAnalysisResult;
  activeHarmonyId: HarmonyId;
  hoveredZone: WheelZone | null;
  onHoverZone: (zone: WheelZone | null) => void;
  onApplySuggestion: (suggestion: PhotoHarmonySuggestion) => void;
  onApplyReference: () => void;
}

const SPREAD_LABELS = {
  low: 'Gering',
  medium: 'Mittel',
  high: 'Hoch',
} as const;

export function PhotoDiagnosisCard({
  mode,
  analysis,
  activeHarmonyId,
  hoveredZone,
  onHoverZone,
  onApplySuggestion,
  onApplyReference,
}: PhotoDiagnosisCardProps) {
  if (mode === 'reference') {
    const ref = analysis.referenceDecode;
    const closestHarmony = HARMONY_MAP[ref.closestHarmonyId];

    return (
      <section
        aria-label="Schritt 2: Referenz-Zielschema"
        className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5"
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[#9A9A9A]" strokeWidth={1.8} />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
              2 · Referenz-Zielschema
            </h2>
          </div>

          <button
            type="button"
            onClick={onApplyReference}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:border-[#9A9A9A] hover:bg-[#2F2F2F]"
          >
            <RotateCcw className="h-3 w-3 text-[#9A9A9A]" strokeWidth={1.8} />
            <span>Zielwerte erneut anwenden</span>
          </button>
        </div>

        {/* Ehrlicher, farbneutraler Hinweis gemäss KONZEPT.md 3.3 */}
        <div className="mb-3 flex items-start gap-2 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-2 text-[11px] leading-relaxed text-[#E0E0E0]/90">
          <Info
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
            strokeWidth={1.8}
          />
          <span>{ref.disclaimer}</span>
        </div>

        {/* Extrahierte Ziel-Richtungen je Helligkeitszone */}
        <div className="grid grid-cols-3 gap-2">
          {WHEEL_ZONES.map((zone) => {
            const summary = ref.zoneSummary[zone];
            const swatchHex = wheelToSwatchHex(
              summary.hue,
              summary.saturationHint,
              zone,
              summary.isNeutral
            );
            const isHighlighted = hoveredZone === zone;

            return (
              <div
                key={zone}
                onMouseEnter={() => onHoverZone(zone)}
                onMouseLeave={() => onHoverZone(null)}
                className={`rounded-md border px-2.5 py-2 transition-colors ${
                  isHighlighted
                    ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                    : 'border-[#3A3A3A] bg-[#1E1E1E]'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5">
                  <span
                    className={`h-3 w-3 shrink-0 rounded-full border ${
                      summary.isNeutral
                        ? 'border-dashed border-[#9A9A9A] bg-[#252525]'
                        : 'border-[#3A3A3A]'
                    }`}
                    style={
                      summary.isNeutral ? undefined : { backgroundColor: swatchHex }
                    }
                    aria-hidden="true"
                  />
                  <span className="truncate text-[11px] font-semibold text-[#E0E0E0]">
                    {WHEEL_ZONE_LABELS[zone]}
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#E0E0E0] tabular-nums">
                  {summary.isNeutral ? 'Neutral' : `${Math.round(summary.hue)}°`}
                </div>
                <div className="truncate text-[10px] text-[#9A9A9A]">
                  {summary.colorName}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-2.5 text-[11px] text-[#9A9A9A]">
          Nächste Harmonie-Familie:{' '}
          <span className="font-medium text-[#E0E0E0]">
            {closestHarmony.label}
          </span>{' '}
          (Ghost Markers zeigen die reine Theorie-Position als Vergleich).
        </p>
      </section>
    );
  }

  // Modus 1: «Eigenes Foto analysieren»
  return (
    <section
      aria-label="Schritt 2: Farbanalyse und Vorschläge"
      className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanSearch className="h-3.5 w-3.5 text-[#9A9A9A]" strokeWidth={1.8} />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
            2 · Farbanalyse & Vorschläge
          </h2>
        </div>

        <span className="rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[11px] text-[#9A9A9A]">
          Streuung:{' '}
          <span className="font-medium text-[#E0E0E0]">
            {SPREAD_LABELS[analysis.spreadCategory]}
          </span>
        </span>
      </div>

      {/* Farbstreuungs-Diagnose */}
      <div className="mb-3 space-y-1">
        <p className="text-xs font-semibold text-[#E0E0E0]">
          {analysis.diagnosisHeadline}
        </p>
        <p className="text-[11px] leading-relaxed text-[#9A9A9A]">
          {analysis.diagnosisDetail}
        </p>
      </div>

      {/* Kompakte Ist-Zonen-Übersicht */}
      <div className="mb-3 grid grid-cols-3 gap-1.5">
        {WHEEL_ZONES.map((zone) => {
          const stat = analysis.zoneStats[zone];
          const isHighlighted = hoveredZone === zone;
          return (
            <div
              key={zone}
              onMouseEnter={() => onHoverZone(zone)}
              onMouseLeave={() => onHoverZone(null)}
              className={`rounded border px-2 py-1.5 transition-colors ${
                isHighlighted
                  ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                  : 'border-[#3A3A3A] bg-[#1E1E1E]'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] text-[#9A9A9A]">
                <span>{WHEEL_ZONE_LABELS[zone]}</span>
                <span className="font-semibold text-[#E0E0E0]">
                  {WHEEL_ZONE_SHORT[zone]}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[11px] font-medium text-[#E0E0E0] tabular-nums">
                {stat.isNeutral
                  ? 'Neutral'
                  : `${Math.round(stat.meanHue)}° · ${getHueColorName(stat.meanHue)}`}
              </div>
            </div>
          );
        })}
      </div>

      {/* Anklickbare Harmonie-Vorschläge (Handles springen erst bei Klick!) */}
      <div className="border-t border-[#3A3A3A] pt-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#9A9A9A]">
            Passende Harmonie-Vorschläge (Klick übernimmt aufs Rad)
          </span>
        </div>

        <div className="space-y-1.5">
          {analysis.suggestions.map((suggestion) => {
            const def = HARMONY_MAP[suggestion.harmonyId];
            const isCurrent = activeHarmonyId === suggestion.harmonyId;

            return (
              <button
                key={`${suggestion.harmonyId}-${suggestion.title}`}
                type="button"
                onClick={() => onApplySuggestion(suggestion)}
                className={`group flex w-full items-start justify-between gap-3 rounded-md border p-2.5 text-left transition-colors ${
                  isCurrent
                    ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                    : 'border-[#3A3A3A] bg-[#1E1E1E] hover:border-[#9A9A9A]/60 hover:bg-[#2F2F2F]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#E0E0E0]">
                      {def.label}
                    </span>
                    <span className="text-[11px] text-[#9A9A9A]">
                      {suggestion.title}
                    </span>
                    <span
                      className="inline-flex items-center gap-0.5"
                      aria-label={`Eignung ${suggestion.suitability} von 3`}
                    >
                      {[1, 2, 3].map((dot) => (
                        <span
                          key={dot}
                          className={`h-1.5 w-1.5 rounded-full ${
                            dot <= suggestion.suitability
                              ? 'bg-[#E0E0E0]'
                              : 'bg-[#3A3A3A]'
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#9A9A9A]">
                    {suggestion.reason}
                  </p>
                </div>

                <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded border border-[#3A3A3A] bg-[#252525] px-2 py-1 text-[11px] font-medium text-[#E0E0E0] group-hover:border-[#9A9A9A]">
                  <span>Anwenden</span>
                  <ArrowRight
                    className="h-3 w-3 text-[#9A9A9A]"
                    strokeWidth={1.8}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
