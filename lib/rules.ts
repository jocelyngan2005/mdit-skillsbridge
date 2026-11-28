import rulesCfg from "../config/rules.json";
import { fmt } from "./format";
import type { StateRecord } from "./types";

export type RuleId = "digital" | "agrarian" | "training" | "fallback" | "sparse";
export interface RuleDef {
  id: RuleId;
  order: number;
  label: string;
  condition: string;
  params: Record<string, number>;
  pathway: string;
  notebookLabel: string | null;
  agency: string;
  nextStep: string;
  limitation: string;
}
export const RULES = rulesCfg.rules as RuleDef[];
export const RULES_NOTE = rulesCfg.note;
export const ruleById = (id: RuleId) => RULES.find((r) => r.id === id)!;

export interface RuleResult {
  id: RuleId;
  fired: boolean;
  details: string[];
  viaIptaOnly?: boolean;
}

export interface RuleContext {
  wageMedian16: number;
}

export function ruleContext(states: StateRecord[]): RuleContext {
  const v = states.map((s) => s.decisionWageValue).filter((x): x is number => x !== null).sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return { wageMedian16: v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 };
}

/** Evaluate rules 1–4. `scale` multiplies every numeric threshold (sensitivity exploration only). */
export function evaluateRules(s: StateRecord, ctx: RuleContext, scale = 1) {
  const p = (id: RuleId) => ruleById(id).params;
  const results: RuleResult[] = [];

  const dThr = p("digital").digitalShortfallPp * scale;
  results.push({
    id: "digital",
    fired: s.D_raw > dThr,
    details: [`Lowest-stratum shortfall ${fmt(s.D_raw)} pp ${s.D_raw > dThr ? ">" : "≤"} ${fmt(dThr)} pp`],
  });

  const lqThr = p("agrarian").lqAgriculture * scale;
  const wageThr = ctx.wageMedian16 * scale;
  const lqOk = s.lqAgriculture !== null && s.lqAgriculture > lqThr;
  const wageOk = s.decisionWageValue !== null && s.decisionWageValue < wageThr;
  const wageName = s.decisionWageIsProductivity ? "Productivity per worker (wage proxy)" : "Median real wage";
  results.push({
    id: "agrarian",
    fired: lqOk && wageOk,
    details: [
      `Agriculture LQ ${fmt(s.lqAgriculture, 2)} ${lqOk ? ">" : "≤"} ${fmt(lqThr, 2)}`,
      `${wageName} RM ${fmt(s.decisionWageValue, 0)} ${wageOk ? "<" : "≥"} 16-state median RM ${fmt(wageThr, 0)}`,
    ],
  });

  const cThr = p("training").completionShortfallPp * scale;
  const iThr = p("training").iptaPer100k * scale;
  const cOk = s.T_shortfall > cThr;
  const iOk = s.T_ipta < iThr;
  results.push({
    id: "training",
    fired: cOk || iOk,
    viaIptaOnly: iOk && !cOk,
    details: [
      `Upper-secondary completion shortfall ${fmt(s.T_shortfall)} pp ${cOk ? ">" : "≤"} ${fmt(cThr)} pp`,
      `IPTA per 100k youth ${fmt(s.T_ipta, 2)} ${iOk ? "<" : "≥"} ${fmt(iThr, 2)}`,
    ],
  });

  const anyFired = results.some((r) => r.fired);
  results.push({ id: "fallback", fired: !anyFired, details: [anyFired ? "Not applied — an earlier rule fired" : "No rule 1–3 threshold exceeded"] });

  const primary = results.find((r) => r.fired)!.id;
  return { results, primary };
}
