"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PriorityInterventionMatrix, DualAxisStructuralGapChart } from "@/components/charts/decision";
import { DataTable } from "@/components/ui/DataTable";
import {
  Button, Callout, Card, EvidenceBadge, LowReliabilityTag, NotPublishedTag, PageHeader, PriorityBadge, SectionTitle, Tag,
} from "@/components/ui/primitives";
import { bandForRank } from "@/lib/bands";
import { CURRICULUM_SAFEGUARD, SCOPE, SECTOR_TABLE_TITLE } from "@/lib/copy";
import { downloadText, toCsv } from "@/lib/csv";
import { NATIONAL_2025, SCENARIO_RANKS, STATES, getState } from "@/lib/data";
import { decide } from "@/lib/evidence";
import { fmt } from "@/lib/format";
import { RULES_NOTE, evaluateRules, ruleById, ruleContext, type RuleId } from "@/lib/rules";
import { SCENARIOS } from "@/lib/scoring";
import { explanation, missingEvidence } from "@/lib/templates";
import { CHART } from "@/lib/theme";
import { useDashboard } from "@/lib/urlState";

const CTX = ruleContext(STATES);
const WORKFLOW = ["Review priorities", "Inspect evidence", "Select pathway", "Validate with stakeholders", "Assess cost, feasibility & equity", "Record decision", "Monitor"];

