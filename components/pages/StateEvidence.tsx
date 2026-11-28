"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CompletionLine, DigitalLine, SectorBar, StateLine, YearHeatmap, YouthPopulation } from "@/components/charts/state";
import { DataTable } from "@/components/ui/DataTable";
import {
  Callout, Card, KpiCard, LowReliabilityTag, NotPublishedTag, PageHeader, PriorityBadge, SectionTitle, Segmented, vsMalaysia,
} from "@/components/ui/primitives";
import { bandForRank, bandLetter } from "@/lib/bands";
import { SCOPE } from "@/lib/copy";
import { CHART } from "@/lib/theme";
import { DATA, NATIONAL_2025, SCENARIO_RANKS, STATES, getState } from "@/lib/data";
import { fmt, signed } from "@/lib/format";
import { SCENARIOS } from "@/lib/scoring";
import { DOMAIN_LABEL } from "@/lib/templates";
import type { StateRecord } from "@/lib/types";
import { useDashboard } from "@/lib/urlState";

// Per-indicator min–max over the fixed 16-state 2025 set, oriented so higher = more constrained.
const RANGE = (f: (s: StateRecord) => number | null) => {
  const v = STATES.map(f).filter((x): x is number => x !== null);
  return { min: Math.min(...v), max: Math.max(...v) };
};
const R_U = RANGE((s) => s.u_rate);
const R_SF = RANGE((s) => s.T_shortfall);
const R_IP = RANGE((s) => s.T_ipta);
const R_HH = RANGE((s) => s.hhLowest);
const scale = (v: number | null, r: { min: number; max: number }, invert = false) =>
  v === null || r.max === r.min ? null : invert ? (r.max - v) / (r.max - r.min) : (v - r.min) / (r.max - r.min);

