import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Info,
  RotateCcw,
  ScanSearch,
  Sparkles,
} from 'lucide-react';
import { HARMONY_MAP } from '../../data/harmonyDefinitions';
import { MOODS, MOOD_MAP, SCENARIOS, SCENARIO_MAP } from '../../data/scenarios';
import {
  getHueColorName,
  normalizeHue,
  wheelToSwatchHex,
} from '../../engine/colorSpaces';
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
import type { MoodId, ScenarioId } from '../../types/recipe';

interface PhotoDiagnosisCardProps {
  mode: AnalyzerMode;
  analysis: PhotoAnalysisResult;
  /** Optional live neu gewichtete Vorschläge (z. B. mit sekundärem Motiv-/Stimmungs-Filter) */
  suggestions?: readonly PhotoHarmonySuggestion[];
  activeHarmonyId: HarmonyId;
  /** Exakt gesetzte ID, wenn einer der Vorschläge aktiv angewendet wurde (sonst null) */
  activeSuggestionId?: HarmonyId | null;
  activeSpreadAngle?: number;
  photoKey?: number;
  hoveredZone: WheelZone | null;
  onHoverZone: (zone: WheelZone | null) => void;
  onApplySuggestion: (suggestion: PhotoHarmonySuggestion) => void;
  onApplyReference: () => void;
  scenarioId?: ScenarioId;
  moodId?: MoodId;
  onScenarioChange?: (scenarioId?: ScenarioId) => void;
  onMoodChange?: (moodId?: MoodId) => void;
  onClearContextFilter?: () => void;
}

const SPREAD_LABELS = {
  low: 'Gering',
  medium: 'Mittel',
  high: 'Hoch',
} as const;

/**
 * Berechnet den dominanten chromatischen Schwerpunkt-Winkel aus dem 8-Kanal-Spektrum
 * für die kompakte 1-Zeilen-Info-Leiste.
 */
function computeDominantFocusLabel(analysis: PhotoAnalysisResult): string {
  let sumX = 0;
  let sumY = 0;
  let totalW = 0;

  for (const ch of analysis.channelStats) {
    if (ch.chromaticShare <= 0) continue;
    const rad = (ch.meanHue * Math.PI) / 180;
    sumX += Math.cos(rad) * ch.chromaticShare;
    sumY += Math.sin(rad) * ch.chromaticShare;
    totalW += ch.chromaticShare;
  }

  if (totalW <= 0.02 || Math.hypot(sumX, sumY) < 0.04) {
    const firstActive = WHEEL_ZONES.find((z) => !analysis.zoneStats[z].isNeutral);
    if (!firstActive) {
      return 'Farbneutral';
    }
    const hue = Math.round(analysis.zoneStats[firstActive].meanHue);
    return `Schwerpunkt ${hue}° ${getHueColorName(hue)}`;
  }

  const hue = Math.round(normalizeHue((Math.atan2(sumY, sumX) * 180) / Math.PI));
  return `Schwerpunkt ${hue}° ${getHueColorName(hue)}`;
}

