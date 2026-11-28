"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { DATA, SCENARIO_RANKS, STATES, STATE_NAMES, REF_YEAR } from "@/lib/data";
import { downloadText, toCsv } from "@/lib/csv";
import { TAGLINE, VERSION } from "@/lib/copy";
import { SCENARIOS } from "@/lib/scoring";
import { useDashboard } from "@/lib/urlState";
import { coverageOf, isCoverageComplete } from "@/lib/evidence";
import { Button, Popover } from "@/components/ui/primitives";

export const PAGES = [
  { n: 1, href: "/overview", label: "Priority Overview" },
  { n: 2, href: "/state", label: "State Evidence" },
  { n: 3, href: "/intervention", label: "Intervention Explorer" },
  { n: 4, href: "/robustness", label: "Priority Robustness" },
  { n: 5, href: "/evidence", label: "Evidence & Accountability" },
];

function downloadAll() {
  const rows = STATES.map((s) => ({
    state: s.state,
    unemployment_rate_all_ages_pct: s.E_raw,
    completion_shortfall_upper_pp: s.T_shortfall,
    ipta_per_100k_youth: s.T_ipta,
    T_s_constraint_raw: s.T_constraint,
    D_s_lowest_strata_shortfall_pp: s.D_raw,
    ...Object.fromEntries(SCENARIOS.flatMap((sc) => [
      [`score_${sc.id}`, SCENARIO_RANKS[sc.id][s.state].score.toFixed(3)],
      [`rank_${sc.id}`, SCENARIO_RANKS[sc.id][s.state].rank],
    ])),
    reliability_flag: s.reliability,
    rural_not_published: s.ruralNotPublished,
  }));
  downloadText(`skillsbridge_state_priorities_${REF_YEAR}.csv`, toCsv(rows));
}

export function TopBar() {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <Link href="/overview" className="text-base font-semibold tracking-tight">SkillsBridge MY</Link>
          <span className="text-xs text-ink-3">{TAGLINE}</span>
        </div>
        <div className="no-print flex items-center gap-2">
          <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] text-ink-2" title={`Data build ${DATA.meta.buildTimestamp}`}>{VERSION}</span>
          <Button onClick={downloadAll}>Download data (CSV)</Button>
        </div>
      </div>
    </header>
  );
}

export function PageNav() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const qs = (() => {
    const p = new URLSearchParams(params.toString());
    p.delete("from");
    const s = p.toString();
    return s ? `?${s}` : "";
  })();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || ["INPUT", "SELECT", "TEXTAREA"].includes(t.tagName) || t.isContentEditable) return;
      const page = PAGES.find((p) => String(p.n) === e.key);
      if (page) router.push(page.href + qs);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, qs]);

  return (
    <nav aria-label="Dashboard pages" className="no-print border-b border-line bg-white">
      <ul className="mx-auto flex max-w-[1440px] gap-1 overflow-x-auto px-6">
        {PAGES.map((p) => {
          const active = pathname.startsWith(p.href);
          return (
            <li key={p.href}>
              <Link
                href={p.href + qs}
                aria-current={active ? "page" : undefined}
                aria-keyshortcuts={String(p.n)}
                className={`block whitespace-nowrap border-b-2 px-3 py-2.5 text-sm ${active ? "border-black font-semibold text-ink" : "border-transparent text-ink-2 hover:text-ink"}`}
              >
                <span className="mr-1 text-ink-3">{p.n}</span>
                {p.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function ControlBar() {
  const d = useDashboard();
  const pathname = usePathname();
  const allowAll = pathname.startsWith("/overview");
  const filtersPage = ["/overview", "/state", "/intervention"].some((p) => pathname.startsWith(p));

  return (
    <div className="no-print sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-5 gap-y-2 px-6 py-2.5">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-ink-3" id="scen-label">Scenario {pathname.startsWith("/robustness") && "(matrix always shows all four)"}</span>
          <div role="radiogroup" aria-labelledby="scen-label" className="inline-flex flex-wrap rounded-md border border-neutral-300 p-0.5">
            {SCENARIOS.map((sc) => {
              const active = !d.custom && sc.id === d.scenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => d.setScenario(sc.id)}
                  className={`rounded px-2.5 py-1 text-left text-xs ${active ? "bg-black text-white" : "text-ink-2 hover:bg-neutral-100"}`}
                >
                  <span className="block font-medium">{sc.label}</span>
                  <span className={`block text-[10px] ${active ? "text-neutral-300" : "text-ink-3"}`}>{sc.short}</span>
                </button>
              );
            })}
          </div>
        </div>
        {d.custom && (
          <span className="rounded border border-black px-2 py-1 text-xs">
            Custom weights {Math.round(d.custom.E * 100)}/{Math.round(d.custom.T * 100)}/{Math.round(d.custom.D * 100)} — not a published scenario
          </span>
        )}
        <label className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-ink-3">State {!filtersPage && "(highlight only)"}</span>
          <select
            value={d.state ?? ""}
            onChange={(e) => d.setState(e.target.value || null)}
            className="h-8 min-w-48 rounded-md border border-neutral-300 bg-white px-2 text-sm"
          >
            {allowAll ? <option value="">All states</option> : <option value="">Top-ranked state (default)</option>}
            {STATE_NAMES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-medium text-ink-3">Reference year</span>
          <Popover
            label="Reference year 2025 (read-only). Why?"
            trigger={<span className="flex h-8 items-center rounded-md border border-neutral-300 bg-neutral-50 px-2 text-sm text-ink-2">{REF_YEAR} ▾</span>}
          >
            Scoring features exist for a single reference year ({REF_YEAR}); the normalisation reference is fixed to the 16-state {REF_YEAR} comparison set. Trend charts on State Evidence show 2017–{REF_YEAR}.
          </Popover>
        </div>
        <div className="ml-auto flex items-end gap-2 self-end">
          {d.state && filtersPage && !pathname.startsWith("/intervention") && (
            <Button onClick={() => d.openIntervention(d.state!)}>Open intervention explorer →</Button>
          )}
          <Button onClick={d.reset}>Reset filters</Button>
        </div>
      </div>
    </div>
  );
}

export function Footer() {
  const complete = STATES.filter((s) => isCoverageComplete(coverageOf(s))).length;
  return (
    <footer className="mt-10 border-t border-line bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-6 py-4 text-xs text-ink-3">
        <span>5 of 5 core inputs available as direct measures for {complete}/16 states. Data build {DATA.meta.buildTimestamp.slice(0, 10)}.</span>
        <span>State-level prioritisation for investigation. Not a forecast. Not district-level.</span>
        <Link href="/evidence" className="text-ink underline underline-offset-2">Evidence & Accountability →</Link>
      </div>
    </footer>
  );
}
