import { useState } from 'react';
import { Palette } from 'lucide-react';
import { AccordionSection } from '../../components/AccordionSection';
import { HARMONY_DEFINITIONS, HARMONY_MAP } from '../../data/harmonyDefinitions';
import type { HarmonyId } from '../../types/color';

interface HarmonyControlsProps {
  harmonyId: HarmonyId;
  spreadAngle: number;
  onHarmonyChange: (harmonyId: HarmonyId) => void;
  onSpreadChange: (spread: number) => void;
  onSpreadDragStart?: () => void;
  onSpreadDragEnd?: () => void;
  /** Im Foto-Modus platzsparend als 1-zeiliges Akkordeon einklappbar */
  collapsible?: boolean;
}

export function HarmonyControls({
  harmonyId,
  spreadAngle,
  onHarmonyChange,
  onSpreadChange,
  onSpreadDragStart,
  onSpreadDragEnd,
  collapsible = false,
}: HarmonyControlsProps) {
  const [open, setOpen] = useState(false);
  const activeDef = HARMONY_MAP[harmonyId];

  const controlsBody = (
    <>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {HARMONY_DEFINITIONS.map((def) => {
          const active = def.id === harmonyId;
          return (
            <button
              key={def.id}
              type="button"
              onClick={() => onHarmonyChange(def.id)}
              aria-pressed={active}
              className={`rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                active
                  ? 'border-[#9A9A9A] bg-[#2F2F2F] text-[#E0E0E0]'
                  : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]'
              }`}
            >
              {def.shortLabel}
            </button>
          );
        })}
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-[#9A9A9A]">
        {activeDef.description}
      </p>

      {activeDef.supportsSpread && (
        <div className="mt-3 border-t border-[#3A3A3A] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label
              htmlFor="spread-angle-slider"
              className="font-medium text-[#E0E0E0]"
            >
              Winkel-Spreizung
            </label>
            <span className="tabular-nums text-[#E0E0E0]">
              {Math.round(spreadAngle)}°
            </span>
          </div>
          <input
            id="spread-angle-slider"
            type="range"
            min={activeDef.minSpread}
            max={activeDef.maxSpread}
            step={1}
            value={Math.round(spreadAngle)}
            onPointerDown={() => onSpreadDragStart?.()}
            onPointerUp={() => onSpreadDragEnd?.()}
            onPointerCancel={() => onSpreadDragEnd?.()}
            onChange={(e) => onSpreadChange(Number(e.target.value))}
            className="lr-slider"
          />
          <div className="mt-1 flex justify-between text-[10px] text-[#9A9A9A] tabular-nums">
            <span>Eng ({activeDef.minSpread}°)</span>
            <span>Weit ({activeDef.maxSpread}°)</span>
          </div>
        </div>
      )}
    </>
  );

  if (collapsible) {
    return (
      <AccordionSection
        title="Farbharmonie"
        subtitle={activeDef.label}
        icon={<Palette className="h-3.5 w-3.5" strokeWidth={1.8} />}
        open={open}
        onToggle={() => setOpen((prev) => !prev)}
        compact
      >
        {controlsBody}
      </AccordionSection>
    );
  }

  return (
    <section
      aria-label="Farbharmonie wählen"
      className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9A9A]">
          Farbharmonie
        </h2>
        <span className="text-[11px] text-[#9A9A9A]">{activeDef.label}</span>
      </div>

      {controlsBody}
    </section>
  );
}
