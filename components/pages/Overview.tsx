"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PriorityBarChart, QuadrantScatter, TileMap } from "@/components/charts/overview";
import { ClusterScatter3D, CLUSTER_PROFILES } from "@/components/charts/ClusterScatter3D";
import { DataTable } from "@/components/ui/DataTable";
import { Button, Card, KpiCard, LowReliabilityTag, PageHeader, PriorityBadge, SectionTitle, Tag } from "@/components/ui/primitives";
import { bandForRank } from "@/lib/bands";
import { COMPARISON_NOTE, SCOPE } from "@/lib/copy";
import { DATA, NATIONAL_2025, STATES, getState, mean } from "@/lib/data";
import { coverageOf, isCoverageComplete } from "@/lib/evidence";
import { fmt } from "@/lib/format";
import { normaliseWeights, SCENARIOS } from "@/lib/scoring";
import { takeaways } from "@/lib/templates";
import { CHART } from "@/lib/theme";
import type { Weights } from "@/lib/types";
import { useDashboard, type Dashboard } from "@/lib/urlState";

const PROFILE_LETTERS = ["A", "B", "C", "D", "E"];

export default function Overview() {
  const d = useDashboard();
  const [profile, setProfile] = useState<number | null>(null);
  const scenarioLabel = d.custom ? "custom weights" : d.scenario.label;
  const complete = STATES.filter((s) => isCoverageComplete(coverageOf(s))).length;
  const high = d.scored.filter((s) => bandForRank(s.rank) === "High");
  const top = d.scored[0];
  const profileMembers = profile === null ? null : STATES.filter((s) => s.cluster === profile).map((s) => s.state);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Priority Overview"
        scope={SCOPE.overview}
        right={d.state && (
          <div className="flex items-center gap-2 text-sm">
            <span>Selected: <b>{d.state}</b></span>
            <PriorityBadge band={bandForRank(d.byState[d.state].rank)} rank={d.byState[d.state].rank} />
            <Link href={d.hrefFor("/state")} className="underline underline-offset-2">View evidence profile →</Link>
          </div>
        )}
      />
      <p className="-mt-3 text-sm text-ink-2">Where should agencies look first?</p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="High-priority states" value={high.length} unit="of 16" sub={`Under ${scenarioLabel}. Bands are rank-based (rank 1–5 = High).`} />
        <KpiCard label="Highest-priority state" value={top.state} sub={`Score ${fmt(top.score)} · rank 1 under ${scenarioLabel}`} tags={getState(top.state)!.lowReliability ? <LowReliabilityTag /> : undefined} />
        <KpiCard label="Malaysia unemployment rate (all ages), 2025" value={fmt(NATIONAL_2025.u_rate)} unit="%" info="E_s" sub="National benchmark, DOSM LFS annual." />
        <KpiCard label="States with complete core data" value={`${complete}/16`} sub="All 5 core inputs present as direct measures." href="/evidence#coverage" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <PriorityBarChart scored={d.scored} selected={d.state} onSelect={d.setState} onOpen={d.openIntervention} scenarioLabel={scenarioLabel} filter={profileMembers} />
        </div>
        <div className="space-y-4 xl:col-span-4">
          <Card>
            <SectionTitle>Key takeaways</SectionTitle>
            <ul className="list-disc space-y-2 pl-4 text-sm text-ink-2">
              {takeaways(d.scored, scenarioLabel, complete).map((t) => <li key={t}>{t}</li>)}
            </ul>
            <p className="mt-3 text-[11px] text-ink-3">Template-generated from the data with fixed rules. {COMPARISON_NOTE}</p>
          </Card>
          <WeightsPanel key={d.scenarioId + (d.custom ? "-custom" : "")} d={d} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <QuadrantScatter scored={d.scored} selected={d.state} onSelect={d.setState} onOpen={d.openIntervention} />
        </div>
        <div className="xl:col-span-5">
          <TileMap scored={d.scored} selected={d.state} onSelect={d.setState} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <ClusterScatter3D selected={d.state} onSelect={d.setState} activeProfile={profile} />
        </div>
        <Card className="xl:col-span-5">
          <SectionTitle>Constraint profiles (k = 3)</SectionTitle>
          <Profiles d={d} profile={profile} setProfile={setProfile} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <SectionTitle info="E_s">Compare to national — top 5 states</SectionTitle>
          <CompareTable d={d} />
        </Card>
      </div>

      <Card>
        <SectionTitle right={<Link href="/evidence#coverage" className="text-xs underline underline-offset-2">Full coverage matrix →</Link>}>Data coverage by state</SectionTitle>
        <CoverageStrip selected={d.state} />
      </Card>
    </div>
  );
}

