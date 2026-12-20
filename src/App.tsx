import { useRef, useState } from 'react';
import { Aperture, ImagePlus } from 'lucide-react';
import { SegmentedControl } from './components/SegmentedControl';
import { CompanionView } from './features/companion/CompanionView';
import { StudioView } from './features/studio/StudioView';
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
  const [hasActivePhoto, setHasActivePhoto] = useState(false);
  const [incomingFile, setIncomingFile] = useState<{
    file: File;
    token: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleOpenCurvesTrainer = (payload: CurveBridgePayload) => {
    setCurveBridge({
      ...payload,
      loadedAt: Date.now(),
    });
    setActiveTab('studio');
  };

  const handleTriggerPhotoPicker = () => {
    if (activeTab !== 'companion') {
      setActiveTab('companion');
    }
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setIncomingFile({ file, token: Date.now() });
      setActiveTab('companion');
    }
    // Zurücksetzen, damit dieselbe Datei bei Bedarf erneut gewählt werden kann
    event.target.value = '';
  };

  return (
    <div className="min-h-screen bg-[#1E1E1E] text-[#E0E0E0]">
      {/* Versteckter lokaler Datei-Picker für den Header-Trigger */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        aria-label="Foto für lokale Analyse auswählen"
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {/* Schlanke, farbneutrale Top-Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#3A3A3A] bg-[#252525]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-[1380px] items-center justify-between gap-2 px-3 desktop:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Aperture
              className="h-4 w-4 shrink-0 text-[#9A9A9A]"
              strokeWidth={1.8}
            />
            <span className="truncate text-sm font-semibold tracking-tight text-[#E0E0E0]">
              LumaWheel
            </span>
            <span className="hidden text-[11px] text-[#9A9A9A] md:inline">
              Lightroom Classic Begleiter
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Dezenter Zero-Footprint-Trigger für Phase 2 (Ansatz A bleibt 100 % ruhig) */}
            {activeTab === 'companion' && (
              <button
                type="button"
                onClick={handleTriggerPhotoPicker}
                title="Foto laden, ins Fenster ziehen oder jederzeit per Cmd + V einfügen"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors sm:px-2.5 ${
                  hasActivePhoto
                    ? 'border-[#9A9A9A] bg-[#2F2F2F] text-[#E0E0E0] hover:bg-[#3A3A3A]'
                    : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#E0E0E0] hover:border-[#9A9A9A]/70 hover:bg-[#2F2F2F]'
                }`}
              >
                <ImagePlus
                  className="h-3.5 w-3.5 shrink-0 text-[#9A9A9A]"
                  strokeWidth={1.8}
                />
                <span className="hidden sm:inline">
                  {hasActivePhoto ? 'Foto ersetzen' : 'Foto'}
                </span>
                <span className="text-[11px] text-[#9A9A9A]">
                  <span className="hidden sm:inline">· </span>⌘V
                </span>
              </button>
            )}

            <SegmentedControl
              value={activeTab}
              options={NAV_TABS.map((t) => ({ value: t.id, label: t.label }))}
              onChange={setActiveTab}
              ariaLabel="Hauptnavigation"
              size="md"
            />
          </div>
        </div>
      </header>

      <main>
        {/* CompanionView bleibt im Hintergrund gemountet, damit Verlauf & Foto beim Tab-Wechsel erhalten bleiben */}
        <div className={activeTab === 'companion' ? undefined : 'hidden'}>
          <CompanionView
            isActive={activeTab === 'companion'}
            onOpenCurvesTrainer={handleOpenCurvesTrainer}
            incomingFile={incomingFile}
            onActivePhotoChange={setHasActivePhoto}
          />
        </div>

        {activeTab === 'studio' && (
          <StudioView
            bridgePayload={curveBridge}
            onBackToCompanion={() => setActiveTab('companion')}
          />
        )}
      </main>
    </div>
  );
}
