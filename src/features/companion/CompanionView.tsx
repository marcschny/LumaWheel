import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HARMONY_MAP } from '../../data/harmonyDefinitions';
import { MOOD_MAP, SCENARIO_MAP } from '../../data/scenarios';
import {
  adjustSingleWheel,
  computeIdealWheelsForSlotOrder,
  getAnchorHueForSlotOrder,
  resetSingleWheelToHarmony,
  resetWheelsToHarmony,
  roleRotationToSlotOrder,
  rotateAllWheelsForSlotOrder,
  swapWheelRoles,
  swapZoneSlotOrder,
  updateSpreadAngleForSlotOrder,
} from '../../engine/harmonies';
import {
  areCompanionSnapshotsEqual,
  canRedo,
  canUndo,
  cloneCompanionSnapshot,
  createHistory,
  DEFAULT_HISTORY_MAX_SIZE,
  DEFAULT_MERGE_WINDOW_MS,
  getHistoryChangeCount,
  getProtocolEntries,
  getRedoLabel,
  getUndoLabel,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
} from '../../engine/historyStack';
import { optimizePhotoHarmonySuggestions } from '../../engine/harmonyOptimizer';
import {
  analyzeImagePixels,
  buildZonePreviewPixels,
} from '../../engine/imageAnalyzer';
import { generateGradingRecipe } from '../../engine/recipeGenerator';
import {
  analyzeWhiteBalance,
  applyVirtualWhiteBalance,
} from '../../engine/whiteBalance';
import type {
  AnalyzerMode,
  PhotoHarmonySuggestion,
  ReferenceDecodeResult,
  VectorscopeFilter,
  VectorscopeIntensity,
  WhiteBalanceDecision,
} from '../../types/analyzer';
import {
  WHEEL_ZONE_LABELS,
  WHEEL_ZONE_SHORT,
  type ColorModel,
  type HarmonyId,
  type WheelZone,
  type ZoneSlotOrder,
} from '../../types/color';
import type { CompanionSnapshot, HistoryStack } from '../../types/history';
import type {
  CompassRecommendation,
  GradingRecipe,
  MoodId,
  ScenarioId,
} from '../../types/recipe';
import type { CurveBridgePayload } from '../../types/studio';
import { DropOverlay } from '../analyzer/DropOverlay';
import {
  loadAndDownscalePhoto,
  rgbaToPreviewDataUrl,
  type LoadedPhotoPixels,
} from '../analyzer/imageLoader';
import { PhotoDiagnosisCard } from '../analyzer/PhotoDiagnosisCard';
import { PhotoInspectorCard } from '../analyzer/PhotoInspectorCard';
import { WhiteBalanceCard } from '../analyzer/WhiteBalanceCard';
import { ColorWheel } from './ColorWheel';
import { HarmonyCompass } from './HarmonyCompass';
import { HarmonyControls } from './HarmonyControls';
import { HistoryBar } from './HistoryBar';
import type { HslSectorHighlight } from './HslSection';
import { RecipePanel } from './RecipePanel';

interface CompanionViewProps {
  isActive?: boolean;
  onOpenCurvesTrainer: (payload: CurveBridgePayload) => void;
  incomingFile?: { file: File; token: number } | null;
  onActivePhotoChange?: (active: boolean) => void;
}

const DEFAULT_ANCHOR_HUE = 224;
const DEFAULT_HARMONY: HarmonyId = 'complementary';
const DEFAULT_MODEL: ColorModel = 'ryb';
const DEFAULT_SPREAD = 24;
const DEFAULT_SLOT_ORDER: ZoneSlotOrder = [0, 1, 2];

function createDefaultSnapshot(
  analysisMode: AnalyzerMode = 'own-photo'
): CompanionSnapshot {
  return {
    colorModel: DEFAULT_MODEL,
    harmonyId: DEFAULT_HARMONY,
    spreadAngle: DEFAULT_SPREAD,
    zoneSlotOrder: [...DEFAULT_SLOT_ORDER],
    coupled: true,
    wheels: computeIdealWheelsForSlotOrder(
      DEFAULT_HARMONY,
      DEFAULT_ANCHOR_HUE,
      DEFAULT_MODEL,
      DEFAULT_SPREAD,
      DEFAULT_SLOT_ORDER
    ),
    wbDecision: 'pending',
    analysisMode,
    selectedScenarioId: undefined,
    selectedMoodId: undefined,
    activeSuggestionId: null,
    recipeSource: 'manual',
  };
}

