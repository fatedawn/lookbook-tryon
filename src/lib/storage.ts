import type { OccasionId, StylistScorecard } from "./stylist";
import type { TryOnExecutionMode } from "./clothsy";

export interface SavedLook {
  id: string;
  createdAt: string;
  modelName: string;
  personImageUrl: string;
  garmentId: string;
  garmentName: string;
  garmentDesigner: string;
  garmentImageUrl: string;
  garmentPriceUsd: number;
  resultImageUrl: string;
  occasion: OccasionId;
  mode: TryOnExecutionMode;
  scorecard: StylistScorecard;
  fitNote: string;
  pinnedForCompare: boolean;
}

const STORAGE_KEY = "lookbook_atelier_closet_v1";

export function loadSavedLooks(): SavedLook[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedLook[]) : [];
  } catch {
    return [];
  }
}

export function persistSavedLooks(looks: SavedLook[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(looks.slice(0, 24)));
  } catch {
    // Storage quota exceeded — ignore gracefully
  }
}
