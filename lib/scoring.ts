import scenariosCfg from "../config/scenarios.json";
import type { Domain, ScenarioId, StateRecord, Weights } from "./types";

export interface Scenario {
  id: ScenarioId;
  label: string;
  short: string;
  weights: Weights;
  notebookWeights: Weights;
  rationale: string;
}

export function normaliseWeights(w: Weights): Weights {
  const sum = w.E + w.T + w.D;
  if (sum <= 0) return { E: 1 / 3, T: 1 / 3, D: 1 / 3 };
  return { E: w.E / sum, T: w.T / sum, D: w.D / sum };
}

export const SCENARIOS: Scenario[] = scenariosCfg.scenarios.map((s) => ({
  id: s.id as ScenarioId,
  label: s.label,
  short: s.short,
  weights: normaliseWeights(s.weights),
  notebookWeights: s.notebookWeights,
  rationale: s.rationale,
}));

export const scenarioById = (id: ScenarioId) => SCENARIOS.find((s) => s.id === id)!;

export type NormRef = Record<Domain, { min: number; max: number }>;

const rawOf = (s: StateRecord): Record<Domain, number> => ({ E: s.E_raw, T: s.T_constraint, D: s.D_raw });

/** Fixed min–max reference over the 16-state 2025 comparison set. Never recomputed on filter. */
export function buildNormRef(states: StateRecord[]): NormRef {
  const ref = {} as NormRef;
  for (const d of ["E", "T", "D"] as Domain[]) {
    const vals = states.map((s) => rawOf(s)[d]);
    ref[d] = { min: Math.min(...vals), max: Math.max(...vals) };
  }
  return ref;
}

export function normalise(s: StateRecord, ref: NormRef): Record<Domain, number> {
  const raw = rawOf(s);
  const out = {} as Record<Domain, number>;
  for (const d of ["E", "T", "D"] as Domain[]) {
    const span = ref[d].max - ref[d].min;
    out[d] = span === 0 ? 0 : (raw[d] - ref[d].min) / span;
  }
  return out;
}

export const scoreWith = (n: Record<Domain, number>, w: Weights) => 100 * (w.E * n.E + w.T * n.T + w.D * n.D);

export interface ScoredState {
  state: string;
  norm: Record<Domain, number>;
  contrib: Record<Domain, number>;
  score: number;
  rank: number;
}

export function rankStates(states: StateRecord[], ref: NormRef, w: Weights): ScoredState[] {
  const scored = states.map((s) => {
    const norm = normalise(s, ref);
    const contrib = { E: 100 * w.E * norm.E, T: 100 * w.T * norm.T, D: 100 * w.D * norm.D };
    return { state: s.state, norm, contrib, score: contrib.E + contrib.T + contrib.D, rank: 0 };
  });
  scored.sort((a, b) => b.score - a.score || a.state.localeCompare(b.state));
  scored.forEach((s, i) => (s.rank = i + 1));
  return scored;
}

export function rankMap(scored: ScoredState[]): Record<string, ScoredState> {
  return Object.fromEntries(scored.map((s) => [s.state, s]));
}
