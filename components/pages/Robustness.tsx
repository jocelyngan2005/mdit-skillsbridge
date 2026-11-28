"use client";

import { useMemo, useState } from "react";
import { ChartCard } from "@/components/charts/ChartCard";
import { EChart, axisStyle, tooltipStyle, type EOption, type EParams } from "@/components/charts/EChart";
import { DataTable } from "@/components/ui/DataTable";
import { Callout, Card, LowReliabilityTag, PageHeader, SectionTitle } from "@/components/ui/primitives";
import { bandForRank, bandLetter } from "@/lib/bands";
import { EXCLUSIONS, ROBUSTNESS_DISCLAIMER, SCOPE } from "@/lib/copy";
import { DATA, NORM_REF, SCENARIO_RANKS, STATES, getState, median } from "@/lib/data";
import { fmt } from "@/lib/format";
import { SCENARIOS, rankStates } from "@/lib/scoring";
import { consistentlyHigh, DOMAIN_LABEL, whyChanged } from "@/lib/templates";
import { CHART } from "@/lib/theme";
import type { Band, ScenarioId } from "@/lib/types";
import { useDashboard } from "@/lib/urlState";

interface Row { state: string; ranks: Record<ScenarioId, number>; min: number; max: number; range: number; med: number; nHigh: number; stability: string; top5: number }

const ROWS: Row[] = STATES.map((s) => {
  const ranks = Object.fromEntries(SCENARIOS.map((sc) => [sc.id, SCENARIO_RANKS[sc.id][s.state].rank])) as Record<ScenarioId, number>;
  const v = Object.values(ranks);
  const bands = v.map(bandForRank);
  const nHigh = bands.filter((b) => b === "High").length;
  const stability = bands.every((b) => b === bands[0]) ? `Stable ${bands[0]}` : "Sensitive";
  return { state: s.state, ranks, min: Math.min(...v), max: Math.max(...v), range: Math.max(...v) - Math.min(...v), med: median(v), nHigh, stability, top5: v.filter((r) => r <= 5).length };
}).sort((a, b) => a.med - b.med || a.min - b.min);

function spearman(a: number[], b: number[]) {
  const n = a.length;
  const d2 = a.reduce((acc, x, i) => acc + (x - b[i]) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}
function kendall(a: number[], b: number[]) {
  let c = 0, dd = 0;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
    const s = Math.sign(a[i] - a[j]) * Math.sign(b[i] - b[j]);
    if (s > 0) c++; else if (s < 0) dd++;
  }
  return (c - dd) / ((a.length * (a.length - 1)) / 2);
}

function BandCell({ rank }: { rank: number }) {
  const b: Band = bandForRank(rank);
  return (
    <span className="inline-flex min-w-16 items-center justify-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium" style={{ background: CHART.band[b], color: CHART.onBand[b] }}>
      {bandLetter(b)} · {rank}
    </span>
  );
}

