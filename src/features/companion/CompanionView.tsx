import { useMemo, useState } from 'react';
import { HARMONY_MAP } from '../../data/harmonyDefinitions';
import {
  adjustSingleWheel,
  computeIdealWheels,
  resetSingleWheelToHarmony,
  resetWheelsToHarmony,
  rotateAllWheels,
  rotateWheelRoles,
} from '../../engine/harmonies';
import { generateGradingRecipe } from '../../engine/recipeGenerator';
import type {
  ColorModel,
  HarmonyId,
  WheelSet,
  WheelZone,
} from '../../types/color';
import type {
  CompassRecommendation,
  MoodId,
  ScenarioId,
} from '../../types/recipe';
import type { CurveBridgePayload } from '../../types/studio';
import { ColorWheel } from './ColorWheel';
import { HarmonyCompass } from './HarmonyCompass';
import { HarmonyControls } from './HarmonyControls';
import { RecipePanel } from './RecipePanel';

interface CompanionViewProps {
  onOpenCurvesTrainer: (payload: CurveBridgePayload) => void;
}

const DEFAULT_ANCHOR_HUE = 224;
const DEFAULT_HARMONY: HarmonyId = 'complementary';
const DEFAULT_MODEL: ColorModel = 'ryb';

export function CompanionView({ onOpenCurvesTrainer }: CompanionViewProps) {
  const [colorModel, setColorModel] = useState<ColorModel>(DEFAULT_MODEL);
  const [harmonyId, setHarmonyId] = useState<HarmonyId>(DEFAULT_HARMONY);
  const [spreadAngle, setSpreadAngle] = useState<number>(24);
  const [roleRotation, setRoleRotation] = useState<number>(0);
  const [locked, setLocked] = useState<boolean>(true);
  const [scenarioId, setScenarioId] = useState<ScenarioId | undefined>(undefined);
  const [moodId, setMoodId] = useState<MoodId | undefined>(undefined);
  const [hoveredZone, setHoveredZone] = useState<WheelZone | null>(null);

  const [wheels, setWheels] = useState<WheelSet>(() =>
    computeIdealWheels(DEFAULT_HARMONY, DEFAULT_ANCHOR_HUE, DEFAULT_MODEL, 24, 0)
  );

  // Bestimmt den aktuellen Anker-Farbton aus der aktiven Slot-0-Zone
  const getCurrentAnchorHue = (current: WheelSet, rot: number): number => {
    const order: readonly WheelZone[] = ['shadows', 'midtones', 'highlights'];
    const anchorZone = order[((rot % 3) + 3) % 3]!;
    return current[anchorZone].idealHue;
  };

  const handleColorModelChange = (nextModel: ColorModel) => {
    setColorModel(nextModel);
    const anchor = getCurrentAnchorHue(wheels, roleRotation);
    setWheels(
      computeIdealWheels(harmonyId, anchor, nextModel, spreadAngle, roleRotation)
    );
  };

  const handleHarmonyChange = (nextHarmony: HarmonyId) => {
    const def = HARMONY_MAP[nextHarmony];
    const nextSpread = def.supportsSpread ? def.defaultSpread : spreadAngle;
    setHarmonyId(nextHarmony);
    if (def.supportsSpread) {
      setSpreadAngle(nextSpread);
    }
    const anchor = getCurrentAnchorHue(wheels, roleRotation);
    setWheels(
      computeIdealWheels(nextHarmony, anchor, colorModel, nextSpread, roleRotation)
    );
  };

  const handleSpreadChange = (nextSpread: number) => {
    setSpreadAngle(nextSpread);
    const anchor = getCurrentAnchorHue(wheels, roleRotation);
    setWheels(
      computeIdealWheels(harmonyId, anchor, colorModel, nextSpread, roleRotation)
    );
  };

  const handleRotateAll = (deltaDeg: number) => {
    setWheels((prev) =>
      rotateAllWheels(
        prev,
        deltaDeg,
        harmonyId,
        colorModel,
        spreadAngle,
        roleRotation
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

  const handleRotateRoles = () => {
    setRoleRotation((prev) => (prev + 1) % 3);
    setWheels((prev) => rotateWheelRoles(prev));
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
    setHarmonyId(rec.harmonyId);
    setColorModel(rec.recommendedColorModel);
    if (def.supportsSpread) {
      setSpreadAngle(nextSpread);
    }
    setRoleRotation(rec.recommendedRoleRotation);
    setWheels(
      computeIdealWheels(
        rec.harmonyId,
        rec.recommendedAnchorHue,
        rec.recommendedColorModel,
        nextSpread,
        rec.recommendedRoleRotation
      )
    );
  };

  const recipe = useMemo(
    () =>
      generateGradingRecipe({
        colorModel,
        harmonyId,
        wheels,
        spreadAngle,
        scenarioId,
        moodId,
      }),
    [colorModel, harmonyId, wheels, spreadAngle, scenarioId, moodId]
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
      <div className="grid grid-cols-1 gap-3.5 desktop:grid-cols-[minmax(360px,46%)_minmax(0,54%)] desktop:items-start desktop:gap-4">
        {/* Linke Spalte (Desktop) / Oben (Kompakt): Interaktives Color Wheel + Harmonie-Steuerung */}
        <div className="space-y-3 desktop:sticky desktop:top-[60px]">
          <ColorWheel
            wheels={wheels}
            colorModel={colorModel}
            locked={locked}
            hoveredZone={hoveredZone}
            onHoverZone={setHoveredZone}
            onColorModelChange={handleColorModelChange}
            onLockedChange={setLocked}
            onRotateAll={handleRotateAll}
            onAdjustSingle={handleAdjustSingle}
            onRotateRoles={handleRotateRoles}
            onResetHarmony={handleResetHarmony}
          />

          <HarmonyControls
            harmonyId={harmonyId}
            spreadAngle={spreadAngle}
            onHarmonyChange={handleHarmonyChange}
            onSpreadChange={handleSpreadChange}
          />
        </div>

        {/* Rechte Spalte (Desktop) / Unten (Kompakt): Harmonie-Kompass (eingeklappt) + Lightroom-Rezept-Pipeline */}
        <div className="space-y-3">
          <HarmonyCompass
            scenarioId={scenarioId}
            moodId={moodId}
            activeHarmonyId={harmonyId}
            onScenarioChange={setScenarioId}
            onMoodChange={setMoodId}
            onApplyRecommendation={handleApplyRecommendation}
          />

          <RecipePanel
            recipe={recipe}
            locked={locked}
            hoveredZone={hoveredZone}
            onHoverZone={setHoveredZone}
            onStepZone={handleStepZone}
            onResetZone={handleResetZone}
            onOpenCurvesTrainer={handleOpenTrainer}
          />
        </div>
      </div>
    </div>
  );
}
