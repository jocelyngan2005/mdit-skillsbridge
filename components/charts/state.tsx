"use client";

import { useMemo } from "react";
import { DATA, REF_YEAR, STATE_NAMES } from "@/lib/data";
import { fmt } from "@/lib/format";
import { CHART } from "@/lib/theme";
import type { StateRecord } from "@/lib/types";
import { SECTOR_CHART_TITLE } from "@/lib/copy";
import { ChartCard } from "./ChartCard";
import { EChart, axisStyle, tooltipStyle, type EOption, type EParams } from "./EChart";

const YEARS = Array.from(new Set(DATA.series.employment.map((e) => e.year))).sort();
const covidArea = {
  silent: true,
  itemStyle: { color: CHART.covid },
  label: { show: true, position: "insideTop", color: CHART.axis, fontSize: 10 },
  data: [[{ xAxis: "2020", name: "COVID shock" }, { xAxis: "2021" }]],
};
const legend = { top: 0, textStyle: { color: CHART.muted, fontSize: 11 }, itemWidth: 14, itemHeight: 8 };

export function StateLine({ state }: { state: string }) {
  const rows = useMemo(() => DATA.series.employment.filter((e) => e.state === state).sort((a, b) => a.year - b.year), [state]);
  const option = useMemo<EOption>(() => ({
    grid: { left: 44, right: 20, top: 32, bottom: 28 },
    legend,
    tooltip: {
      ...tooltipStyle, trigger: "axis",
      formatter: (ps: EParams[]) => {
        const r = rows[ps[0].dataIndex!];
        const gap = r.u_rate !== null && r.nat_u_rate !== null ? r.u_rate - r.nat_u_rate : null;
        return `<b>${r.year}</b><br/>${state}: ${fmt(r.u_rate)}%<br/>Malaysia: ${fmt(r.nat_u_rate)}%<br/>Gap: ${gap === null ? "n/a" : `${gap >= 0 ? "+" : ""}${fmt(gap)} pp`}`;
      },
    },
    xAxis: { type: "category", data: rows.map((r) => String(r.year)), boundaryGap: false, ...axisStyle },
    yAxis: { type: "value", name: "%", ...axisStyle, scale: true },
    series: [
      { name: state, type: "line", data: rows.map((r) => r.u_rate), symbolSize: 6, lineStyle: { width: 2.5, color: CHART.state }, itemStyle: { color: CHART.state }, markArea: covidArea },
      { name: "Malaysia", type: "line", data: rows.map((r) => r.nat_u_rate), symbolSize: 4, lineStyle: { type: "dashed", color: CHART.benchmark }, itemStyle: { color: CHART.benchmark } },
    ],
  }), [rows, state]);
  return (
    <ChartCard
      title={`${state} vs Malaysia — unemployment rate (all ages)`}
      subtitle="Annual unemployment rate, %, 2017–2025. Shaded = COVID shock (2020–2021). Source: DOSM LFS (lfs_state_sex, lfs_year)."
      info="E_s"
      table={{
        data: rows, rowKey: (r) => String(r.year), filename: `unemployment_${state}`,
        columns: [
          { key: "year", header: "Year", value: (r) => r.year },
          { key: "s", header: `${state} (%)`, value: (r) => r.u_rate, align: "right" },
          { key: "n", header: "Malaysia (%)", value: (r) => r.nat_u_rate, align: "right" },
          { key: "g", header: "Gap (pp)", value: (r) => (r.u_rate !== null && r.nat_u_rate !== null ? Number((r.u_rate - r.nat_u_rate).toFixed(1)) : null), align: "right" },
        ],
      }}
    >
      <EChart option={option} height={280} ariaLabel={`Line chart of ${state} unemployment rate versus Malaysia, 2017 to 2025.`} />
    </ChartCard>
  );
}