export default function Robustness() {
  const d = useDashboard();
  const stable = consistentlyHigh();
  const sel = d.state;
  const [a, setA] = useState<ScenarioId>("baseline");
  const [b, setB] = useState<ScenarioId>(d.scenarioId === "baseline" ? "employment" : d.scenarioId);
  const focus = sel ?? ROWS[0].state;
  const swing = Math.max(...ROWS.map((r) => r.range));

  const corr = SCENARIOS.filter((s) => s.id !== "baseline").map((sc) => {
    const base = STATES.map((s) => SCENARIO_RANKS.baseline[s.state].rank);
    const other = STATES.map((s) => SCENARIO_RANKS[sc.id][s.state].rank);
    const nb = DATA.meta.stability[sc.label];
    return { scenario: sc.label, rho: spearman(base, other), tau: kendall(base, other), nbRho: nb?.spearman_rho ?? null, nbTau: nb?.kendall_tau ?? null };
  });

  return (
    <div className="space-y-5">
      <PageHeader title="Priority Robustness" scope={SCOPE.robustness} />
      <p className="-mt-3 text-sm text-ink-2">How dependent is the shortlist on policy assumptions?</p>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-5">
          <p className="text-xs font-medium text-ink-2">Consistently High</p>
          <p className="mt-2 text-2xl font-semibold">{stable.length} of 16 states</p>
          <p className="mt-1 text-sm text-ink-2">are High under every published scenario{stable.length ? `: ${stable.join(", ")}` : ""}.</p>
        </Card>
        <div className="xl:col-span-7">
          <Callout title="Methodological note">{ROBUSTNESS_DISCLAIMER}</Callout>
        </div>
      </div>

      <Card>
        <SectionTitle>State × scenario sensitivity matrix</SectionTitle>
        <DataTable
          data={ROWS} rowKey={(r) => r.state} filename="sensitivity_matrix" highlight={sel} onRowClick={(r) => d.setState(r.state)} dense maxHeight={620}
          columns={[
            { key: "state", header: "State", value: (r) => r.state, cell: (r) => <span className="inline-flex items-center gap-1">{r.state}{getState(r.state)!.lowReliability && <LowReliabilityTag />}</span> },
            ...SCENARIOS.map((sc) => ({ key: sc.id, header: `${sc.label} (${sc.short})`, value: (r: Row) => r.ranks[sc.id], cell: (r: Row) => <BandCell rank={r.ranks[sc.id]} />, align: "center" as const })),
            { key: "med", header: "Median rank", value: (r) => r.med, align: "right" },
            { key: "stab", header: "Stability", value: (r) => r.stability },
          ]}
        />
        <p className="mt-2 text-[11px] text-ink-3">Cells show band letter (H/M/L) and rank. Sorted by median rank; click a header to sort. Bands: High = rank 1–5, Medium = 6–10, Lower = 11–16.</p>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <RankRange selected={sel} scenario={d.scenarioId} swing={swing} onSelect={d.setState} />
        <Slope selected={sel} onSelect={d.setState} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-6">
          <SectionTitle>Why did it change? — {focus}</SectionTitle>
          <div className="mb-3 flex flex-wrap gap-2 text-xs">
            <label className="flex items-center gap-1">From
              <select value={a} onChange={(e) => setA(e.target.value as ScenarioId)} className="h-7 rounded border border-neutral-300 px-1">{SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            </label>
            <label className="flex items-center gap-1">to
              <select value={b} onChange={(e) => setB(e.target.value as ScenarioId)} className="h-7 rounded border border-neutral-300 px-1">{SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
            </label>
          </div>
          {(() => {
            const sa = SCENARIO_RANKS[a][focus], sb = SCENARIO_RANKS[b][focus];
            const la = SCENARIOS.find((s) => s.id === a)!.label, lb = SCENARIOS.find((s) => s.id === b)!.label;
            const maxAbs = Math.max(1, ...(["E", "T", "D"] as const).map((k) => Math.abs(sb.contrib[k] - sa.contrib[k])));
            return (
              <>
                <div className="space-y-2">
                  {(["E", "T", "D"] as const).map((k) => {
                    const v = sb.contrib[k] - sa.contrib[k];
                    return (
                      <div key={k} className="grid grid-cols-[180px_1fr_60px] items-center gap-2 text-xs">
                        <span>{DOMAIN_LABEL[k]}</span>
                        <span className="relative h-3 rounded bg-neutral-100">
                          <span className="absolute top-0 h-3 w-px bg-black" style={{ left: "50%" }} />
                          <span className="absolute top-0 h-3 rounded" style={{ background: CHART.contrib[k], left: v >= 0 ? "50%" : `${50 - (Math.abs(v) / maxAbs) * 50}%`, width: `${(Math.abs(v) / maxAbs) * 50}%` }} />
                        </span>
                        <span className="text-right">{v >= 0 ? "+" : "−"}{fmt(Math.abs(v))}</span>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 text-sm text-ink-2">{whyChanged(focus, sa, sb, la, lb)}</p>
                <p className="mt-1 text-[11px] text-ink-3">Template-generated. Change in weighted contribution (points).</p>
              </>
            );
          })()}
        </Card>
        <div className="xl:col-span-6"><WeightGrid state={focus} /></div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <SectionTitle>Rank-stability metrics</SectionTitle>
          <DataTable
            data={ROWS} rowKey={(r) => r.state} filename="rank_stability" highlight={sel} dense maxHeight={360}
            columns={[
              { key: "s", header: "State", value: (r) => r.state },
              { key: "min", header: "Rank min", value: (r) => r.min, align: "right" },
              { key: "max", header: "Rank max", value: (r) => r.max, align: "right" },
              { key: "range", header: "Range", value: (r) => r.range, align: "right" },
              { key: "med", header: "Median", value: (r) => r.med, align: "right" },
              { key: "h", header: "# scenarios High", value: (r) => r.nHigh, align: "right" },
              { key: "t5", header: "# scenarios in top 5", value: (r) => r.top5, align: "right" },
            ]}
          />
        </Card>
        <Card className="xl:col-span-5">
          <SectionTitle>Rank correlation vs Baseline</SectionTitle>
          <DataTable
            data={corr} rowKey={(r) => r.scenario} filename="rank_correlation" dense
            columns={[
              { key: "s", header: "Scenario", value: (r) => r.scenario },
              { key: "rho", header: "Spearman ρ (app)", value: (r) => Number(r.rho.toFixed(3)), align: "right" },
              { key: "tau", header: "Kendall τ (app)", value: (r) => Number(r.tau.toFixed(3)), align: "right" },
              { key: "nrho", header: "ρ (notebook)", value: (r) => r.nbRho, align: "right" },
              { key: "ntau", header: "τ (notebook)", value: (r) => r.nbTau, align: "right" },
            ]}
          />
          <p className="mt-2 text-[11px] text-ink-3">Ranking stability, not statistical confidence. n = 16.</p>
          <div className="mt-4">
            <SectionTitle>Top-5 shortlist membership</SectionTitle>
            <ul className="space-y-1 text-sm">
              {ROWS.filter((r) => r.top5 > 0).sort((x, y) => y.top5 - x.top5 || x.med - y.med).map((r) => (
                <li key={r.state} className="flex justify-between border-t border-line pt-1"><span>{r.state}</span><span className="text-ink-2">{r.top5} of 4 scenarios</span></li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <Callout title="What this tool does not claim">
        <ul className="list-disc space-y-0.5 pl-4">{EXCLUSIONS.map((e) => <li key={e}>{e}</li>)}</ul>
      </Callout>
    </div>
  );
}

function RankRange({ selected, scenario, swing, onSelect }: { selected: string | null; scenario: ScenarioId; swing: number; onSelect: (s: string) => void }) {
  const option = useMemo<EOption>(() => ({
    grid: { left: 40, right: 16, top: 30, bottom: 90 },
    tooltip: { ...tooltipStyle, trigger: "item", formatter: (p: EParams) => { const r = ROWS[p.dataIndex!]; return `<b>${r.state}</b><br/>Ranks: ${SCENARIOS.map((s) => `${s.label} ${r.ranks[s.id]}`).join(", ")}<br/>Min–max: ${r.min}–${r.max} (range ${r.range})`; } },
    legend: { top: 0, textStyle: { color: CHART.muted, fontSize: 11 }, data: ["Min–max range", "Selected scenario rank", "Median"] },
    xAxis: { type: "category", data: ROWS.map((r) => r.state), ...axisStyle, axisLabel: { ...axisStyle.axisLabel, rotate: 45, color: CHART.text, formatter: (v: string) => (v === selected ? `{b|${v}}` : v), rich: { b: { fontWeight: "bold", fontSize: 11 } } } },
    yAxis: { type: "value", inverse: true, min: 1, max: 16, interval: 1, name: "Rank (1 = top)", ...axisStyle },
    series: [
      {
        name: "Min–max range", type: "custom",
        renderItem: (_: unknown, api: { value: (i: number) => number; coord: (v: [number, number]) => [number, number]; size: (v: [number, number]) => [number, number] }) => {
          const x = api.value(0), lo = api.coord([x, api.value(1)]), hi = api.coord([x, api.value(2)]);
          const w = api.size([1, 0])[0] * 0.25;
          const st = { stroke: CHART.state, lineWidth: 1.5 };
          return { type: "group", children: [
            { type: "line", shape: { x1: lo[0], y1: lo[1], x2: hi[0], y2: hi[1] }, style: st },
            { type: "line", shape: { x1: lo[0] - w, y1: lo[1], x2: lo[0] + w, y2: lo[1] }, style: st },
            { type: "line", shape: { x1: hi[0] - w, y1: hi[1], x2: hi[0] + w, y2: hi[1] }, style: st },
          ] };
        },
        itemStyle: { color: CHART.state },
        encode: { x: 0, y: [1, 2] },
        data: ROWS.map((r, i) => [i, r.min, r.max]),
      },
      {
        name: "Selected scenario rank", type: "scatter", symbolSize: 10,
        data: ROWS.map((r) => ({ value: r.ranks[scenario], itemStyle: { color: CHART.band[bandForRank(r.ranks[scenario])], borderColor: r.state === selected ? CHART.selected : CHART.paper, borderWidth: r.state === selected ? 2 : 1 } })),
        label: { show: true, position: "right", fontSize: 10, color: CHART.axis, formatter: (p: EParams) => (ROWS[p.dataIndex!].range === swing && swing > 0 ? `swing ${swing}` : "") },
        itemStyle: { color: CHART.accent },
      },
      { name: "Median", type: "scatter", symbol: "diamond", symbolSize: 7, itemStyle: { color: CHART.benchmark }, data: ROWS.map((r) => r.med) },
    ],
  }), [selected, scenario, swing]);
  return (
    <ChartCard
      title="Rank range across the four scenarios"
      subtitle="Whisker = min–max rank across scenarios; dot = rank under the selected scenario (band colour); diamond = median. Sorted by median rank."
      table={{
        data: ROWS, rowKey: (r) => r.state, filename: "rank_range", highlight: selected,
        columns: [
          { key: "s", header: "State", value: (r) => r.state },
          { key: "min", header: "Min", value: (r) => r.min, align: "right" },
          { key: "max", header: "Max", value: (r) => r.max, align: "right" },
          { key: "med", header: "Median", value: (r) => r.med, align: "right" },
          { key: "sel", header: "Selected scenario", value: (r) => r.ranks[scenario], align: "right" },
        ],
      }}
    >
      <EChart option={option} height={380} ariaLabel="Rank range chart showing minimum and maximum rank of each state across four scenarios." onClick={(p) => { if (p.dataIndex !== undefined) onSelect(ROWS[p.dataIndex].state); }} />
    </ChartCard>
  );
}

function Slope({ selected, onSelect }: { selected: string | null; onSelect: (s: string) => void }) {
  const option = useMemo<EOption>(() => ({
    grid: { left: 40, right: 130, top: 20, bottom: 40 },
    tooltip: { ...tooltipStyle, trigger: "item", formatter: (p: EParams) => `${p.seriesName}: rank ${p.value}` },
    xAxis: { type: "category", data: SCENARIOS.map((s) => s.label), boundaryGap: false, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, color: CHART.text, interval: 0, fontSize: 10 } },
    yAxis: { type: "value", inverse: true, min: 1, max: 16, interval: 1, name: "Rank", ...axisStyle },
    series: ROWS.map((r) => {
      const on = r.state === selected;
      return {
        name: r.state, type: "line", z: on ? 10 : 2,
        data: SCENARIOS.map((s) => r.ranks[s.id]),
        lineStyle: { color: on ? CHART.selected : selected ? CHART.faint : CHART.benchmark, width: on ? 3 : 1.2 },
        itemStyle: { color: on ? CHART.selected : selected ? CHART.faint : CHART.benchmark },
        symbolSize: on ? 7 : 4,
        endLabel: { show: true, fontSize: 10, color: on ? CHART.text : CHART.axis, fontWeight: on ? "bold" : "normal", formatter: (p: EParams) => `${p.seriesName}` },
        labelLayout: { moveOverlap: "shiftY" },
        emphasis: { focus: "series" },
      };
    }),
  }), [selected]);
  return (
    <ChartCard
      title="Rank by scenario (slope chart)"
      subtitle="Each line is a state; selected state highlighted in black. Rank 1 at top."
      table={{
        data: ROWS, rowKey: (r) => r.state, filename: "slope_ranks", highlight: selected,
        columns: [{ key: "s", header: "State", value: (r) => r.state }, ...SCENARIOS.map((sc) => ({ key: sc.id, header: sc.label, value: (r: Row) => r.ranks[sc.id], align: "right" as const }))],
      }}
    >
      <EChart option={option} height={380} ariaLabel="Slope chart of state ranks across four scenarios." onClick={(p) => p.seriesName && onSelect(p.seriesName)} />
    </ChartCard>
  );
}

const STEPS = Array.from({ length: 11 }, (_, i) => i / 10);

function WeightGrid({ state }: { state: string }) {
  const cells = useMemo(() => {
    const out: { wE: number; wT: number; wD: number; rank: number }[] = [];
    for (const wE of STEPS) for (const wT of STEPS) {
      const wD = Math.round((1 - wE - wT) * 10) / 10;
      if (wD < -1e-9) continue;
      const r = rankStates(STATES, NORM_REF, { E: wE, T: wT, D: Math.max(0, wD) }).find((x) => x.state === state)!.rank;
      out.push({ wE, wT, wD: Math.max(0, wD), rank: r });
    }
    return out;
  }, [state]);
  const highShare = cells.filter((c) => bandForRank(c.rank) === "High").length / cells.length;
  const option = useMemo<EOption>(() => ({
    grid: { left: 56, right: 70, top: 10, bottom: 44 },
    tooltip: { ...tooltipStyle, formatter: (p: EParams) => { const v = p.value as number[]; const c = cells.find((x) => x.wE === v[0] / 10 && x.wT === v[1] / 10)!; return `wE ${fmt(c.wE, 1)} · wT ${fmt(c.wT, 1)} · wD ${fmt(c.wD, 1)}<br/>${state}: rank ${c.rank} (${bandForRank(c.rank)})`; } },
    xAxis: { type: "category", data: STEPS.map((s) => fmt(s, 1)), name: "wE (employment)", nameLocation: "middle", nameGap: 28, ...axisStyle },
    yAxis: { type: "category", data: STEPS.map((s) => fmt(s, 1)), name: "wT (training)", nameLocation: "middle", nameGap: 36, ...axisStyle },
    visualMap: { type: "piecewise", right: 0, top: "middle", textStyle: { color: CHART.axis, fontSize: 10 }, pieces: [{ min: 1, max: 5, label: "High (1–5)", color: CHART.band.High }, { min: 6, max: 10, label: "Medium (6–10)", color: CHART.band.Medium }, { min: 11, max: 16, label: "Lower (11–16)", color: CHART.band.Lower }] },
    series: [{
      type: "heatmap",
      data: cells.map((c) => [Math.round(c.wE * 10), Math.round(c.wT * 10), c.rank]),
      label: { show: true, fontSize: 9, color: CHART.text, formatter: (p: EParams) => String((p.value as number[])[2]) },
      itemStyle: { borderColor: CHART.paper, borderWidth: 1 },
    }],
  }), [cells, state]);
  return (
    <ChartCard
      title={`Weight-space stress test — ${state}`}
      subtitle={`Rank of ${state} across every (wE, wT, wD) combination in steps of 0.1 (wD = 1 − wE − wT). High in ${fmt(highShare * 100, 0)}% of the weight space.`}
      table={{
        data: cells, rowKey: (c) => `${c.wE}-${c.wT}`, filename: `weight_grid_${state}`,
        columns: [
          { key: "e", header: "wE", value: (c) => c.wE, align: "right" },
          { key: "t", header: "wT", value: (c) => c.wT, align: "right" },
          { key: "d", header: "wD", value: (c) => c.wD, align: "right" },
          { key: "r", header: "Rank", value: (c) => c.rank, align: "right" },
          { key: "b", header: "Band", value: (c) => bandForRank(c.rank) },
        ],
      }}
    >
      <EChart option={option} height={360} ariaLabel={`Heatmap of ${state}'s rank across the weight space.`} />
    </ChartCard>
  );
}
