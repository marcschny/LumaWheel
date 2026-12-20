import type { AnalyzerMode, WhiteBalanceDecision } from './analyzer';
import type {
  ColorModel,
  HarmonyId,
  WheelSet,
  ZoneSlotOrder,
} from './color';
import type { GradingRecipe, MoodId, ScenarioId } from './recipe';

/**
 * Leichtgewichtiger, serialisierbarer Snapshot aller verlaufspflichtigen
 * Begleiter-Zustände (bewusst ohne Bild-Binärdaten/Canvas und ohne reine Ansichts-Flags).
 */
export interface CompanionSnapshot {
  harmonyId: HarmonyId;
  colorModel: ColorModel;
  spreadAngle: number;
  zoneSlotOrder: ZoneSlotOrder;
  coupled: boolean;
  wheels: WheelSet;
  wbDecision: WhiteBalanceDecision;
  analysisMode: AnalyzerMode;
  selectedScenarioId?: ScenarioId;
  selectedMoodId?: MoodId;
  activeSuggestionId: HarmonyId | null;
  recipeSource: GradingRecipe['source'];
}

export interface HistoryEntry<T> {
  id: number;
  /** Fortlaufende Schrittnummer (0 = Ausgangszustand / Start, ab 1 = Änderungen) */
  stepNumber: number;
  snapshot: T;
  label: string;
  groupKey?: string;
  timestamp: number;
}

export interface HistoryStack<T> {
  past: HistoryEntry<T>[];
  present: HistoryEntry<T>;
  future: HistoryEntry<T>[];
  maxSize: number;
}

export interface PushHistoryOptions<T> {
  groupKey?: string;
  timestamp?: number;
  mergeWindowMs?: number;
  isEqual?: (a: T, b: T) => boolean;
}

export interface ProtocolListItem {
  id: number;
  label: string;
  status: 'future' | 'current' | 'past';
  stepNumber: number;
}
