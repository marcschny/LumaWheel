import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HARMONY_MAP } from '../../data/harmonyDefinitions';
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
  type ZoneSlotOrder,
} from '../../engine/harmonies';
import {
  analyzeImagePixels,
  buildZonePreviewPixels,
} from '../../engine/imageAnalyzer';
import { optimizePhotoHarmonySuggestions } from '../../engine/harmonyOptimizer';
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
import type {
  ColorModel,
  HarmonyId,
  WheelSet,
  WheelZone,
} from '../../types/color';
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
import type { HslSectorHighlight } from './HslSection';
import { RecipePanel } from './RecipePanel';

interface CompanionViewProps {
  onOpenCurvesTrainer: (payload: CurveBridgePayload) => void;
  incomingFile?: { file: File; token: number } | null;
  onActivePhotoChange?: (active: boolean) => void;
}

const DEFAULT_ANCHOR_HUE = 224;
const DEFAULT_HARMONY: HarmonyId = 'complementary';
const DEFAULT_MODEL: ColorModel = 'ryb';

export function CompanionView({
  onOpenCurvesTrainer,
  incomingFile,
  onActivePhotoChange,
}: CompanionViewProps) {
  const [colorModel, setColorModel] = useState<ColorModel>(DEFAULT_MODEL);
  const [harmonyId, setHarmonyId] = useState<HarmonyId>(DEFAULT_HARMONY);
  const [spreadAngle, setSpreadAngle] = useState<number>(24);
  const [zoneSlotOrder, setZoneSlotOrder] = useState<ZoneSlotOrder>([0, 1, 2]);
  const [locked, setLocked] = useState<boolean>(true);
  const [scenarioId, setScenarioId] = useState<ScenarioId | undefined>(undefined);
  const [moodId, setMoodId] = useState<MoodId | undefined>(undefined);
  const [hoveredZone, setHoveredZone] = useState<WheelZone | null>(null);
  const [hoveredHslSector, setHoveredHslSector] =
    useState<HslSectorHighlight | null>(null);
  const [activeSuggestionId, setActiveSuggestionId] =
    useState<HarmonyId | null>(null);
  const [recipeSource, setRecipeSource] =
    useState<GradingRecipe['source']>('manual');

  const [wheels, setWheels] = useState<WheelSet>(() =>
    computeIdealWheelsForSlotOrder(
      DEFAULT_HARMONY,
      DEFAULT_ANCHOR_HUE,
      DEFAULT_MODEL,
      24,
      [0, 1, 2]
    )
  );

  // Phase 2 & v2: Lokaler Foto-Analyzer State
  const [loadedPhoto, setLoadedPhoto] = useState<LoadedPhotoPixels | null>(null);
  const [photoKey, setPhotoKey] = useState<number>(0);
  const [analyzerMode, setAnalyzerMode] = useState<AnalyzerMode>('own-photo');
  const [wbDecision, setWbDecision] = useState<WhiteBalanceDecision>('pending');
  const [vectorscopeIntensity, setVectorscopeIntensity] =
    useState<VectorscopeIntensity>('subtle');
  const [vectorscopeFilter, setVectorscopeFilter] =
    useState<VectorscopeFilter>('all');
  const [showZonePreview, setShowZonePreview] = useState(false);
  const [holdingOriginal, setHoldingOriginal] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const dragDepthRef = useRef(0);
  const analyzerModeRef = useRef<AnalyzerMode>(analyzerMode);
  analyzerModeRef.current = analyzerMode;
  const colorModelRef = useRef<ColorModel>(colorModel);
  colorModelRef.current = colorModel;

  const applyReferenceResult = useCallback((refDecode: ReferenceDecodeResult) => {
    const def = HARMONY_MAP[refDecode.closestHarmonyId];
    setHarmonyId(refDecode.closestHarmonyId);
    if (def.supportsSpread && refDecode.spreadAngle !== undefined) {
      setSpreadAngle(refDecode.spreadAngle);
    }
    setZoneSlotOrder(roleRotationToSlotOrder(refDecode.roleRotation));
    setWheels({
      shadows: { ...refDecode.wheels.shadows },
      midtones: { ...refDecode.wheels.midtones },
      highlights: { ...refDecode.wheels.highlights },
    });
    setRecipeSource('reference-decode');
  }, []);

  const handleLoadBlob = useCallback(
    async (blob: Blob, fileName: string) => {
      try {
        setPhotoError(null);
        const photo = await loadAndDownscalePhoto(blob, fileName);
        setLoadedPhoto(photo);
        setPhotoKey((prev) => prev + 1);
        setActiveSuggestionId(null);
        setWbDecision('pending');
        setShowZonePreview(false);
        setHoldingOriginal(false);
        setHoveredHslSector(null);
        setVectorscopeIntensity((prev) => (prev === 'off' ? 'subtle' : prev));
        setVectorscopeFilter('all');

        // Modus 2 (Referenzfoto): Zielwerte direkt auf die 3 Color Wheels übernehmen.
        // Modus 1 (Eigenes Foto): Handles bleiben zunächst stehen, Engine 2.0 greift sofort live!
        if (analyzerModeRef.current === 'reference') {
          const initialAnalysis = analyzeImagePixels(
            photo.rgba,
            photo.width,
            photo.height,
            colorModelRef.current
          );
          applyReferenceResult(initialAnalysis.referenceDecode);
        } else {
          setRecipeSource((prev) =>
            prev === 'reference-decode' ? 'manual' : prev
          );
        }
      } catch {
        setPhotoError(
          'Das Bild konnte nicht geladen werden. Bitte JPG, PNG oder WebP verwenden.'
        );
      }
    },
    [applyReferenceResult]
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

  // Globales Cmd + V / Ctrl + V sowie Vollfenster Drag & Drop
  useEffect(() => {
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
  }, [handleLoadBlob]);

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
    setActiveSuggestionId(null);
    setWbDecision('pending');
    setShowZonePreview(false);
    setHoldingOriginal(false);
    setHoveredHslSector(null);
    setVectorscopeFilter('all');
    setPhotoError(null);
    setRecipeSource('manual');
  };

  const handleAnalyzerModeChange = (nextMode: AnalyzerMode) => {
    setAnalyzerMode(nextMode);
    setActiveSuggestionId(null);
    setHoldingOriginal(false);
    setHoveredHslSector(null);
    if (nextMode === 'reference' && loadedPhoto) {
      // Referenzfoto analysiert stets die unveränderten Originalfarben des Ziel-Looks
      const rawRefAnalysis = analyzeImagePixels(
        loadedPhoto.rgba,
        loadedPhoto.width,
        loadedPhoto.height,
        colorModel
      );
      applyReferenceResult(rawRefAnalysis.referenceDecode);
    } else if (nextMode === 'own-photo') {
      // Zurück in Modus 1: Engine 2.0 darf niemals durch 'reference-decode' blockiert bleiben
      setRecipeSource((prev) =>
        prev === 'reference-decode' ? 'manual' : prev
      );
    }
  };

  const handleApplyPhotoSuggestion = (suggestion: PhotoHarmonySuggestion) => {
    const def = HARMONY_MAP[suggestion.harmonyId];
    const nextSpread = suggestion.spreadAngle ?? def.defaultSpread;
    const nextSlotOrder: ZoneSlotOrder =
      suggestion.zoneSlotOrder ?? roleRotationToSlotOrder(suggestion.roleRotation);

    setHarmonyId(suggestion.harmonyId);
    setColorModel(suggestion.colorModel);
    if (def.supportsSpread) {
      setSpreadAngle(nextSpread);
    }
    setZoneSlotOrder(nextSlotOrder);
    setWheels({
      shadows: { ...suggestion.wheels.shadows },
      midtones: { ...suggestion.wheels.midtones },
      highlights: { ...suggestion.wheels.highlights },
    });
    setActiveSuggestionId(suggestion.harmonyId);
    setRecipeSource('photo-analysis');
  };

  const handleReapplyReference = () => {
    if (!photoAnalysis) return;
    applyReferenceResult(photoAnalysis.referenceDecode);
  };

  const handleColorModelChange = (nextModel: ColorModel) => {
    setColorModel(nextModel);
    setWheels((prev) => {
      const anchor = getAnchorHueForSlotOrder(prev, harmonyId, zoneSlotOrder);
      return computeIdealWheelsForSlotOrder(
        harmonyId,
        anchor,
        nextModel,
        spreadAngle,
        zoneSlotOrder
      );
    });
  };

  const handleHarmonyChange = (nextHarmony: HarmonyId) => {
    const def = HARMONY_MAP[nextHarmony];
    const nextSpread = def.supportsSpread ? def.defaultSpread : spreadAngle;
    setHarmonyId(nextHarmony);
    setActiveSuggestionId(null);
    if (def.supportsSpread) {
      setSpreadAngle(nextSpread);
    }
    setWheels((prev) => {
      const anchor = getAnchorHueForSlotOrder(prev, harmonyId, zoneSlotOrder);
      return computeIdealWheelsForSlotOrder(
        nextHarmony,
        anchor,
        colorModel,
        nextSpread,
        zoneSlotOrder
      );
    });
    if (!loadedPhoto) {
      setRecipeSource('manual');
    }
  };

  const handleSpreadChange = (nextSpread: number) => {
    setSpreadAngle(nextSpread);
    setWheels((prev) =>
      updateSpreadAngleForSlotOrder(
        prev,
        harmonyId,
        colorModel,
        nextSpread,
        zoneSlotOrder
      )
    );
  };

  const handleRotateAll = (deltaDeg: number) => {
    setWheels((prev) =>
      rotateAllWheelsForSlotOrder(
        prev,
        deltaDeg,
        harmonyId,
        colorModel,
        spreadAngle,
        zoneSlotOrder
      )
    );
  };

  const handleAdjustSingle = (zone: WheelZone, nextHue: number) => {
    setWheels((prev) => adjustSingleWheel(prev, zone, nextHue));
  };

  const handleStepZone = (zone: WheelZone, deltaDeg: number) => {
    if (locked) {
      handleRotateAll(deltaDeg);
    } else {
      setWheels((prev) =>
        adjustSingleWheel(prev, zone, prev[zone].hue + deltaDeg)
      );
    }
  };

  const handleSwapZones = (zoneA: WheelZone, zoneB: WheelZone) => {
    setZoneSlotOrder((prev) => swapZoneSlotOrder(prev, zoneA, zoneB));
    setWheels((prev) => swapWheelRoles(prev, zoneA, zoneB));
  };

  const handleResetHarmony = () => {
    setWheels((prev) => resetWheelsToHarmony(prev));
  };

  const handleResetZone = (zone: WheelZone) => {
    setWheels((prev) => resetSingleWheelToHarmony(prev, zone));
  };

  const handleApplyRecommendation = (rec: CompassRecommendation) => {
    const def = HARMONY_MAP[rec.harmonyId];
    const nextSpread = rec.recommendedSpread ?? def.defaultSpread;
    const nextSlotOrder = roleRotationToSlotOrder(rec.recommendedRoleRotation);
    setHarmonyId(rec.harmonyId);
    setActiveSuggestionId(null);
    setColorModel(rec.recommendedColorModel);
    if (def.supportsSpread) {
      setSpreadAngle(nextSpread);
    }
    setZoneSlotOrder(nextSlotOrder);
    setWheels(
      computeIdealWheelsForSlotOrder(
        rec.harmonyId,
        rec.recommendedAnchorHue,
        rec.recommendedColorModel,
        nextSpread,
        nextSlotOrder
      )
    );
    if (!loadedPhoto) {
      setRecipeSource('manual');
    }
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

  return (
    <div className="mx-auto w-full max-w-[1380px] px-3 py-3 desktop:px-5 desktop:py-4">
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
            onLockedChange={setLocked}
            onRotateAll={handleRotateAll}
            onAdjustSingle={handleAdjustSingle}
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
                onDecisionChange={setWbDecision}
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
                onScenarioChange={setScenarioId}
                onMoodChange={setMoodId}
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
              onScenarioChange={setScenarioId}
              onMoodChange={setMoodId}
              onApplyRecommendation={handleApplyRecommendation}
            />
          )}
        </div>
      </div>
    </div>
  );
}
