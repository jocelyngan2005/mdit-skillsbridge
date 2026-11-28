"use client";

import { BarChart, CustomChart, HeatmapChart, LineChart, ScatterChart } from "echarts/charts";
import {
  AriaComponent, GraphicComponent, GridComponent, LegendComponent, MarkAreaComponent,
  MarkLineComponent, TooltipComponent, VisualMapComponent,
} from "echarts/components";
import * as echarts from "echarts/core";
import { LabelLayout } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";
import { createContext, useContext, useEffect, useRef } from "react";
import { CHART, FONT } from "@/lib/theme";

echarts.use([
  BarChart, LineChart, ScatterChart, HeatmapChart, CustomChart,
  GridComponent, TooltipComponent, LegendComponent, MarkLineComponent, MarkAreaComponent,
  VisualMapComponent, AriaComponent, GraphicComponent, LabelLayout, CanvasRenderer,
]);

export type EOption = echarts.EChartsCoreOption;
export type EParams = { name?: string; seriesName?: string; data?: unknown; value?: unknown; dataIndex?: number; event?: { event?: Event } };

export const ChartRegistry = createContext<((inst: echarts.ECharts | null) => void) | null>(null);

export function EChart({
  option, height = 360, ariaLabel, onClick, onContextMenu,
}: {
  option: EOption;
  height?: number;
  ariaLabel: string;
  onClick?: (p: EParams) => void;
  onContextMenu?: (p: EParams) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const inst = useRef<echarts.ECharts | null>(null);
  const register = useContext(ChartRegistry);
  const clickRef = useRef(onClick);
  const ctxRef = useRef(onContextMenu);

  useEffect(() => {
    clickRef.current = onClick;
    ctxRef.current = onContextMenu;
  });

  useEffect(() => {
    if (!el.current) return;
    const chart = echarts.init(el.current, undefined, { renderer: "canvas" });
    inst.current = chart;
    register?.(chart);
    chart.on("click", (p) => clickRef.current?.(p as EParams));
    chart.on("contextmenu", (p) => {
      if (!ctxRef.current) return;
      (p as EParams).event?.event?.preventDefault();
      ctxRef.current(p as EParams);
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      register?.(null);
      chart.dispose();
      inst.current = null;
    };
  }, [register]);

  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    inst.current?.setOption(
      {
        animation: !reduced,
        animationDuration: 300,
        animationDurationUpdate: 300,
        textStyle: { fontFamily: FONT, color: CHART.text },
        aria: { enabled: true, label: { description: ariaLabel } },
        ...option,
      },
      { notMerge: true },
    );
  }, [option, ariaLabel]);

  return <div ref={el} role="img" aria-label={ariaLabel} style={{ height, width: "100%" }} className="rounded bg-neutral-50/40" />;
}

export const axisStyle = {
  axisLine: { lineStyle: { color: CHART.grid } },
  axisTick: { show: false },
  axisLabel: { color: CHART.axis, fontSize: 11 },
  splitLine: { lineStyle: { color: CHART.grid } },
  nameTextStyle: { color: CHART.muted, fontSize: 11 },
};

export const tooltipStyle = {
  backgroundColor: "#fff",
  borderColor: CHART.grid,
  borderWidth: 1,
  textStyle: { color: CHART.text, fontSize: 12, fontFamily: FONT },
  extraCssText: "box-shadow:none;border-radius:6px;",
};
