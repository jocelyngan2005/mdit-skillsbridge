import thresholds from "../config/thresholds.json";
import type { Band } from "./types";

export const BANDS = thresholds.bands as { id: Band; minRank: number; maxRank: number }[];
export const BAND_NOTE = thresholds.note;

export function bandForRank(rank: number): Band {
  return BANDS.find((b) => rank >= b.minRank && rank <= b.maxRank)?.id ?? "Lower";
}

export const bandLetter = (b: Band) => (b === "High" ? "H" : b === "Medium" ? "M" : "L");
export const bandRangeText = (b: Band) => {
  const x = BANDS.find((y) => y.id === b)!;
  return `rank ${x.minRank}–${x.maxRank}`;
};
