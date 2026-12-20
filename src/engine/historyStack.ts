import { WHEEL_ZONES, type WheelConfig } from '../types/color';
import type {
  CompanionSnapshot,
  HistoryEntry,
  HistoryStack,
  ProtocolListItem,
  PushHistoryOptions,
} from '../types/history';

export const DEFAULT_HISTORY_MAX_SIZE = 30;
export const DEFAULT_MERGE_WINDOW_MS = 500;

function sanitizeMaxSize(maxSize: number): number {
  return Math.max(1, Math.floor(maxSize));
}

function computeNextEntryId<T>(stack: HistoryStack<T>): number {
  let maxId = stack.present.id;
  for (const entry of stack.past) {
    if (entry.id > maxId) maxId = entry.id;
  }
  for (const entry of stack.future) {
    if (entry.id > maxId) maxId = entry.id;
  }
  return maxId + 1;
}

/**
 * Erstellt einen frischen, leeren Verlaufs-Stack mit genau einem Basis-Eintrag (stepNumber = 0).
 */
export function createHistory<T>(
  initialSnapshot: T,
  initialLabel: string,
  maxSize = DEFAULT_HISTORY_MAX_SIZE,
  timestamp = 0
): HistoryStack<T> {
  const safeMaxSize = sanitizeMaxSize(maxSize);
  const initialEntry: HistoryEntry<T> = {
    id: 0,
    stepNumber: 0,
    snapshot: initialSnapshot,
    label: initialLabel,
    timestamp,
  };

  return {
    past: [],
    present: initialEntry,
    future: [],
    maxSize: safeMaxSize,
  };
}

/**
 * Fügt einen neuen Zustand zum Verlaufs-Stack hinzu:
 * - No-Op-Schutz: identischer Snapshot verändert den Stack nicht.
 * - Zeitbündelung: aufeinanderfolgende Änderungen mit gleichem groupKey innerhalb von mergeWindowMs
 *   aktualisieren den aktuellen Eintrag (und kollabieren sauber, falls der Ausgangswert wieder erreicht wird).
 * - Leert future bei neuen Änderungen nach einem Undo.
 * - Begrenzt die maximale Rückgängig-Tiefe strikt auf maxSize (Standard 30).
 */
export function pushHistory<T>(
  stack: HistoryStack<T>,
  nextSnapshot: T,
  label: string,
  options?: PushHistoryOptions<T>
): HistoryStack<T> {
  const isEqual = options?.isEqual;
  if (isEqual && isEqual(stack.present.snapshot, nextSnapshot)) {
    return stack;
  }

  const timestamp = options?.timestamp ?? Date.now();
  const groupKey = options?.groupKey;
  const mergeWindowMs = options?.mergeWindowMs ?? DEFAULT_MERGE_WINDOW_MS;

  const canMergeIntoPresent =
    stack.past.length > 0 &&
    Boolean(groupKey) &&
    stack.present.groupKey === groupKey &&
    timestamp - stack.present.timestamp <= mergeWindowMs;

  if (canMergeIntoPresent) {
    const previousEntry = stack.past[stack.past.length - 1]!;
    // Falls eine rasche ±1°-Serie wieder exakt beim Zustand vor der Serie landet, Eintrag sauber zurückrollen
    if (isEqual && isEqual(previousEntry.snapshot, nextSnapshot)) {
      return {
        ...stack,
        past: stack.past.slice(0, -1),
        present: previousEntry,
        future: [],
      };
    }

    return {
      ...stack,
      present: {
        ...stack.present,
        snapshot: nextSnapshot,
        label,
        timestamp,
      },
      future: [],
    };
  }

  const nextPastRaw = [...stack.past, stack.present];
  const nextPast =
    nextPastRaw.length > stack.maxSize
      ? nextPastRaw.slice(nextPastRaw.length - stack.maxSize)
      : nextPastRaw;

  const nextEntry: HistoryEntry<T> = {
    id: computeNextEntryId(stack),
    stepNumber: stack.present.stepNumber + 1,
    snapshot: nextSnapshot,
    label,
    groupKey,
    timestamp,
  };

  return {
    ...stack,
    past: nextPast,
    present: nextEntry,
    future: [],
  };
}

/**
 * Geht einen Schritt im Verlauf zurück. Gibt bei leerem past den unveränderten Stack zurück.
 */
export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) {
    return stack;
  }

  const previous = stack.past[stack.past.length - 1]!;
  return {
    ...stack,
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

/**
 * Stellt den nächsten Schritt aus future wieder her. Gibt bei leerem future den unveränderten Stack zurück.
 */
export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) {
    return stack;
  }

  const next = stack.future[0]!;
  const nextPastRaw = [...stack.past, stack.present];
  const nextPast =
    nextPastRaw.length > stack.maxSize
      ? nextPastRaw.slice(nextPastRaw.length - stack.maxSize)
      : nextPastRaw;

  return {
    ...stack,
    past: nextPast,
    present: next,
    future: stack.future.slice(1),
  };
}

/**
 * Endgültiges Zurücksetzen: leert past und future vollständig auf einen neuen Startpunkt.
 */
