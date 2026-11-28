"use client";

import { useMemo, useState } from "react";
import { bandForRank, BANDS } from "@/lib/bands";
import { getState, mean, STATES } from "@/lib/data";
import { fmt } from "@/lib/format";
import type { ScoredState } from "@/lib/scoring";
import { CHART } from "@/lib/theme";
import type { Band } from "@/lib/types";
import { DOMAIN_LABEL } from "@/lib/templates";
import { ChartCard } from "./ChartCard";
import { EChart, axisStyle, tooltipStyle, type EOption, type EParams } from "./EChart";
import { Segmented } from "@/components/ui/primitives";

export function BandLegend() {
  return (
    <ul className="flex flex-wrap gap-3 text-xs text-ink-2" aria-label="Priority band legend">
      {BANDS.map((b) => (
        <li key={b.id} className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: CHART.band[b.id] }} />
          {b.id} (rank {b.minRank}–{b.maxRank})
        </li>
      ))}
    </ul>
  );
}

const nameOf = (p: EParams) => {
  const d = p.data as { state?: string } | undefined;
  return d?.state ?? (typeof p.name === "string" ? p.name.replace(/^\d+\s+/, "") : undefined);
};

function stateTooltip(s: ScoredState) {
  const r = getState(s.state)!;
  return `<b>${s.state}</b> · rank ${s.rank} · ${bandForRank(s.rank)}<br/>Score ${fmt(s.score)}<br/>
  Unemployment (all ages): ${fmt(r.E_raw)}% → norm ${fmt(s.norm.E, 2)}<br/>
  Training provision proxy: ${fmt(r.T_constraint, 2)} → norm ${fmt(s.norm.T, 2)}<br/>
  Digital shortfall: ${fmt(r.D_raw)} pp → norm ${fmt(s.norm.D, 2)}<br/>
  Reference year 2025${r.lowReliability ? " · <i>low reliability</i>" : ""}<br/><span style="color:#737373">Click to select · right-click for intervention explorer</span>`;
}