export function YearHeatmap({ selected, onSelect }: { selected: string; onSelect: (s: string) => void }) {
  const states = STATE_NAMES;
  const option = useMemo<EOption>(() => {
    const vals = DATA.series.employment.filter((e) => e.u_rate !== null);
    const max = Math.max(...vals.map((v) => v.u_rate!));
    return {
      grid: { left: 130, right: 70, top: 8, bottom: 28 },
      tooltip: { ...tooltipStyle, formatter: (p: EParams) => { const v = p.value as [number, number, number]; return `${states[v[1]]} ${YEARS[v[0]]}: ${fmt(v[2])}%`; } },
      xAxis: { type: "category", data: YEARS.map(String), ...axisStyle, splitArea: { show: false } },
      yAxis: {
        type: "category", data: states, inverse: true, ...axisStyle,
        axisLabel: { ...axisStyle.axisLabel, color: CHART.text, formatter: (v: string) => (v === selected ? `{b|▶ ${v}}` : v), rich: { b: { fontWeight: "bold", fontSize: 11, color: CHART.text } } },
      },
      visualMap: { min: 0, max: Math.ceil(max), calculable: false, orient: "vertical", right: 0, top: "middle", itemHeight: 140, inRange: { color: CHART.seqRed }, textStyle: { color: CHART.axis, fontSize: 10 }, text: ["%", ""] },
      series: [{
        type: "heatmap",
        data: vals.map((v) => ({
          value: [YEARS.indexOf(v.year), states.indexOf(v.state), v.u_rate],
          ...(v.state === selected ? { itemStyle: { borderColor: CHART.selected, borderWidth: 2 } } : {}),
        })),
        label: { show: true, fontSize: 10, color: CHART.text, formatter: (p: EParams) => fmt((p.value as number[])[2]) },
        itemStyle: { borderColor: "#fff", borderWidth: 1 },
      }],
    };
  }, [selected, states]);
  const tableRows = states.map((s) => ({ state: s, ...Object.fromEntries(YEARS.map((y) => [y, DATA.series.employment.find((e) => e.state === s && e.year === y)?.u_rate ?? null])) }));
  return (
    <ChartCard
      title="Unemployment rate (all ages) — all states by year"
      subtitle="Cell = annual unemployment rate, %, 2017–2025. Not filtered by the state slicer; selected state outlined. Click a row to select."
      info="E_s"
      table={{
        data: tableRows, rowKey: (r) => r.state, filename: "unemployment_heatmap", highlight: selected,
        columns: [{ key: "state", header: "State", value: (r) => r.state }, ...YEARS.map((y) => ({ key: String(y), header: String(y), value: (r: Record<string, unknown>) => r[y] as number | null, align: "right" as const }))],
      }}
    >
      <EChart
        option={option} height={470}
        ariaLabel="Heatmap of unemployment rate by state and year, 2017 to 2025."
        onClick={(p) => { const v = p.value as number[] | undefined; if (v) onSelect(states[v[1]]); }}
      />
    </ChartCard>
  );
}

export function CompletionLine({ state }: { state: string }) {
  const rows = useMemo(() => DATA.series.training.filter((t) => t.state === state).sort((a, b) => a.year - b.year), [state]);
  const over = rows.filter((r) => (r.upper ?? 0) > 100 || (r.lower ?? 0) > 100);
  const option = useMemo<EOption>(() => ({
    grid: { left: 44, right: 16, top: 32, bottom: 28 },
    legend,
    tooltip: { ...tooltipStyle, trigger: "axis" },
    xAxis: { type: "category", data: rows.map((r) => String(r.year)), boundaryGap: false, ...axisStyle },
    yAxis: { type: "value", name: "%", scale: true, ...axisStyle },
    series: [
      { name: "Upper secondary", type: "line", data: rows.map((r) => r.upper), lineStyle: { color: CHART.state, width: 2 }, itemStyle: { color: CHART.state }, markLine: { silent: true, symbol: "none", lineStyle: { color: CHART.benchmark, type: "dotted" }, label: { formatter: "100%", fontSize: 10, color: CHART.axis }, data: [{ yAxis: 100 }] } },
      { name: "Lower secondary", type: "line", data: rows.map((r) => r.lower), lineStyle: { color: CHART.accent, width: 2 }, itemStyle: { color: CHART.accent } },
    ],
  }), [rows]);
  return (
    <ChartCard
      title="Training context — secondary completion"
      subtitle="Completion rate, %, 2016–2025. Source: MOE completion_school_state."
      info="completion_shortfall"
      footnote={over.length ? `Values over 100% in ${over.map((o) => o.year).join(", ")} reflect the measurement method; capped at 100 in the shortfall.` : "Values over 100% would be capped at 100 in the shortfall."}
      table={{
        data: rows, rowKey: (r) => String(r.year), filename: `completion_${state}`,
        columns: [
          { key: "y", header: "Year", value: (r) => r.year },
          { key: "u", header: "Upper secondary (%)", value: (r) => r.upper, align: "right" },
          { key: "l", header: "Lower secondary (%)", value: (r) => r.lower, align: "right" },
          { key: "s", header: "Upper shortfall (pp, capped)", value: (r) => r.upperShortfall, align: "right" },
          { key: "o", header: "Over 100", value: (r) => (r.over100 ? "Yes" : "No") },
        ],
      }}
    >
      <EChart option={option} height={240} ariaLabel={`Line chart of upper and lower secondary completion in ${state}.`} />
    </ChartCard>
  );
}