export default function StateEvidence() {
  const d = useDashboard();
  const name = d.state ?? d.scored[0].state;
  const s = getState(name)!;
  const sc = d.byState[name];
  const band = bandForRank(sc.rank);
  const [mode, setMode] = useState<"raw" | "norm">("raw");
  const scenarioLabel = d.custom ? "Custom weights" : d.scenario.label;
  const natHh = NATIONAL_2025.lowest;
  const natU19 = DATA.national.find((n) => n.year === 2019)?.u_rate ?? null;
  const natChg = natU19 !== null && NATIONAL_2025.u_rate !== null ? NATIONAL_2025.u_rate - natU19 : null;

  const peers = useMemo(() => {
    const me = d.byState[name].norm;
    return d.scored
      .filter((x) => x.state !== name)
      .map((x) => ({ x, dist: Math.hypot(x.norm.E - me.E, x.norm.T - me.T, x.norm.D - me.D) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3)
      .map(({ x, dist }) => ({ ...x, dist, rec: getState(x.state)! }));
  }, [d.byState, d.scored, name]);

  const kpiNorm = (v: number | null) => (v === null ? "n/a" : fmt(v, 2));

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{name} — Evidence Profile <PriorityBadge band={band} /></span>}
        scope={SCOPE.state}
        right={
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-2">Rank {sc.rank} of 16 · {scenarioLabel}</span>
            {s.lowReliability && <LowReliabilityTag />}
            {s.ruralNotPublished && <NotPublishedTag />}
            <Link href={d.hrefFor("/intervention", { state: name, from: "/state" })} className="underline underline-offset-2">Open intervention explorer →</Link>
          </div>
        }
      />
      {!d.state && <p className="-mt-3 text-xs text-ink-3">No state selected — showing the top-ranked state. Use the State selector to change.</p>}
      <p className="-mt-3 text-sm text-ink-2">Why is this location flagged?</p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Callout>
          <b className="text-ink">Benchmarks:</b> Malaysia = national figure from DOSM LFS (unemployment) and MOE (completion); for IPTA, Malaysia = sum of state IPTA ÷ national youth population × 100k; digital = national household access in the lower stratum.
        </Callout>
        <Segmented label="Value display" value={mode} onChange={setMode} size="sm" options={[{ id: "raw", label: "Raw units" }, { id: "norm", label: "Normalised 0–1" }]} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Unemployment rate (all ages), 2025" info="E_s"
          value={mode === "raw" ? fmt(s.u_rate) : kpiNorm(scale(s.u_rate, R_U))} unit={mode === "raw" ? "%" : undefined}
          sub={mode === "raw" ? <>{vsMalaysia(s.u_rate, NATIONAL_2025.u_rate, "pp", true)}. Higher is worse.</> : "Relative to the 16-state comparison set (1 = most constrained)."}
          tags={s.reliability !== "ok" ? <LowReliabilityTag /> : undefined}
        />
        <KpiCard
          label="Upper-secondary completion shortfall" info="completion_shortfall"
          value={mode === "raw" ? fmt(s.T_shortfall) : kpiNorm(scale(s.T_shortfall, R_SF))} unit={mode === "raw" ? "pp" : undefined}
          sub={mode === "raw" ? <>{vsMalaysia(s.T_shortfall, DATA.nationalUpperShortfall2025, "pp", true)}. Higher is worse.</> : "Relative to the 16-state comparison set."}
          tags={s.completionOver100 ? <span className="text-[11px] text-ink-3">Completion &gt; 100%, capped</span> : undefined}
        />
        <KpiCard
          label="IPTA per 100k youth" info="ipta_per_100k"
          value={mode === "raw" ? fmt(s.T_ipta, 2) : kpiNorm(scale(s.T_ipta, R_IP, true))}
          sub={mode === "raw" ? <>{vsMalaysia(s.T_ipta, DATA.nationalIpta2025, "", false, 2, "national")}. Lower is worse.</> : "Inverted: 1 = lowest provision in the set."}
          tags={(s.nIpta ?? 0) === 0 ? <span className="text-[11px] text-ink-3">0 IPTA located in state</span> : undefined}
        />
        <KpiCard
          label="Household internet access, lowest stratum" info="hh_access_lowest"
          value={mode === "raw" ? fmt(s.hhLowest) : kpiNorm(scale(s.hhLowest, R_HH, true))} unit={mode === "raw" ? "%" : undefined}
          sub={mode === "raw" ? <>{vsMalaysia(s.hhLowest, natHh, "pp", false)}. Lower is worse.</> : "Inverted: 1 = lowest access in the set."}
          tags={s.ruralNotPublished ? <NotPublishedTag what="Urban only — rural not published" /> : undefined}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          <StateLine state={name} />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <CompletionLine state={name} />
            <DigitalLine state={name} fullyUrban={s.ruralNotPublished} />
          </div>
          <SectorBar s={s} />
        </div>
        <div className="space-y-4 xl:col-span-5">
          <Card>
            <SectionTitle>Rank across scenarios</SectionTitle>
            <div className="flex items-end gap-4" role="list">
              {SCENARIOS.map((x) => {
                const r = SCENARIO_RANKS[x.id][name].rank;
                const b = bandForRank(r);
                return (
                  <div key={x.id} role="listitem" className="flex flex-col items-center text-center text-xs">
                    <span aria-hidden className="mb-1 flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold" style={{ background: CHART.band[b], color: CHART.onBand[b] }}>{r}</span>
                    <span className="max-w-20 leading-tight text-ink-2">{x.label}</span>
                    <span className="sr-only">rank {r}, {b}</span>
                    <span className="text-[10px] text-ink-3">{bandLetter(b)}</span>
                  </div>
                );
              })}
            </div>
            <Link href={d.hrefFor("/robustness")} className="mt-3 inline-block text-xs underline underline-offset-2">Priority Robustness →</Link>
          </Card>
          <Card>
            <SectionTitle>Score contribution — {scenarioLabel}</SectionTitle>
            <div className="space-y-2">
              {(["E", "T", "D"] as const).map((k) => (
                <div key={k} className="text-xs">
                  <div className="flex justify-between"><span>{DOMAIN_LABEL[k]} (w {fmt(d.weights[k] * 100, 0)}% × norm {fmt(sc.norm[k], 2)})</span><b>{fmt(sc.contrib[k])}</b></div>
                  <div className="mt-1 h-2 w-full rounded bg-neutral-100">
                    <div className="h-2 rounded" style={{ width: `${sc.contrib[k]}%`, background: CHART.contrib[k] }} />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-xs text-ink-2">Total score <b>{fmt(sc.score)}</b> of 100.</p>
            </div>
          </Card>
          <Card>
            <SectionTitle>Pre/post COVID change</SectionTitle>
            <p className="text-sm">
              Unemployment 2019 → 2025: <b>{s.u_rate_chg_19_25 === null ? "n/a" : `${signed(s.u_rate_chg_19_25)} pp`}</b> ({fmt(s.u_rate_2019)}% → {fmt(s.u_rate)}%)
            </p>
            <p className="mt-1 text-xs text-ink-2">Malaysia: {natChg === null ? "n/a" : `${signed(natChg)} pp`} ({fmt(natU19)}% → {fmt(NATIONAL_2025.u_rate)}%). COVID shock (peak vs 2019): {s.covid_shock_pp === null ? "n/a" : `${signed(s.covid_shock_pp)} pp`}.</p>
          </Card>
          <Card>
            <SectionTitle>Peer comparison</SectionTitle>
            <p className="mb-2 text-xs text-ink-3">Three nearest states in normalised E/T/D space.</p>
            <DataTable
              data={[{ x: sc, rec: s, dist: 0, state: name }, ...peers.map((p) => ({ x: p, rec: p.rec, dist: p.dist, state: p.state }))]}
              rowKey={(r) => r.state} filename={`peers_${name}`} highlight={name} dense onRowClick={(r) => d.setState(r.state)}
              columns={[
                { key: "s", header: "State", value: (r) => r.state },
                { key: "r", header: "Rank", value: (r) => r.x.rank, align: "right" },
                { key: "u", header: "Unemp. %", value: (r) => r.rec.u_rate, align: "right" },
                { key: "t", header: "Shortfall pp", value: (r) => Number(r.rec.T_shortfall.toFixed(1)), align: "right" },
                { key: "i", header: "IPTA/100k", value: (r) => Number(r.rec.T_ipta.toFixed(2)), align: "right" },
                { key: "d", header: "Digital pp", value: (r) => Number(r.rec.D_raw.toFixed(1)), align: "right" },
              ]}
            />
          </Card>
          <Card>
            <SectionTitle>Data quality for {name}</SectionTitle>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <dt className="text-ink-3">Labour-force reliability</dt><dd>{s.reliability}</dd>
              <dt className="text-ink-3">Low-reliability flag (any source)</dt><dd>{s.lowReliability ? "Yes" : "No"}</dd>
              <dt className="text-ink-3">Rural access published</dt><dd>{s.ruralNotPublished ? "No (fully urban)" : "Yes"}</dd>
              <dt className="text-ink-3">Completion &gt; 100% (2025)</dt><dd>{s.completionOver100 ? "Yes (capped)" : "No"}</dd>
              <dt className="text-ink-3">Years missing (unemployment)</dt><dd>{DATA.series.employment.filter((e) => e.state === name && e.u_rate === null).map((e) => e.year).join(", ") || "None (2017–2025)"}</dd>
              <dt className="text-ink-3">Population series</dt><dd>Census-2020 break at 2020</dd>
            </dl>
          </Card>
          <YouthPopulation state={name} />
        </div>
      </div>

      <YearHeatmap selected={name} onSelect={d.setState} />
    </div>
  );
}