export function PriorityBarChart({
  scored, selected, onSelect, onOpen, scenarioLabel, filter,
}: {
  scored: ScoredState[];
  selected: string | null;
  onSelect: (s: string) => void;
  onOpen: (s: string) => void;
  scenarioLabel: string;
  filter: string[] | null;
}) {
  const [view, setView] = useState<"score" | "decomp">("score");
  const rows = useMemo(() => (filter ? scored.filter((s) => filter.includes(s.state)) : scored), [scored, filter]);

  const option = useMemo<EOption>(() => {
    const cats = rows.map((s) => `${s.rank}  ${s.state}`);
    const hi = (s: ScoredState) => (s.state === selected ? { borderColor: CHART.selected, borderWidth: 2 } : {});
    const base = {
      grid: { left: 150, right: 48, top: view === "decomp" ? 30 : 8, bottom: 28 },
      tooltip: { ...tooltipStyle, trigger: "item", confine: true },
      xAxis: { type: "value", max: 100, name: "Priority score (0–100)", nameLocation: "middle", nameGap: 22, ...axisStyle },
      yAxis: {
        type: "category", data: cats, inverse: true, ...axisStyle,
        axisLabel: {
          ...axisStyle.axisLabel, color: CHART.text,
          formatter: (v: string) => (selected && v.endsWith(` ${selected}`) ? `{b|${v}}` : v),
          rich: { b: { fontWeight: "bold", color: CHART.text, fontSize: 11 } },
        },
      },
    };
    if (view === "score") {
      return {
        ...base,
        series: [{
          type: "bar", barWidth: "65%",
          data: rows.map((s) => ({ value: s.score, state: s.state, itemStyle: { color: CHART.band[bandForRank(s.rank)], ...hi(s) } })),
          label: { show: true, position: "right", color: CHART.text, fontSize: 11, formatter: (p: { value: number }) => fmt(p.value) },
          tooltip: { formatter: (p: EParams) => stateTooltip(rows[p.dataIndex!]) },
        }],
      };
    }
    return {
      ...base,
      legend: { top: 0, left: 150, textStyle: { color: CHART.muted, fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
      series: (["E", "T", "D"] as const).map((d) => ({
        name: `${DOMAIN_LABEL[d]} (w·${d})`, type: "bar", stack: "total", barWidth: "65%",
        itemStyle: { color: CHART.contrib[d] },
        data: rows.map((s) => ({ value: s.contrib[d], state: s.state, itemStyle: hi(s) })),
        tooltip: { formatter: (p: EParams) => `${rows[p.dataIndex!].state}<br/>${p.seriesName}: ${fmt(p.value as number)} of ${fmt(rows[p.dataIndex!].score)} points` },
      })),
    };
  }, [rows, selected, view]);

  return (
    <ChartCard
      title="Priority score by state"
      subtitle={`Weighted score 0–100 under ${scenarioLabel}, ranked; colour = priority band (rank-based). Reference year 2025. Source: notebook features (DOSM, MOE, MOHE).`}
      right={<Segmented size="sm" label="Bar view" value={view} onChange={setView} options={[{ id: "score", label: "Ranked score" }, { id: "decomp", label: "Decomposition" }]} />}
      footnote={<><BandLegend /><span className="mt-1 block">Scores are relative to the 16-state comparison set; they do not measure absolute need.</span></>}
      table={{
        data: rows, rowKey: (r) => r.state, filename: "priority_scores", highlight: selected,
        columns: [
          { key: "rank", header: "Rank", value: (r) => r.rank, align: "right" },
          { key: "state", header: "State", value: (r) => r.state },
          { key: "band", header: "Band", value: (r) => bandForRank(r.rank) },
          { key: "score", header: "Score", value: (r) => Number(r.score.toFixed(1)), align: "right" },
          { key: "cE", header: "w·E", value: (r) => Number(r.contrib.E.toFixed(1)), align: "right" },
          { key: "cT", header: "w·T", value: (r) => Number(r.contrib.T.toFixed(1)), align: "right" },
          { key: "cD", header: "w·D", value: (r) => Number(r.contrib.D.toFixed(1)), align: "right" },
        ],
      }}
    >
      <EChart
        option={option}
        height={Math.max(260, rows.length * 26 + 60)}
        ariaLabel={`Horizontal bar chart of priority scores for ${rows.length} states under ${scenarioLabel}. Highest: ${rows[0]?.state} ${fmt(rows[0]?.score)}.`}
        onClick={(p) => { const n = nameOf(p); if (n) onSelect(n); }}
        onContextMenu={(p) => { const n = nameOf(p); if (n) onOpen(n); }}
      />
    </ChartCard>
  );
}

export function QuadrantScatter({ scored, selected, onSelect, onOpen }: { scored: ScoredState[]; selected: string | null; onSelect: (s: string) => void; onOpen: (s: string) => void }) {
  const option = useMemo<EOption>(() => {
    const mx = mean(scored.map((s) => s.norm.E));
    const my = mean(scored.map((s) => s.norm.T));
    const maxLf = Math.max(...STATES.map((s) => s.lf ?? 0));
    const q = (x0: number, y0: number, x1: number, y1: number, name: string, pos: string) => [
      { xAxis: x0, yAxis: y0, name, label: { position: pos } },
      { xAxis: x1, yAxis: y1 },
    ];
    return {
      grid: { left: 56, right: 24, top: 16, bottom: 52 },
      tooltip: { ...tooltipStyle, trigger: "item", confine: true },
      xAxis: { type: "value", min: -0.05, max: 1.08, name: "Employment need (E_s norm) — higher = more constrained", nameLocation: "middle", nameGap: 30, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, formatter: (v: number) => (v < 0 || v > 1 ? "" : fmt(v, 1)) } },
      yAxis: { type: "value", min: -0.05, max: 1.08, name: "Training provision proxy (T_s norm) — higher = more constrained", nameLocation: "middle", nameGap: 36, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, formatter: (v: number) => (v < 0 || v > 1 ? "" : fmt(v, 1)) } },
      series: [{
        type: "scatter",
        data: scored.map((s) => {
          const lf = getState(s.state)!.lf ?? 0;
          const sel = s.state === selected;
          return {
            value: [s.norm.E, s.norm.T], state: s.state,
            symbolSize: 8 + 34 * Math.sqrt(lf / maxLf),
            itemStyle: { color: CHART.band[bandForRank(s.rank)], opacity: 0.85, borderColor: sel ? CHART.selected : "#fff", borderWidth: sel ? 3 : 1 },
            label: { fontWeight: sel ? "bold" : "normal" },
          };
        }),
        label: { show: true, position: "right", fontSize: 10, color: CHART.text, formatter: (p: EParams) => (p.data as { state: string }).state },
        labelLayout: { hideOverlap: true, moveOverlap: "shiftY" },
        tooltip: {
          formatter: (p: EParams) => {
            const s = scored.find((x) => x.state === (p.data as { state: string }).state)!;
            return `${stateTooltip(s)}<br/>Labour force 2025: ${fmt(getState(s.state)!.lf, 0)} thousand`;
          },
        },
        markLine: {
          silent: true, symbol: "none", lineStyle: { type: "dashed", color: CHART.benchmark },
          label: { fontSize: 10, color: CHART.axis, formatter: (p: { name: string }) => p.name },
          data: [{ xAxis: mx, name: `mean E ${fmt(mx, 2)}` }, { yAxis: my, name: `mean T ${fmt(my, 2)}` }],
        },
        markArea: {
          silent: true, itemStyle: { color: "transparent" },
          label: { color: CHART.axis, fontSize: 10, fontStyle: "italic" },
          data: [
            q(mx, my, 1.08, 1.08, "Weak outcomes + limited provision", "insideTopRight"),
            q(-0.05, my, mx, 1.08, "Limited provision, outcomes OK", "insideTopLeft"),
            q(mx, -0.05, 1.08, my, "Weak outcomes, provision OK", "insideBottomRight"),
            q(-0.05, -0.05, mx, my, "Lower constraint", "insideBottomLeft"),
          ],
        },
      }],
    };
  }, [scored, selected]);

  return (
    <ChartCard
      title="Employment need vs training provision proxy"
      subtitle="Normalised 0–1 against the fixed 16-state 2025 reference; bubble size = labour force 2025; colour = priority band; dashed lines = 16-state mean."
      info="T_s"
      footnote={<>Quadrants describe co-occurrence only. <BandLegend /></>}
      table={{
        data: scored, rowKey: (r) => r.state, filename: "quadrant_scatter", highlight: selected,
        columns: [
          { key: "state", header: "State", value: (r) => r.state },
          { key: "E", header: "E_s norm", value: (r) => Number(r.norm.E.toFixed(3)), align: "right" },
          { key: "T", header: "T_s norm", value: (r) => Number(r.norm.T.toFixed(3)), align: "right" },
          { key: "lf", header: "Labour force ('000)", value: (r) => getState(r.state)!.lf, align: "right" },
          { key: "band", header: "Band", value: (r) => bandForRank(r.rank) },
        ],
      }}
    >
      <EChart
        option={option}
        height={420}
        ariaLabel="Scatter plot of employment need against training provision proxy for 16 states, split into four quadrants by the 16-state mean."
        onClick={(p) => { const n = (p.data as { state?: string })?.state; if (n) onSelect(n); }}
        onContextMenu={(p) => { const n = (p.data as { state?: string })?.state; if (n) onOpen(n); }}
      />
    </ChartCard>
  );
}

