import raw from "../data/generated/dashboard.json";
import { SCENARIOS, buildNormRef, rankStates, type ScoredState } from "./scoring";
import type { DashboardData, ScenarioId, StateRecord } from "./types";

export const DATA = raw as unknown as DashboardData;
export const STATES: StateRecord[] = DATA.states;
export const STATE_NAMES = STATES.map((s) => s.state).sort((a, b) => a.localeCompare(b));
export const NORM_REF = buildNormRef(STATES);
export const REF_YEAR = DATA.meta.referenceYear;

const byName = Object.fromEntries(STATES.map((s) => [s.state, s]));
export const getState = (name: string): StateRecord | undefined => byName[name];

export const NATIONAL_2025 = DATA.national.find((n) => n.year === REF_YEAR)!;

/** Ranks for each published scenario (app weights). */
export const SCENARIO_RANKS: Record<ScenarioId, Record<string, ScoredState>> = Object.fromEntries(
  SCENARIOS.map((sc) => [sc.id, Object.fromEntries(rankStates(STATES, NORM_REF, sc.weights).map((r) => [r.state, r]))]),
) as Record<ScenarioId, Record<string, ScoredState>>;

export const median = (vals: number[]) => {
  const v = [...vals].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

export const mean = (vals: number[]) => vals.reduce((a, b) => a + b, 0) / vals.length;
