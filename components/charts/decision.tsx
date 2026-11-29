"use client";

import { useMemo } from "react";
import { ChartCard } from "./ChartCard";
import { EChart, axisStyle, tooltipStyle, type EOption, type EParams } from "./EChart";
import { DATA, STATES, getState } from "@/lib/data";
import { fmt } from "@/lib/format";
import { CHART } from "@/lib/theme";
import type { StateRecord } from "@/lib/types";

// Archetype configuration and color mapping from notebook Cell 231
export const ARCHETYPE_CONFIG: Record<
  string,
  { color: string; short: string; desc: string; condition: string }
> = {
  "Targeted Digital Infrastructure Deployment": {
    color: "#3182bd",
    short: "Digital Infrastructure",
    desc: "Targeted digital infrastructure deployment for remote schooling and connectivity",
    condition: "Lowest-strata household internet shortfall > 10.0 pp",
  },
  "Sector-Linked Localized Apprenticeships": {
    color: "#e6550d",
    short: "Sector Apprenticeships",
    desc: "Localized employer-partnered apprenticeships to overcome low-wage agrarian traps",
    condition: "Agriculture LQ > 1.5 AND productivity below median",
  },
  "Vocational & Regional Skill Centers": {
    color: "#31a354",
    short: "Vocational & Skill Centers",
    desc: "Vocational, TVET, and regional skill centers for secondary completion/tertiary provision deficits",
    condition: "Upper secondary completion shortfall > 3.0 pp OR IPTA < 0.20 per 100k youth",
  },
  "Direct Graduate Employment & Industry Linkages": {
    color: "#756bb1",
    short: "Graduate Placement & Linkages",
    desc: "Direct graduate placement pipelines and industry-academia partnership linkages",
    condition: "Default fallback for states with low baseline structural constraints",
  },
};

export const DEFAULT_ARCHETYPE_COLOR = "#756bb1";

export interface StructuralGapDataPoint {
  state: string;
  structuralGapIndex: number;
  u_rate: number;
  completionShortfall: number;
  iptaPer100k: number;
  wageProxy: number;
  u_norm: number;
  shortfall_norm: number;
  ipta_norm: number;
  wage_norm: number;
}

/** Helper to compute notebook-parity Structural Gap Index (Cell 215) */
export function computeStructuralGapData(states: StateRecord[] = STATES): StructuralGapDataPoint[] {
  const minMax = (vals: number[], invert = false) => {
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (max === min) return vals.map(() => 0);
    return vals.map((v) => (invert ? (max - v) / (max - min) : (v - min) / (max - min)));
  };

  const uVals = states.map((s) => s.u_rate);
  const sfVals = states.map((s) => s.T_shortfall);
  const iptaVals = states.map((s) => s.T_ipta);
  const wageVals = states.map((s) => s.prodPerWorker ?? s.decisionWageValue ?? 0);

  const uNorm = minMax(uVals);
  const sfNorm = minMax(sfVals);
  const iptaNorm = minMax(iptaVals, true);
  const wageNorm = minMax(wageVals, true);

  return states
    .map((s, i) => {
      const mm = 100 * ((uNorm[i] + sfNorm[i] + iptaNorm[i] + wageNorm[i]) / 4.0);
      return {
        state: s.state,
        structuralGapIndex: Number(mm.toFixed(2)),
        u_rate: s.u_rate,
        completionShortfall: Number(s.T_shortfall.toFixed(2)),
        iptaPer100k: Number(s.T_ipta.toFixed(2)),
        wageProxy: s.prodPerWorker ?? s.decisionWageValue ?? 0,
        u_norm: Number(uNorm[i].toFixed(3)),
        shortfall_norm: Number(sfNorm[i].toFixed(3)),
        ipta_norm: Number(iptaNorm[i].toFixed(3)),
        wage_norm: Number(wageNorm[i].toFixed(3)),
      };
    })
    .sort((a, b) => b.structuralGapIndex - a.structuralGapIndex);
}

/**
 * Item A: Priority-to-Intervention Matrix Map
 * Mirrors Notebook Cell 230–231 horizontal bar chart comparing priority scores against
 * programmatic strategic intervention archetypes.
 */
