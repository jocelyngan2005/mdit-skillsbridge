import { bandForRank } from "./bands";
import { SCENARIO_RANKS, NATIONAL_2025 } from "./data";
import { fmt, signed } from "./format";
import type { ScoredState } from "./scoring";
import { SCENARIOS } from "./scoring";
import type { Domain, StateRecord } from "./types";

export const DOMAIN_LABEL: Record<Domain, string> = {
  E: "Employment need",
  T: "Observed training provision proxy",
  D: "Digital access shortfall",
};

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function consistentlyHigh(): string[] {
  const names = Object.keys(SCENARIO_RANKS.baseline);
  return names
    .filter((n) => SCENARIOS.every((sc) => bandForRank(SCENARIO_RANKS[sc.id][n].rank) === "High"))
    .sort((a, b) => SCENARIO_RANKS.baseline[a].rank - SCENARIO_RANKS.baseline[b].rank);
}

/** Rule-based takeaway sentences (fixed templates, no generated prose). */
export function takeaways(scored: ScoredState[], scenarioLabel: string, completeCount: number): string[] {
  const high = scored.filter((s) => bandForRank(s.rank) === "High");
  const stable = consistentlyHigh();
  const top = scored[0];
  const topDomain = (Object.keys(top.contrib) as Domain[]).sort((a, b) => top.contrib[b] - top.contrib[a])[0];
  const highStable = high.filter((h) => stable.includes(h.state)).map((h) => h.state);
  return [
    `Under ${scenarioLabel}, ${high.length} states are High priority: ${list(high.map((h) => h.state))}.`,
    `Of these, ${highStable.length} remain High under all four published scenarios${highStable.length ? ` (${list(highStable)})` : ""}; see Priority Robustness.`,
    `${top.state} ranks first with a score of ${fmt(top.score)}; its largest weighted contribution is ${DOMAIN_LABEL[topDomain].toLowerCase()} (${fmt(top.contrib[topDomain])} points).`,
    `${completeCount} of 16 states have complete core data; the rest rely on partial or proxy inputs (see Evidence & Accountability).`,
  ];
}

export function explanation(s: StateRecord, sc: ScoredState, scenarioLabel: string): string {
  const nat = NATIONAL_2025.u_rate ?? 0;
  const gap = s.u_rate - nat;
  return (
    `${s.state} is flagged for investigation at rank ${sc.rank} of 16 under ${scenarioLabel}. ` +
    `Its unemployment rate (all ages) is ${fmt(s.u_rate)}%, ${fmt(Math.abs(gap))} pp ${gap >= 0 ? "above" : "below"} Malaysia (${fmt(nat)}%). ` +
    `The upper-secondary completion shortfall is ${fmt(s.T_shortfall)} pp, IPTA per 100k youth is ${fmt(s.T_ipta, 2)}, ` +
    `and household internet access in the lowest stratum is ${fmt(s.hhLowest)}%${s.ruralNotPublished ? " (urban only; rural not published)" : ""}. ` +
    `These indicators co-occur with weaker outcomes; they are not shown to cause them.`
  );
}

export function whyChanged(state: string, a: ScoredState, b: ScoredState, aLabel: string, bLabel: string): string {
  const deltas = (["E", "T", "D"] as Domain[]).map((d) => ({ d, v: b.contrib[d] - a.contrib[d] }));
  const big = deltas.sort((x, y) => Math.abs(y.v) - Math.abs(x.v))[0];
  return (
    `Moving from ${aLabel} to ${bLabel}, ${state}'s score changes by ${signed(b.score - a.score)} points and its rank moves from ${a.rank} to ${b.rank}. ` +
    `The largest shift is in the ${DOMAIN_LABEL[big.d].toLowerCase()} contribution (${signed(big.v)} points), reflecting the change in weight on that domain.`
  );
}

export function missingEvidence(s: StateRecord): string[] {
  const out: string[] = [];
  if (s.ruralNotPublished) out.push("Rural household internet access is not published (fully urban territory); urban value used.");
  if (s.lowReliability || s.reliability === "low") out.push("Low-reliability flag: small labour force / population makes rates noisy.");
  if (s.reliability === "moderate") out.push("Moderate reliability flag on labour-force estimates.");
  if ((s.nIpta ?? 0) === 0) out.push("No IPTA located in the state; the inverse-IPTA term is at its maximum (small-population artefact possible).");
  if (s.completionOver100) out.push("Upper-secondary completion exceeds 100% (measurement method); shortfall capped at 0.");
  if (s.decisionWageIsProductivity) out.push("Wage level proxied by productivity per worker in the decision rules.");
  if (!s.fastestSector) out.push("Fastest-growing major sector not identified (insufficient sector data).");
  out.push("No TVET seat capacity or programme enrolment data.");
  out.push("No geographically attributed vacancy data.");
  out.push("No course–occupation mapping.");
  out.push("No state-level youth unemployment series (all-ages rate used).");
  out.push("Population denominators have a Census-2020 series break (2019→2020).");
  return out;
}
