import { describe, expect, it } from 'vitest';
import {
  areCompanionSnapshotsEqual,
  canRedo,
  canUndo,
  cloneCompanionSnapshot,
  createHistory,
  DEFAULT_HISTORY_MAX_SIZE,
  getHistoryChangeCount,
  getProtocolEntries,
  getRedoLabel,
  getUndoLabel,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
} from '../historyStack';
import { computeIdealWheelsForSlotOrder } from '../harmonies';
import type { CompanionSnapshot } from '../../types/history';

function makeSnapshot(overrides?: Partial<CompanionSnapshot>): CompanionSnapshot {
  return {
    harmonyId: 'complementary',
    colorModel: 'ryb',
    spreadAngle: 24,
    zoneSlotOrder: [0, 1, 2],
    coupled: true,
    wheels: computeIdealWheelsForSlotOrder(
      'complementary',
      224,
      'ryb',
      24,
      [0, 1, 2]
    ),
    wbDecision: 'pending',
    analysisMode: 'own-photo',
    selectedScenarioId: undefined,
    selectedMoodId: undefined,
    activeSuggestionId: null,
    recipeSource: 'manual',
    ...overrides,
  };
}

describe('historyStack – reine Verlaufs-Engine', () => {
  it('initialisiert einen leeren Stack ohne Undo/Redo und mit Start-Eintrag', () => {
    const stack = createHistory({ hue: 214 }, 'Ausgangszustand');

    expect(canUndo(stack)).toBe(false);
    expect(canRedo(stack)).toBe(false);
    expect(getUndoLabel(stack)).toBeNull();
    expect(getRedoLabel(stack)).toBeNull();
    expect(getHistoryChangeCount(stack)).toBe(0);
    expect(stack.maxSize).toBe(DEFAULT_HISTORY_MAX_SIZE);

    expect(getProtocolEntries(stack)).toEqual([
      {
        id: 0,
        label: 'Ausgangszustand',
        status: 'current',
        stepNumber: 0,
      },
    ]);
  });

  it('unterstützt Push, Undo, Redo und liefert exakte Aktionsnamen', () => {
    let stack = createHistory({ value: 0 }, 'Ausgangszustand');
    stack = pushHistory(stack, { value: 1 }, 'Harmonie: Analog', {
      timestamp: 1000,
    });
    stack = pushHistory(stack, { value: 2 }, 'Zonen-Tausch (T ↔ M)', {
      timestamp: 2000,
    });

    expect(canUndo(stack)).toBe(true);
    expect(canRedo(stack)).toBe(false);
    expect(getUndoLabel(stack)).toBe('Zonen-Tausch (T ↔ M)');
    expect(getRedoLabel(stack)).toBeNull();
    expect(getHistoryChangeCount(stack)).toBe(2);

    // 1x Undo
    stack = undoHistory(stack);
    expect(stack.present.snapshot).toEqual({ value: 1 });
    expect(canUndo(stack)).toBe(true);
    expect(canRedo(stack)).toBe(true);
    expect(getUndoLabel(stack)).toBe('Harmonie: Analog');
    expect(getRedoLabel(stack)).toBe('Zonen-Tausch (T ↔ M)');

    // 2x Undo -> wieder am Ausgangszustand
    stack = undoHistory(stack);
    expect(stack.present.snapshot).toEqual({ value: 0 });
    expect(canUndo(stack)).toBe(false);
    expect(canRedo(stack)).toBe(true);
    expect(getUndoLabel(stack)).toBeNull();
    expect(getRedoLabel(stack)).toBe('Harmonie: Analog');

    // Weiteres Undo bleibt lautlos unverändert
    const unchanged = undoHistory(stack);
    expect(unchanged).toBe(stack);

    // 1x Redo
    stack = redoHistory(stack);
    expect(stack.present.snapshot).toEqual({ value: 1 });
    expect(getUndoLabel(stack)).toBe('Harmonie: Analog');
    expect(getRedoLabel(stack)).toBe('Zonen-Tausch (T ↔ M)');

    // 2x Redo
    stack = redoHistory(stack);
    expect(stack.present.snapshot).toEqual({ value: 2 });
    expect(canRedo(stack)).toBe(false);
    expect(redoHistory(stack)).toBe(stack);
  });

  it('leert future bei einer neuen Änderung nach Undo', () => {
    let stack = createHistory(0, 'Ausgangszustand');
    stack = pushHistory(stack, 1, 'Schritt 1', { timestamp: 100 });
    stack = pushHistory(stack, 2, 'Schritt 2', { timestamp: 200 });
    stack = pushHistory(stack, 3, 'Schritt 3', { timestamp: 300 });

    stack = undoHistory(stack);
    stack = undoHistory(stack);
    expect(stack.future).toHaveLength(2);

    stack = pushHistory(stack, 99, 'Neuer Zweig', { timestamp: 900 });
    expect(stack.future).toHaveLength(0);
    expect(canRedo(stack)).toBe(false);
    expect(stack.present.snapshot).toBe(99);
    expect(getUndoLabel(stack)).toBe('Neuer Zweig');
  });

  it('begrenzt die maximale Rückgängig-Tiefe strikt auf 30 Schritte', () => {
    let stack = createHistory(0, 'Ausgangszustand', 30);
    for (let i = 1; i <= 35; i += 1) {
      stack = pushHistory(stack, i, `Änderung ${i}`, { timestamp: i * 1000 });
    }

    expect(stack.past).toHaveLength(30);
    expect(stack.present.snapshot).toBe(35);
    expect(getHistoryChangeCount(stack)).toBe(30);

    // Genau 30 Undo-Schritte sind möglich
    let undoCount = 0;
    while (canUndo(stack)) {
      stack = undoHistory(stack);
      undoCount += 1;
    }
    expect(undoCount).toBe(30);
    expect(stack.present.snapshot).toBe(5);
  });

  it('ignoriert identische Snapshots (No-Op-Schutz) ohne future zu löschen', () => {
    const isEqual = (a: { hue: number }, b: { hue: number }) => a.hue === b.hue;
    let stack = createHistory({ hue: 200 }, 'Ausgangszustand');
    stack = pushHistory(stack, { hue: 210 }, 'Tiefen: 210°', {
      timestamp: 1000,
      isEqual,
    });
    stack = pushHistory(stack, { hue: 220 }, 'Tiefen: 220°', {
      timestamp: 2000,
      isEqual,
    });
    stack = undoHistory(stack);

    const beforeNoOp = stack;
    const afterNoOp = pushHistory(stack, { hue: 210 }, 'Redundant', {
      timestamp: 3000,
      isEqual,
    });

    expect(afterNoOp).toBe(beforeNoOp);
    expect(afterNoOp.future).toHaveLength(1);
  });

  it('bündelt rasche Änderungen mit gleichem groupKey innerhalb von 500 ms und aktualisiert das Label', () => {
    const isEqual = (a: number, b: number) => a === b;
    let stack = createHistory(214, 'Ausgangszustand');

    stack = pushHistory(stack, 215, 'Tiefen: 214° → 215°', {
      groupKey: 'step-shadows',
      timestamp: 1000,
      mergeWindowMs: 500,
      isEqual,
    });
    stack = pushHistory(stack, 217, 'Tiefen: 214° → 217°', {
      groupKey: 'step-shadows',
      timestamp: 1200,
      mergeWindowMs: 500,
      isEqual,
    });
    stack = pushHistory(stack, 219, 'Tiefen: 214° → 219°', {
      groupKey: 'step-shadows',
      timestamp: 1650, // 450 ms nach 1200 ms -> noch im Fenster
      mergeWindowMs: 500,
      isEqual,
    });

    expect(stack.past).toHaveLength(1);
    expect(stack.present.snapshot).toBe(219);
    expect(stack.present.label).toBe('Tiefen: 214° → 219°');
    expect(stack.present.stepNumber).toBe(1);

    // 1x Undo springt direkt zurück zum Start vor der Serie
    const undone = undoHistory(stack);
    expect(undone.present.snapshot).toBe(214);
    expect(canUndo(undone)).toBe(false);
  });

  it('kollabiert eine laufende Zeitbündelung sauber, falls der Ausgangswert wieder erreicht wird', () => {
    const isEqual = (a: number, b: number) => a === b;
    let stack = createHistory(214, 'Ausgangszustand');

    stack = pushHistory(stack, 215, 'Tiefen: 214° → 215°', {
      groupKey: 'step-shadows',
      timestamp: 1000,
      mergeWindowMs: 500,
      isEqual,
    });
    stack = pushHistory(stack, 214, 'Tiefen: 214° → 214°', {
      groupKey: 'step-shadows',
      timestamp: 1200,
      mergeWindowMs: 500,
      isEqual,
    });

    expect(stack.past).toHaveLength(0);
    expect(stack.present.snapshot).toBe(214);
    expect(stack.present.label).toBe('Ausgangszustand');
    expect(canUndo(stack)).toBe(false);
  });

  it('erzeugt nach Ablauf von 500 ms oder bei anderem groupKey einen neuen Schritt', () => {
    const isEqual = (a: number, b: number) => a === b;
    let stack = createHistory(214, 'Ausgangszustand');

    stack = pushHistory(stack, 215, 'Tiefen: 214° → 215°', {
      groupKey: 'step-shadows',
      timestamp: 1000,
      mergeWindowMs: 500,
      isEqual,
    });
    // Nach > 500 ms: neuer Schritt trotz gleichem groupKey
    stack = pushHistory(stack, 216, 'Tiefen: 215° → 216°', {
      groupKey: 'step-shadows',
      timestamp: 1501,
      mergeWindowMs: 500,
      isEqual,
    });
    // Anderer groupKey innerhalb von 500 ms: ebenfalls neuer Schritt
    stack = pushHistory(stack, 220, 'Lichter: 40° → 41°', {
      groupKey: 'step-highlights',
      timestamp: 1600,
      mergeWindowMs: 500,
      isEqual,
    });

    expect(stack.past).toHaveLength(3);
    expect(stack.present.stepNumber).toBe(3);
  });

  it('leert den Stack beim endgültigen Reset vollständig (nicht per Undo wiederherstellbar)', () => {
    let stack = createHistory(0, 'Ausgangszustand');
    stack = pushHistory(stack, 1, 'Schritt 1', { timestamp: 100 });
    stack = pushHistory(stack, 2, 'Schritt 2', { timestamp: 200 });
    stack = undoHistory(stack);

    const reset = resetHistory(0, 'Foto geladen');
    expect(reset.past).toHaveLength(0);
    expect(reset.future).toHaveLength(0);
    expect(canUndo(reset)).toBe(false);
    expect(canRedo(reset)).toBe(false);
    expect(reset.present.label).toBe('Foto geladen');
    expect(reset.present.stepNumber).toBe(0);
  });

  it('liefert getProtocolEntries exakt in der Reihenfolge neueste Aktion oben bis Start unten', () => {
    let stack = createHistory(0, 'Ausgangszustand');
    stack = pushHistory(stack, 1, 'Farbmodell: RGB', { timestamp: 100 });
    stack = pushHistory(stack, 2, 'Harmonie: Analog', { timestamp: 200 });
    stack = pushHistory(stack, 3, 'Spreizung: 28°', { timestamp: 300 });
    stack = pushHistory(stack, 4, 'Zonen-Tausch (T ↔ M)', { timestamp: 400 });

    // 2x Undo -> Schritt 2 aktiv, Schritt 3 & 4 in future
    stack = undoHistory(stack);
    stack = undoHistory(stack);

    const entries = getProtocolEntries(stack);
    expect(entries.map((e) => ({ label: e.label, status: e.status, step: e.stepNumber }))).toEqual([
      { label: 'Zonen-Tausch (T ↔ M)', status: 'future', step: 4 },
      { label: 'Spreizung: 28°', status: 'future', step: 3 },
      { label: 'Harmonie: Analog', status: 'current', step: 2 },
      { label: 'Farbmodell: RGB', status: 'past', step: 1 },
      { label: 'Ausgangszustand', status: 'past', step: 0 },
    ]);
  });

  it('klont und vergleicht CompanionSnapshots deterministisch und mutationssicher', () => {
    const original = makeSnapshot();
    const copy = cloneCompanionSnapshot(original);

    expect(areCompanionSnapshotsEqual(original, copy)).toBe(true);

    // Mutation an Kopie darf Original nicht verändern
    copy.wheels.shadows.hue = 123;
    expect(original.wheels.shadows.hue).not.toBe(123);
    expect(areCompanionSnapshotsEqual(original, copy)).toBe(false);

    const modeChanged = cloneCompanionSnapshot(original);
    modeChanged.analysisMode = 'reference';
    expect(areCompanionSnapshotsEqual(original, modeChanged)).toBe(false);

    const slotSwapped = cloneCompanionSnapshot(original);
    slotSwapped.zoneSlotOrder = [1, 0, 2];
    expect(areCompanionSnapshotsEqual(original, slotSwapped)).toBe(false);
  });
});