export default function InterventionExplorer() {
  const d = useDashboard();
  const router = useRouter();
  const name = d.state ?? d.scored[0].state;
  const s = getState(name)!;
  const sc = d.byState[name];
  const band = bandForRank(sc.rank);
  const dec = useMemo(() => decide(s, CTX), [s]);
  const head = ruleById(dec.headline);
  const prim = ruleById(dec.primary);
  const scenarioLabel = d.custom ? "custom weights" : d.scenario.label;
  const missing = missingEvidence(s);
  const gap = s.u_rate - (NATIONAL_2025.u_rate ?? 0);
  const firedText = dec.results.filter((r) => r.fired && r.id !== "fallback").map((r) => `${ruleById(r.id).label}: ${r.details.join("; ")}`);

  const goBack = () => {
    if (d.from && window.history.length > 1) router.back();
    else router.push(d.hrefFor(d.from ?? "/overview"));
  };

  const exportMd = () => {
    const md = [
      `# SkillsBridge MY — Intervention card: ${name}`,
      ``,
      `- Priority band: ${band} (rank ${sc.rank} of 16, ${scenarioLabel})`,
      `- Investigate: ${head.pathway}${dec.headline === "sparse" ? ` (underlying rule: ${prim.pathway})` : ""}`,
      `- Evidence strength: ${dec.evidence.strength} (${dec.evidence.points}/8)`,
      `- Responsible agency type: ${head.agency}`,
      `- Recommended next validation step: ${head.nextStep}`,
      ``,
      `## Evidence`,
      `- Unemployment rate (all ages) 2025: ${fmt(s.u_rate)}% (${gap >= 0 ? "+" : ""}${fmt(gap)} pp vs Malaysia)`,
      `- IPTA per 100k youth (observed training provision proxy): ${fmt(s.T_ipta, 2)}`,
      `- Household internet access, lowest stratum: ${fmt(s.hhLowest)}%`,
      ``,
      `## Triggered rules`,
      ...(firedText.length ? firedText.map((t) => `- ${t}`) : ["- None (fallback)"]),
      ``,
      `## Evidence checklist`,
      ...dec.evidence.criteria.map((c) => `- ${c.name}: ${c.result} — ${c.reason}`),
      ``,
      `## Assumptions & limitations`,
      `- ${head.limitation}`,
      `- Rule thresholds are policy assumptions, not validated cut-offs.`,
      ``,
      `## Missing evidence`,
      ...missing.map((m) => `- ${m}`),
      ``,
      `_${explanation(s, sc, scenarioLabel)}_`,
      ``,
      `${SCOPE.intervention}`,
    ].join("\n");
    downloadText(`intervention_card_${name.replace(/\W+/g, "_")}.md`, md, "text/markdown;charset=utf-8");
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <Button onClick={goBack}>← Back{d.from ? "" : " to overview"}</Button>
      </div>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{name} — Intervention Explorer</span>}
        scope={SCOPE.intervention}
        right={<div className="no-print flex gap-2"><Button onClick={exportMd}>Download card (Markdown)</Button><Button onClick={() => window.print()}>Print / PDF</Button></div>}
      />
      <p className="-mt-3 text-sm text-ink-2">What should agencies investigate doing?</p>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge band={band} rank={sc.rank} />
            <EvidenceBadge evidence={dec.evidence} />
            {s.lowReliability && <LowReliabilityTag />}
            {s.ruralNotPublished && <NotPublishedTag />}
            {s.lowReliability && dec.primary === "training" && <Tag>Small-population artefact possible</Tag>}
          </div>
          <p className="mt-4 text-xs font-medium uppercase tracking-wide text-ink-3">Recommended investigation pathway</p>
          <p className="mt-1 text-xl font-semibold">Investigate: {head.pathway}</p>
          {dec.headline === "sparse" && (
            <p className="mt-1 text-sm text-ink-2">Underlying rule (shown for transparency): <b>{prim.label}</b> — {prim.pathway}. Evidence strength is Limited, so data collection is the headline.</p>
          )}
          <p className="mt-4 text-sm leading-relaxed text-ink-2">{explanation(s, sc, scenarioLabel)}</p>
          <p className="mt-1 text-[11px] text-ink-3">Template-generated.</p>
        </Card>
        <Card className="xl:col-span-5">
          <SectionTitle>Scenario context</SectionTitle>
          <p className="text-sm text-ink-2">
            Under the published scenarios this state is ranked{" "}
            {SCENARIOS.map((x, i) => (
              <span key={x.id}>{i > 0 && (i === SCENARIOS.length - 1 ? " and " : ", ")}<b>{SCENARIO_RANKS[x.id][name].rank}</b> ({x.label})</span>
            ))}.
          </p>
          <a href={d.hrefFor("/robustness")} className="mt-2 inline-block text-xs underline underline-offset-2">Priority Robustness →</a>
          <div className="mt-5">
            <SectionTitle>Agency workflow</SectionTitle>
            <ol className="space-y-1 text-xs">
              {WORKFLOW.map((w, i) => (
                <li key={w} className={`flex items-center gap-2 ${i === 2 ? "font-semibold text-ink" : "text-ink-2"}`} aria-current={i === 2 ? "step" : undefined}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] ${i === 2 ? "border-black bg-black text-white" : "border-neutral-300"}`}>{i + 1}</span>
                  {w}{i === 2 && " — you are here"}
                </li>
              ))}
            </ol>
            <p className="mt-2 text-[11px] text-ink-3">Informational only.</p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <PriorityInterventionMatrix selected={name} onSelect={d.setState} />
        </div>
        <div className="xl:col-span-5 space-y-4">
          <Card><PortfolioMatrix selected={name} onSelect={d.setState} byState={d.byState} /></Card>
          <Card><ThresholdSensitivity /></Card>
        </div>
      </div>

      <DualAxisStructuralGapChart selected={name} onSelect={d.setState} />

      <Card>
        <SectionTitle>Intervention details & constraints — {name}</SectionTitle>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm md:grid-cols-2">
          <Field n={1} label="Unemployment rate (all ages), 2025">{fmt(s.u_rate)}% ({gap >= 0 ? "▲" : "▼"} {fmt(Math.abs(gap))} pp {gap >= 0 ? "above" : "below"} Malaysia {fmt(NATIONAL_2025.u_rate)}%)</Field>
          <Field n={2} label="IPTA per 100k youth (observed training provision proxy)">{fmt(s.T_ipta, 2)}{(s.nIpta ?? 0) === 0 && " — 0 IPTA located in state"}</Field>
          <Field n={3} label="Household internet access, lowest stratum">{fmt(s.hhLowest)}%{s.ruralNotPublished && " (urban only — rural not published)"}</Field>
          <Field n={4} label="Triggered rules">{firedText.length ? <ul className="list-disc pl-4">{firedText.map((t) => <li key={t}>{t}</li>)}</ul> : "None of rules 1–3 — fallback applies"}</Field>
          <Field n={5} label="Evidence strength"><span className="inline-flex items-center gap-2">{dec.evidence.strength} ({dec.evidence.points}/8) <EvidenceBadge evidence={dec.evidence} align="right" /></span></Field>
          <Field n={6} label="Key limitations"><ul className="list-disc pl-4"><li>{prim.limitation}</li>{dec.evidence.criteria.filter((c) => c.result !== "Pass").map((c) => <li key={c.name}>{c.reason}</li>)}</ul></Field>
          <Field n={7} label="Recommended next validation step">{head.nextStep}</Field>
          <Field n={8} label="Responsible agency type">{head.agency}</Field>
        </dl>
      </Card>

      {(dec.primary === "fallback" || dec.primary === "training") && <Callout title="Safeguard">{CURRICULUM_SAFEGUARD}</Callout>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <SectionTitle>Rule evaluation (all rules)</SectionTitle>
          <DataTable
            data={[...dec.results, { id: "sparse" as RuleId, fired: dec.evidence.strength === "Limited", details: [`Evidence strength ${dec.evidence.strength}`] }]}
            rowKey={(r) => r.id} filename={`rules_${name}`} highlight={dec.headline} dense
            columns={[
              { key: "o", header: "#", value: (r) => ruleById(r.id).order, align: "right" },
              { key: "r", header: "Rule", value: (r) => ruleById(r.id).label },
              { key: "c", header: "Condition", value: (r) => ruleById(r.id).condition },
              { key: "v", header: "Value vs threshold", value: (r) => r.details.join("; "), cell: (r) => <ul className="list-none">{r.details.map((x) => <li key={x}>{x}</li>)}</ul> },
              { key: "f", header: "Fired", value: (r) => (r.fired ? "Yes" : "No") },
              { key: "h", header: "Headline", value: (r) => (r.id === dec.headline ? "Yes" : ""), cell: (r) => (r.id === dec.headline ? <b>Headline</b> : "") },
            ]}
          />
          <p className="mt-2 text-[11px] text-ink-3">{RULES_NOTE}</p>
        </Card>
        <Card className="xl:col-span-5">
          <SectionTitle>Missing evidence</SectionTitle>
          <ul className="list-disc space-y-1 pl-4 text-sm text-ink-2">
            {missing.map((m) => <li key={m}>{m}</li>)}
          </ul>
        </Card>
      </div>

      <Card>
        <SectionTitle info="lq">{SECTOR_TABLE_TITLE}</SectionTitle>
        <DataTable
          data={[...s.sectors].sort((a, b) => (b.share ?? -1) - (a.share ?? -1))}
          rowKey={(r) => r.code} filename={`sector_context_${name}`} dense
          columns={[
            { key: "l", header: "Sector", value: (r) => r.label },
            { key: "s", header: "Share %", value: (r) => r.share, cell: (r) => fmt(r.share), align: "right" },
            {
              key: "q", header: "LQ", value: (r) => r.lq, align: "left",
              cell: (r) => (
                <span className="inline-flex items-center gap-2">
                  <span className="w-10 text-right">{fmt(r.lq, 2)}</span>
                  <span className="relative inline-block h-2 w-24 rounded bg-neutral-100" aria-hidden>
                    <span className="absolute left-0 top-0 h-2 rounded bg-neutral-500" style={{ width: `${Math.min(100, ((r.lq ?? 0) / 2) * 100)}%` }} />
                    <span className="absolute top-[-2px] h-3 w-px bg-black" style={{ left: "50%" }} title="LQ = 1" />
                  </span>
                </span>
              ),
            },
            { key: "c", header: "GDP CAGR 2017–25 %", value: (r) => r.cagr, cell: (r) => fmt(r.cagr), align: "right" },
            { key: "p", header: "Productivity vs national (=100)", value: (r) => r.prodRel, cell: (r) => fmt(r.prodRel, 0), align: "right" },
          ]}
        />
        <p className="mt-2 text-[11px] text-ink-3">LQ marker at 1.0 = 16-state average concentration. Growth and concentration describe economic context; they are not vacancies.</p>
      </Card>

      <Card><DecisionLog state={name} pathway={head.pathway} scenario={scenarioLabel} /></Card>
    </div>
  );
}

function Field({ n, label, children }: { n: number; label: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-line pt-2">
      <dt className="text-xs font-medium text-ink-3">{n}. {label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function PortfolioMatrix({ selected, onSelect, byState }: { selected: string; onSelect: (s: string) => void; byState: ReturnType<typeof useDashboard>["byState"] }) {
  const groups = (["digital", "agrarian", "training", "fallback", "sparse"] as RuleId[]).map((id) => ({
    id,
    states: STATES.filter((s) => decide(s, CTX).headline === id).map((s) => s.state).sort((a, b) => byState[a].rank - byState[b].rank),
  }));
  return (
    <div>
      <SectionTitle>Priority × intervention portfolio</SectionTitle>
      <div className="space-y-2">
        {groups.map((g) => (
          <div key={g.id} className="grid grid-cols-[180px_1fr] items-start gap-3 border-t border-line pt-2 text-xs">
            <span className="font-medium">{ruleById(g.id).pathway}</span>
            <div className="flex flex-wrap gap-1.5">
              {g.states.length === 0 && <span className="text-ink-3">—</span>}
              {g.states.map((st) => {
                const b = bandForRank(byState[st].rank);
                return (
                  <button key={st} type="button" onClick={() => onSelect(st)} aria-pressed={st === selected}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${st === selected ? "border-black font-semibold" : "border-neutral-300"}`}>
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: CHART.band[b] }} />
                    {st} <span className="text-ink-3">{b[0]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-ink-3">Grouped by headline pathway (sparse-evidence guard applied); dot = priority band under the selected scenario.</p>
    </div>
  );
}

