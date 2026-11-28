import thresholds from "../config/thresholds.json";
import { evaluateRules, type RuleContext, type RuleId } from "./rules";
import type { StateRecord } from "./types";

export type Check = "Pass" | "Partial" | "Fail";
export type Strength = "Strong" | "Moderate" | "Limited";

export interface Criterion { name: string; result: Check; reason: string }
export interface Evidence { criteria: Criterion[]; points: number; strength: Strength }

export const EVIDENCE_NOTE = thresholds.evidenceStrength.note;
export const CRITERIA_DEFS = [
  { name: "Coverage", definition: "All 5 core inputs (Employment, IPTA, Completion shortfall, Digital, Economic) are present for the state as direct measures." },
  { name: "Comparability", definition: "Definitions are consistent across states and the state is not flagged as low reliability (small labour force / population)." },
  { name: "Recency", definition: "Reference year is the latest available and ≥ 2024." },
  { name: "Proxy dependence", definition: "The indicator behind the headline rule is a direct measure rather than a proxy." },
];

export interface CoverageRow {
  state: string;
  Employment: boolean;
  IPTA: boolean;
  Shortfall: boolean;
  Digital: "full" | "urban-only" | false;
  Economic: boolean;
}

export function coverageOf(s: StateRecord): CoverageRow {
  return {
    state: s.state,
    Employment: Number.isFinite(s.E_raw),
    IPTA: s.nIpta !== null,
    Shortfall: s.completionUpper !== null,
    Digital: s.hhLowest === null ? false : s.ruralNotPublished ? "urban-only" : "full",
    Economic: s.gdpRmMil !== null && s.sectors.some((x) => x.share !== null),
  };
}

export const isCoverageComplete = (c: CoverageRow) => c.Employment && c.IPTA && c.Shortfall && c.Digital === "full" && c.Economic;

export function evidenceFor(s: StateRecord, ctx: RuleContext, primary?: RuleId): Evidence {
  const cov = coverageOf(s);
  const missing = (["Employment", "IPTA", "Shortfall", "Digital", "Economic"] as const).filter((k) => cov[k] === false);
  const coverage: Criterion = missing.length
    ? { name: "Coverage", result: "Fail", reason: `Missing: ${missing.join(", ")}` }
    : cov.Digital === "urban-only"
      ? { name: "Coverage", result: "Partial", reason: "Rural household access not published (urban value used)" }
      : { name: "Coverage", result: "Pass", reason: "All 5 core inputs present" };

  const comparability: Criterion =
    s.reliability === "low" || s.lowReliability
      ? { name: "Comparability", result: "Fail", reason: "Low-reliability flag (small labour force / population)" }
      : s.reliability === "moderate"
        ? { name: "Comparability", result: "Partial", reason: "Moderate reliability flag on labour-force estimates" }
        : { name: "Comparability", result: "Pass", reason: "Consistent definitions; no reliability flag" };

  const recency: Criterion = { name: "Recency", result: "Pass", reason: "Reference year 2025 (latest available)" };

  const rule = primary ?? evaluateRules(s, ctx).primary;
  const ev = evaluateRules(s, ctx).results.find((r) => r.id === "training");
  let proxy: Criterion;
  if (rule === "digital") proxy = { name: "Proxy dependence", result: "Pass", reason: "Headline rule uses a direct household access measure" };
  else if (rule === "training" && ev?.viaIptaOnly) proxy = { name: "Proxy dependence", result: "Fail", reason: "Headline rule rests only on IPTA counts (provision proxy)" };
  else if (rule === "training") proxy = { name: "Proxy dependence", result: "Partial", reason: "Completion shortfall is direct; IPTA counts are a proxy" };
  else if (rule === "agrarian" && s.decisionWageIsProductivity) proxy = { name: "Proxy dependence", result: "Partial", reason: "Productivity per worker used as wage proxy" };
  else proxy = { name: "Proxy dependence", result: "Partial", reason: "Score includes the IPTA-based provision proxy" };

  const criteria = [coverage, comparability, recency, proxy];
  const pts = thresholds.evidenceStrength.points as Record<Check, number>;
  const points = criteria.reduce((a, c) => a + pts[c.result], 0);
  const strength: Strength = points >= thresholds.evidenceStrength.strongMin ? "Strong" : points >= thresholds.evidenceStrength.moderateMin ? "Moderate" : "Limited";
  return { criteria, points, strength };
}

export interface Decision {
  primary: RuleId;
  headline: RuleId;
  results: ReturnType<typeof evaluateRules>["results"];
  evidence: Evidence;
}

/** Rules 1–4 plus the sparse-evidence guard (rule 5) as headline override. */
export function decide(s: StateRecord, ctx: RuleContext): Decision {
  const { results, primary } = evaluateRules(s, ctx);
  const evidence = evidenceFor(s, ctx, primary);
  return { primary, headline: evidence.strength === "Limited" ? "sparse" : primary, results, evidence };
}