export function PriorityInterventionMatrix({
  selected,
  onSelect,
  activeScoreKey = "baseline",
}: {
  selected: string | null;
  onSelect: (state: string) => void;
  activeScoreKey?: "baseline" | "equal" | "employment" | "training";
}) {
  // Sort states by priority score in descending order (highest priority at top)
  const rows = useMemo(() => {
    return [...STATES]
      .map((s) => {
        const score = s.nbScores?.[activeScoreKey] ?? 0;
        const archetype = s.nbIntervention || "Direct Graduate Employment & Industry Linkages";
        const cfg = ARCHETYPE_CONFIG[archetype] ?? {
          color: DEFAULT_ARCHETYPE_COLOR,
          short: archetype,
          desc: "",
          condition: "",
        };
        return {
          state: s.state,
          score,
          archetype,
          archetypeShort: cfg.short,
          color: cfg.color,
          condition: cfg.condition,
          desc: cfg.desc,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [activeScoreKey]);

  // Archetype distribution counts
  const archetypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const key of Object.keys(ARCHETYPE_CONFIG)) counts[key] = 0;
    for (const r of rows) {
      counts[r.archetype] = (counts[r.archetype] ?? 0) + 1;
    }
    return counts;
  }, [rows]);

  const option = useMemo<EOption>(() => {
    const cats = rows.map((r, idx) => `#${idx + 1}  ${r.state}`);
    const hi = (r: (typeof rows)[0]) =>
      r.state === selected
        ? { borderColor: "#000000", borderWidth: 2, shadowBlur: 6, shadowColor: "rgba(0,0,0,0.3)" }
        : { borderColor: "rgba(0,0,0,0.2)", borderWidth: 1 };

    return {
      grid: { left: 145, right: 45, top: 12, bottom: 25 },
      tooltip: {
        ...tooltipStyle,
        trigger: "item",
        confine: true,
        formatter: (p: EParams) => {
          const r = rows[p.dataIndex!];
          const st = getState(r.state)!;
          return `
            <div style="font-weight:600;font-size:13px;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
              <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${r.color};"></span>
              ${r.state} · Priority Score: ${fmt(r.score)}
            </div>
            <div style="font-size:11px;color:#333;margin-bottom:6px;">
              <b>Strategic Archetype:</b> ${r.archetype}
            </div>
            <div style="font-size:11px;color:#555;border-top:1px solid #eee;padding-top:4px;margin-top:4px;">
              <div>• Unemployment (E): ${fmt(st.E_raw)}%</div>
              <div>• Training Provision Shortfall (T): ${fmt(st.T_shortfall, 1)} pp</div>
              <div>• Digital Shortfall (D): ${fmt(st.D_raw, 1)} pp</div>
              <div>• Agriculture LQ: ${fmt(st.lqAgriculture, 2)}</div>
            </div>
            <div style="font-size:10px;color:#737373;margin-top:6px;font-style:italic;">
              Click to select state in explorer
            </div>
          `;
        },
      },
      xAxis: {
        type: "value",
        max: 100,
        name: "Baseline Priority Score (0–100, higher = more urgent)",
        nameLocation: "middle",
        nameGap: 20,
        ...axisStyle,
      },
      yAxis: {
        type: "category",
        data: cats,
        inverse: true,
        ...axisStyle,
        axisLabel: {
          ...axisStyle.axisLabel,
          color: CHART.text,
          formatter: (v: string) => {
            const isSel = selected && v.endsWith(` ${selected}`);
            return isSel ? `{b|${v}}` : v;
          },
          rich: {
            b: { fontWeight: "bold", color: "#000000", fontSize: 11 },
          },
        },
      },
      series: [
        {
          type: "bar",
          barWidth: "62%",
          data: rows.map((r) => ({
            value: r.score,
            state: r.state,
            itemStyle: {
              color: r.color,
              ...hi(r),
            },
          })),
          label: {
            show: true,
            position: "right",
            color: CHART.text,
            fontSize: 10,
            formatter: (p: { value: number }) => fmt(p.value),
          },
        },
      ],
    };
  }, [rows, selected]);

  return (
    <ChartCard
      title="Priority-to-Intervention Matrix Map (2025)"
      subtitle="States ordered from highest to lowest baseline priority score; bar color shows programmatically assigned strategic intervention archetype. Source: Notebook Decision Layer (Cell 231)."
      footnote={
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-2">
            {Object.entries(ARCHETYPE_CONFIG).map(([name, cfg]) => (
              <span key={name} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-3 w-3 rounded-sm border border-black/20"
                  style={{ background: cfg.color }}
                />
                <span className="font-medium text-ink">{cfg.short}</span>
                <span className="text-[11px] text-ink-3">({archetypeCounts[name] ?? 0} states)</span>
              </span>
            ))}
          </div>
          <p className="text-[11px] text-ink-3">
            Click any bar to inspect state constraints and specific program validation steps. Decision logic is hierarchical: Digital access &gt; Agrarian wage trap &gt; Training pipeline deficit &gt; Graduate linkage fallback.
          </p>
        </div>
      }
      table={{
        data: rows,
        rowKey: (r) => r.state,
        filename: "priority_to_intervention_matrix_2025",
        highlight: selected,
        columns: [
          { key: "state", header: "State", value: (r) => r.state },
          { key: "score", header: "Priority Score", value: (r) => r.score, align: "right" },
          { key: "arch", header: "Assigned Archetype", value: (r) => r.archetype },
          { key: "cond", header: "Trigger Condition", value: (r) => r.condition },
        ],
      }}
    >
      <EChart
        option={option}
        height={480}
        ariaLabel="Priority-to-Intervention Matrix Map: horizontal bar chart showing all 16 states ordered by priority score and colored by strategic intervention archetype."
        onClick={(p) => {
          const r = rows[p.dataIndex!];
          if (r) onSelect(r.state);
        }}
      />
    </ChartCard>
  );
}

/**
 * Item B: Dual-Axis Structural Gap Chart
 * Mirrors Notebook Cell 222 (Figure 1) comparing the Aggregate Structural Structural Gap Index (0–100)
 * against the official state unemployment rate (%).
 */
export function DualAxisStructuralGapChart({
  selected,
  onSelect,
}: {
  selected: string | null;
  onSelect: (state: string) => void;
}) {
  const data = useMemo(() => computeStructuralGapData(STATES), []);

  const option = useMemo<EOption>(() => {
    const cats = data.map((d) => d.state);
    const hi = (d: StructuralGapDataPoint) =>
      d.state === selected
        ? { borderColor: "#000000", borderWidth: 2, shadowBlur: 4, shadowColor: "rgba(0,0,0,0.3)" }
        : {};

    return {
      grid: { left: 50, right: 50, top: 38, bottom: 75 },
      legend: {
        top: 4,
        left: "center",
        textStyle: { color: CHART.muted, fontSize: 11 },
        itemWidth: 12,
        itemHeight: 10,
        data: ["Aggregate Structural Gap Index", "Unemployment Rate (%)"],
      },
      tooltip: {
        ...tooltipStyle,
        trigger: "axis",
        axisPointer: { type: "cross", crossStyle: { color: "#999" } },
        formatter: (params: unknown) => {
          const ps = params as EParams[];
          if (!ps || ps.length === 0) return "";
          const d = data[ps[0].dataIndex!];
          return `
            <div style="font-weight:600;font-size:13px;margin-bottom:4px;">
              ${d.state}
            </div>
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;color:#2B6CB0;font-weight:600;">
              <span style="display:inline-block;width:8px;height:8px;background:#2B6CB0;border-radius:2px;"></span>
              Aggregate Structural Gap Index: ${fmt(d.structuralGapIndex)} / 100
            </div>
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;color:#C0392B;font-weight:600;margin-top:2px;">
              <span style="display:inline-block;width:8px;height:8px;background:#C0392B;border-radius:50%;"></span>
              Unemployment Rate: ${fmt(d.u_rate)}%
            </div>
            <div style="font-size:11px;color:#555;border-top:1px solid #eee;margin-top:6px;padding-top:4px;">
              <div>• Unemployment norm: ${d.u_norm}</div>
              <div>• Upper secondary shortfall: ${fmt(d.completionShortfall)} pp (norm: ${d.shortfall_norm})</div>
              <div>• IPTA per 100k youth: ${fmt(d.iptaPer100k, 2)} (constraint norm: ${d.ipta_norm})</div>
              <div>• Productivity/Wage constraint norm: ${d.wage_norm}</div>
            </div>
            <div style="font-size:10px;color:#737373;margin-top:4px;font-style:italic;">
              Click to select state
            </div>
          `;
        },
      },
      xAxis: {
        type: "category",
        data: cats,
        ...axisStyle,
        axisLabel: {
          ...axisStyle.axisLabel,
          rotate: 45,
          interval: 0,
          color: (value: string) => (selected === value ? "#000000" : CHART.axis),
          fontWeight: (value: string) => (selected === value ? "bold" : "normal"),
        },
      },
      yAxis: [
        {
          ...axisStyle,
          type: "value",
          name: "Structural Gap Index (0–100)",
          min: 0,
          max: 110,
          nameTextStyle: { ...axisStyle.nameTextStyle, color: "#2B6CB0", fontWeight: "bold" },
          axisLabel: { ...axisStyle.axisLabel, color: "#2B6CB0" },
        },
        {
          ...axisStyle,
          type: "value",
          name: "Unemployment Rate (%)",
          min: 0,
          max: 10,
          nameTextStyle: { ...axisStyle.nameTextStyle, color: "#C0392B", fontWeight: "bold" },
          axisLabel: { ...axisStyle.axisLabel, color: "#C0392B" },
          splitLine: { show: false }, // clean secondary axis without double grid lines
        },
      ],
      series: [
        {
          name: "Aggregate Structural Gap Index",
          type: "bar",
          yAxisIndex: 0,
          barWidth: "55%",
          itemStyle: {
            color: "#2B6CB0",
            opacity: 0.85,
            borderRadius: [3, 3, 0, 0],
          },
          data: data.map((d) => ({
            value: d.structuralGapIndex,
            state: d.state,
            itemStyle: hi(d),
          })),
        },
        {
          name: "Unemployment Rate (%)",
          type: "line",
          yAxisIndex: 1,
          symbol: "circle",
          symbolSize: 8,
          lineStyle: {
            width: 2.5,
            color: "#C0392B",
          },
          itemStyle: {
            color: "#C0392B",
          },
          data: data.map((d) => d.u_rate),
        },
      ],
    };
  }, [data, selected]);

  return (
    <ChartCard
      title="State-Level Dual-Axis Comparison of Structural Gap Index vs. Unemployment Rate"
      subtitle="Aggregate Structural Gap Index (0–100, blue bars) vs official state unemployment rate (%, red line). Source: Notebook Supply–Demand & Structural Gap Analysis (Cell 215 & 222)."
      footnote={
        <div className="space-y-1 text-[11px] text-ink-3">
          <p>
            <b>Key Policy Finding:</b> Aggregate Structural Gap Index integrates 4 structural dimensions: unemployment, secondary completion shortfall, tertiary IPTA provision constraint, and wage/productivity friction.
          </p>
          <p>
            States such as <b>Kedah</b>, <b>Sarawak</b>, and <b>Perak</b> face substantial structural friction (Structural Gap Index &gt; 69) even though their headline unemployment rates remain moderate (2.5%–3.5%), proving that single-indicator unemployment targeting fails to capture regional talent pipeline bottlenecks.
          </p>
        </div>
      }
      table={{
        data,
        rowKey: (d) => d.state,
        filename: "structural_structural_gap_vs_unemployment_2025",
        highlight: selected,
        columns: [
          { key: "state", header: "State", value: (d) => d.state },
          { key: "mm", header: "Structural Gap Index (0–100)", value: (d) => d.structuralGapIndex, align: "right" },
          { key: "u", header: "Unemployment Rate (%)", value: (d) => d.u_rate, align: "right" },
          { key: "sf", header: "Completion Shortfall (pp)", value: (d) => d.completionShortfall, align: "right" },
          { key: "ipta", header: "IPTA per 100k Youth", value: (d) => d.iptaPer100k, align: "right" },
          { key: "wage", header: "Productivity Proxy (RM)", value: (d) => d.wageProxy, align: "right" },
        ],
      }}
    >
      <EChart
        option={option}
        height={360}
        ariaLabel="State-Level Dual-Axis Comparison: Aggregate Structural Gap Index (bars) versus official state unemployment rate (line)."
        onClick={(p) => {
          const d = data[p.dataIndex!];
          if (d) onSelect(d.state);
        }}
      />
    </ChartCard>
  );
}
