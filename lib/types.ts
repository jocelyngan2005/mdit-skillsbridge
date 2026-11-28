export type Domain = "E" | "T" | "D";
export type Weights = Record<Domain, number>;
export type ScenarioId = "baseline" | "equal" | "employment" | "training";
export type Band = "High" | "Medium" | "Lower";
export type Reliability = "ok" | "moderate" | "low";

export interface SectorRow {
  code: string;
  label: string;
  share: number | null;
  lq: number | null;
  cagr: number | null;
  prodRel: number | null;
}

export interface StateRecord {
  state: string;
  // scoring inputs (2025)
  E_raw: number;
  T_shortfall: number;
  T_ipta: number;
  T_constraint: number;
  D_raw: number;
  // notebook outputs, kept for parity checks only
  nbNorm: Record<Domain, number>;
  nbScores: Record<ScenarioId, number>;
  nbRanks: Record<ScenarioId, number>;
  cluster: number;
  // context
  lf: number | null;
  u_rate: number;
  p_rate: number | null;
  u_rate_2019: number | null;
  u_rate_chg_19_25: number | null;
  covid_shock_pp: number | null;
  reliability: Reliability;
  lowReliability: boolean;
  wageMedianReal: number | null;
  prodPerWorker: number | null;
  decisionWageValue: number | null;
  decisionWageIsProductivity: boolean;
  lqAgriculture: number | null;
  lqManufacturing: number | null;
  lqServices: number | null;
  nbIntervention: string;
  ruralNotPublished: boolean;
  completionUpper: number | null;
  completionLower: number | null;
  completionOver100: boolean;
  hhAccess: number | null;
  hhUrban: number | null;
  hhRural: number | null;
  hhLowest: number | null;
  youthPop: number | null;
  youthShare: number | null;
  nIpta: number | null;
  gdpRmMil: number | null;
  gdpShare: number | null;
  gdpCagr: number | null;
  recoveryIndex: number | null;
  prodRelNational: number | null;
  dominantSector: string | null;
  fastestSector: string | null;
  opportunityProfile: string | null;
  sectors: SectorRow[];
}

export interface EmpPoint { state: string; year: number; u_rate: number | null; nat_u_rate: number | null; lf: number | null }
export interface TrainingPoint { state: string; year: number; lower: number | null; upper: number | null; upperShortfall: number | null; ipta: number | null; over100: boolean; lowReliability: boolean }
export interface DigitalPoint { state: string; year: number; hh: number | null; urban: number | null; rural: number | null; lowest: number | null; fullyUrban: boolean }
export interface PopPoint { state: string; year: number; youth: number | null; youthShare: number | null; basis: string }

export interface NationalYear {
  year: number;
  u_rate: number | null;
  lf: number | null;
  completionUpper: number | null;
  completionLower: number | null;
  hh: number | null;
  urban: number | null;
  rural: number | null;
  lowest: number | null;
}

export interface QcCheck { check: string; result: string; status: "Pass" | "Review"; source: string }
export interface GapRow { dataset: string; scope: string; issue: string; handling: string }
export interface ManifestFile { path: string; rows: number; sha256: string }

export interface DashboardData {
  meta: {
    buildTimestamp: string;
    referenceYear: number;
    files: ManifestFile[];
    notebookPipelineTimestamp: string | null;
    silhouette: number | null;
    stability: Record<string, { spearman_rho: number; kendall_tau: number }>;
  };
  states: StateRecord[];
  national: NationalYear[];
  nationalIpta2025: number | null;
  nationalUpperShortfall2025: number | null;
  series: {
    employment: EmpPoint[];
    training: TrainingPoint[];
    digital: DigitalPoint[];
    population: PopPoint[];
  };
  qc: QcCheck[];
  gaps: GapRow[];
}
