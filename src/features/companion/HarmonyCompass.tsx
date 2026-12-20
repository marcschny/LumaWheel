import { useMemo, useState } from 'react';
import { ArrowRight, Compass, X } from 'lucide-react';
import { AccordionSection } from '../../components/AccordionSection';
import { HARMONY_MAP } from '../../data/harmonyDefinitions';
import { MOODS, MOOD_MAP, SCENARIOS, SCENARIO_MAP } from '../../data/scenarios';
import { rankHarmoniesForContext } from '../../engine/harmonies';
import type {
  CompassRecommendation,
  MoodId,
  ScenarioId,
} from '../../types/recipe';

interface HarmonyCompassProps {
  scenarioId?: ScenarioId;
  moodId?: MoodId;
  activeHarmonyId: string;
  onScenarioChange: (scenarioId?: ScenarioId) => void;
  onMoodChange: (moodId?: MoodId) => void;
  onClearContextFilter?: () => void;
  onApplyRecommendation: (rec: CompassRecommendation) => void;
}

export function HarmonyCompass({
  scenarioId,
  moodId,
  activeHarmonyId,
  onScenarioChange,
  onMoodChange,
  onClearContextFilter,
  onApplyRecommendation,
}: HarmonyCompassProps) {
  // Standardmässig eingeklappt gemäss Variante A
  const [open, setOpen] = useState(false);

  const recommendations = useMemo(
    () => rankHarmoniesForContext(scenarioId, moodId),
    [scenarioId, moodId]
  );

  const statusSubtitle = useMemo(() => {
    const parts: string[] = [];
    if (scenarioId) parts.push(SCENARIO_MAP[scenarioId].shortLabel);
    if (moodId) parts.push(MOOD_MAP[moodId].shortLabel);
    return parts.length > 0 ? parts.join(' · ') : 'Motiv & Stimmung wählen';
  }, [scenarioId, moodId]);

  const hasFilter = Boolean(scenarioId || moodId);

  return (
    <AccordionSection
      title="Harmonie-Kompass"
      subtitle={statusSubtitle}
      icon={<Compass className="h-3.5 w-3.5" strokeWidth={1.8} />}
      open={open}
      onToggle={() => setOpen((prev) => !prev)}
      headerRight={
        hasFilter ? (
          <button
            type="button"
            aria-label="Kompass-Filter zurücksetzen"
            onClick={(e) => {
              e.stopPropagation();
              if (onClearContextFilter) {
                onClearContextFilter();
              } else {
                onScenarioChange(undefined);
                onMoodChange(undefined);
              }
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#9A9A9A] transition-colors hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
          >
            <X className="h-3 w-3" strokeWidth={1.8} />
            <span>Frei</span>
          </button>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {/* Motiv-Kontext */}
        <div>
          <div className="mb-1.5 text-[11px] font-medium text-[#9A9A9A]">
            Motiv-Kontext
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SCENARIOS.map((item) => {
              const active = scenarioId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onScenarioChange(active ? undefined : item.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? 'border-[#9A9A9A] bg-[#2F2F2F] text-[#E0E0E0]'
                      : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gewünschte Stimmung */}
        <div>
          <div className="mb-1.5 text-[11px] font-medium text-[#9A9A9A]">
            Gewünschte Stimmung
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((item) => {
              const active = moodId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onMoodChange(active ? undefined : item.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? 'border-[#9A9A9A] bg-[#2F2F2F] text-[#E0E0E0]'
                      : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gerankte Empfehlungen */}
        <div className="border-t border-[#3A3A3A] pt-2.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#9A9A9A]">
              Empfohlene Harmonien nach Eignung
            </span>
          </div>

          <div className="space-y-1.5">
            {recommendations.slice(0, 3).map((rec) => {
              const def = HARMONY_MAP[rec.harmonyId];
              const isCurrent = activeHarmonyId === rec.harmonyId;
              return (
                <button
                  key={rec.harmonyId}
                  type="button"
                  onClick={() => onApplyRecommendation(rec)}
                  className={`group flex w-full items-start justify-between gap-3 rounded-md border p-2.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                      : 'border-[#3A3A3A] bg-[#1E1E1E] hover:border-[#9A9A9A]/60 hover:bg-[#2F2F2F]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#E0E0E0]">
                        {def.label}
                      </span>
                      {/* Monochrome Eignungs-Punkte */}
                      <span
                        className="inline-flex items-center gap-0.5"
                        aria-label={`Eignung ${rec.suitability} von 3`}
                      >
                        {[1, 2, 3].map((dot) => (
                          <span
                            key={dot}
                            className={`h-1.5 w-1.5 rounded-full ${
                              dot <= rec.suitability
                                ? 'bg-[#E0E0E0]'
                                : 'bg-[#3A3A3A]'
                            }`}
                          />
                        ))}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#9A9A9A]">
                      {rec.reason}
                    </p>
                  </div>

                  <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded border border-[#3A3A3A] bg-[#252525] px-2 py-1 text-[11px] font-medium text-[#E0E0E0] group-hover:border-[#9A9A9A]">
                    <span>Anwenden</span>
                    <ArrowRight className="h-3 w-3 text-[#9A9A9A]" strokeWidth={1.8} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </AccordionSection>
  );
}