function ThresholdSensitivity() {
  const [pct, setPct] = useState(0);
  const changes = useMemo(() => {
    const f = 1 + pct / 100;
    return STATES.map((s) => ({ state: s.state, base: evaluateRules(s, CTX).primary, alt: evaluateRules(s, CTX, f).primary })).filter((x) => x.base !== x.alt);
  }, [pct]);
  return (
    <div>
      <SectionTitle>Threshold sensitivity (exploration only)</SectionTitle>
      <label className="block text-xs">
        <span className="flex justify-between"><span>Scale all rule thresholds</span><b>{pct > 0 ? "+" : ""}{pct}%</b></span>
        <input type="range" min={-20} max={20} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="w-full accent-black" aria-label="Threshold scale percent" />
      </label>
      <p className="mt-2 text-sm">{changes.length === 0 ? "No state changes pathway at this setting." : `${changes.length} state(s) change pathway:`}</p>
      <ul className="mt-1 space-y-0.5 text-xs text-ink-2">
        {changes.map((c) => <li key={c.state}><b className="text-ink">{c.state}</b>: {ruleById(c.base).label} → {ruleById(c.alt).label}</li>)}
      </ul>
      <p className="mt-2 text-[11px] text-ink-3">Read-only. Does not alter published results. Rule thresholds are policy assumptions, not validated cut-offs.</p>
    </div>
  );
}