export function DigitalLine({ state, fullyUrban }: { state: string; fullyUrban: boolean }) {
  const rows = useMemo(() => DATA.series.digital.filter((t) => t.state === state).sort((a, b) => a.year - b.year), [state]);
  const option = useMemo<EOption>(() => ({
    grid: { left: 44, right: 16, top: 32, bottom: 28 },
    legend,
    tooltip: { ...tooltipStyle, trigger: "axis" },
    xAxis: { type: "category", data: rows.map((r) => String(r.year)), boundaryGap: false, ...axisStyle },
    yAxis: { type: "value", name: "%", scale: true, max: 100, ...axisStyle },
    series: [
      { name: "Urban", type: "line", data: rows.map((r) => r.urban), lineStyle: { color: CHART.state, width: 2 }, itemStyle: { color: CHART.state } },
      ...(fullyUrban ? [] : [{ name: "Rural", type: "line", data: rows.map((r) => r.rural), lineStyle: { color: CHART.accent, width: 2 }, itemStyle: { color: CHART.accent } }]),
      { name: "Malaysia overall", type: "line", data: rows.map((r) => DATA.national.find((n) => n.year === r.year)?.hh ?? null), lineStyle: { color: CHART.benchmark, type: "dashed" }, itemStyle: { color: CHART.benchmark }, symbolSize: 3 },
    ],
  }), [rows, fullyUrban]);
  return (
    <ChartCard
      title="Digital context — household internet access"
      subtitle="Households with internet access, % by stratum, 2019–2025. Source: DOSM hh_access_internet."
      info="hh_access"
      footnote={fullyUrban ? "Rural strata not published — fully urban territory. Urban value used for the lowest stratum." : "Access ≠ speed, affordability or reliability."}
      table={{
        data: rows, rowKey: (r) => String(r.year), filename: `digital_${state}`,
        columns: [
          { key: "y", header: "Year", value: (r) => r.year },
          { key: "u", header: "Urban (%)", value: (r) => r.urban, align: "right" },
          { key: "r", header: "Rural (%)", value: (r) => r.rural, cell: (r) => (fullyUrban ? "Not published" : fmt(r.rural)), align: "right" },
          { key: "l", header: "Lowest stratum (%)", value: (r) => r.lowest, align: "right" },
        ],
      }}
    >
      <EChart option={option} height={240} ariaLabel={`Line chart of urban and rural household internet access in ${state}.`} />
    </ChartCard>
  );
}

