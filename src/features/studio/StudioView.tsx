import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { SegmentedControl } from '../../components/SegmentedControl';
import type { CurveBridgePayload, StudioModuleId } from '../../types/studio';
import { CurvesTrainerView } from './curves-trainer/CurvesTrainerView';
import { STUDIO_MODULES } from './studioModules';

interface StudioViewProps {
  bridgePayload: CurveBridgePayload | null;
  onBackToCompanion: () => void;
}

export function StudioView({
  bridgePayload,
  onBackToCompanion,
}: StudioViewProps) {
  const [activeModuleId, setActiveModuleId] = useState<StudioModuleId>(
    STUDIO_MODULES[0]!.id
  );

  const activeModule =
    STUDIO_MODULES.find((mod) => mod.id === activeModuleId) ??
    STUDIO_MODULES[0]!;

  return (
    <div className="mx-auto w-full max-w-[1380px] px-3 py-3 desktop:px-5 desktop:py-4">
      {/* Ruhige modulare Studio-Kopfzeile (ohne künstliche Platzhalter bei 1 Modul) */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#3A3A3A] pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#3A3A3A] bg-[#252525] text-[#9A9A9A]">
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.8} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight text-[#E0E0E0]">
              Lern-Studio · {activeModule.title}
            </h1>
            <p className="truncate text-[11px] text-[#9A9A9A]">
              {activeModule.subtitle}
            </p>
          </div>
        </div>

        {/* Modul-Auswahl erscheint automatisch, sobald künftig weitere Lern-Module registriert werden */}
        {STUDIO_MODULES.length > 1 && (
          <SegmentedControl
            value={activeModuleId}
            options={STUDIO_MODULES.map((mod) => ({
              value: mod.id,
              label: mod.shortTitle,
            }))}
            onChange={setActiveModuleId}
            ariaLabel="Lern-Studio-Modul auswählen"
            size="sm"
          />
        )}
      </div>

      {/* Aktives Lern-Modul */}
      {activeModuleId === 'curves-trainer' && (
        <CurvesTrainerView
          bridgePayload={bridgePayload}
          onBackToCompanion={onBackToCompanion}
        />
      )}
    </div>
  );
}
