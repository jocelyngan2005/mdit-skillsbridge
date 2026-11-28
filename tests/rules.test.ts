import { describe, expect, it } from "vitest";
import { bandForRank } from "../lib/bands";
import { SCENARIO_RANKS, STATES } from "../lib/data";
import { decide } from "../lib/evidence";
import { evaluateRules, ruleById, ruleContext } from "../lib/rules";
import { SCENARIOS } from "../lib/scoring";
import { consistentlyHigh, missingEvidence } from "../lib/templates";

const ctx = ruleContext(STATES);

describe("intervention rules", () => {
  it("reproduce the notebook's recommended_intervention for all 16 states", () => {
    for (const s of STATES) {
      const { primary } = evaluateRules(s, ctx);
      expect(ruleById(primary).notebookLabel, s.state).toBe(s.nbIntervention);
    }
  });

  it("flag rural-not-published states in missing evidence", () => {
    for (const s of STATES.filter((x) => x.ruralNotPublished)) {
      expect(missingEvidence(s).some((m) => m.includes("Rural household internet access is not published"))).toBe(true);
    }
    expect(STATES.filter((x) => x.ruralNotPublished).map((x) => x.state).sort()).toEqual(["W.P. Kuala Lumpur", "W.P. Putrajaya"]);
  });

  it("sparse-evidence guard only overrides the headline when strength is Limited", () => {
    for (const s of STATES) {
      const d = decide(s, ctx);
      expect(d.headline === "sparse").toBe(d.evidence.strength === "Limited");
    }
  });

  it("threshold scale of 1 equals the published rules", () => {
    for (const s of STATES) expect(evaluateRules(s, ctx, 1).primary).toBe(evaluateRules(s, ctx).primary);
  });
});

describe("robustness", () => {
  it("consistently-High count equals the count derived from the matrix", () => {
    const fromMatrix = STATES.filter((s) => SCENARIOS.every((sc) => bandForRank(SCENARIO_RANKS[sc.id][s.state].rank) === "High")).map((s) => s.state);
    expect(consistentlyHigh().sort()).toEqual(fromMatrix.sort());
  });
});
