import type { RgbCurveGuidance } from './recipe';
import type { WheelSet } from './color';

export type NavTabId = 'companion' | 'studio';

export interface NavTabDefinition {
  id: NavTabId;
  label: string;
}

export interface CurveBridgePayload {
  recipeId: string;
  harmonyLabel: string;
  rgbCurves: RgbCurveGuidance;
  wheels: WheelSet;
}
