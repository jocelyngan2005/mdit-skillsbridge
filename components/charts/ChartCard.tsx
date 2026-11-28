"use client";

import type { ECharts } from "echarts/core";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { downloadUrl } from "@/lib/csv";
import { DataTable, type Col } from "@/components/ui/DataTable";
import { DefinitionTooltip } from "@/components/ui/primitives";
import { ChartRegistry } from "./EChart";

export function ChartCard<T>({
  title, subtitle, info, footnote, table, children, right, className = "",
}: {
  title: string;
  subtitle: string;
  info?: string;
  footnote?: ReactNode;
  table: { data: T[]; columns: Col<T>[]; rowKey: (r: T) => string; filename: string; highlight?: string | null };
  children: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  const [asTable, setAsTable] = useState(false);
  const chart = useRef<ECharts | null>(null);
  const register = useCallback((i: ECharts | null) => (chart.current = i), []);

  const png = () => {
    const url = chart.current?.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#fff" });
    if (url) downloadUrl(`${table.filename}.png`, url);
  };

  return (
    <section className={`rounded-lg border border-line bg-white p-4 md:p-5 ${className}`} aria-label={title}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-base font-semibold">
            {title}
            {info && <DefinitionTooltip id={info} />}
          </h2>
          <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-1.5">
          {right}
          <button type="button" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)} className={`rounded-md border px-2 py-1 text-xs ${asTable ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"}`}>
            {asTable ? "Show as chart" : "Show as table"}
          </button>
          {!asTable && (
            <button type="button" onClick={png} className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:border-black">
              PNG
            </button>
          )}
        </div>
      </div>
      {asTable ? (
        <DataTable data={table.data} columns={table.columns} rowKey={table.rowKey} filename={table.filename} highlight={table.highlight} dense maxHeight={420} caption={title} />
      ) : (
        <ChartRegistry.Provider value={register}>{children}</ChartRegistry.Provider>
      )}
      {footnote && <div className="mt-2 text-xs text-ink-3">{footnote}</div>}
    </section>
  );
}
