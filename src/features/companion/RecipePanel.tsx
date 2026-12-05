import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Minus,
  Plus,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
} from 'lucide-react';
import { AccordionSection } from '../../components/AccordionSection';
import { InfoPopover } from '../../components/InfoPopover';
import { Toggle } from '../../components/Toggle';
import {
  getHueColorName,
  wheelToSwatchHex,
} from '../../engine/colorSpaces';
import { getWheelDeviation } from '../../engine/harmonies';
import {
  WHEEL_ZONES,
  WHEEL_ZONE_LABELS,
  WHEEL_ZONE_SHORT,
  type Role603010,
  type WheelZone,
} from '../../types/color';
import type { GradingRecipe } from '../../types/recipe';
import { MiniRgbCurve } from './MiniRgbCurve';

interface RecipePanelProps {
  recipe: GradingRecipe;
  locked: boolean;
  hoveredZone: WheelZone | null;
  onHoverZone: (zone: WheelZone | null) => void;
  onStepZone: (zone: WheelZone, deltaDeg: number) => void;
  onResetZone: (zone: WheelZone) => void;
  onOpenCurvesTrainer: () => void;
  /** Optionales Schritt-Präfix für die nummerierte Pipeline im Foto-Modus */
  stepPrefix?: string;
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
  stepPrefix,
}: RecipePanelProps) {
  // Optionaler 60-30-10-Toggle standardmässig AUS gemäss KONZEPT.md
  const [show603010, setShow603010] = useState(false);
  // Verfeinerung & Kalibrierung standardmässig zugeklappt gemäss KONZEPT.md
  const [refinementOpen, setRefinementOpen] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);

  const sourceBadge =
    recipe.source === 'reference-decode'
      ? 'Quelle: Referenzfoto'
      : recipe.source === 'photo-analysis'
        ? 'Quelle: Foto-Analyse'
        : null;

  return (
    <div className="space-y-3">
      {/* HAUPTFOKUS: Color Grading (3 Color Wheels) */}
      <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
                {stepPrefix ? `${stepPrefix}Color Grading` : 'Color Grading'}
              </h2>
              {sourceBadge && (
                <span className="rounded border border-[#3A3A3A] bg-[#1E1E1E] px-1.5 py-0.5 text-[10px] font-medium text-[#9A9A9A]">
                  {sourceBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#9A9A9A]">
              3 Color Wheels · Lightroom-HSL-Winkel (0°–360°)
            </p>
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

        {/* 3 gestapelte Präzisions-Karten mit direkter ±1°- & Mausrad-Justierung (Variante B) */}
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
                {/* Links: Swatch, Zonenname, Farbfamilie & optionales 60-30-10-Badge */}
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

        {/* Optional aufklappbar: Verfeinerung (Abgleich & Überblendung) */}
        {recipe.refinement && (
          <div className="mt-3">
            <AccordionSection
              title="Verfeinerung"
              subtitle="Abgleich & Überblendung"
              open={refinementOpen}
              onToggle={() => setRefinementOpen((prev) => !prev)}
              compact
              headerRight={<InfoPopover topicId="refinement" align="right" />}
            >
              <div className="space-y-3 text-xs">
                {/* Abgleich */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-[#E0E0E0]">Abgleich</span>
                    <span className="tabular-nums font-semibold text-[#E0E0E0]">
                      {recipe.refinement.balance > 0
                        ? `+${recipe.refinement.balance}`
                        : recipe.refinement.balance}
                    </span>
                  </div>
                  <div className="relative h-1.5 w-full rounded-full bg-[#1E1E1E] border border-[#3A3A3A]">
                    <div className="absolute left-1/2 top-0 h-full w-px bg-[#9A9A9A]/50" />
                    <div
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1E1E1E] bg-[#E0E0E0]"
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
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-medium text-[#E0E0E0]">
                      Überblendung
                    </span>
                    <span className="tabular-nums font-semibold text-[#E0E0E0]">
                      {recipe.refinement.blending}
                    </span>
                  </div>
                  <div className="relative h-1.5 w-full rounded-full bg-[#1E1E1E] border border-[#3A3A3A]">
                    <div
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#1E1E1E] bg-[#E0E0E0]"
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

      {/* DAUERHAFT SICHTBAR – Stufe 1: Farbmischer (HSL) */}
      <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-3.5 w-3.5 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
              Farbmischer (HSL)
            </h2>
          </div>
          <span className="text-[11px] text-[#9A9A9A]">
            Aufräumen & bündeln
          </span>
        </div>

        <ul className="space-y-1.5 text-xs leading-relaxed text-[#E0E0E0]/90">
          {recipe.hslGuidance.map((tip, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#9A9A9A]" />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* DAUERHAFT SICHTBAR – Stufe 3: Gradationskurve (RGB) */}
      <section className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Activity
              className="h-3.5 w-3.5 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E0E0E0]">
              Gradationskurve (RGB)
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

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <MiniRgbCurve curves={recipe.rgbCurves} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-xs leading-relaxed text-[#E0E0E0]/90">
              {recipe.rgbCurves.summary}
            </p>
            <p className="text-[11px] leading-relaxed text-[#9A9A9A]">
              Feinschliff über die einzelnen Kanäle Rot, Grün und Blau nach dem
              Color Grading.
            </p>
          </div>
        </div>
      </section>

      {/* OPTIONAL AUFKLAPPBAR: Kalibrierung (Profi-Fundament) */}
      <AccordionSection
        title="Kalibrierung"
        subtitle={
          recipe.calibrationHint
            ? 'Profi-Fundament · Empfohlen'
            : 'Optional · Primärwerte'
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
