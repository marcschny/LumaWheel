import { useState } from 'react';
import { Aperture } from 'lucide-react';
import { SegmentedControl } from './components/SegmentedControl';
import { CompanionView } from './features/companion/CompanionView';
import { StudioPlaceholder } from './features/studio/StudioPlaceholder';
import type {
  CurveBridgePayload,
  NavTabDefinition,
  NavTabId,
} from './types/studio';

/**
 * Deklarative Hauptnavigation – erweiterbar für künftige Bereiche (z. B. Look-Bibliothek).
 */
const NAV_TABS: readonly NavTabDefinition[] = [
  { id: 'companion', label: 'Begleiter' },
  { id: 'studio', label: 'Lern-Studio' },
] as const;

export function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('companion');
  const [curveBridge, setCurveBridge] = useState<CurveBridgePayload | null>(
    null
  );

  const handleOpenCurvesTrainer = (payload: CurveBridgePayload) => {
    setCurveBridge(payload);
    setActiveTab('studio');
  };

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-[#E0E0E0]">
      {/* Schlanke, farbneutrale Top-Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#3A3A3A] bg-[#252525]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-[1380px] items-center justify-between gap-3 px-3 desktop:px-5">
          <div className="flex items-center gap-2">
            <Aperture className="h-4 w-4 text-[#9A9A9A]" strokeWidth={1.8} />
            <span className="text-sm font-semibold tracking-tight text-[#E0E0E0]">
              LumaWheel
            </span>
            <span className="hidden text-[11px] text-[#9A9A9A] sm:inline">
              Lightroom Classic Begleiter
            </span>
          </div>

          <SegmentedControl
            value={activeTab}
            options={NAV_TABS.map((t) => ({ value: t.id, label: t.label }))}
            onChange={setActiveTab}
            ariaLabel="Hauptnavigation"
            size="md"
          />
        </div>
      </header>

      <main>
        {activeTab === 'companion' ? (
          <CompanionView onOpenCurvesTrainer={handleOpenCurvesTrainer} />
        ) : (
          <StudioPlaceholder
            bridgePayload={curveBridge}
            onBackToCompanion={() => setActiveTab('companion')}
          />
        )}
      </main>
    </div>
  );
}
