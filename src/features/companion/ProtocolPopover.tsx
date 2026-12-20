import type { ProtocolListItem } from '../../types/history';

interface ProtocolPopoverProps {
  entries: readonly ProtocolListItem[];
  changeCount: number;
  maxSize: number;
}

export function ProtocolPopover({
  entries,
  changeCount,
  maxSize,
}: ProtocolPopoverProps) {
  // Ausschliesslich echte Änderungen anzeigen (Basis-Eintrag stepNumber === 0 ausblenden)
  const changeEntries = entries.filter((entry) => entry.stepNumber > 0);

  return (
    <div
      role="dialog"
      aria-label="Verlaufs-Protokoll"
      className="absolute right-0 top-[calc(100%+6px)] z-30 w-[min(256px,calc(100vw-24px))] rounded-lg border border-[#3A3A3A] bg-[#252525] shadow-xl"
    >
      {/* Maximale Ruhe in der Kopfzeile: Protokoll links, Stand rechts */}
      <div className="flex items-center justify-between gap-2 border-b border-[#3A3A3A] px-3 py-2">
        <span className="text-[11px] font-semibold tracking-wide text-[#E0E0E0]">
          Protokoll
        </span>
        <span className="text-[10px] text-[#9A9A9A] tabular-nums">
          {changeCount} / {maxSize}
        </span>
      </div>

      {/* Reines Anschauungs-Protokoll (nicht klickbar, neueste Aktion ganz oben) */}
      <ul
        role="list"
        aria-label="Letzte Änderungen im Begleiter"
        className="max-h-[340px] cursor-default select-none overflow-y-auto py-1"
      >
        {changeEntries.map((entry) => {
          const isCurrent = entry.status === 'current';
          const isFuture = entry.status === 'future';

          return (
            <li
              key={entry.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex items-center gap-2 px-3 py-1.5 text-[11px] ${
                isCurrent
                  ? 'bg-[#2F2F2F] font-medium text-[#E0E0E0]'
                  : isFuture
                    ? 'text-[#9A9A9A]/60'
                    : 'text-[#9A9A9A]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  isCurrent ? 'bg-[#E0E0E0]' : 'bg-transparent'
                }`}
              />
              <span className="truncate">{entry.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
