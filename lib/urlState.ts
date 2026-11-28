"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { SCENARIOS, normaliseWeights, rankStates, rankMap } from "./scoring";
import { NORM_REF, STATES, getState } from "./data";
import type { ScenarioId, Weights } from "./types";

const SCEN_IDS = SCENARIOS.map((s) => s.id);

export function parseWeights(w: string | null): Weights | null {
  if (!w) return null;
  const parts = w.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n) || n < 0) || parts.every((n) => n === 0)) return null;
  return normaliseWeights({ E: parts[0], T: parts[1], D: parts[2] });
}

export const encodeWeights = (w: Weights) => [w.E, w.T, w.D].map((x) => Math.round(x * 100)).join("-");

/** Dashboard state lives in the URL so every view is shareable and back-button friendly. */
export function useDashboard() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const rawState = params.get("state");
  const state = rawState && getState(rawState) ? rawState : null;
  const rawScen = params.get("scenario") as ScenarioId | null;
  const scenarioId: ScenarioId = rawScen && SCEN_IDS.includes(rawScen) ? rawScen : "baseline";
  const wParam = params.get("w");
  const custom = useMemo(() => parseWeights(wParam), [wParam]);
  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const weights = custom ?? scenario.weights;

  const update = useCallback(
    (changes: Record<string, string | null>, mode: "push" | "replace" = "push", path?: string) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(changes)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      const url = `${path ?? pathname}${qs ? `?${qs}` : ""}`;
      if (mode === "push") router.push(url, { scroll: path !== undefined });
      else router.replace(url, { scroll: false });
    },
    [params, pathname, router],
  );

  const scored = useMemo(() => rankStates(STATES, NORM_REF, weights), [weights]);
  const byState = useMemo(() => rankMap(scored), [scored]);

  const hrefFor = useCallback(
    (path: string, extra: Record<string, string | null> = {}) => {
      const next = new URLSearchParams(params.toString());
      next.delete("from");
      for (const [k, v] of Object.entries(extra)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      return `${path}${qs ? `?${qs}` : ""}`;
    },
    [params],
  );

  return {
    state,
    scenarioId,
    scenario,
    custom,
    weights,
    scored,
    byState,
    from: params.get("from"),
    setState: (s: string | null) => update({ state: s }),
    setScenario: (id: ScenarioId) => update({ scenario: id === "baseline" ? null : id, w: null }),
    setCustomWeights: (w: Weights | null) => update({ w: w ? encodeWeights(w) : null }, "replace"),
    reset: () => router.push(pathname, { scroll: false }),
    openIntervention: (s: string) => update({ state: s, from: pathname }, "push", "/intervention"),
    openState: (s: string) => update({ state: s, from: null }, "push", "/state"),
    hrefFor,
  };
}

export type Dashboard = ReturnType<typeof useDashboard>;