function WeightsPanel({ d }: { d: Dashboard }) {
  const initial = d.custom ?? d.scenario.weights;
  const [w, setW] = useState<Weights>({ E: Math.round(initial.E * 100), T: Math.round(initial.T * 100), D: Math.round(initial.D * 100) });
  const [dirty, setDirty] = useState(false);
  const norm = normaliseWeights(w);

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => d.setCustomWeights(norm), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, dirty]);

  const reset = () => {
    const b = SCENARIOS[0].weights;
    setW({ E: b.E * 100, T: b.T * 100, D: b.D * 100 });
    setDirty(false);
    d.setScenario("baseline");
  };

  return (
    <details className="rounded-lg border border-line bg-white p-4" open={!!d.custom}>
      <summary className="cursor-pointer text-sm font-semibold">Advanced: custom weights</summary>
      <p className="mt-2 text-xs text-ink-3">Move the sliders to see which states remain a priority. Weights auto-normalise to sum to 1. Normalisation reference stays fixed.</p>
      <div className="mt-3 space-y-3">
        {(["E", "T", "D"] as const).map((k) => (
          <label key={k} className="block text-xs">
            <span className="flex justify-between"><span>{k === "E" ? "Employment need (wE)" : k === "T" ? "Training provision proxy (wT)" : "Digital access (wD)"}</span><b>{fmt(norm[k] * 100, 0)}%</b></span>
            <input type="range" min={0} max={100} step={5} value={w[k]} onChange={(e) => { setW({ ...w, [k]: Number(e.target.value) }); setDirty(true); }} className="w-full accent-black" aria-label={`Weight ${k}`} />
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Button onClick={reset}>Reset to Baseline</Button>
        {d.custom && <Tag>Custom weights — not a published scenario</Tag>}
      </div>
    </details>
  );
}

function CompareTable({ d }: { d: Dashboard }) {
  type Row = { state: string; rank: number | null; E: number | null; T: number | null; I: number | null; D: number | null; low: boolean };
  const rows: Row[] = d.scored.slice(0, 5).map((s) => {
    const r = getState(s.state)!;
    return { state: s.state, rank: s.rank, E: r.E_raw, T: r.T_shortfall, I: r.T_ipta, D: r.D_raw, low: r.lowReliability };
  });
  rows.push({
    state: "Malaysia", rank: null, E: NATIONAL_2025.u_rate, T: DATA.nationalUpperShortfall2025, I: DATA.nationalIpta2025,
    D: NATIONAL_2025.lowest === null ? null : 100 - NATIONAL_2025.lowest, low: false,
  });
  return (
    <DataTable
      data={rows} rowKey={(r) => r.state} filename="compare_to_national" highlight={d.state} dense
      columns={[
        { key: "rank", header: "Rank", value: (r) => r.rank, cell: (r) => r.rank ?? "—", align: "right" },
        { key: "state", header: "State", value: (r) => r.state, cell: (r) => <span className="inline-flex items-center gap-1">{r.state}{r.low && <LowReliabilityTag />}</span> },
        { key: "E", header: "Unemployment, all ages (%)", value: (r) => r.E, cell: (r) => fmt(r.E), align: "right" },
        { key: "T", header: "Completion shortfall (pp)", value: (r) => r.T, cell: (r) => fmt(r.T), align: "right" },
        { key: "I", header: "IPTA / 100k youth", value: (r) => r.I, cell: (r) => fmt(r.I, 2), align: "right" },
        { key: "D", header: "Digital shortfall, lowest stratum (pp)", value: (r) => r.D, cell: (r) => fmt(r.D), align: "right" },
      ]}
    />
  );
}

function Profiles({ d, profile, setProfile }: { d: Dashboard; profile: number | null; setProfile: (p: number | null) => void }) {
  const clusters = useMemo(() => Array.from(new Set(STATES.map((s) => s.cluster))).sort(), []);
  return (
    <div>
      <div className="space-y-2.5">
        {clusters.map((c, i) => {
          const members = STATES.filter((s) => s.cluster === c).map((s) => s.state);
          const cen = (k: "E" | "T" | "D") => mean(members.map((m) => d.byState[m].norm[k]));
          const active = profile === c;
          const meta = CLUSTER_PROFILES[c];
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setProfile(active ? null : c)}
              className={`block w-full rounded-md border p-3 text-left text-xs transition-colors ${
                active ? "border-black bg-neutral-50 shadow-xs" : "border-line bg-white hover:border-neutral-400"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden
                    className="inline-block h-3 w-3 shrink-0 rounded-full"
                    style={{ background: meta?.color ?? CHART.muted }}
                  />
                  <b className="text-sm shrink-0">Profile {PROFILE_LETTERS[i]}</b>
                  {meta?.desc && (
                    <span className="truncate text-ink-2 font-medium">
                      — {meta.desc}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-ink-3 text-[11px]">
                  {members.length} {members.length === 1 ? "state" : "states"}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-ink-3">
                <span>Centroid: E {fmt(cen("E"), 2)} · T {fmt(cen("T"), 2)} · D {fmt(cen("D"), 2)}</span>
                {active && <span className="font-semibold text-black">Active (click to reset)</span>}
              </div>
              <span className="mt-1.5 block text-ink-2 leading-relaxed">{members.join(", ")}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-ink-3">
        Profiles group similar states; they are not rankings. n = 16; k chosen for interpretability (silhouette {fmt(DATA.meta.silhouette, 2)}). Click a profile to highlight in 3D cluster space and filter the bar chart.
      </p>
    </div>
  );
}

function CoverageStrip({ selected }: { selected: string | null }) {
  const keys = ["Employment", "IPTA", "Shortfall", "Digital", "Economic"] as const;
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[900px] gap-1" style={{ gridTemplateColumns: "repeat(16, minmax(0, 1fr))" }}>
        {STATES.map((s) => {
          const c = coverageOf(s);
          return (
            <div key={s.state} className={`rounded border p-1.5 text-center ${selected === s.state ? "border-black" : "border-line"}`}>
              <p className="truncate text-[10px] font-medium" title={s.state}>{s.state.replace("W.P. ", "")}</p>
              <p className="mt-1 font-mono text-[11px] tracking-wider text-ink-2" aria-label={keys.map((k) => `${k}: ${c[k] === "urban-only" ? "partial" : c[k] ? "available" : "missing"}`).join(", ")}>
                {keys.map((k) => (c[k] === "urban-only" ? "◐" : c[k] ? "✓" : "✕")).join("")}
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-ink-3">Order: Employment · IPTA · Completion shortfall · Digital · Economic. ✓ available · ◐ partial (rural not published) · ✕ missing.</p>
    </div>
  );
}