export function resetHistory<T>(
  initialSnapshot: T,
  initialLabel: string,
  maxSize = DEFAULT_HISTORY_MAX_SIZE,
  timestamp = 0
): HistoryStack<T> {
  return createHistory(initialSnapshot, initialLabel, maxSize, timestamp);
}

export function canUndo<T>(stack: HistoryStack<T>): boolean {
  return stack.past.length > 0;
}

export function canRedo<T>(stack: HistoryStack<T>): boolean {
  return stack.future.length > 0;
}

/**
 * Liefert den Namen der Aktion, die durch Rückgängig (⌘Z) zurückgenommen wird.
 */
export function getUndoLabel<T>(stack: HistoryStack<T>): string | null {
  return stack.past.length > 0 ? stack.present.label : null;
}

/**
 * Liefert den Namen der Aktion, die durch Wiederherstellen (⇧⌘Z) erneut angewendet wird.
 */
export function getRedoLabel<T>(stack: HistoryStack<T>): string | null {
  return stack.future.length > 0 ? stack.future[0]!.label : null;
}

/**
 * Anzahl der erfassten Änderungs-Schritte im aktuellen Stack (ohne den Basis-Startpunkt).
 */
export function getHistoryChangeCount<T>(stack: HistoryStack<T>): number {
  return stack.past.length + stack.future.length;
}

/**
 * Liefert alle Einträge für das schwebende Read-only-Protokoll in Anzeigereihenfolge:
 * Neueste Aktion ganz oben (future entfernt → nah, dann current, dann past neu → alt bis Start).
 */
export function getProtocolEntries<T>(
  stack: HistoryStack<T>
): ProtocolListItem[] {
  const items: ProtocolListItem[] = [];

  for (let i = stack.future.length - 1; i >= 0; i -= 1) {
    const entry = stack.future[i]!;
    items.push({
      id: entry.id,
      label: entry.label,
      status: 'future',
      stepNumber: entry.stepNumber,
    });
  }

  items.push({
    id: stack.present.id,
    label: stack.present.label,
    status: 'current',
    stepNumber: stack.present.stepNumber,
  });

  for (let i = stack.past.length - 1; i >= 0; i -= 1) {
    const entry = stack.past[i]!;
    items.push({
      id: entry.id,
      label: entry.label,
      status: 'past',
      stepNumber: entry.stepNumber,
    });
  }

  return items;
}

function cloneWheelConfig(wheel: WheelConfig): WheelConfig {
  return {
    ...wheel,
    saturationRange: wheel.saturationRange
      ? { ...wheel.saturationRange }
      : undefined,
  };
}

/**
 * Erzeugt eine tiefe, mutationssichere Kopie eines CompanionSnapshots.
 */
export function cloneCompanionSnapshot(
  snapshot: CompanionSnapshot
): CompanionSnapshot {
  return {
    ...snapshot,
    zoneSlotOrder: [
      snapshot.zoneSlotOrder[0],
      snapshot.zoneSlotOrder[1],
      snapshot.zoneSlotOrder[2],
    ],
    wheels: {
      shadows: cloneWheelConfig(snapshot.wheels.shadows),
      midtones: cloneWheelConfig(snapshot.wheels.midtones),
      highlights: cloneWheelConfig(snapshot.wheels.highlights),
    },
  };
}

function areWheelsEqual(a: WheelConfig, b: WheelConfig): boolean {
  return (
    Math.abs(a.hue - b.hue) < 0.001 &&
    Math.abs(a.idealHue - b.idealHue) < 0.001 &&
    a.isNeutral === b.isNeutral &&
    a.saturationHint === b.saturationHint &&
    a.role603010 === b.role603010
  );
}

/**
 * Deterministischer Tiefenvergleich zweier CompanionSnapshots für No-Op-Schutz
 * und exakte Erkennung manueller Änderungen gegenüber der Ausgangs-Baseline.
 */
export function areCompanionSnapshotsEqual(
  a: CompanionSnapshot,
  b: CompanionSnapshot
): boolean {
  if (
    a.harmonyId !== b.harmonyId ||
    a.colorModel !== b.colorModel ||
    Math.abs(a.spreadAngle - b.spreadAngle) >= 0.001 ||
    a.coupled !== b.coupled ||
    a.wbDecision !== b.wbDecision ||
    a.analysisMode !== b.analysisMode ||
    a.selectedScenarioId !== b.selectedScenarioId ||
    a.selectedMoodId !== b.selectedMoodId ||
    a.activeSuggestionId !== b.activeSuggestionId ||
    a.recipeSource !== b.recipeSource
  ) {
    return false;
  }

  if (
    a.zoneSlotOrder[0] !== b.zoneSlotOrder[0] ||
    a.zoneSlotOrder[1] !== b.zoneSlotOrder[1] ||
    a.zoneSlotOrder[2] !== b.zoneSlotOrder[2]
  ) {
    return false;
  }

  for (const zone of WHEEL_ZONES) {
    if (!areWheelsEqual(a.wheels[zone], b.wheels[zone])) {
      return false;
    }
  }

  return true;
}
