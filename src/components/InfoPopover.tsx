import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { HELP_CONTENT, type HelpTopicId } from '../data/helpContent';

interface InfoPopoverProps {
  topicId: HelpTopicId;
  align?: 'left' | 'right';
}

export function InfoPopover({ topicId, align = 'right' }: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();
  const entry = HELP_CONTENT[topicId];

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={`Info: ${entry.title}`}
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[#9A9A9A] transition-all hover:bg-[#2F2F2F] hover:text-[#E0E0E0] hover:opacity-100 focus-visible:opacity-100 ${
          open ? 'bg-[#2F2F2F] text-[#E0E0E0] opacity-100' : 'opacity-55'
        }`}
      >
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.8} />
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label={entry.title}
          className={`absolute top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-[#3A3A3A] bg-[#252525] p-3.5 text-left shadow-[0_14px_34px_rgba(0,0,0,0.55)] ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <h4 className="text-xs font-semibold leading-snug text-[#E0E0E0]">
              {entry.title}
            </h4>
            <button
              type="button"
              aria-label="Info schliessen"
              onClick={() => setOpen(false)}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#9A9A9A] transition-colors hover:bg-[#2F2F2F] hover:text-[#E0E0E0]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.8} />
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#E0E0E0]/90">{entry.body}</p>
          <p className="mt-2.5 border-t border-[#3A3A3A] pt-2 text-[11px] leading-relaxed text-[#9A9A9A]">
            {entry.practiceNote}
          </p>
        </div>
      )}
    </div>
  );
}