export function PhotoDiagnosisCard({
  mode,
  analysis,
  suggestions,
  activeSuggestionId = null,
  activeSpreadAngle,
  photoKey,
  hoveredZone,
  onHoverZone,
  onApplySuggestion,
  onApplyReference,
  scenarioId,
  moodId,
  onScenarioChange,
  onMoodChange,
  onClearContextFilter,
}: PhotoDiagnosisCardProps) {
  // Modus 1: beim Laden eines Fotos offen, manuell per Klick einklappbar (kein Auto-Collapse)
  const [isOpen, setIsOpen] = useState(true);
  // Sekundärer Motiv-/Stimmungs-Filter standardmässig eingeklappt
  const [contextFilterOpen, setContextFilterOpen] = useState(false);

  useEffect(() => {
    setIsOpen(true);
  }, [photoKey]);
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
            <h2 className="text-xs font-semibold tracking-wide text-[#E0E0E0]">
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

  // Modus 1: «Eigenes Foto analysieren» (manuell per Klick einklappbar, ohne Auto-Collapse)
  const appliedSuggestionDef = activeSuggestionId
    ? HARMONY_MAP[activeSuggestionId]
    : null;
  const collapsedSummary = appliedSuggestionDef
    ? appliedSuggestionDef.supportsSpread && activeSpreadAngle !== undefined
      ? `${appliedSuggestionDef.label} · ${Math.round(activeSpreadAngle)}°`
      : appliedSuggestionDef.label
    : null;

  return (
    <section
      aria-label="Schritt 2: Farbanalyse und Vorschläge"
      className="rounded-lg border border-[#3A3A3A] bg-[#252525]"
    >
      {/* Manuell einklappbare Kopfzeile */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-[#E0E0E0]"
        >
          {isOpen ? (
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
          <ScanSearch
            className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
            strokeWidth={1.8}
          />
          <h2 className="shrink-0 text-xs font-semibold tracking-wide text-[#E0E0E0]">
            2 · Farbanalyse & Vorschläge
          </h2>
          {!isOpen && collapsedSummary && (
            <span className="truncate rounded bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-normal text-[#9A9A9A]">
              {collapsedSummary}
            </span>
          )}
        </button>

        <span className="shrink-0 rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[11px] text-[#9A9A9A]">
          Streuung:{' '}
          <span className="font-medium text-[#E0E0E0]">
            {SPREAD_LABELS[analysis.spreadCategory]}
          </span>
        </span>
      </div>

      {isOpen && (
        <div className="px-3.5 pb-3.5 pt-0.5">
          {/* Eine einzige kompakte Info-Leiste statt Prosa-Kopf + 3 grosser Zonen-Boxen */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1.5 text-[11px]">
            <span className="font-medium text-[#E0E0E0] tabular-nums">
              {computeDominantFocusLabel(analysis)}
            </span>

            <div className="flex flex-wrap items-center gap-1 text-[11px] tabular-nums">
              {WHEEL_ZONES.map((zone, idx) => {
                const stat = analysis.zoneStats[zone];
                const isHighlighted = hoveredZone === zone;
                return (
                  <span key={zone} className="inline-flex items-center gap-1">
                    {idx > 0 && (
                      <span className="text-[#3A3A3A]" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span
                      onMouseEnter={() => onHoverZone(zone)}
                      onMouseLeave={() => onHoverZone(null)}
                      className={`inline-flex cursor-default items-center gap-1 rounded px-1 py-0.5 transition-colors ${
                        isHighlighted
                          ? 'bg-[#2F2F2F] text-[#E0E0E0]'
                          : 'text-[#9A9A9A]'
                      }`}
                    >
                      <span className="font-semibold text-[#E0E0E0]">
                        {WHEEL_ZONE_SHORT[zone]}
                      </span>
                      <span>
                        {stat.isNeutral ? 'Neutral' : `${Math.round(stat.meanHue)}°`}
                      </span>
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Klares neutrales Gewichtung-Band direkt über den 3 Vorschlägen (nur bei aktivem Motiv/Stimmung) */}
          {(() => {
            const hasContextFilter = Boolean(scenarioId || moodId);
            if (!hasContextFilter || !onScenarioChange || !onMoodChange) {
              return null;
            }
            const activeParts: string[] = [];
            if (scenarioId) activeParts.push(SCENARIO_MAP[scenarioId].shortLabel);
            if (moodId) activeParts.push(MOOD_MAP[moodId].shortLabel);

            return (
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1.5 text-[11px]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Compass
                    className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
                    strokeWidth={1.8}
                  />
                  <span className="truncate text-[#9A9A9A]">
                    Gewichtung:{' '}
                    <span className="font-medium text-[#E0E0E0]">
                      Foto + {activeParts.join(' · ')}
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (onClearContextFilter) {
                      onClearContextFilter();
                    } else {
                      onScenarioChange(undefined);
                      onMoodChange(undefined);
                    }
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#9A9A9A] transition-colors hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
                  <span>Zurücksetzen</span>
                </button>
              </div>
            );
          })()}

          {/* 3 direkt klickbare Harmonie-Kacheln ohne Anwenden-Buttons */}
          <div className="space-y-1.5">
            {(suggestions ?? analysis.suggestions).map((suggestion) => {
              const def = HARMONY_MAP[suggestion.harmonyId];
              const isApplied = activeSuggestionId === suggestion.harmonyId;
              const hasSpread =
                def.supportsSpread && suggestion.spreadAngle !== undefined;
              const summaryLine = suggestion.fitNote ?? suggestion.reason;

              return (
                <button
                  key={`${suggestion.harmonyId}-${suggestion.title}`}
                  type="button"
                  aria-pressed={isApplied}
                  onClick={() => onApplySuggestion(suggestion)}
                  className={`block w-full cursor-pointer rounded-md border px-2.5 py-2 text-left transition-colors ${
                    isApplied
                      ? 'border-[#9A9A9A] bg-[#2F2F2F]/55'
                      : 'border-[#3A3A3A] bg-[#1E1E1E] hover:border-[#9A9A9A]/60 hover:bg-[#2F2F2F]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#E0E0E0]">
                        {def.label}
                      </span>
                      {hasSpread && (
                        <span className="rounded border border-[#3A3A3A] bg-[#252525] px-1.5 py-0.5 text-[10px] font-medium text-[#E0E0E0] tabular-nums">
                          {Math.round(suggestion.spreadAngle!)}°
                        </span>
                      )}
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

                    {isApplied && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[#E0E0E0]">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-[#E0E0E0]"
                          aria-hidden="true"
                        />
                        <span>Aktiv</span>
                      </span>
                    )}
                  </div>

                  {/* Kompakte 1-Zeilen-Zonen-Vorschau (T / M / L) */}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#9A9A9A] tabular-nums">
                    {WHEEL_ZONES.map((zone) => {
                      const w = suggestion.wheels[zone];
                      const swatchHex = wheelToSwatchHex(
                        w.hue,
                        w.saturationHint,
                        zone,
                        w.isNeutral
                      );
                      return (
                        <span
                          key={zone}
                          className="inline-flex items-center gap-1"
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full border ${
                              w.isNeutral
                                ? 'border-dashed border-[#9A9A9A] bg-[#252525]'
                                : 'border-[#3A3A3A]'
                            }`}
                            style={
                              w.isNeutral
                                ? undefined
                                : { backgroundColor: swatchHex }
                            }
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-[#E0E0E0]">
                            {WHEEL_ZONE_SHORT[zone]}
                          </span>
                          <span>
                            {w.isNeutral ? 'Neutral' : `${Math.round(w.hue)}°`}
                          </span>
                        </span>
                      );
                    })}
                  </div>

                  {/* Genau 1 knappe Einordnungs-Zeile */}
                  <p className="mt-1 text-[11px] leading-snug text-[#9A9A9A]">
                    {summaryLine}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Strikt sekundäre Motiv- & Stimmungs-Gewichtung (eingeklappt ganz unten) */}
          {onScenarioChange && onMoodChange && (
            <div className="mt-2.5 border-t border-[#3A3A3A] pt-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={contextFilterOpen}
                  onClick={() => setContextFilterOpen((prev) => !prev)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] text-[#9A9A9A] transition-colors hover:text-[#E0E0E0]"
                >
                  {contextFilterOpen ? (
                    <ChevronDown
                      className="h-3 w-3 shrink-0"
                      strokeWidth={1.8}
                    />
                  ) : (
                    <ChevronRight
                      className="h-3 w-3 shrink-0"
                      strokeWidth={1.8}
                    />
                  )}
                  <span className="truncate">Motiv & Stimmung einbeziehen</span>
                </button>

                {contextFilterOpen && Boolean(scenarioId || moodId) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onClearContextFilter) {
                        onClearContextFilter();
                      } else {
                        onScenarioChange(undefined);
                        onMoodChange(undefined);
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[#9A9A9A] transition-colors hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" strokeWidth={1.8} />
                    <span>Zurücksetzen</span>
                  </button>
                )}
              </div>

              {contextFilterOpen && (
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-medium text-[#9A9A9A]">
                      Motiv
                    </span>
                    <select
                      aria-label="Motiv wählen"
                      value={scenarioId ?? ''}
                      onChange={(e) =>
                        onScenarioChange(
                          e.target.value
                            ? (e.target.value as ScenarioId)
                            : undefined
                        )
                      }
                      className="rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-1.5 text-xs text-[#E0E0E0] focus:border-[#9A9A9A] focus:outline-none"
                    >
                      <option value="">Automatisch (nur Foto)</option>
                      {SCENARIOS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-medium text-[#9A9A9A]">
                      Stimmung
                    </span>
                    <select
                      aria-label="Stimmung wählen"
                      value={moodId ?? ''}
                      onChange={(e) =>
                        onMoodChange(
                          e.target.value
                            ? (e.target.value as MoodId)
                            : undefined
                        )
                      }
                      className="rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-1.5 text-xs text-[#E0E0E0] focus:border-[#9A9A9A] focus:outline-none"
                    >
                      <option value="">Alle (neutral)</option>
                      {MOODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
