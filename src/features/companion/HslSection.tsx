import { useState } from 'react';
import { Check, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import { AccordionSection } from '../../components/AccordionSection';
import { InfoPopover } from '../../components/InfoPopover';
import { hslToHex } from '../../engine/colorSpaces';
import type {
  HslChannelId,
  HslChannelRecommendation,
  SliderRange,
} from '../../types/analyzer';

export interface HslSectorHighlight {
  channelId: HslChannelId;
  label: string;
  sectorStart: number;
  sectorEnd: number;
}

interface HslSectionProps {
  hslGuidance: string[];
  hslRecommendations?: HslChannelRecommendation[];
  hslSummary?: string;
  stepPrefix?: string;
  isReferenceMode?: boolean;
  hoveredHslChannelId?: HslChannelId | null;
  onHoverHslSector?: (sector: HslSectorHighlight | null) => void;
}

/**
 * Gedämpfte, farbneutrale Kanal-Indikatorpunkte nach Lightroom-HSL-Spektrum
 * (bewusst entsättigt für Simultankontrast-Schutz).
 */
const CHANNEL_DOT_HEX: Record<HslChannelId, string> = {
  red: hslToHex(0, 46, 52),
  orange: hslToHex(28, 50, 52),
  yellow: hslToHex(54, 46, 50),
  green: hslToHex(116, 38, 46),
  aqua: hslToHex(176, 40, 46),
  blue: hslToHex(222, 46, 54),
  purple: hslToHex(272, 38, 54),
  magenta: hslToHex(318, 40, 52),
};

function formatSignedValue(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function formatSignedRange(range: SliderRange): string {
  if (range.min === range.max) {
    return formatSignedValue(range.min);
  }
  return `${formatSignedValue(range.min)} bis ${formatSignedValue(range.max)}`;
}

interface RangeCellProps {
  label: string;
  range?: SliderRange;
}

function RangeCell({ label, range }: RangeCellProps) {
  return (
    <div className="flex flex-col items-stretch">
      <span className="mb-0.5 text-center text-[10px] text-[#9A9A9A] sm:hidden">
        {label}
      </span>
      {range ? (
        <span className="rounded border border-[#9A9A9A]/60 bg-[#2F2F2F] px-1.5 py-0.5 text-center text-[11px] font-semibold text-[#E0E0E0] tabular-nums whitespace-nowrap">
          {formatSignedRange(range)}
        </span>
      ) : (
        <span
          aria-label={`${label}: unverändert`}
          className="py-0.5 text-center text-[11px] text-[#9A9A9A]/45 select-none"
        >
          —
        </span>
      )}
    </div>
  );
}

export function HslSection({
  hslGuidance,
  hslRecommendations,
  hslSummary,
  stepPrefix,
  isReferenceMode = false,
  hoveredHslChannelId = null,
  onHoverHslSector,
}: HslSectionProps) {
  // Ohne Foto (Ansatz A) & im Referenz-Modus standardmässig kompakt eingeklappt
  const [manualOpen, setManualOpen] = useState(false);

  const isPhotoV2Mode = hslRecommendations !== undefined;
  const headingTitle = stepPrefix
    ? `${stepPrefix}Farbmischer (HSL)`
    : 'Farbmischer (HSL)';

  if (!isPhotoV2Mode) {
    return (
      <AccordionSection
        title={headingTitle}
        subtitle={
          isReferenceMode
            ? 'Referenz-Hinweise'
            : 'Allgemeine Harmonie-Tipps · ⌘V für 8-Kanal-Regler'
        }
        icon={<SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.8} />}
        open={manualOpen}
        onToggle={() => setManualOpen((prev) => !prev)}
        compact
      >
        <ul className="space-y-1.5 text-xs leading-relaxed text-[#E0E0E0]/90">
          {hslGuidance.map((tip, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#9A9A9A]" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </AccordionSection>
    );
  }

  const affectedCount = hslRecommendations.length;

  return (
    <section
      aria-label="Schritt 3: Farbmischer (HSL)"
      className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal
            className="h-3.5 w-3.5 text-[#9A9A9A]"
            strokeWidth={1.8}
          />
          <h2 className="text-xs font-semibold tracking-wide text-[#E0E0E0]">
            {headingTitle}
          </h2>
          <InfoPopover topicId="hslAnalysis" align="left" />
        </div>

        <span className="text-[11px] text-[#9A9A9A]">
          {affectedCount === 0
            ? 'Keine Ausreisser'
            : affectedCount === 1
              ? '1 betroffener Kanal'
              : `${affectedCount} betroffene Kanäle`}
        </span>
      </div>

      {affectedCount === 0 ? (
        <div className="flex items-start gap-2 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-3 py-2.5 text-xs leading-relaxed text-[#E0E0E0]/90">
          <Check
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E0E0E0]"
            strokeWidth={2}
          />
          <span>
            {hslSummary ??
              'Keine störenden Ausreisser – alle vorhandenen Farbbereiche liegen sauber in der gewählten Harmonie.'}
          </span>
        </div>
      ) : (
        <div>
          {/* Feste 3-Spalten-Kopfzeile auf >= sm für ruhigen vertikalen Scan */}
          <div className="mb-1.5 hidden items-center justify-between px-3 text-[10px] font-medium uppercase tracking-wider text-[#9A9A9A] sm:flex">
            <span>Kanal</span>
            <div className="grid w-[288px] shrink-0 grid-cols-3 gap-1.5 text-center">
              <span>Farbton</span>
              <span>Sättigung</span>
              <span>Luminanz</span>
            </div>
          </div>

          <div className="space-y-2">
            {hslRecommendations.map((rec) => {
              const isHovered = hoveredHslChannelId === rec.channelId;
              const sectorPayload: HslSectorHighlight = {
                channelId: rec.channelId,
                label: rec.label,
                sectorStart: rec.sectorStart,
                sectorEnd: rec.sectorEnd,
              };

              return (
                <div
                  key={rec.channelId}
                  onMouseEnter={() => onHoverHslSector?.(sectorPayload)}
                  onMouseLeave={() => onHoverHslSector?.(null)}
                  onFocus={() => onHoverHslSector?.(sectorPayload)}
                  onBlur={() => onHoverHslSector?.(null)}
                  tabIndex={0}
                  className={`rounded-md border px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9A9A9A] ${
                    isHovered
                      ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                      : 'border-[#3A3A3A] bg-[#1E1E1E]'
                  }`}
                >
                  {/* Zeile 1: Kanal-Indikator + feste 3-Spalten-Reglerspannen */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full border border-[#3A3A3A]"
                        style={{ backgroundColor: CHANNEL_DOT_HEX[rec.channelId] }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-xs font-semibold text-[#E0E0E0]">
                        {rec.label}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 sm:w-[288px] sm:shrink-0">
                      <RangeCell label="Farbton" range={rec.hueRange} />
                      <RangeCell label="Sättigung" range={rec.saturationRange} />
                      <RangeCell label="Luminanz" range={rec.luminanceRange} />
                    </div>
                  </div>

                  {/* Zeile 2: 1-Satz-Begründung («Warum?») */}
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#9A9A9A]">
                    {rec.reason}
                  </p>

                  {/* Optional Zeile 3: Farbneutraler Empfindlichkeits-Hinweis */}
                  {rec.sensitivityNote && (
                    <div className="mt-1.5 flex items-start gap-1.5 rounded border border-[#3A3A3A] bg-[#252525] px-2 py-1 text-[11px] leading-snug text-[#9A9A9A]">
                      <ShieldAlert
                        className="mt-0.5 h-3 w-3 shrink-0 text-[#9A9A9A]"
                        strokeWidth={1.8}
                      />
                      <span>{rec.sensitivityNote}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
