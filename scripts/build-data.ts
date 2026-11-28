import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";
import type {
  DashboardData, DigitalPoint, EmpPoint, GapRow, ManifestFile, NationalYear,
  PopPoint, QcCheck, Reliability, ScenarioId, SectorRow, StateRecord, TrainingPoint,
} from "../lib/types";
import { SCENARIOS, buildNormRef, normalise, scoreWith } from "../lib/scoring";

const ROOT = process.cwd();
const DATA = path.join(ROOT, "mdit_datathon_datasets", "mdit_datathon_datasets");
const OUT_GEN = path.join(ROOT, "data", "generated");
const OUT_PUBLIC = path.join(ROOT, "public", "data");
const REF_YEAR = 2025;

type Row = Record<string, string>;
const manifest: ManifestFile[] = [];
const copied: string[] = [];

function readCsv(rel: string, copy = true): Row[] {
  const full = path.join(DATA, rel);
  const text = fs.readFileSync(full, "utf8").replace(/^\uFEFF/, "");
  const parsed = Papa.parse<Row>(text, { header: true, skipEmptyLines: true });
  if (parsed.errors.length) throw new Error(`CSV parse error in ${rel}: ${parsed.errors[0].message}`);
  manifest.push({ path: rel, rows: parsed.data.length, sha256: createHash("sha256").update(text).digest("hex").slice(0, 16) });
  if (copy) copied.push(rel);
  return parsed.data;
}

function readJson<T>(rel: string): T {
  const text = fs.readFileSync(path.join(DATA, rel), "utf8");
  manifest.push({ path: rel, rows: 1, sha256: createHash("sha256").update(text).digest("hex").slice(0, 16) });
  // Python json.dump emits bare NaN/Infinity, which JSON.parse rejects.
  return JSON.parse(text.replace(/:\s*(NaN|-?Infinity)\b/g, ": null")) as T;
}

