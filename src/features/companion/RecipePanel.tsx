import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Contrast,
  Minus,
  Plus,
  RotateCcw,
  Settings2,
  Spline,
} from 'lucide-react';
import { AccordionSection } from '../../components/AccordionSection';
import { InfoPopover } from '../../components/InfoPopover';
import { Toggle } from '../../components/Toggle';
import {
  getHueColorName,
  hslToHex,
  wheelToSwatchHex,
} from '../../engine/colorSpaces';
import { getWheelDeviation } from '../../engine/harmonies';
import type {
  HslChannelId,
  LuminanceHistogram,
  SliderRange,
} from '../../types/analyzer';
import {
  WHEEL_ZONES,
  WHEEL_ZONE_LABELS,
  WHEEL_ZONE_SHORT,
  type Role603010,
  type WheelZone,
} from '../../types/color';
import type {
  GradingRecipe,
  RgbCurveChannelMatrixRow,
} from '../../types/recipe';
import { HslSection, type HslSectorHighlight } from './HslSection';
import {
  MASTER_CURVE_STATUS_LABELS,
  MiniMasterCurve,
} from './MiniMasterCurve';
import { MiniRgbCurve } from './MiniRgbCurve';

interface RecipePanelProps {
  recipe: GradingRecipe;
  locked: boolean;
  hoveredZone: WheelZone | null;
  onHoverZone: (zone: WheelZone | null) => void;
  onStepZone: (zone: WheelZone, deltaDeg: number) => void;
  onResetZone: (zone: WheelZone) => void;
  onOpenCurvesTrainer: () => void;
  /** Aktiviert die nummerierte Pipeline im Foto-Modus (3 · HSL, 4 · Color Grading, 5 · Gradationskurve) */
  numberedPipeline?: boolean;
  isReferenceMode?: boolean;
  photoKey?: number;
  luminanceHistogram?: LuminanceHistogram;
  hoveredHslChannelId?: HslChannelId | null;
  onHoverHslSector?: (sector: HslSectorHighlight | null) => void;
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function formatSignedRange(range: SliderRange, compact = false): string {
  if (range.min === range.max) {
    return formatSigned(range.min);
  }
  return compact
    ? `${formatSigned(range.min)}..${formatSigned(range.max)}`
    : `${formatSigned(range.min)} bis ${formatSigned(range.max)}`;
}

function formatUnsignedRange(range: SliderRange, compact = false): string {
  if (range.min === range.max) {
    return String(range.min);
  }
  return compact ? `${range.min}..${range.max}` : `${range.min} bis ${range.max}`;
}

const RGB_DOT_COLOR: Record<'r' | 'g' | 'b', string> = {
  r: '#D66B6B',
  g: '#6DB87C',
  b: '#6E9ED8',
};

function MatrixDeltaCell({
  delta,
  opposite,
}: {
  delta: number;
  opposite: string;
}) {
  if (delta === 0) {
    return (
      <span className="text-xs text-[#9A9A9A]/45 select-none">—</span>
    );
  }
  return (
    <div className="flex flex-col items-center leading-tight">
      <span className="text-xs font-semibold text-[#E0E0E0] tabular-nums">
        {delta > 0 ? `+${delta} %` : `−${Math.abs(delta)} %`}
      </span>
      {delta < 0 && (
        <span className="text-[10px] text-[#9A9A9A]">{opposite}</span>
      )}
    </div>
  );
}

function RgbCurveMatrix({
  rows,
}: {
  rows: readonly RgbCurveChannelMatrixRow[];
}) {
  return (
    <div>
      <div className="grid grid-cols-[minmax(68px,1fr)_repeat(3,minmax(50px,1fr))] items-center gap-x-1.5 border-b border-[#3A3A3A] pb-1.5 text-[11px] uppercase tracking-wider text-[#9A9A9A]">
        <span>Kanal</span>
        <span className="text-center">Tiefen</span>
        <span className="text-center">Mitten</span>
        <span className="text-center">Lichter</span>
      </div>

      <div className="divide-y divide-[#3A3A3A]/75">
        {rows.map((row) => (
          <div
            key={row.channel}
            className="grid grid-cols-[minmax(68px,1fr)_repeat(3,minmax(50px,1fr))] items-center gap-x-1.5 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: RGB_DOT_COLOR[row.channel] }}
                aria-hidden="true"
              />
              <span className="truncate text-xs font-semibold text-[#E0E0E0]">
                {row.label}
              </span>
            </div>

            <div className="text-center">
              <MatrixDeltaCell delta={row.shadows} opposite={row.opposite} />
            </div>
            <div className="text-center">
              <MatrixDeltaCell delta={row.midtones} opposite={row.opposite} />
            </div>
            <div className="text-center">
              <MatrixDeltaCell delta={row.highlights} opposite={row.opposite} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function getRoleBadgeText(role: Role603010 | undefined, isNeutral: boolean): string {
  if (isNeutral) return 'Neutral halten';
  if (role === '60') return '60 % Dominant';
  if (role === '30') return '30 % Tragend';
  return '10 % Akzent';
}

interface WheelDegreeStepperProps {
  zone: WheelZone;
  hue: number;
  locked: boolean;
  onStep: (deltaDeg: number) => void;
}

function WheelDegreeStepper({
  zone,
  hue,
  locked,
  onStep,
}: WheelDegreeStepperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      onStepRef.current(event.deltaY < 0 ? 1 : -1);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  return (
    <div
      ref={containerRef}
      className="inline-flex items-center rounded-md border border-[#3A3A3A] bg-[#252525]"
      title={
        locked
          ? '±1° dreht alle Handles synchron (Mausrad unterstützt)'
          : '±1° justiert dieses Wheel individuell (Mausrad unterstützt)'
      }
    >
      <button
        type="button"
        aria-label={`${WHEEL_ZONE_LABELS[zone]} minus 1 Grad`}
        onClick={() => onStep(-1)}
        className="inline-flex h-7 w-7 items-center justify-center text-[#9A9A9A] transition-colors hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
      >
        <Minus className="h-3.5 w-3.5" strokeWidth={1.8} />
      </button>

      <span className="min-w-[46px] cursor-ns-resize px-1 text-center text-sm font-semibold text-[#E0E0E0] tabular-nums">
        {Math.round(hue)}°
      </span>

      <button
        type="button"
        aria-label={`${WHEEL_ZONE_LABELS[zone]} plus 1 Grad`}
        onClick={() => onStep(1)}
        className="inline-flex h-7 w-7 items-center justify-center text-[#9A9A9A] transition-colors hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={1.8} />
      </button>
    </div>
  );
}

export function RecipePanel({
  recipe,
  locked,
  hoveredZone,
  onHoverZone,
  onStepZone,
  onResetZone,
  onOpenCurvesTrainer,
  numberedPipeline = false,
  isReferenceMode = false,
  photoKey = 0,
  luminanceHistogram,
  hoveredHslChannelId = null,
  onHoverHslSector,
}: RecipePanelProps) {
  // Optionaler 60-30-10-Toggle standardmässig AUS gemäss KONZEPT.md
  const [show603010, setShow603010] = useState(false);
  // Verfeinerung & Kalibrierung standardmässig zugeklappt gemäss KONZEPT.md / KONZEPT_V2.md
  const [refinementOpen, setRefinementOpen] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);

  const masterStatus = recipe.masterCurveGuidance?.status;
  const hasMasterCurve = Boolean(recipe.masterCurveGuidance);
  const hasMasterAction = Boolean(masterStatus && masterStatus !== 'balanced');

  // Standard-Tab beim Laden eines neuen Fotos: Tonwert-Basis bei Handlungsbedarf, sonst Farb-Split
  const [activeCurveTab, setActiveCurveTab] = useState<'master' | 'rgb'>(() =>
    hasMasterAction ? 'master' : 'rgb'
  );

  useEffect(() => {
    if (!hasMasterCurve) {
      setActiveCurveTab('rgb');
      return;
    }
    setActiveCurveTab(hasMasterAction ? 'master' : 'rgb');
  }, [photoKey, hasMasterCurve]);

  // Nur im Modus 2 (Referenzfoto) das Quellen-Badge anzeigen
  const sourceBadge =
    recipe.source === 'reference-decode' ? 'Quelle: Referenzfoto' : null;

  // Zwei sauber getrennte Badges im zugeklappten Verfeinerungs-Header
  const refinementSubtitle =
    recipe.refinement?.balanceRange && recipe.refinement?.blendingRange ? (
      <>
        <span className="rounded bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-normal text-[#9A9A9A] tabular-nums">
          Abgleich {formatSignedRange(recipe.refinement.balanceRange)}
        </span>
        <span className="rounded bg-[#1E1E1E] px-2 py-0.5 text-[11px] font-normal text-[#9A9A9A] tabular-nums">
          Überblendung {formatUnsignedRange(recipe.refinement.blendingRange)}
        </span>
      </>
    ) : (
      'Abgleich & Überblendung'
    );

  // Hauchfeiner, stark entsättigter Tiefen↔Lichter-Verlauf für Abgleich & 3-Zonen-Verlauf für Überblendung
  const balanceLeftColor = recipe.wheels.shadows.isNeutral
    ? '#242424'
    : hslToHex(recipe.wheels.shadows.hue, 32, 34);
  const blendingMidColor = recipe.wheels.midtones.isNeutral
    ? '#242424'
    : hslToHex(recipe.wheels.midtones.hue, 28, 33);
  const balanceRightColor = recipe.wheels.highlights.isNeutral
    ? '#242424'
    : hslToHex(recipe.wheels.highlights.hue, 32, 34);
  const balanceTrackGradient = `linear-gradient(90deg, ${balanceLeftColor} 0%, #242424 50%, ${balanceRightColor} 100%)`;
  const blendingTrackGradient = `linear-gradient(90deg, ${balanceLeftColor} 0%, ${blendingMidColor} 50%, ${balanceRightColor} 100%)`;

  return (
    <div className="space-y-3">
      {/* SCHRITT 3 (bzw. 1. fester Baustein): Farbmischer (HSL) – konstant vor Color Grading */}
      <HslSection
        hslGuidance={recipe.hslGuidance}
        hslRecommendations={recipe.hslRecommendations}
        hslSummary={recipe.hslSummary}
        stepPrefix={numberedPipeline ? '3 · ' : undefined}
        isReferenceMode={isReferenceMode}
        hoveredHslChannelId={hoveredHslChannelId}
        onHoverHslSector={onHoverHslSector}
      />

      {/* SCHRITT 4 / HAUPTFOKUS: Color Grading (3 Color Wheels) */}
      <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Contrast
              className="h-3.5 w-3.5 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
            <h2 className="text-xs font-semibold tracking-wide text-[#E0E0E0]">
              {numberedPipeline ? '4 · Color Grading' : 'Color Grading'}
            </h2>
            {sourceBadge && (
              <span className="rounded border border-[#3A3A3A] bg-[#1E1E1E] px-1.5 py-0.5 text-[10px] font-medium text-[#9A9A9A]">
                {sourceBadge}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Toggle
              checked={show603010}
              onChange={setShow603010}
              label="60–30–10"
            />
            <InfoPopover topicId="ratio603010" align="right" />
          </div>
        </div>

        {/* 3 gestapelte Präzisions-Karten mit direkter ±1°- & Mausrad-Justierung */}
        <div className="space-y-2">
          {WHEEL_ZONES.map((zone) => {
            const wheel = recipe.wheels[zone];
            const deviation = getWheelDeviation(wheel);
            const swatchHex = wheelToSwatchHex(
              wheel.hue,
              wheel.saturationHint,
              zone,
              wheel.isNeutral
            );
            const isHovered = hoveredZone === zone;
            const colorName = wheel.isNeutral
              ? 'Neutral'
              : getHueColorName(wheel.hue);

            return (
              <div
                key={zone}
                onMouseEnter={() => onHoverZone(zone)}
                onMouseLeave={() => onHoverZone(null)}
                className={`flex flex-wrap items-center justify-between gap-2.5 rounded-md border px-3 py-2.5 transition-colors ${
                  isHovered
                    ? 'border-[#9A9A9A] bg-[#2F2F2F]'
                    : 'border-[#3A3A3A] bg-[#1E1E1E]'
                }`}
              >
                {/* Links: Swatch, Zonenname, Farbfamilie, dynamische Sättigungs-Spanne & Dosier-Hinweis */}
                <div className="flex min-w-[140px] flex-1 items-center gap-2.5">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                      wheel.isNeutral
                        ? 'border-dashed border-[#9A9A9A] bg-[#252525]'
                        : 'border-[#3A3A3A]'
                    }`}
                    style={
                      wheel.isNeutral ? undefined : { backgroundColor: swatchHex }
                    }
                    aria-hidden="true"
                  >
                    <span className="rounded bg-[#1E1E1E]/75 px-1 text-[10px] font-bold text-[#E0E0E0]">
                      {WHEEL_ZONE_SHORT[zone]}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#E0E0E0]">
                        {WHEEL_ZONE_LABELS[zone]}
                      </span>
                      <span className="text-[11px] text-[#9A9A9A]">
                        {colorName}
                      </span>
                      {show603010 && (
                        <span className="rounded border border-[#3A3A3A] bg-[#252525] px-1.5 py-0.5 text-[10px] font-medium text-[#E0E0E0]">
                          {getRoleBadgeText(wheel.role603010, wheel.isNeutral)}
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#9A9A9A] tabular-nums">
                      {wheel.isNeutral ? (
                        <span>Sättigung: 0 (Neutral belassen)</span>
                      ) : wheel.saturationRange ? (
                        <span>
                          Sättigung:{' '}
                          <span className="font-medium text-[#E0E0E0]">
                            {wheel.saturationRange.min}–{wheel.saturationRange.max}
                          </span>
                        </span>
                      ) : (
                        <span>
                          Sättigung: ~{wheel.saturationHint} (Orientierung)
                        </span>
                      )}

                      {deviation !== 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#2F2F2F] px-1.5 py-0.5 text-[10px] font-medium text-[#E0E0E0]">
                          <span>
                            Abw. {deviation > 0 ? `+${deviation}°` : `${deviation}°`}
                          </span>
                          <button
                            type="button"
                            aria-label={`${WHEEL_ZONE_LABELS[zone]} auf Idealwinkel zurücksetzen`}
                            onClick={() => onResetZone(zone)}
                            className="inline-flex items-center text-[#9A9A9A] hover:text-[#E0E0E0]"
                          >
                            <RotateCcw className="h-2.5 w-2.5" strokeWidth={2} />
                          </button>
                        </span>
                      )}
                    </div>

                    {wheel.dosageNote && !wheel.isNeutral && (
                      <p className="mt-0.5 text-[11px] leading-snug text-[#9A9A9A]">
                        {wheel.dosageNote}
                      </p>
                    )}
                  </div>
                </div>

                {/* Rechts: Integrierte ±1°- & Mausrad-Feinjustierung */}
                <div className="flex shrink-0 items-center gap-1">
                  {wheel.isNeutral ? (
                    <span className="rounded border border-[#3A3A3A] bg-[#252525] px-2.5 py-1 text-xs font-medium text-[#9A9A9A] tabular-nums">
                      —
                    </span>
                  ) : (
                    <WheelDegreeStepper
                      zone={zone}
                      hue={wheel.hue}
                      locked={locked}
                      onStep={(delta) => onStepZone(zone, delta)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional aufklappbar: Verfeinerung (Abgleich & Überblendung) inkl. Live-Spannen-Header */}
        {recipe.refinement && (
          <div className="mt-3">
            <AccordionSection
              title="Verfeinerung"
              subtitle={refinementOpen ? undefined : refinementSubtitle}
              open={refinementOpen}
              onToggle={() => setRefinementOpen((prev) => !prev)}
              compact
              headerRight={<InfoPopover topicId="refinement" align="right" />}
            >
              <div className="space-y-3 text-xs">
                {/* Abgleich */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-medium text-[#E0E0E0]">Abgleich</span>
                    <span className="tabular-nums font-semibold text-[#E0E0E0]">
                      {recipe.refinement.balanceRange
                        ? formatSignedRange(recipe.refinement.balanceRange)
                        : formatSigned(recipe.refinement.balance)}
                    </span>
                  </div>
                  <div
                    className="relative h-2 w-full rounded-full border border-[#3A3A3A]"
                    style={{ background: balanceTrackGradient }}
                  >
                    <div className="absolute left-1/2 top-0 h-full w-px bg-[#9A9A9A]/60" />
                    {recipe.refinement.balanceRange && (
                      <div
                        className="absolute top-0 h-full rounded-full border border-[#E0E0E0]/90 bg-[#E0E0E0]/55"
                        style={{
                          left: `${((recipe.refinement.balanceRange.min + 100) / 200) * 100}%`,
                          width: `${Math.max(
                            3,
                            ((recipe.refinement.balanceRange.max -
                              recipe.refinement.balanceRange.min) /
                              200) *
                              100
                          )}%`,
                        }}
                      />
                    )}
                    <div
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1E1E1E] bg-[#E0E0E0]"
                      style={{
                        left: `${((recipe.refinement.balance + 100) / 200) * 100}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#9A9A9A]">
                    {recipe.refinement.balanceHint}
                  </p>
                </div>

                {/* Überblendung */}
                <div className="border-t border-[#3A3A3A] pt-2.5">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-medium text-[#E0E0E0]">
                      Überblendung
                    </span>
                    <span className="tabular-nums font-semibold text-[#E0E0E0]">
                      {recipe.refinement.blendingRange
                        ? formatUnsignedRange(recipe.refinement.blendingRange)
                        : recipe.refinement.blending}
                    </span>
                  </div>
                  <div
                    className="relative h-2 w-full rounded-full border border-[#3A3A3A]"
                    style={{ background: blendingTrackGradient }}
                  >
                    {recipe.refinement.blendingRange && (
                      <div
                        className="absolute top-0 h-full rounded-full border border-[#E0E0E0]/90 bg-[#E0E0E0]/55"
                        style={{
                          left: `${recipe.refinement.blendingRange.min}%`,
                          width: `${Math.max(
                            3,
                            recipe.refinement.blendingRange.max -
                              recipe.refinement.blendingRange.min
                          )}%`,
                        }}
                      />
                    )}
                    <div
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1E1E1E] bg-[#E0E0E0]"
                      style={{
                        left: `${recipe.refinement.blending}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#9A9A9A]">
                    {recipe.refinement.blendingHint}
                  </p>
                </div>
              </div>
            </AccordionSection>
          </div>
        )}
      </section>

      {/* SCHRITT 5: Gradationskurve – grosse, umschaltbare Vollbreiten-Ansicht im Foto-Modus */}
      <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Spline
              className="h-3.5 w-3.5 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
            <h2 className="text-xs font-semibold tracking-wide text-[#E0E0E0]">
              {numberedPipeline ? '5 · Gradationskurve' : 'Gradationskurve (RGB)'}
            </h2>
            <InfoPopover topicId="rgbCurves" align="left" />
          </div>

          <button
            type="button"
            onClick={onOpenCurvesTrainer}
            className="inline-flex items-center gap-1 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1 text-[11px] font-medium text-[#E0E0E0] transition-colors hover:bg-[#2F2F2F]"
          >
            <span>In Kurven-Trainer öffnen</span>
            <ArrowUpRight className="h-3 w-3 text-[#9A9A9A]" strokeWidth={1.8} />
          </button>
        </div>

        {hasMasterCurve && recipe.masterCurveGuidance ? (
          <div className="space-y-3">
            {/* Ruhiger 2-Tab-Umschalter: Tonwert-Basis (RGB) | Farb-Split (R / G / B) */}
            <div
              role="tablist"
              aria-label="Gradationskurve Ebene wählen"
              className="inline-flex flex-wrap items-center rounded-md border border-[#3A3A3A] bg-[#1E1E1E] p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCurveTab === 'master'}
                onClick={() => setActiveCurveTab('master')}
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  activeCurveTab === 'master'
                    ? 'bg-[#2F2F2F] text-[#E0E0E0]'
                    : 'text-[#9A9A9A] hover:text-[#E0E0E0]'
                }`}
              >
                <span>Tonwert-Basis (RGB)</span>
                {hasMasterAction && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[#E0E0E0]"
                    title="Tonwert-Hinweis aktiv"
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeCurveTab === 'rgb'}
                onClick={() => setActiveCurveTab('rgb')}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  activeCurveTab === 'rgb'
                    ? 'bg-[#2F2F2F] text-[#E0E0E0]'
                    : 'text-[#9A9A9A] hover:text-[#E0E0E0]'
                }`}
              >
                Farb-Split (R / G / B)
              </button>
            </div>

            {activeCurveTab === 'master' ? (
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
                <MiniMasterCurve
                  guidance={recipe.masterCurveGuidance}
                  histogram={luminanceHistogram}
                  width={176}
                  height={176}
                  showStatusBadge={false}
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <h3 className="text-sm font-medium text-[#E0E0E0]">
                    {
                      MASTER_CURVE_STATUS_LABELS[
                        recipe.masterCurveGuidance.status
                      ]
                    }
                  </h3>

                  <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
                    {recipe.masterCurveGuidance.summary}
                  </p>

                  {recipe.masterCurveGuidance.anchorHints &&
                    recipe.masterCurveGuidance.anchorHints.length > 0 && (
                      <div className="space-y-1 border-t border-[#3A3A3A] pt-2">
                        {recipe.masterCurveGuidance.anchorHints.map(
                          (anchor, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                            >
                              <span className="text-[#9A9A9A]">
                                {anchor.label}
                              </span>
                              <span className="font-medium text-[#E0E0E0]">
                                {anchor.adjustment}
                              </span>
                            </div>
                          )
                        )}
                      </div>
                    )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
                <MiniRgbCurve
                  curves={recipe.rgbCurves}
                  width={176}
                  height={176}
                />
                <div className="min-w-0 flex-1">
                  {recipe.rgbCurves.channelMatrix ? (
                    <RgbCurveMatrix rows={recipe.rgbCurves.channelMatrix} />
                  ) : (
                    <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
                      {recipe.rgbCurves.summary}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
            <MiniRgbCurve curves={recipe.rgbCurves} width={176} height={176} />
            <div className="min-w-0 flex-1 space-y-2.5">
              {recipe.rgbCurves.channelMatrix ? (
                <RgbCurveMatrix rows={recipe.rgbCurves.channelMatrix} />
              ) : (
                <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
                  {recipe.rgbCurves.summary}
                </p>
              )}
              {!isReferenceMode && (
                <p className="text-[11px] leading-relaxed text-[#9A9A9A]">
                  {recipe.rgbCurves.summary}
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* OPTIONAL AUFKLAPPBAR: Kalibrierung (Profi-Fundament) */}
      <AccordionSection
        title="Kalibrierung"
        subtitle={
          recipe.calibrationHint
            ? 'Optional · Primärwerte'
            : 'Kein Eingriff nötig'
        }
        icon={<Settings2 className="h-3.5 w-3.5" strokeWidth={1.8} />}
        open={calibrationOpen}
        onToggle={() => setCalibrationOpen((prev) => !prev)}
        headerRight={<InfoPopover topicId="calibration" align="right" />}
      >
        {recipe.calibrationHint ? (
          <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
            {recipe.calibrationHint}
          </p>
        ) : (
          <p className="text-xs leading-relaxed text-[#9A9A9A]">
            Für diese Harmonie ist kein Eingriff in den Primärwerten Rot, Grün,
            Blau notwendig – starte direkt im Farbmischer (HSL) und im Color
            Grading.
          </p>
        )}
      </AccordionSection>
    </div>
  );
}
