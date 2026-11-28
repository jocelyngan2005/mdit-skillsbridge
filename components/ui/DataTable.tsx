"use client";

import {
  flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState,
} from "@tanstack/react-table";
import { useMemo, useState, type ReactNode } from "react";
import { downloadText, toCsv, type CsvValue } from "@/lib/csv";

export interface Col<T> {
  key: string;
  header: string;
  value: (row: T) => CsvValue;
  cell?: (row: T) => ReactNode;
  align?: "left" | "right" | "center";
  sortable?: boolean;
}

export function DataTable<T>({
  data, columns, filename, rowKey, onRowClick, highlight, searchable, maxHeight = 480, caption, dense,
}: {
  data: T[];
  columns: Col<T>[];
  filename: string;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  highlight?: string | null;
  searchable?: boolean;
  maxHeight?: number;
  caption?: string;
  dense?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState("");

  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        header: c.header,
        accessorFn: (r: T) => c.value(r) ?? null,
        enableSorting: c.sortable !== false,
        sortUndefined: "last",
        cell: (ctx) => (c.cell ? c.cell(ctx.row.original) : String(ctx.getValue() ?? "n/a")),
      })),
    [columns],
  );

  const table = useReactTable({
    data,
    columns: defs,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    globalFilterFn: "includesString",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const exportCsv = () => {
    const rows = table.getRowModel().rows.map((r) => Object.fromEntries(columns.map((c) => [c.header, c.value(r.original)])));
    downloadText(`${filename}.csv`, toCsv(rows, columns.map((c) => c.header)));
  };

  const pad = dense ? "px-2 py-1" : "px-3 py-2";
  const alignCls = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");

  return (
    <div>
      <div className="no-print mb-2 flex items-center justify-between gap-2">
        {searchable ? (
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter rows…"
            aria-label="Filter rows"
            className="w-56 rounded-md border border-neutral-300 px-2 py-1 text-xs"
          />
        ) : (
          <span />
        )}
        <button type="button" onClick={exportCsv} className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:border-black">
          Download CSV
        </button>
      </div>
      <div className="overflow-auto rounded-md border border-line" style={{ maxHeight }}>
        <table className="w-full border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="sticky top-0 z-10 bg-white">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line">
                {hg.headers.map((h) => {
                  const col = columns.find((c) => c.key === h.column.id);
                  const sorted = h.column.getIsSorted();
                  return (
                    <th key={h.id} scope="col" aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"} className={`${pad} ${alignCls(col?.align)} whitespace-nowrap text-xs font-semibold text-ink-2`}>
                      {h.column.getCanSort() ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 hover:text-ink">
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          <span aria-hidden className="text-ink-3">{sorted === "asc" ? "↑" : sorted === "desc" ? "↓" : "↕"}</span>
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => {
              const key = rowKey(r.original);
              const isHi = highlight !== undefined && highlight === key;
              return (
                <tr
                  key={r.id}
                  onClick={onRowClick ? () => onRowClick(r.original) : undefined}
                  onKeyDown={onRowClick ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onRowClick(r.original)) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-selected={onRowClick ? isHi : undefined}
                  className={`border-b border-line last:border-b-0 ${onRowClick ? "cursor-pointer hover:bg-neutral-50" : ""} ${isHi ? "bg-neutral-100 font-semibold outline outline-1 -outline-offset-1 outline-black" : ""}`}
                >
                  {r.getVisibleCells().map((c) => {
                    const col = columns.find((x) => x.key === c.column.id);
                    return (
                      <td key={c.id} className={`${pad} ${alignCls(col?.align)} align-top`}>
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            {table.getRowModel().rows.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-6 text-center text-xs text-ink-3">No rows match.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
