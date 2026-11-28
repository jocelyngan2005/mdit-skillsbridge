import { describe, expect, it } from "vitest";
import { NORM_REF, SCENARIO_RANKS, STATES } from "../lib/data";
import { SCENARIOS, buildNormRef, normalise, rankStates, scoreWith } from "../lib/scoring";

describe("score parity with notebook", () => {
  for (const sc of SCENARIOS) {
    it(`${sc.label}: Score_* within 0.01 using notebook weights`, () => {
      for (const s of STATES) {
        expect(Math.abs(scoreWith(normalise(s, NORM_REF), sc.notebookWeights) - s.nbScores[sc.id])).toBeLessThanOrEqual(0.01);
      }
    });

    it(`${sc.label}: ranks match scenario_rankings.csv using app weights`, () => {
      for (const s of STATES) expect(SCENARIO_RANKS[sc.id][s.state].rank).toBe(s.nbRanks[sc.id]);
    });
  }

  it("Equal Weight: app uses exactly 1/3; difference from notebook 0.333 is small", () => {
    const eq = SCENARIOS.find((s) => s.id === "equal")!;
    expect(eq.weights.E).toBeCloseTo(1 / 3, 12);
    for (const s of STATES) {
      // 1/3 vs 0.333 differs by ≤ 0.001 × (E+T+D) × 100 ≤ 0.3 points
      expect(Math.abs(SCENARIO_RANKS.equal[s.state].score - s.nbScores.equal)).toBeLessThanOrEqual(0.3);
    }
  });
});

describe("fixed normalisation", () => {
  it("normalised values match notebook E/T/D_norm", () => {
    for (const s of STATES) {
      const n = normalise(s, NORM_REF);
      expect(n.E).toBeCloseTo(s.nbNorm.E, 9);
      expect(n.T).toBeCloseTo(s.nbNorm.T, 9);
      expect(n.D).toBeCloseTo(s.nbNorm.D, 9);
    }
  });

  it("filtering or changing weights never changes normalised values", () => {
    const subset = STATES.slice(0, 4);
    const a = rankStates(subset, NORM_REF, { E: 0.9, T: 0.05, D: 0.05 });
    for (const r of a) {
      const s = STATES.find((x) => x.state === r.state)!;
      expect(r.norm.E).toBeCloseTo(s.nbNorm.E, 9);
      expect(r.norm.T).toBeCloseTo(s.nbNorm.T, 9);
    }
    // a reference rebuilt on a subset would differ — the app must always use NORM_REF
    expect(buildNormRef(subset)).not.toEqual(NORM_REF);
  });

  it("covers exactly 16 states", () => {
    expect(STATES).toHaveLength(16);
    for (const s of STATES) for (const v of [s.E_raw, s.T_constraint, s.D_raw]) expect(Number.isFinite(v)).toBe(true);
  });
});