export function SectorBar({ s }: { s: StateRecord }) {
  const rows = useMemo(() => [...s.sectors].sort((a, b) => (b.share ?? -1) - (a.share ?? -1)), [s]);
  const option = useMemo<EOption>(() => ({
    grid: { left: 130, right: 48, top: 8, bottom: 28 },
    tooltip: { ...tooltipStyle, formatter: (p: EParams) => { const r = rows[p.dataIndex!]; return `<b>${r.label}</b><br/>Share: ${fmt(r.share)}%<br/>LQ: ${fmt(r.lq, 2)} (${(r.lq ?? 0) > 1 ? "more" : "less"} concentrated than 16-state average)<br/>CAGR 2017–25: ${fmt(r.cagr)}%`; } },
    xAxis: { type: "value", name: "% of state GDP", nameLocation: "middle", nameGap: 22, ...axisStyle },
    yAxis: { type: "category", data: rows.map((r) => r.label), inverse: true, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, color: CHART.text } },
    series: [{
      type: "bar", barWidth: "60%", data: rows.map((r) => ({ value: r.share, itemStyle: { color: (r.lq ?? 0) > 1 ? CHART.state : CHART.benchmark } })),
      label: { show: true, position: "right", fontSize: 10, color: CHART.text, formatter: (p: EParams) => `${fmt(p.value as number)}% · LQ ${fmt(rows[p.dataIndex!].lq, 2)}` },
    }],
  }), [rows]);
  return (
    <ChartCard
      title={SECTOR_CHART_TITLE}
      subtitle={`Sector share of real GDP, ${REF_YEAR}. Dark = LQ > 1 (more concentrated than the 16-state average). Source: DOSM gdp_state_real_supply.`}
      info="lq"
      table={{
        data: rows, rowKey: (r) => r.code, filename: `sectors_${s.state}`,
        columns: [
          { key: "l", header: "Sector", value: (r) => r.label },
          { key: "s", header: "Share (%)", value: (r) => r.share, align: "right" },
          { key: "q", header: "LQ", value: (r) => r.lq, align: "right" },
          { key: "c", header: "CAGR (%)", value: (r) => r.cagr, align: "right" },
        ],
      }}
    >
      <EChart option={option} height={240} ariaLabel={`Bar chart of sector shares of GDP for ${s.state}.`} />
    </ChartCard>
  );
}

export function YouthPopulation({ state }: { state: string }) {
  const rows = useMemo(() => DATA.series.population.filter((p) => p.state === state).sort((a, b) => a.year - b.year), [state]);
  const option = useMemo<EOption>(() => {
    const cats = rows.map((r) => String(r.year));
    const pre = rows.map((r) => (r.basis.startsWith("pre") ? r.youth : null));
    const post = rows.map((r) => (r.basis.startsWith("pre") ? null : r.youth));
    return {
      grid: { left: 64, right: 16, top: 32, bottom: 28 },
      legend,
      tooltip: { ...tooltipStyle, trigger: "axis" },
      xAxis: { type: "category", data: cats, boundaryGap: false, ...axisStyle },
      yAxis: { type: "value", name: "persons 15–24", scale: true, ...axisStyle, axisLabel: { ...axisStyle.axisLabel, formatter: (v: number) => `${fmt(v / 1000, 0)}k` } },
      series: [
        { name: "Pre-Census-2020 basis", type: "line", data: pre, connectNulls: false, lineStyle: { color: CHART.benchmark, width: 2 }, itemStyle: { color: CHART.benchmark } },
        {
          name: "Census-2020 basis", type: "line", data: post, connectNulls: false, lineStyle: { color: CHART.state, width: 2 }, itemStyle: { color: CHART.state },
          markLine: { silent: true, symbol: "none", lineStyle: { color: CHART.axis, type: "dashed" }, label: { formatter: "Series break", fontSize: 10, color: CHART.axis }, data: [{ xAxis: "2020" }] },
        },
      ],
    };
  }, [rows]);
  return (
    <ChartCard
      title="Youth population (15–24) context"
      subtitle="Persons aged 15–24, 2017–2025. Lines are not joined across the Census-2020 series break. Source: DOSM population_state."
      info="pop_15_24"
      table={{
        data: rows, rowKey: (r) => String(r.year), filename: `youth_population_${state}`,
        columns: [
          { key: "y", header: "Year", value: (r) => r.year },
          { key: "p", header: "Youth 15–24", value: (r) => r.youth, align: "right" },
          { key: "s", header: "Youth share (%)", value: (r) => r.youthShare, align: "right" },
          { key: "b", header: "Series basis", value: (r) => r.basis },
        ],
      }}
    >
      <EChart option={option} height={220} ariaLabel={`Line chart of youth population in ${state} with a series break at 2020.`} />
    </ChartCard>
  );
}