const num = (v: string | undefined): number | null => {
  if (v === undefined || v === "" || v.toLowerCase() === "nan") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const req = (v: string | undefined, ctx: string): number => {
  const n = num(v);
  if (n === null) throw new Error(`Missing numeric value: ${ctx}`);
  return n;
};
const bool = (v: string | undefined) => v === "True" || v === "true" || v === "1";
const str = (v: string | undefined) => (v && v.trim() !== "" ? v.trim() : null);
const r = (n: number | null, d = 4) => (n === null ? null : Math.round(n * 10 ** d) / 10 ** d);

// ---------- core files ----------
const features = readCsv("processed/baseline_scoring/state_priority_features.csv");
const rankings = readCsv("processed/baseline_scoring/scenario_rankings.csv");
const decisions = readCsv("processed/baseline_scoring/state_intervention_decisions_2025.csv");
const empAnnual = readCsv("processed/employment/emp_state_annual.csv");
const empInput = readCsv("processed/employment/emp_state_es_input_2025.csv");
const empSnap = readCsv("processed/employment/emp_state_snapshot_2025.csv");
const empNat = readCsv("processed/employment/emp_national_annual.csv");
const empNatMonthly = readCsv("processed/employment/emp_national_monthly.csv");
const training = readCsv("outputs/training_educational_attainment/clean/training_state_indicators.csv");
const complNat = readCsv("outputs/training_educational_attainment/clean/completion_national_clean.csv");
const digital = readCsv("processed/digital/digital_state_year_features.csv");
const econFeat = readCsv("processed/economy/econ_state_features_2025.csv");
const econProf = readCsv("processed/economy/econ_opportunity_profiles_2025.csv");
const popState = readCsv("processed/population/pop_state_denominators.csv");
const popNat = readCsv("processed/population/pop_national_denominators.csv");
const popAnom = readCsv("processed/population/pop_yoy_anomalies.csv");
const popBreak = readCsv("processed/population/pop_census2020_break_shift.csv");
const digitalGap = readCsv("processed/digital/digital_gap_log.csv");
const audit = readJson<{ silhouette_score?: number; timestamp?: string; ranking_stability?: Record<string, { spearman_rho: number; kendall_tau: number }> }>(
  "processed/baseline_scoring/pipeline_audit_log.json",
);
const econQc = readJson<Record<string, unknown>>("processed/economy/econ_qc_report.json");
const digitalQc = readJson<{ consistency_violations?: Record<string, number> }>("processed/digital/digital_qc.json");

// ---------- validation ----------
const STATES = features.map((f) => f.state);
if (STATES.length !== 16 || new Set(STATES).size !== 16) throw new Error(`Expected 16 unique states, got ${STATES.length}`);
for (const [name, rows] of [["rankings", rankings], ["decisions", decisions], ["empInput", empInput], ["econFeat", econFeat]] as const) {
  const missing = STATES.filter((s) => !rows.some((x) => x.state === s));
  if (missing.length) throw new Error(`${name} missing states: ${missing.join(", ")}`);
}

const byState = <T extends Row>(rows: T[], s: string) => rows.find((x) => x.state === s);
const SECTORS: Record<string, string> = { p1: "Agriculture", p2: "Mining & quarrying", p3: "Manufacturing", p4: "Construction", p5: "Services" };
const SCEN_KEYS: Record<ScenarioId, string> = { baseline: "Baseline", equal: "Equal Weight", employment: "Employment First", training: "Training & Access Emphasis" };

// ---------- state records ----------
const states: StateRecord[] = STATES.map((s) => {
  const f = byState(features, s)!;
  const rk = byState(rankings, s)!;
  const dc = byState(decisions, s)!;
  const ei = byState(empInput, s)!;
  const es = byState(empSnap, s);
  const ea = empAnnual.find((x) => x.state === s && Number(x.year) === REF_YEAR);
  const tr = training.find((x) => x.state === s && Number(x.year) === REF_YEAR);
  const dg = digital.find((x) => x.state === s && Number(x.year) === REF_YEAR);
  const ef = byState(econFeat, s)!;
  const ep = byState(econProf, s);
  const pp = popState.find((x) => x.state === s && Number(x.year) === REF_YEAR);

  const nbScores = {} as Record<ScenarioId, number>;
  const nbRanks = {} as Record<ScenarioId, number>;
  for (const id of Object.keys(SCEN_KEYS) as ScenarioId[]) {
    nbScores[id] = req(f[`Score_${SCEN_KEYS[id]}`], `${s} Score_${SCEN_KEYS[id]}`);
    nbRanks[id] = req(rk[SCEN_KEYS[id]], `${s} rank ${id}`);
  }

  const sectors: SectorRow[] = Object.entries(SECTORS).map(([code, label]) => ({
    code, label,
    share: r(num(ef[`share_${code}_pct`]), 3),
    lq: r(num(ef[`lq_${code}`]), 3),
    cagr: r(num(ef[`cagr_${code}_pct`]), 3),
    prodRel: r(num(ef[`prod_rel_${code}`]), 2),
  }));

  const prod = num(ef.prod_rm_per_worker);
  const decisionWage = num(dc.median_real_wages);
  const reliability = (ei.reliability_flag as Reliability) ?? "ok";
  const ruralNA = bool(dc.flag_rural_data_not_published);
  const lowRel = reliability === "low" || bool(ef.low_reliability) || bool(tr?.flag_low_reliability) || bool(pp?.low_reliability);

  return {
    state: s,
    E_raw: req(f.E_s_raw, `${s} E_s_raw`),
    T_shortfall: req(f.T_s_shortfall_raw, `${s} T_s_shortfall_raw`),
    T_ipta: req(f.T_s_ipta_raw, `${s} T_s_ipta_raw`),
    T_constraint: req(f.T_s_constraint_raw, `${s} T_s_constraint_raw`),
    D_raw: req(f.D_s_raw, `${s} D_s_raw`),
    nbNorm: { E: req(f.E_s_norm, "E_s_norm"), T: req(f.T_s_norm, "T_s_norm"), D: req(f.D_s_norm, "D_s_norm") },
    nbScores, nbRanks,
    cluster: req(f.Cluster, `${s} Cluster`),
    lf: num(ea?.lf_both),
    u_rate: req(ei.u_rate, `${s} u_rate`),
    p_rate: num(ei.p_rate),
    u_rate_2019: num(es?.u_rate_2019),
    u_rate_chg_19_25: r(num(es?.u_rate_chg_2019_2025), 2),
    covid_shock_pp: r(num(es?.covid_shock_pp), 2),
    reliability,
    lowReliability: lowRel,
    wageMedianReal: num(es?.wage_median_real),
    prodPerWorker: prod,
    decisionWageValue: decisionWage,
    decisionWageIsProductivity: decisionWage !== null && prod !== null && Math.abs(decisionWage - prod) < 1,
    lqAgriculture: r(num(dc.lq_agriculture), 4),
    lqManufacturing: r(num(dc.lq_manufacturing), 4),
    lqServices: r(num(dc.lq_services), 4),
    nbIntervention: dc.recommended_intervention,
    ruralNotPublished: ruralNA,
    completionUpper: num(tr?.completion_secondary_upper),
    completionLower: num(tr?.completion_secondary_lower),
    completionOver100: bool(tr?.flag_completion_over_100),
    hhAccess: num(dg?.hh_access),
    hhUrban: num(dg?.hh_access_urban),
    hhRural: num(dg?.hh_access_rural),
    hhLowest: num(dg?.hh_access_lowest_strata),
    youthPop: num(pp?.pop_15_24),
    youthShare: r(num(pp?.youth_share_pct), 3),
    nIpta: num(tr?.n_ipta),
    gdpRmMil: num(f.gdp_rm_mil),
    gdpShare: r(num(f.gdp_share_national_pct), 3),
    gdpCagr: r(num(ef.gdp_cagr_pct), 3),
    recoveryIndex: r(num(ef.recovery_index), 2),
    prodRelNational: r(num(f.prod_rel_national), 2),
    dominantSector: str(f.dominant_sector),
    fastestSector: str(f.fastest_growing_major_sector),
    opportunityProfile: str(ep?.opportunity_profile),
    sectors,
  };
});

// ---------- series ----------
const yr = (x: Row) => Number(x.year);
const employment: EmpPoint[] = empAnnual.map((x) => ({ state: x.state, year: yr(x), u_rate: num(x.u_rate_both), nat_u_rate: num(x.nat_u_rate), lf: num(x.lf_both) }));
const trainingSeries: TrainingPoint[] = training.map((x) => ({
  state: x.state, year: yr(x),
  lower: r(num(x.completion_secondary_lower), 2), upper: r(num(x.completion_secondary_upper), 2),
  upperShortfall: r(num(x.completion_shortfall_secondary_upper), 2), ipta: r(num(x.ipta_per_100k_youth), 4),
  over100: bool(x.flag_completion_over_100), lowReliability: bool(x.flag_low_reliability),
}));
const digitalSeries: DigitalPoint[] = digital
  .filter((x) => x.state !== "Malaysia" && yr(x) >= 2019)
  .map((x) => ({ state: x.state, year: yr(x), hh: num(x.hh_access), urban: num(x.hh_access_urban), rural: num(x.hh_access_rural), lowest: num(x.hh_access_lowest_strata), fullyUrban: bool(x.fully_urban) }));
const popSeries: PopPoint[] = popState.map((x) => ({ state: x.state, year: yr(x), youth: num(x.pop_15_24), youthShare: r(num(x.youth_share_pct), 3), basis: x.series_basis }));

// ---------- national ----------
const complNatBoth = (stage: string, y: number) => num(complNat.find((x) => x.stage === stage && x.sex === "both" && Number(x.year) === y)?.completion);
const national: NationalYear[] = empNat.map((x) => {
  const y = yr(x);
  const d = digital.find((z) => z.state === "Malaysia" && yr(z) === y);
  return {
    year: y, u_rate: num(x.u_rate), lf: num(x.lf),
    completionUpper: complNatBoth("secondary_upper", y), completionLower: complNatBoth("secondary_lower", y),
    hh: num(d?.hh_access), urban: num(d?.hh_access_urban), rural: num(d?.hh_access_rural), lowest: num(d?.hh_access_lowest_strata),
  };
});
const natPop25 = num(popNat.find((x) => yr(x) === REF_YEAR)?.pop_15_24);
const iptaSum25 = states.reduce((a, s) => a + (s.nIpta ?? 0), 0);
const nationalIpta2025 = natPop25 ? r((iptaSum25 / natPop25) * 1e5, 4) : null;
const natUpper25 = complNatBoth("secondary_upper", REF_YEAR);
const nationalUpperShortfall2025 = natUpper25 === null ? null : r(Math.max(0, 100 - Math.min(natUpper25, 100)), 2);

// ---------- QC checks ----------
const qc: QcCheck[] = [];
const lfSum = states.reduce((a, s) => a + (s.lf ?? 0), 0);
const lfNat = national.find((n) => n.year === REF_YEAR)?.lf ?? null;
if (lfNat) {
  const diff = (Math.abs(lfSum - lfNat) / lfNat) * 100;
  qc.push({ check: "Sum of state labour force vs national (2025)", result: `${diff.toFixed(3)}% difference`, status: diff <= 0.5 ? "Pass" : "Review", source: "emp_state_annual, emp_national_annual" });
}
let maxQ = 0;
for (const x of empAnnual) {
  const a = num(x.u_rate_both), q = num(x.u_rate_qavg);
  if (a !== null && q !== null) maxQ = Math.max(maxQ, Math.abs(a - q));
}
qc.push({ check: "State annual vs average of quarterly unemployment rate", result: `max ${maxQ.toFixed(2)} pp`, status: maxQ <= 0.5 ? "Pass" : "Review", source: "emp_state_annual" });
let maxM = 0;
for (const n of empNat) {
  const months = empNatMonthly.filter((m) => m.date.startsWith(n.year)).map((m) => num(m.u_rate)).filter((v): v is number => v !== null);
  const a = num(n.u_rate);
  if (months.length === 12 && a !== null) maxM = Math.max(maxM, Math.abs(months.reduce((p, c) => p + c, 0) / 12 - a));
}
qc.push({ check: "National monthly average vs annual unemployment rate", result: `max ${maxM.toFixed(2)} pp`, status: maxM <= 0.2 ? "Pass" : "Review", source: "emp_national_monthly, emp_national_annual" });
qc.push({ check: "State + Supra GDP shares sum to 100%", result: `${econQc.state_plus_supra_share_pct}%`, status: Number(econQc.state_plus_supra_share_pct) === 100 ? "Pass" : "Review", source: "econ_qc_report.json" });
qc.push({ check: "GDP total (p0) vs sum of sectors", result: `max diff RM ${Number(econQc.gdp_p0_minus_sector_sum_max).toFixed(2)} mil`, status: Number(econQc.gdp_p0_minus_sector_sum_max) < 10 ? "Pass" : "Review", source: "econ_qc_report.json" });
qc.push({ check: "Published vs recomputed GDP growth", result: `max ${Number(econQc.gdp_growth_recalc_maxdiff_pp).toFixed(3)} pp`, status: Number(econQc.gdp_growth_recalc_maxdiff_pp) <= 0.05 ? "Pass" : "Review", source: "econ_qc_report.json" });
qc.push({ check: "Implied employment (GDP ÷ productivity) vs LFS", result: `median ${Number(econQc.implied_vs_lfs_median_abs_pct_diff).toFixed(1)}% abs diff`, status: "Review", source: "econ_qc_report.json" });
const dViol = Object.values(digitalQc.consistency_violations ?? {}).reduce((a, b) => a + b, 0);
qc.push({ check: "Digital identity checks (strata/sex/device consistency)", result: `${dViol} violations`, status: dViol === 0 ? "Pass" : "Review", source: "digital_qc.json" });

const ref = buildNormRef(states);
let maxScoreDiff = 0, rankMismatch = 0;
for (const sc of SCENARIOS) {
  const scored = states.map((s) => ({ s, v: scoreWith(normalise(s, ref), sc.notebookWeights) }));
  for (const { s, v } of scored) maxScoreDiff = Math.max(maxScoreDiff, Math.abs(v - s.nbScores[sc.id]));
  const order = [...scored].sort((a, b) => b.v - a.v);
  order.forEach((o, i) => { if (o.s.nbRanks[sc.id] !== i + 1) rankMismatch++; });
}
qc.push({ check: "App recompute of Score_* vs notebook (tolerance 0.01)", result: `max diff ${maxScoreDiff.toExponential(2)}; ${rankMismatch} rank mismatches`, status: maxScoreDiff <= 0.01 && rankMismatch === 0 ? "Pass" : "Review", source: "state_priority_features, scenario_rankings" });
if (maxScoreDiff > 0.01 || rankMismatch > 0) throw new Error("Score parity check failed");

// ---------- gaps ----------
const gaps: GapRow[] = [
  ...digitalGap.map((g) => ({ dataset: "Digital access", scope: g.gap, issue: g.current_state, handling: `${g.mitigation} (${g.impact})` })),
  ...popAnom.map((a) => ({ dataset: "Population", scope: `${a.state} ${a.year}`, issue: `Youth population YoY ${Number(a.yoy_pct).toFixed(1)}%`, handling: a.note })),
  ...popBreak.filter((b) => Math.abs(Number(b.shift_pct)) > 3).map((b) => ({ dataset: "Population", scope: `${b.state} 2019→2020`, issue: `Census-2020 series break shift ${Number(b.shift_pct).toFixed(1)}%`, handling: "Do not compare levels across the break" })),
  ...((econQc.gdp_missing_rows as { state: string; sector: string; year: string }[]) ?? []).map((m) => ({ dataset: "Economy", scope: `${m.state} ${m.year}`, issue: `GDP sector ${SECTORS[m.sector] ?? m.sector} missing`, handling: "Kept as missing; no imputation" })),
  { dataset: "Training", scope: "Completion (district file)", issue: "District completion available for 13 of 16 states, 2021–2025 only", handling: "State file used; no district inference" },
  { dataset: "Training", scope: "W.P. Labuan, W.P. Putrajaya", issue: "0 IPTA located in territory; small youth population", handling: "Inverse-IPTA term at its maximum (10); small-population artefact possible" },
  { dataset: "Training", scope: "All states", issue: "No TVET seat capacity, enrolment by programme or course–occupation mapping", handling: "IPTA counts used as observed training provision proxy only" },
  { dataset: "Employment", scope: "All states", issue: "No state-level youth unemployment series", handling: "E_s uses unemployment rate (all ages)" },
  { dataset: "Employment", scope: "All states", issue: "No geographically attributed vacancy data", handling: "Sector data shown as economic opportunity context (not vacancies)" },
  ...trainingSeries.filter((t) => t.over100 && t.year === REF_YEAR).map((t) => ({ dataset: "Training", scope: `${t.state} ${t.year}`, issue: "Upper-secondary completion > 100%", handling: "Capped at 100 for the shortfall" })),
];

// ---------- emit ----------
const data: DashboardData = {
  meta: {
    buildTimestamp: new Date().toISOString(),
    referenceYear: REF_YEAR,
    files: manifest,
    notebookPipelineTimestamp: audit.timestamp ?? null,
    silhouette: audit.silhouette_score ?? null,
    stability: audit.ranking_stability ?? {},
  },
  states, national, nationalIpta2025, nationalUpperShortfall2025,
  series: { employment, training: trainingSeries, digital: digitalSeries, population: popSeries },
  qc, gaps,
};

fs.mkdirSync(OUT_GEN, { recursive: true });
fs.mkdirSync(path.join(OUT_PUBLIC, "csv"), { recursive: true });
const json = JSON.stringify(data);
fs.writeFileSync(path.join(OUT_GEN, "dashboard.json"), json);
fs.writeFileSync(path.join(OUT_PUBLIC, "dashboard.json"), json);
for (const rel of copied) fs.copyFileSync(path.join(DATA, rel), path.join(OUT_PUBLIC, "csv", path.basename(rel)));
for (const cfg of ["scenarios", "thresholds", "rules", "indicators", "sources"]) {
  fs.copyFileSync(path.join(ROOT, "config", `${cfg}.json`), path.join(OUT_PUBLIC, `${cfg}.json`));
}
fs.writeFileSync(
  path.join(OUT_PUBLIC, "data_manifest.json"),
  JSON.stringify({ buildTimestamp: data.meta.buildTimestamp, states: states.length, files: manifest, csv: copied.map((c) => `csv/${path.basename(c)}`) }, null, 2),
);
console.log(`Built dashboard data: ${states.length} states, ${manifest.length} input files, ${(json.length / 1024).toFixed(0)} KB. Score parity max diff ${maxScoreDiff.toExponential(2)}.`);