interface LogEntry { timestamp: string; state: string; scenario: string; pathway: string; decision: string; rationale: string }
const LOG_KEY = "skillsbridge.decisionLog.v1";

function DecisionLog({ state, pathway, scenario }: { state: string; pathway: string; scenario: string }) {
  const [log, setLog] = useState<LogEntry[]>([]);
  const [decision, setDecision] = useState("Proceed to validation");
  const [rationale, setRationale] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LOG_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setLog(JSON.parse(raw) as LogEntry[]);
    } catch {
      /* ignore corrupt local data */
    }
  }, []);

  const save = (next: LogEntry[]) => {
    setLog(next);
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  };

  return (
    <div>
      <SectionTitle right={<Tag>Local demo — not saved on a server</Tag>}>Decision log</SectionTitle>
      <form
        className="grid grid-cols-1 gap-2 md:grid-cols-[200px_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!rationale.trim()) return;
          save([{ timestamp: new Date().toISOString(), state, scenario, pathway, decision, rationale: rationale.trim().slice(0, 1000) }, ...log]);
          setRationale("");
        }}
      >
        <select value={decision} onChange={(e) => setDecision(e.target.value)} aria-label="Decision" className="h-8 rounded-md border border-neutral-300 px-2 text-sm">
          {["Proceed to validation", "Collect more data", "Defer", "Not pursued"].map((o) => <option key={o}>{o}</option>)}
        </select>
        <input value={rationale} onChange={(e) => setRationale(e.target.value)} maxLength={1000} placeholder={`Rationale for ${state}…`} aria-label="Rationale" className="h-8 rounded-md border border-neutral-300 px-2 text-sm" />
        <Button type="submit">Record</Button>
      </form>
      <div className="mt-3">
        {log.length === 0 ? (
          <p className="text-xs text-ink-3">No decisions recorded in this browser.</p>
        ) : (
          <>
            <DataTable
              data={log} rowKey={(r) => r.timestamp} filename="decision_log" dense maxHeight={240}
              columns={[
                { key: "t", header: "Time", value: (r) => r.timestamp.replace("T", " ").slice(0, 16) },
                { key: "s", header: "State", value: (r) => r.state },
                { key: "sc", header: "Scenario", value: (r) => r.scenario },
                { key: "p", header: "Pathway", value: (r) => r.pathway },
                { key: "d", header: "Decision", value: (r) => r.decision },
                { key: "r", header: "Rationale", value: (r) => r.rationale },
              ]}
            />
            <div className="mt-2 flex gap-2">
              <Button onClick={() => downloadText("decision_log.csv", toCsv(log as unknown as Record<string, string>[]))}>Export log CSV</Button>
              <Button onClick={() => { if (confirm("Clear all locally stored decisions?")) save([]); }}>Clear log</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
