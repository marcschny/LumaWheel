import { useEffect, useRef } from 'react';
import { History, Redo2, RotateCcw, Undo2 } from 'lucide-react';
import type { ProtocolListItem } from '../../types/history';
import { ProtocolPopover } from './ProtocolPopover';

interface HistoryBarProps {
  canUndo: boolean;
  canRedo: boolean;
  canReset: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  changeCount: number;
  maxSize: number;
  protocolEntries: readonly ProtocolListItem[];
  protocolOpen: boolean;
  onToggleProtocol: () => void;
  onCloseProtocol: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
}

export function HistoryBar({
  canUndo,
  canRedo,
  canReset,
  undoLabel,
  redoLabel,
  changeCount,
  maxSize,
  protocolEntries,
  protocolOpen,
  onToggleProtocol,
  onCloseProtocol,
  onUndo,
  onRedo,
  onReset,
}: HistoryBarProps) {
  const protocolAnchorRef = useRef<HTMLDivElement>(null);
  const hasHistory = changeCount > 0;

  useEffect(() => {
    if (protocolOpen && !hasHistory) {
      onCloseProtocol();
    }
  }, [protocolOpen, hasHistory, onCloseProtocol]);

  useEffect(() => {
    if (!protocolOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseProtocol();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        protocolAnchorRef.current &&
        !protocolAnchorRef.current.contains(event.target as Node)
      ) {
        onCloseProtocol();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [protocolOpen, onCloseProtocol]);

  return (
    <div
      role="toolbar"
      aria-label="Verlauf und Zurücksetzen"
      className="relative z-20 w-full bg-[#1E1E1E]"
    >
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-2 px-3 pt-3 pb-2 desktop:px-5">
        {/* Links: Rückgängig & Wiederherstellen (rahmenlos, zweistufiger Kontrast) */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label={
              canUndo && undoLabel
                ? `Rückgängig: ${undoLabel}`
                : 'Rückgängig'
            }
            title={
              canUndo && undoLabel
                ? `Rückgängig: ${undoLabel} (⌘Z)`
                : 'Rückgängig (⌘Z)'
            }
            className={`group -ml-2 inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-[color,background-color,transform] duration-150 ${
              canUndo
                ? 'cursor-pointer text-[#9A9A9A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0] active:scale-[0.98]'
                : 'cursor-default text-[#9A9A9A] opacity-25'
            }`}
          >
            <Undo2
              className={`h-3.5 w-3.5 shrink-0 text-[#C8C8C8] transition-colors duration-150 ${
                canUndo ? 'group-hover:text-[#E0E0E0]' : ''
              }`}
              strokeWidth={1.8}
            />
            {canUndo && undoLabel && (
              <span className="max-w-[200px] truncate">{undoLabel}</span>
            )}
          </button>

          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label={
              canRedo && redoLabel
                ? `Wiederherstellen: ${redoLabel}`
                : 'Wiederherstellen'
            }
            title={
              canRedo && redoLabel
                ? `Wiederherstellen: ${redoLabel} (⇧⌘Z)`
                : 'Wiederherstellen (⇧⌘Z)'
            }
            className={`group inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-[color,background-color,transform] duration-150 ${
              canRedo
                ? 'cursor-pointer text-[#9A9A9A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0] active:scale-[0.98]'
                : 'cursor-default text-[#9A9A9A] opacity-25'
            }`}
          >
            <Redo2
              className={`h-3.5 w-3.5 shrink-0 text-[#C8C8C8] transition-colors duration-150 ${
                canRedo ? 'group-hover:text-[#E0E0E0]' : ''
              }`}
              strokeWidth={1.8}
            />
            {canRedo && redoLabel && (
              <span className="max-w-[200px] truncate">{redoLabel}</span>
            )}
          </button>
        </div>

        {/* Mitte: bewusst ruhiger Freiraum für künftige v2.2-Sekundärfunktionen */}

        {/* Rechts: Protokoll-Popover-Trigger + feiner Trennstrich + endgültiges Zurücksetzen */}
        <div className="flex shrink-0 items-center">
          <div ref={protocolAnchorRef} className="relative">
            <button
              type="button"
              disabled={!hasHistory}
              onClick={onToggleProtocol}
              aria-expanded={hasHistory && protocolOpen}
              aria-haspopup="dialog"
              aria-label={
                hasHistory ? `Protokoll · ${changeCount}` : 'Protokoll'
              }
              title={
                hasHistory
                  ? `Protokoll anzeigen (${changeCount})`
                  : 'Noch keine Änderungen im Protokoll'
              }
              className={`group inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-[color,background-color,transform] duration-150 ${
                !hasHistory
                  ? 'cursor-default text-[#9A9A9A] opacity-25'
                  : protocolOpen
                    ? 'cursor-pointer bg-[#2F2F2F] text-[#E0E0E0] active:scale-[0.98]'
                    : 'cursor-pointer text-[#9A9A9A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0] active:scale-[0.98]'
              }`}
            >
              <History
                className={`h-3.5 w-3.5 shrink-0 transition-colors duration-150 ${
                  !hasHistory
                    ? 'text-[#C8C8C8]'
                    : protocolOpen
                      ? 'text-[#E0E0E0]'
                      : 'text-[#C8C8C8] group-hover:text-[#E0E0E0]'
                }`}
                strokeWidth={1.8}
              />
              <span className="hidden sm:inline">
                Protokoll
                {hasHistory && (
                  <span className="tabular-nums"> · {changeCount}</span>
                )}
              </span>
              {hasHistory && (
                <span className="text-[11px] tabular-nums sm:hidden">
                  {changeCount}
                </span>
              )}
            </button>

            {hasHistory && protocolOpen && (
              <ProtocolPopover
                entries={protocolEntries}
                changeCount={changeCount}
                maxSize={maxSize}
              />
            )}
          </div>

          <span
            aria-hidden="true"
            className="mx-2 h-3.5 w-px shrink-0 bg-[#3A3A3A]"
          />

          <button
            type="button"
            disabled={!canReset}
            onClick={onReset}
            aria-label="Zurücksetzen"
            title={
              canReset
                ? 'Alle manuellen Anpassungen endgültig zurücksetzen'
                : 'Keine manuellen Änderungen zum Zurücksetzen'
            }
            className={`group -mr-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] transition-[color,background-color,transform] duration-150 ${
              canReset
                ? 'cursor-pointer text-[#9A9A9A] hover:bg-[#2F2F2F]/60 hover:text-[#E0E0E0] active:scale-[0.98]'
                : 'cursor-default text-[#9A9A9A] opacity-25'
            }`}
          >
            <RotateCcw
              className={`h-3.5 w-3.5 shrink-0 text-[#C8C8C8] transition-colors duration-150 ${
                canReset ? 'group-hover:text-[#E0E0E0]' : ''
              }`}
              strokeWidth={1.8}
            />
            <span className="hidden sm:inline">Zurücksetzen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