function buildSnapshotFromReference(
  base: CompanionSnapshot,
  refDecode: ReferenceDecodeResult
): CompanionSnapshot {
  const def = HARMONY_MAP[refDecode.closestHarmonyId];
  return cloneCompanionSnapshot({
    ...base,
    harmonyId: refDecode.closestHarmonyId,
    spreadAngle:
      def.supportsSpread && refDecode.spreadAngle !== undefined
        ? refDecode.spreadAngle
        : base.spreadAngle,
    zoneSlotOrder: roleRotationToSlotOrder(refDecode.roleRotation),
    wheels: {
      shadows: { ...refDecode.wheels.shadows },
      midtones: { ...refDecode.wheels.midtones },
      highlights: { ...refDecode.wheels.highlights },
    },
    analysisMode: 'reference',
    activeSuggestionId: null,
    recipeSource: 'reference-decode',
  });
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

interface StepBurstState {
  groupKey: string;
  zone: WheelZone;
  startHue: number;
  lastTimestamp: number;
}

interface BaselineState {
  snapshot: CompanionSnapshot;
  label: string;
}

export function CompanionView({
  isActive = true,
  onOpenCurvesTrainer,
  incomingFile,
  onActivePhotoChange,
}: CompanionViewProps) {
  const initialSnapshot = useMemo(() => createDefaultSnapshot(), []);

  // Kanonischer Live-Zustand & deterministischer Verlaufs-Stack (max. 30 Schritte)
  const [liveSnapshot, setLiveSnapshot] = useState<CompanionSnapshot>(() =>
    cloneCompanionSnapshot(initialSnapshot)
  );
  const [history, setHistory] = useState<HistoryStack<CompanionSnapshot>>(() =>
    createHistory(
      cloneCompanionSnapshot(initialSnapshot),
      'Ausgangszustand',
      DEFAULT_HISTORY_MAX_SIZE
    )
  );
  const [baseline, setBaseline] = useState<BaselineState>(() => ({
    snapshot: cloneCompanionSnapshot(initialSnapshot),
    label: 'Ausgangszustand',
  }));
  const [protocolOpen, setProtocolOpen] = useState(false);

  // Synchronisierte Refs für verlustfreie Drag-/Zeitbündelung & globale Tastenkürzel
  const liveSnapshotRef = useRef<CompanionSnapshot>(liveSnapshot);
  const historyRef = useRef<HistoryStack<CompanionSnapshot>>(history);
  const baselineRef = useRef<BaselineState>(baseline);
  const isWheelDraggingRef = useRef<WheelZone | null>(null);
  const isSpreadDraggingRef = useRef<boolean>(false);
  const stepBurstRef = useRef<StepBurstState | null>(null);

  // Reine Ansichts- & UI-Zustände (bewusst NICHT im Verlaufs-Stack)
  const [hoveredZone, setHoveredZone] = useState<WheelZone | null>(null);
  const [hoveredHslSector, setHoveredHslSector] =
    useState<HslSectorHighlight | null>(null);
  const [loadedPhoto, setLoadedPhoto] = useState<LoadedPhotoPixels | null>(null);
  const [photoKey, setPhotoKey] = useState<number>(0);
  const [vectorscopeIntensity, setVectorscopeIntensity] =
    useState<VectorscopeIntensity>('subtle');
  const [vectorscopeFilter, setVectorscopeFilter] =
    useState<VectorscopeFilter>('all');
  const [showZonePreview, setShowZonePreview] = useState(false);
  const [holdingOriginal, setHoldingOriginal] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const dragDepthRef = useRef(0);

  const {
    colorModel,
    harmonyId,
    spreadAngle,
    coupled: locked,
    wheels,
    wbDecision,
    analysisMode: analyzerMode,
    selectedScenarioId: scenarioId,
    selectedMoodId: moodId,
    activeSuggestionId,
    recipeSource,
  } = liveSnapshot;

  // Hilfsfunktionen für konsistente State- & Verlaufs-Übergänge
  const updateLiveOnly = useCallback((next: CompanionSnapshot) => {
    const cloned = cloneCompanionSnapshot(next);
    liveSnapshotRef.current = cloned;
    setLiveSnapshot(cloned);
  }, []);

  const commitChange = useCallback(
    (
      next: CompanionSnapshot,
      label: string,
      options?: {
        groupKey?: string;
        timestamp?: number;
        mergeWindowMs?: number;
      }
    ) => {
      const cloned = cloneCompanionSnapshot(next);
      liveSnapshotRef.current = cloned;
      setLiveSnapshot(cloned);

      const nextStack = pushHistory(historyRef.current, cloned, label, {
        groupKey: options?.groupKey,
        timestamp: options?.timestamp ?? Date.now(),
        mergeWindowMs: options?.mergeWindowMs,
        isEqual: areCompanionSnapshotsEqual,
      });

      if (nextStack !== historyRef.current) {
        historyRef.current = nextStack;
        setHistory(nextStack);
      }
    },
    []
  );

  const resetToBaseline = useCallback(
    (nextBaseline: CompanionSnapshot, nextLabel: string) => {
      const cloned = cloneCompanionSnapshot(nextBaseline);
      const nextBaselineState: BaselineState = {
        snapshot: cloned,
        label: nextLabel,
      };
      baselineRef.current = nextBaselineState;
      setBaseline(nextBaselineState);

      liveSnapshotRef.current = cloneCompanionSnapshot(cloned);
      setLiveSnapshot(liveSnapshotRef.current);

      const freshStack = resetHistory(
        cloneCompanionSnapshot(cloned),
        nextLabel,
        DEFAULT_HISTORY_MAX_SIZE
      );
      historyRef.current = freshStack;
      setHistory(freshStack);

      isWheelDraggingRef.current = null;
      isSpreadDraggingRef.current = false;
      stepBurstRef.current = null;
    },
    []
  );

  const handleUndo = useCallback(() => {
    const nextStack = undoHistory(historyRef.current);
    if (nextStack === historyRef.current) return;

    historyRef.current = nextStack;
    setHistory(nextStack);

    const restored = cloneCompanionSnapshot(nextStack.present.snapshot);
    liveSnapshotRef.current = restored;
    setLiveSnapshot(restored);
    stepBurstRef.current = null;
  }, []);

  const handleRedo = useCallback(() => {
    const nextStack = redoHistory(historyRef.current);
    if (nextStack === historyRef.current) return;

    historyRef.current = nextStack;
    setHistory(nextStack);

    const restored = cloneCompanionSnapshot(nextStack.present.snapshot);
    liveSnapshotRef.current = restored;
    setLiveSnapshot(restored);
    stepBurstRef.current = null;
  }, []);

  const handleResetAll = useCallback(() => {
    const currentBase = baselineRef.current;
    resetToBaseline(currentBase.snapshot, currentBase.label);
    setHoldingOriginal(false);
    setHoveredHslSector(null);
  }, [resetToBaseline]);

  // Beim Wechsel ins Lern-Studio: Popover & Drag-Overlay sauber schliessen
  useEffect(() => {
    if (!isActive) {
      setProtocolOpen(false);
      setIsDragOver(false);
      dragDepthRef.current = 0;
    }
  }, [isActive]);

  // Globale Tastenkürzel (⌘Z / Ctrl+Z, ⇧⌘Z / Ctrl+Y) – strikt nur im aktiven Begleiter
  useEffect(() => {
    if (!isActive) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableElement(event.target)) return;
      if (event.altKey) return;

      const key = event.key.toLowerCase();
      const hasPrimaryModifier = event.metaKey || event.ctrlKey;

      if (hasPrimaryModifier && !event.shiftKey && key === 'z') {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (
        (hasPrimaryModifier && event.shiftKey && key === 'z') ||
        (event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'y')
      ) {
        event.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, handleUndo, handleRedo]);

  const handleLoadBlob = useCallback(
    async (blob: Blob, fileName: string) => {
      try {
        setPhotoError(null);
        const photo = await loadAndDownscalePhoto(blob, fileName);
        setLoadedPhoto(photo);
        setPhotoKey((prev) => prev + 1);
        setShowZonePreview(false);
        setHoldingOriginal(false);
        setHoveredHslSector(null);
        setProtocolOpen(false);
        setVectorscopeIntensity((prev) => (prev === 'off' ? 'subtle' : prev));
        setVectorscopeFilter('all');

        const currentMode = liveSnapshotRef.current.analysisMode;
        const currentModel = liveSnapshotRef.current.colorModel;

        if (currentMode === 'reference') {
          const initialAnalysis = analyzeImagePixels(
            photo.rgba,
            photo.width,
            photo.height,
            currentModel
          );
          const cleanRefBase = buildSnapshotFromReference(
            createDefaultSnapshot('reference'),
            initialAnalysis.referenceDecode
          );
          resetToBaseline(cleanRefBase, 'Foto geladen');
        } else {
          resetToBaseline(createDefaultSnapshot('own-photo'), 'Foto geladen');
        }
      } catch {
        setPhotoError(
          'Das Bild konnte nicht geladen werden. Bitte JPG, PNG oder WebP verwenden.'
        );
      }
    },
    [resetToBaseline]
  );

  // Header-Datei-Picker entgegennehmen
  useEffect(() => {
    if (!incomingFile) return;
    void handleLoadBlob(incomingFile.file, incomingFile.file.name);
  }, [incomingFile, handleLoadBlob]);

  // Parent über aktives Foto informieren (Header-Label)
  useEffect(() => {
    onActivePhotoChange?.(loadedPhoto !== null);
  }, [loadedPhoto, onActivePhotoChange]);

  // Globales Cmd + V / Ctrl + V sowie Vollfenster Drag & Drop (nur im aktiven Begleiter)
  useEffect(() => {
    if (!isActive) return;

    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            void handleLoadBlob(blob, blob.name || 'Zwischenablage');
            return;
          }
        }
      }
    };

    const hasImageDrag = (event: DragEvent): boolean => {
      const types = event.dataTransfer?.types;
      return Boolean(types && Array.from(types).includes('Files'));
    };

    const handleDragEnter = (event: DragEvent) => {
      if (!hasImageDrag(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDragOver(true);
    };

    const handleDragOver = (event: DragEvent) => {
      if (!hasImageDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (event: DragEvent) => {
      if (!hasImageDrag(event)) return;
      event.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragOver(false);
      }
    };

    const handleDrop = (event: DragEvent) => {
      if (!hasImageDrag(event)) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDragOver(false);

      const files = event.dataTransfer?.files;
      if (!files || files.length === 0) return;
      const imageFile = Array.from(files).find((f) =>
        f.type.startsWith('image/')
      );
      if (imageFile) {
        void handleLoadBlob(imageFile, imageFile.name);
      }
    };

    window.addEventListener('paste', handlePaste);
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [isActive, handleLoadBlob]);

  // Schritt 1: Weissabgleich-Analyse auf dem Original-Puffer
  const wbReport = useMemo(() => {
    if (!loadedPhoto) return null;
    return analyzeWhiteBalance(
      loadedPhoto.rgba,
      loadedPhoto.width,
      loadedPhoto.height
    );
  }, [loadedPhoto]);

  const isVirtualWbActive = Boolean(
    loadedPhoto &&
      wbReport?.hasColorCast &&
      analyzerMode === 'own-photo' &&
      wbDecision === 'virtual-applied'
  );

  // Virtuell neutralisierte Pixel (< 10 ms bei <= 500 px)
  const virtualWbRgba = useMemo(() => {
    if (!loadedPhoto || !wbReport || !isVirtualWbActive) return null;
    return applyVirtualWhiteBalance(loadedPhoto.rgba, wbReport.gains);
  }, [loadedPhoto, wbReport, isVirtualWbActive]);

  const activeAnalysisRgba = virtualWbRgba ?? loadedPhoto?.rgba ?? null;

  // Schritt 2: Vektorskop, Centroids, Diagnose & Referenz-Extraktion
  const photoAnalysis = useMemo(() => {
    if (!loadedPhoto || !activeAnalysisRgba) return null;
    return analyzeImagePixels(
      activeAnalysisRgba,
      loadedPhoto.width,
      loadedPhoto.height,
      colorModel
    );
  }, [loadedPhoto, activeAnalysisRgba, colorModel]);

  // Vorschau-Data-URLs (nur bei Bedarf erzeugt)
  const virtualWbPreviewUrl = useMemo(() => {
    if (!loadedPhoto || !virtualWbRgba) return null;
    return rgbaToPreviewDataUrl(
      virtualWbRgba,
      loadedPhoto.width,
      loadedPhoto.height
    );
  }, [loadedPhoto, virtualWbRgba]);

  const zonePreviewUrl = useMemo(() => {
    if (!loadedPhoto || !activeAnalysisRgba || !showZonePreview) return null;
    const maskRgba = buildZonePreviewPixels(
      activeAnalysisRgba,
      loadedPhoto.width,
      loadedPhoto.height
    );
    return rgbaToPreviewDataUrl(maskRgba, loadedPhoto.width, loadedPhoto.height);
  }, [loadedPhoto, activeAnalysisRgba, showZonePreview]);

  const activePreviewUrl = useMemo(() => {
    if (!loadedPhoto) return '';
    if (showZonePreview && zonePreviewUrl) return zonePreviewUrl;
    if (holdingOriginal) return loadedPhoto.originalPreviewUrl;
    if (isVirtualWbActive && virtualWbPreviewUrl) return virtualWbPreviewUrl;
    return loadedPhoto.originalPreviewUrl;
  }, [
    loadedPhoto,
    showZonePreview,
    zonePreviewUrl,
    holdingOriginal,
    isVirtualWbActive,
    virtualWbPreviewUrl,
  ]);

  const handleClosePhoto = () => {
    setLoadedPhoto(null);
    setShowZonePreview(false);
    setHoldingOriginal(false);
    setHoveredHslSector(null);
    setVectorscopeFilter('all');
    setPhotoError(null);
    setProtocolOpen(false);
    resetToBaseline(createDefaultSnapshot('own-photo'), 'Ausgangszustand');
  };

  const handleAnalyzerModeChange = (nextMode: AnalyzerMode) => {
    const current = liveSnapshotRef.current;
    if (current.analysisMode === nextMode) return;
    stepBurstRef.current = null;
    setHoldingOriginal(false);
    setHoveredHslSector(null);

    if (nextMode === 'reference' && loadedPhoto) {
      // Referenzfoto analysiert stets die unveränderten Originalfarben des Ziel-Looks
      const rawRefAnalysis = analyzeImagePixels(
        loadedPhoto.rgba,
        loadedPhoto.width,
        loadedPhoto.height,
        current.colorModel
      );
      const nextSnap = buildSnapshotFromReference(
        current,
        rawRefAnalysis.referenceDecode
      );
      commitChange(nextSnap, 'Modus: Referenzfoto');
    } else {
      const nextSnap: CompanionSnapshot = {
        ...current,
        analysisMode: nextMode,
        activeSuggestionId: null,
        recipeSource:
          current.recipeSource === 'reference-decode'
            ? 'manual'
            : current.recipeSource,
      };
      commitChange(
        nextSnap,
        nextMode === 'reference' ? 'Modus: Referenzfoto' : 'Modus: Eigenes Foto'
      );
    }
  };

  const handleWbDecisionChange = (nextDecision: WhiteBalanceDecision) => {
    const current = liveSnapshotRef.current;
    if (current.wbDecision === nextDecision) return;
    stepBurstRef.current = null;

    const label =
      nextDecision === 'virtual-applied'
        ? 'Weissabgleich: Virtuell anwenden'
        : nextDecision === 'keep-mood'
          ? 'Weissabgleich: So belassen'
          : 'Weissabgleich: Zurückgesetzt';

    commitChange({ ...current, wbDecision: nextDecision }, label);
  };

  const handleApplyPhotoSuggestion = (suggestion: PhotoHarmonySuggestion) => {
    const current = liveSnapshotRef.current;
    stepBurstRef.current = null;
    const def = HARMONY_MAP[suggestion.harmonyId];
    const nextSpread = suggestion.spreadAngle ?? def.defaultSpread;
    const nextSlotOrder: ZoneSlotOrder =
      suggestion.zoneSlotOrder ??
      roleRotationToSlotOrder(suggestion.roleRotation);

    const nextSnap: CompanionSnapshot = {
      ...current,
      harmonyId: suggestion.harmonyId,
      colorModel: suggestion.colorModel,
      spreadAngle: def.supportsSpread ? nextSpread : current.spreadAngle,
      zoneSlotOrder: nextSlotOrder,
      wheels: {
        shadows: { ...suggestion.wheels.shadows },
        midtones: { ...suggestion.wheels.midtones },
        highlights: { ...suggestion.wheels.highlights },
      },
      activeSuggestionId: suggestion.harmonyId,
      recipeSource: 'photo-analysis',
    };

    commitChange(nextSnap, `Vorschlag: ${def.label}`);
  };

  const handleReapplyReference = () => {
    if (!photoAnalysis) return;
    stepBurstRef.current = null;
    const current = liveSnapshotRef.current;
    const nextSnap = buildSnapshotFromReference(
      current,
      photoAnalysis.referenceDecode
    );
    commitChange(nextSnap, 'Referenz-Zielwerte angewendet');
  };

  const handleColorModelChange = (nextModel: ColorModel) => {
    const current = liveSnapshotRef.current;
    if (current.colorModel === nextModel) return;
    stepBurstRef.current = null;

    const anchor = getAnchorHueForSlotOrder(
      current.wheels,
      current.harmonyId,
      current.zoneSlotOrder
    );
    const nextWheels = computeIdealWheelsForSlotOrder(
      current.harmonyId,
      anchor,
      nextModel,
      current.spreadAngle,
      current.zoneSlotOrder
    );

    commitChange(
      { ...current, colorModel: nextModel, wheels: nextWheels },
      `Farbmodell: ${nextModel.toUpperCase()}`
    );
  };

  const handleLockedChange = (nextLocked: boolean) => {
    const current = liveSnapshotRef.current;
    if (current.coupled === nextLocked) return;
    stepBurstRef.current = null;
    commitChange(
      { ...current, coupled: nextLocked },
      nextLocked ? 'Handles gekoppelt' : 'Handles entkoppelt'
    );
  };

  const handleHarmonyChange = (nextHarmony: HarmonyId) => {
    const current = liveSnapshotRef.current;
    if (current.harmonyId === nextHarmony) return;
    stepBurstRef.current = null;

    const def = HARMONY_MAP[nextHarmony];
    const nextSpread = def.supportsSpread
      ? def.defaultSpread
      : current.spreadAngle;
    const anchor = getAnchorHueForSlotOrder(
      current.wheels,
      current.harmonyId,
      current.zoneSlotOrder
    );
    const nextWheels = computeIdealWheelsForSlotOrder(
      nextHarmony,
      anchor,
      current.colorModel,
      nextSpread,
      current.zoneSlotOrder
    );

    commitChange(
      {
        ...current,
        harmonyId: nextHarmony,
        activeSuggestionId: null,
        spreadAngle: nextSpread,
        wheels: nextWheels,
        recipeSource: !loadedPhoto ? 'manual' : current.recipeSource,
      },
      `Harmonie: ${def.label}`
    );
  };

  const handleSpreadDragEnd = useCallback(() => {
    if (!isSpreadDraggingRef.current) return;
    isSpreadDraggingRef.current = false;
    const finalSnap = liveSnapshotRef.current;
    commitChange(finalSnap, `Spreizung: ${Math.round(finalSnap.spreadAngle)}°`);
  }, [commitChange]);

  const handleSpreadDragStart = useCallback(() => {
    isSpreadDraggingRef.current = true;
    stepBurstRef.current = null;
    window.addEventListener('pointerup', handleSpreadDragEnd, { once: true });
    window.addEventListener('pointercancel', handleSpreadDragEnd, { once: true });
  }, [handleSpreadDragEnd]);

  const handleSpreadChange = (nextSpread: number) => {
    const current = liveSnapshotRef.current;
    const nextWheels = updateSpreadAngleForSlotOrder(
      current.wheels,
      current.harmonyId,
      current.colorModel,
      nextSpread,
      current.zoneSlotOrder
    );
    const nextSnap: CompanionSnapshot = {
      ...current,
      spreadAngle: nextSpread,
      wheels: nextWheels,
    };

    if (isSpreadDraggingRef.current) {
      updateLiveOnly(nextSnap);
    } else {
      // Tastatur-Bedienung am Slider: 500-ms-Zeitbündelung
      commitChange(nextSnap, `Spreizung: ${Math.round(nextSpread)}°`, {
        groupKey: 'spread-angle',
        timestamp: Date.now(),
        mergeWindowMs: DEFAULT_MERGE_WINDOW_MS,
      });
    }
  };

  const handleWheelDragStart = (zone: WheelZone) => {
    isWheelDraggingRef.current = zone;
    stepBurstRef.current = null;
  };

  const handleWheelDragEnd = (zone: WheelZone) => {
    if (isWheelDraggingRef.current === null) return;
    isWheelDraggingRef.current = null;
    const finalSnap = liveSnapshotRef.current;
    const label = finalSnap.coupled
      ? 'Color Wheel angepasst'
      : `${WHEEL_ZONE_LABELS[zone]}: ${Math.round(finalSnap.wheels[zone].hue)}°`;
    commitChange(finalSnap, label);
  };

  const handleRotateAll = (deltaDeg: number) => {
    const current = liveSnapshotRef.current;
    const nextWheels = rotateAllWheelsForSlotOrder(
      current.wheels,
      deltaDeg,
      current.harmonyId,
      current.colorModel,
      current.spreadAngle,
      current.zoneSlotOrder
    );
    const nextSnap: CompanionSnapshot = { ...current, wheels: nextWheels };

    if (isWheelDraggingRef.current !== null) {
      updateLiveOnly(nextSnap);
    } else {
      // Direktklick auf das Rad
      stepBurstRef.current = null;
      commitChange(nextSnap, 'Color Wheel angepasst');
    }
  };

  const handleAdjustSingle = (zone: WheelZone, nextHue: number) => {
    const current = liveSnapshotRef.current;
    const nextWheels = adjustSingleWheel(current.wheels, zone, nextHue);
    const nextSnap: CompanionSnapshot = { ...current, wheels: nextWheels };

    if (isWheelDraggingRef.current !== null) {
      updateLiveOnly(nextSnap);
    } else {
      // Direktklick im entkoppelten Modus
      stepBurstRef.current = null;
      commitChange(
        nextSnap,
        `${WHEEL_ZONE_LABELS[zone]}: ${Math.round(nextWheels[zone].hue)}°`
      );
    }
  };

  const handleStepZone = (zone: WheelZone, deltaDeg: number) => {
    const current = liveSnapshotRef.current;
    const now = Date.now();
    const groupKey = current.coupled
      ? `step-coupled-${zone}`
      : `step-${zone}`;

    // Startwinkel der laufenden 500-ms-Serie bewahren (z. B. «Tiefen: 214° → 219°»)
    const prevBurst = stepBurstRef.current;
    const isContinuingBurst =
      prevBurst !== null &&
      prevBurst.groupKey === groupKey &&
      prevBurst.zone === zone &&
      now - prevBurst.lastTimestamp <= DEFAULT_MERGE_WINDOW_MS &&
      historyRef.current.past.length > 0 &&
      historyRef.current.present.groupKey === groupKey;

    const startHue = isContinuingBurst
      ? prevBurst.startHue
      : Math.round(current.wheels[zone].hue);

    const nextWheels = current.coupled
      ? rotateAllWheelsForSlotOrder(
          current.wheels,
          deltaDeg,
          current.harmonyId,
          current.colorModel,
          current.spreadAngle,
          current.zoneSlotOrder
        )
      : adjustSingleWheel(
          current.wheels,
          zone,
          current.wheels[zone].hue + deltaDeg
        );

    const endHue = Math.round(nextWheels[zone].hue);
    const label = `${WHEEL_ZONE_LABELS[zone]}: ${startHue}° → ${endHue}°`;

    stepBurstRef.current = {
      groupKey,
      zone,
      startHue,
      lastTimestamp: now,
    };

    commitChange({ ...current, wheels: nextWheels }, label, {
      groupKey,
      timestamp: now,
      mergeWindowMs: DEFAULT_MERGE_WINDOW_MS,
    });

    // Falls der Burst genau auf den Startwert zurückgefallen ist, Serie sauber zurücksetzen
    if (historyRef.current.present.groupKey !== groupKey) {
      stepBurstRef.current = null;
    }
  };

  const handleSwapZones = (zoneA: WheelZone, zoneB: WheelZone) => {
    if (zoneA === zoneB) return;
    stepBurstRef.current = null;
    const current = liveSnapshotRef.current;
    const nextSlotOrder = swapZoneSlotOrder(current.zoneSlotOrder, zoneA, zoneB);
    const nextWheels = swapWheelRoles(current.wheels, zoneA, zoneB);
    commitChange(
      { ...current, zoneSlotOrder: nextSlotOrder, wheels: nextWheels },
      `Zonen-Tausch (${WHEEL_ZONE_SHORT[zoneA]} ↔ ${WHEEL_ZONE_SHORT[zoneB]})`
    );
  };

  const handleResetHarmony = () => {
    stepBurstRef.current = null;
    const current = liveSnapshotRef.current;
    const nextWheels = resetWheelsToHarmony(current.wheels);
    commitChange(
      { ...current, wheels: nextWheels },
      'Harmonie wiederhergestellt'
    );
  };

  const handleResetZone = (zone: WheelZone) => {
    stepBurstRef.current = null;
    const current = liveSnapshotRef.current;
    const nextWheels = resetSingleWheelToHarmony(current.wheels, zone);
    commitChange(
      { ...current, wheels: nextWheels },
      `${WHEEL_ZONE_LABELS[zone]} wiederhergestellt`
    );
  };

  const handleScenarioChange = (nextScenario?: ScenarioId) => {
    const current = liveSnapshotRef.current;
    if (current.selectedScenarioId === nextScenario) return;
    stepBurstRef.current = null;
    const label = nextScenario
      ? `Motiv: ${SCENARIO_MAP[nextScenario].shortLabel}`
      : 'Motiv zurückgesetzt';
    commitChange({ ...current, selectedScenarioId: nextScenario }, label);
  };

  const handleMoodChange = (nextMood?: MoodId) => {
    const current = liveSnapshotRef.current;
    if (current.selectedMoodId === nextMood) return;
    stepBurstRef.current = null;
    const label = nextMood
      ? `Stimmung: ${MOOD_MAP[nextMood].shortLabel}`
      : 'Stimmung zurückgesetzt';
    commitChange({ ...current, selectedMoodId: nextMood }, label);
  };

  const handleClearContextFilter = () => {
    const current = liveSnapshotRef.current;
    if (!current.selectedScenarioId && !current.selectedMoodId) return;
    stepBurstRef.current = null;
    commitChange(
      {
        ...current,
        selectedScenarioId: undefined,
        selectedMoodId: undefined,
      },
      'Motiv & Stimmung zurückgesetzt'
    );
  };

  const handleApplyRecommendation = (rec: CompassRecommendation) => {
    stepBurstRef.current = null;
    const current = liveSnapshotRef.current;
    const def = HARMONY_MAP[rec.harmonyId];
    const nextSpread = rec.recommendedSpread ?? def.defaultSpread;
    const nextSlotOrder = roleRotationToSlotOrder(rec.recommendedRoleRotation);
    const nextWheels = computeIdealWheelsForSlotOrder(
      rec.harmonyId,
      rec.recommendedAnchorHue,
      rec.recommendedColorModel,
      nextSpread,
      nextSlotOrder
    );

    commitChange(
      {
        ...current,
        harmonyId: rec.harmonyId,
        activeSuggestionId: null,
        colorModel: rec.recommendedColorModel,
        spreadAngle: def.supportsSpread ? nextSpread : current.spreadAngle,
        zoneSlotOrder: nextSlotOrder,
        wheels: nextWheels,
        recipeSource: !loadedPhoto ? 'manual' : current.recipeSource,
      },
      `Empfehlung: ${def.label}`
    );
  };

  // Synchrones Zonen-Highlight (Konzept B + C): Vektorskop-Filter T/M/L hebt
  // synchron Handle auf dem Rad sowie Color-Wheel-Karte im Rezept dezent hervor.
  const effectiveHoveredZone: WheelZone | null =
    hoveredZone ??
    (loadedPhoto && vectorscopeFilter !== 'all' ? vectorscopeFilter : null);

  const hasPhoto = Boolean(loadedPhoto && photoAnalysis && wbReport);
  const isOwnPhotoV2Active = Boolean(
    hasPhoto && photoAnalysis && analyzerMode === 'own-photo'
  );

  // Engine 2.0 greift in Modus 1 sofort live (auch bevor ein Vorschlag angeklickt wurde)
  const effectiveRecipeSource: GradingRecipe['source'] = isOwnPhotoV2Active
    ? recipeSource === 'reference-decode'
      ? 'manual'
      : recipeSource
    : recipeSource;

  // Live-Re-Ranking bei optionalem sekundärem Motiv-/Stimmungs-Filter (< 1 ms, ohne Pixel-Neudurchlauf)
  const livePhotoSuggestions = useMemo(() => {
    if (!photoAnalysis) return undefined;
    if (!scenarioId && !moodId) {
      return photoAnalysis.suggestions;
    }
    return optimizePhotoHarmonySuggestions({
      zoneStats: photoAnalysis.zoneStats,
      channelStats: photoAnalysis.channelStats,
      spreadCategory: photoAnalysis.spreadCategory,
      dominantHue: photoAnalysis.dominantHue ?? 210,
      colorModel,
      scenarioId,
      moodId,
    });
  }, [photoAnalysis, colorModel, scenarioId, moodId]);

  const recipe = useMemo(
    () =>
      generateGradingRecipe({
        colorModel,
        harmonyId,
        wheels,
        spreadAngle,
        scenarioId,
        moodId,
        source: effectiveRecipeSource,
        photoAnalysis:
          isOwnPhotoV2Active && photoAnalysis ? photoAnalysis : undefined,
        whiteBalanceReport:
          isOwnPhotoV2Active && wbReport ? wbReport : undefined,
        whiteBalanceDecision: isOwnPhotoV2Active ? wbDecision : undefined,
      }),
    [
      colorModel,
      harmonyId,
      wheels,
      spreadAngle,
      scenarioId,
      moodId,
      effectiveRecipeSource,
      isOwnPhotoV2Active,
      photoAnalysis,
      wbReport,
      wbDecision,
    ]
  );

  const handleOpenTrainer = () => {
    onOpenCurvesTrainer({
      recipeId: recipe.id,
      harmonyLabel: HARMONY_MAP[harmonyId].label,
      rgbCurves: recipe.rgbCurves,
      wheels: recipe.wheels,
    });
  };

  // Abgeleitete Verlaufs-Werte für die sekundäre HistoryBar & das Protokoll-Popover
  const undoAvailable = canUndo(history);
  const redoAvailable = canRedo(history);
  const undoLabel = getUndoLabel(history);
  const redoLabel = getRedoLabel(history);
  const historyChangeCount = getHistoryChangeCount(history);
  const protocolEntries = useMemo(
    () => getProtocolEntries(history),
    [history]
  );
  const canReset = useMemo(
    () => !areCompanionSnapshotsEqual(history.present.snapshot, baseline.snapshot),
    [history.present.snapshot, baseline.snapshot]
  );

  return (
    <>
      {/* Frei schwebende, rahmenlose Verlaufszeile direkt auf #1E1E1E */}
      <HistoryBar
        canUndo={undoAvailable}
        canRedo={redoAvailable}
        canReset={canReset}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        changeCount={historyChangeCount}
        maxSize={history.maxSize}
        protocolEntries={protocolEntries}
        protocolOpen={protocolOpen}
        onToggleProtocol={() => setProtocolOpen((prev) => !prev)}
        onCloseProtocol={() => setProtocolOpen(false)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onReset={handleResetAll}
      />

      <div className="mx-auto w-full max-w-[1380px] px-3 pt-1.5 pb-3 desktop:px-5 desktop:pt-2 desktop:pb-4">
        <DropOverlay visible={isDragOver} />

        {photoError && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#9A9A9A] bg-[#252525] px-3.5 py-2 text-xs text-[#E0E0E0]"
          >
            <span>{photoError}</span>
            <button
              type="button"
              onClick={() => setPhotoError(null)}
              className="rounded border border-[#3A3A3A] bg-[#1E1E1E] px-2 py-0.5 text-[11px] text-[#9A9A9A] hover:text-[#E0E0E0]"
            >
              Schliessen
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3.5 desktop:grid-cols-[minmax(360px,46%)_minmax(0,54%)] desktop:items-start desktop:gap-4">
          {/* Linke Spalte (Desktop) / Oben (Kompakt): Foto-Inspektor oben bei aktivem Bild, darunter Color Wheel */}
          <div className="space-y-3 desktop:sticky desktop:top-[60px]">
            {/* Foto-Inspektor ganz oben auf Augenhöhe mit 1 · Weissabgleich (nur bei aktivem Foto) */}
            {loadedPhoto && (
              <PhotoInspectorCard
                fileName={loadedPhoto.fileName}
                width={loadedPhoto.width}
                height={loadedPhoto.height}
                previewUrl={activePreviewUrl}
                mode={analyzerMode}
                showZonePreview={showZonePreview}
                isVirtualWbApplied={isVirtualWbActive}
                holdingOriginal={holdingOriginal}
                onModeChange={handleAnalyzerModeChange}
                onToggleZonePreview={() => setShowZonePreview((prev) => !prev)}
                onHoldingOriginalChange={setHoldingOriginal}
                onClose={handleClosePhoto}
              />
            )}

            <ColorWheel
              wheels={wheels}
              colorModel={colorModel}
              locked={locked}
              hoveredZone={effectiveHoveredZone}
              onHoverZone={setHoveredZone}
              onColorModelChange={handleColorModelChange}
              onLockedChange={handleLockedChange}
              onRotateAll={handleRotateAll}
              onAdjustSingle={handleAdjustSingle}
              onDragStart={handleWheelDragStart}
              onDragEnd={handleWheelDragEnd}
              onSwapZones={handleSwapZones}
              onResetHarmony={handleResetHarmony}
              vectorscopeBins={photoAnalysis?.vectorscopeBins}
              zoneStats={photoAnalysis?.zoneStats}
              vectorscopeIntensity={hasPhoto ? vectorscopeIntensity : 'off'}
              vectorscopeFilter={vectorscopeFilter}
              onVectorscopeIntensityChange={
                hasPhoto ? setVectorscopeIntensity : undefined
              }
              onVectorscopeFilterChange={
                hasPhoto ? setVectorscopeFilter : undefined
              }
              harmonyCorridors={
                isOwnPhotoV2Active ? recipe.harmonyCorridors : undefined
              }
              hoveredHslSector={isOwnPhotoV2Active ? hoveredHslSector : null}
            />

            {/* In Ansatz A voll sichtbar, im Foto-Modus platzsparend einklappbar */}
            <HarmonyControls
              harmonyId={harmonyId}
              spreadAngle={spreadAngle}
              onHarmonyChange={handleHarmonyChange}
              onSpreadChange={handleSpreadChange}
              onSpreadDragStart={handleSpreadDragStart}
              onSpreadDragEnd={handleSpreadDragEnd}
              collapsible={hasPhoto}
            />
          </div>

          {/* Rechte Spalte (Desktop) / Unten (Kompakt): Stabile Lightroom-Pipeline ohne Layout-Springen */}
          <div className="space-y-3">
            {hasPhoto && wbReport && photoAnalysis && (
              <>
                <WhiteBalanceCard
                  report={wbReport}
                  decision={wbDecision}
                  mode={analyzerMode}
                  onDecisionChange={handleWbDecisionChange}
                />

                <PhotoDiagnosisCard
                  mode={analyzerMode}
                  analysis={photoAnalysis}
                  suggestions={livePhotoSuggestions}
                  activeHarmonyId={harmonyId}
                  activeSuggestionId={activeSuggestionId}
                  activeSpreadAngle={spreadAngle}
                  photoKey={photoKey}
                  hoveredZone={effectiveHoveredZone}
                  onHoverZone={setHoveredZone}
                  onApplySuggestion={handleApplyPhotoSuggestion}
                  onApplyReference={handleReapplyReference}
                  scenarioId={scenarioId}
                  moodId={moodId}
                  onScenarioChange={handleScenarioChange}
                  onMoodChange={handleMoodChange}
                  onClearContextFilter={handleClearContextFilter}
                />
              </>
            )}

            <RecipePanel
              recipe={recipe}
              locked={locked}
              hoveredZone={effectiveHoveredZone}
              onHoverZone={setHoveredZone}
              onStepZone={handleStepZone}
              onResetZone={handleResetZone}
              onOpenCurvesTrainer={handleOpenTrainer}
              numberedPipeline={hasPhoto}
              isReferenceMode={hasPhoto && analyzerMode === 'reference'}
              photoKey={photoKey}
              luminanceHistogram={
                isOwnPhotoV2Active ? photoAnalysis?.luminanceHistogram : undefined
              }
              hoveredHslChannelId={hoveredHslSector?.channelId ?? null}
              onHoverHslSector={setHoveredHslSector}
            />

            {/* Im Foto-Modus ausgeblendet (2 · Farbanalyse & Farbharmonie decken alles ab) */}
            {!hasPhoto && (
              <HarmonyCompass
                scenarioId={scenarioId}
                moodId={moodId}
                activeHarmonyId={harmonyId}
                onScenarioChange={handleScenarioChange}
                onMoodChange={handleMoodChange}
                onClearContextFilter={handleClearContextFilter}
                onApplyRecommendation={handleApplyRecommendation}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
