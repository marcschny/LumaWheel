import { ImagePlus } from 'lucide-react';

interface DropOverlayProps {
  visible: boolean;
}

export function DropOverlay({ visible }: DropOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#1E1E1E]/90 p-6 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
    >
      <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-dashed border-[#9A9A9A] bg-[#252525] px-8 py-7 text-center shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#3A3A3A] bg-[#1E1E1E]">
          <ImagePlus className="h-5 w-5 text-[#E0E0E0]" strokeWidth={1.7} />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[#E0E0E0]">
            Foto für lokale Analyse ablegen
          </p>
          <p className="text-xs leading-relaxed text-[#9A9A9A]">
            100 % lokal im Browser · sofortiges Downscaling auf max. 500 px für
            Vektorskop & Weissabgleich-Check.
          </p>
        </div>
      </div>
    </div>
  );
}