const TILES: Record<string, [number, number, string]> = {
  Perlis: [1, 0, "PLS"], "Pulau Pinang": [0, 1, "PNG"], Kedah: [1, 1, "KDH"], Kelantan: [2, 1, "KTN"],
  Perak: [1, 2, "PRK"], Pahang: [2, 2, "PHG"], Terengganu: [3, 2, "TRG"],
  Selangor: [0, 3, "SGR"], "W.P. Kuala Lumpur": [1, 3, "KUL"], "Negeri Sembilan": [2, 3, "NSN"],
  "W.P. Putrajaya": [0, 4, "PJY"], Melaka: [1, 4, "MLK"], Johor: [2, 4, "JHR"],
  "W.P. Labuan": [5, 1, "LBN"], Sabah: [6, 1, "SBH"], Sarawak: [5, 2, "SWK"],
};

export function TileMap({ scored, selected, onSelect }: { scored: ScoredState[]; selected: string | null; onSelect: (s: string) => void }) {
  const textOn = (b: Band) => CHART.onBand[b];
  return (
    <section className="rounded-lg border border-line bg-white p-4 md:p-5" aria-label="Tile-grid cartogram of priority bands">
      <h2 className="text-base font-semibold">Priority band cartogram</h2>
      <p className="mt-0.5 text-xs text-ink-3">Equal-size tiles so small territories (Labuan, Putrajaya, KL) stay visible. Approximate geography; Peninsular left, Borneo right. Click to select.</p>
      <div className="mt-4 grid gap-1.5" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gridTemplateRows: "repeat(5, 56px)" }}>
        {scored.map((s) => {
          const [c, r, abbr] = TILES[s.state];
          const b = bandForRank(s.rank);
          const sel = s.state === selected;
          return (
            <button
              key={s.state}
              type="button"
              onClick={() => onSelect(s.state)}
              aria-label={`${s.state}: ${b} priority, rank ${s.rank}`}
              aria-pressed={sel}
              title={`${s.state} — ${b}, rank ${s.rank}, score ${fmt(s.score)}`}
              style={{ gridColumn: c + 1, gridRow: r + 1, background: CHART.band[b], color: textOn(b), outline: sel ? "3px solid #000" : undefined, outlineOffset: 1 }}
              className="flex flex-col items-center justify-center rounded text-xs leading-tight"
            >
              <span className="font-semibold">{abbr}</span>
              <span className="text-[10px]">{b[0]} · #{s.rank}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3"><BandLegend /></div>
    </section>
  );
}
