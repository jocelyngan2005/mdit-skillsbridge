// Colour is reserved for data marks. Only chart components import from this file.
export const CHART = {
  band: { High: "#C0392B", Medium: "#E0A030", Lower: "#9CA3AF" },
  onBand: { High: "#FFFFFF", Medium: "#111111", Lower: "#111111" },
  state: "#1F2937",
  accent: "#2563EB",
  benchmark: "#9CA3AF",
  covid: "rgba(0,0,0,0.06)",
  grid: "#E5E5E5",
  axis: "#737373",
  text: "#111111",
  muted: "#525252",
  faint: "#D4D4D4",
  selected: "#000000",
  paper: "#FFFFFF",
  // three shades of one hue for E/T/D contributions
  contrib: { E: "#1E3A8A", T: "#3B82F6", D: "#93C5FD" },
  seqRed: ["#F5F5F5", "#FDE2DF", "#F5B7B1", "#E6776B", "#C0392B", "#7B241C"],
  seqBlue: ["#F5F5F5", "#DBEAFE", "#93C5FD", "#3B82F6", "#1D4ED8", "#1E3A8A"],
  // Okabe-Ito, colour-blind safe
  categorical: ["#E69F00", "#56B4E9", "#009E73", "#F0E442", "#0072B2", "#D55E00", "#CC79A7"],
} as const;

export const FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
