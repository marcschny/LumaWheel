import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Layers, Maximize2, X } from 'lucide-react';
import { SegmentedControl } from '../../components/SegmentedControl';
import type { AnalyzerMode } from '../../types/analyzer';

interface PhotoInspectorCardProps {
  fileName: string;
  width: number;
  height: number;
  previewUrl: string;
  mode: AnalyzerMode;
  showZonePreview: boolean;
  isVirtualWbApplied: boolean;
  holdingOriginal: boolean;
  onModeChange: (mode: AnalyzerMode) => void;
  onToggleZonePreview: () => void;
  onHoldingOriginalChange: (holding: boolean) => void;
  onClose: () => void;
}

const MODE_OPTIONS = [
  { value: 'own-photo' as const, label: 'Eigenes Foto' },
  { value: 'reference' as const, label: 'Referenzfoto' },
];

export function PhotoInspectorCard({
  fileName,
  width,
  height,
  previewUrl,
  mode,
  showZonePreview,
  isVirtualWbApplied,
  holdingOriginal,
  onModeChange,
  onToggleZonePreview,
  onHoldingOriginalChange,
  onClose,
}: PhotoInspectorCardProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const statusBadge = showZonePreview
    ? 'Zonen-Vorschau'
    : holdingOriginal
      ? 'Original'
      : isVirtualWbApplied && mode === 'own-photo'
        ? 'Virtuell neutralisiert'
        : null;

  const showHoldOriginal =
    isVirtualWbApplied && mode === 'own-photo' && !showZonePreview;

  useEffect(() => {
    if (!lightboxOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxOpen(false);
        onHoldingOriginalChange(false);
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxOpen, onHoldingOriginalChange]);

  const closeLightbox = () => {
    setLightboxOpen(false);
    onHoldingOriginalChange(false);
  };

  const holdOriginalButtonProps = {
    onPointerDown: () => onHoldingOriginalChange(true),
    onPointerUp: () => onHoldingOriginalChange(false),
    onPointerLeave: () => onHoldingOriginalChange(false),
    onPointerCancel: () => onHoldingOriginalChange(false),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onHoldingOriginalChange(true);
      }
    },
    onKeyUp: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onHoldingOriginalChange(false);
      }
    },
    'aria-pressed': holdingOriginal,
    title: 'Gedrückt halten für den direkten Vergleich mit dem Original',
  };

  const zoneLegend = (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9A9A9A]"
      aria-label="Legende der Zonen-Falschfarben-Maske"
    >
      <span className="inline-flex items-center gap-1.5 text-[#E0E0E0]">
        <span
          className="h-2.5 w-2.5 rounded-sm border border-[#3A3A3A]"
          style={{ backgroundColor: '#3B6EA5' }}
          aria-hidden="true"
        />
        Tiefen
      </span>
      <span className="inline-flex items-center gap-1.5 text-[#9A9A9A]">
        <span
          className="h-2.5 w-2.5 rounded-sm border border-dashed border-[#9A9A9A] bg-[#252525]"
          aria-hidden="true"
        />
        Mitteltöne (Original)
      </span>
      <span className="inline-flex items-center gap-1.5 text-[#E0E0E0]">
        <span
          className="h-2.5 w-2.5 rounded-sm border border-[#3A3A3A]"
          style={{ backgroundColor: '#C29848' }}
          aria-hidden="true"
        />
        Lichter
      </span>
    </div>
  );

  return (
    <>
      <section
        aria-label="Foto-Inspektor"
        className="rounded-lg border border-[#3A3A3A] bg-[#252525] p-3"
      >
        {/* Kopfzeile: Analyse-Modus & Schliessen */}
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <SegmentedControl
            value={mode}
            options={MODE_OPTIONS}
            onChange={onModeChange}
            ariaLabel="Analyse-Modus wählen"
            size="sm"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Foto-Analyse schliessen und zu manuellem Modus zurückkehren"
            title="Foto schliessen (zurück zu Ansatz A)"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] transition-colors hover:border-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.9} />
          </button>
        </div>

        {/* Grosszügige, vergrösserbare Vorschau (~172 px hoch) */}
        <div className="group relative flex h-[172px] w-full items-center justify-center overflow-hidden rounded-md border border-[#3A3A3A] bg-[#1E1E1E]">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Bildvorschau in Lightbox vergrössern"
            className="flex h-full w-full cursor-zoom-in items-center justify-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9A9A9A]"
          >
            <img
              src={previewUrl}
              alt={`Geladenes Foto: ${fileName}`}
              className="h-full w-full select-none object-contain"
              draggable={false}
            />
          </button>

          {statusBadge && (
            <span className="pointer-events-none absolute left-2 top-2 rounded border border-[#3A3A3A] bg-[#1E1E1E]/85 px-2 py-0.5 text-[10px] font-medium text-[#E0E0E0]">
              {statusBadge}
            </span>
          )}

          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Vorschau vergrössern"
            title="In Lightbox vergrössern"
            className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#3A3A3A] bg-[#1E1E1E]/85 text-[#9A9A9A] transition-colors hover:border-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.8} />
          </button>

          <span className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-[#1E1E1E]/80 px-1.5 py-0.5 text-[10px] text-[#9A9A9A] tabular-nums">
            {width} × {height} px
          </span>
        </div>

        {/* Kompakte Falschfarben-Legende nur bei aktiver Zonen-Vorschau */}
        {showZonePreview && (
          <div className="mt-2 rounded-md border border-[#3A3A3A] bg-[#1E1E1E] px-2.5 py-1.5">
            {zoneLegend}
          </div>
        )}

        {/* Fusszeile: Zonen-Vorschau, Original halten & Cmd + V Hinweis */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleZonePreview}
              aria-pressed={showZonePreview}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                showZonePreview
                  ? 'border-[#9A9A9A] bg-[#2F2F2F] text-[#E0E0E0]'
                  : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.8} />
              <span>Zonen-Vorschau</span>
            </button>

            {showHoldOriginal && (
              <button
                type="button"
                {...holdOriginalButtonProps}
                className={`inline-flex select-none items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  holdingOriginal
                    ? 'border-[#E0E0E0] bg-[#2F2F2F] text-[#E0E0E0]'
                    : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#E0E0E0] hover:bg-[#2F2F2F]'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-[#9A9A9A]" strokeWidth={1.8} />
                <span>Original halten</span>
              </button>
            )}
          </div>

          <span className="text-[11px] text-[#9A9A9A]">Cmd + V ersetzt</span>
        </div>
      </section>

      {/* Ruhige, farbneutrale Lightbox zur detaillierten Analyse-Beurteilung */}
      {lightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Vergrösserte Analyse-Vorschau: ${fileName}`}
            onClick={closeLightbox}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1E1E]/95 p-4 backdrop-blur-[2px] sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-[920px] flex-col overflow-hidden rounded-lg border border-[#3A3A3A] bg-[#252525] shadow-[0_24px_64px_rgba(0,0,0,0.72)]"
            >
              {/* Lightbox-Kopfzeile */}
              <div className="flex items-center justify-between gap-3 border-b border-[#3A3A3A] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-semibold text-[#E0E0E0]">
                    {fileName}
                  </span>
                  <span className="shrink-0 rounded bg-[#1E1E1E] px-2 py-0.5 text-[11px] text-[#9A9A9A] tabular-nums">
                    {width} × {height} px
                  </span>
                  {statusBadge && (
                    <span className="shrink-0 rounded border border-[#3A3A3A] bg-[#2F2F2F] px-2 py-0.5 text-[11px] font-medium text-[#E0E0E0]">
                      {statusBadge}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={closeLightbox}
                  aria-label="Lightbox schliessen"
                  title="Schliessen (Esc)"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] transition-colors hover:border-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
                >
                  <X className="h-4 w-4" strokeWidth={1.9} />
                </button>
              </div>

              {/* Grossansicht des Analyse-Bildes */}
              <div className="flex min-h-[260px] flex-1 items-center justify-center overflow-hidden bg-[#1E1E1E] p-3 sm:p-5">
                <img
                  src={previewUrl}
                  alt={`Vergrösserte Analyse-Vorschau: ${fileName}`}
                  className="max-h-[68vh] w-full select-none object-contain"
                  draggable={false}
                />
              </div>

              {/* Lightbox-Fusszeile mit Zonen-Vorschau & Original halten */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#3A3A3A] bg-[#252525] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleZonePreview}
                    aria-pressed={showZonePreview}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      showZonePreview
                        ? 'border-[#9A9A9A] bg-[#2F2F2F] text-[#E0E0E0]'
                        : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#9A9A9A] hover:bg-[#2F2F2F] hover:text-[#E0E0E0]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" strokeWidth={1.8} />
                    <span>Zonen-Vorschau</span>
                  </button>

                  {showHoldOriginal && (
                    <button
                      type="button"
                      {...holdOriginalButtonProps}
                      className={`inline-flex select-none items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        holdingOriginal
                          ? 'border-[#E0E0E0] bg-[#2F2F2F] text-[#E0E0E0]'
                          : 'border-[#3A3A3A] bg-[#1E1E1E] text-[#E0E0E0] hover:bg-[#2F2F2F]'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5 text-[#9A9A9A]" strokeWidth={1.8} />
                      <span>Original halten</span>
                    </button>
                  )}
                </div>

                {showZonePreview ? (
                  zoneLegend
                ) : (
                  <span className="text-[11px] text-[#9A9A9A]">
                    Analyse-Vorschau · Esc oder Klick ausserhalb schliesst
                  </span>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
