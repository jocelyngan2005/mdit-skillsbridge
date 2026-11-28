export const fmt = (v: number | null | undefined, d = 1) =>
  v === null || v === undefined || !Number.isFinite(v) ? "n/a" : v.toLocaleString("en-MY", { minimumFractionDigits: d, maximumFractionDigits: d });

export const signed = (v: number, d = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v), d)}`;

export const int = (v: number | null | undefined) => fmt(v, 0);
