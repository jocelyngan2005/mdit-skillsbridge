"use client";

import { useState } from "react";
import indicators from "@/config/indicators.json";
import sources from "@/config/sources.json";
import { DataTable } from "@/components/ui/DataTable";
import { Button, Callout, Card, PageHeader, SectionTitle, Tag } from "@/components/ui/primitives";
import { BANDS, BAND_NOTE } from "@/lib/bands";
import { EXCLUSIONS, LIMITATIONS, SCOPE, VERSION } from "@/lib/copy";
import { downloadText, toCsv } from "@/lib/csv";
import { DATA, NORM_REF, STATES, getState } from "@/lib/data";
import { CRITERIA_DEFS, EVIDENCE_NOTE, coverageOf, decide } from "@/lib/evidence";
import { fmt } from "@/lib/format";
import { RULES, RULES_NOTE, ruleById, ruleContext } from "@/lib/rules";
import { SCENARIOS } from "@/lib/scoring";
import { useDashboard } from "@/lib/urlState";

const CTX = ruleContext(STATES);

const SDG = [
  { sdg: "SDG 4 — Quality education", contribution: "Surfaces completion shortfalls and observed training provision gaps for investigation.", where: "State Evidence (training panel); Intervention Explorer (training rule)" },
  { sdg: "SDG 8 — Decent work & economic growth", contribution: "Prioritises states with weaker employment outcomes and shows sector opportunity context.", where: "Priority Overview; State Evidence; sector context" },
  { sdg: "SDG 9 — Industry, innovation & infrastructure", contribution: "Flags digital-access constraints in the lowest stratum.", where: "Digital rule; State Evidence (digital panel)" },
  { sdg: "SDG 16 — Strong institutions", contribution: "Transparent rules, provenance, decision audit trail and feedback loop.", where: "Rule evaluation table; source register; decision log; feedback form; reproducibility panel" },
];

const GLOSSARY = [
  ["E_s", "Employment need: state unemployment rate (all ages), min–max normalised over the 16-state 2025 set."],
  ["T_s", "Observed training provision proxy: completion shortfall + 1/(IPTA per 100k youth + 0.1), normalised."],
  ["D_s", "Digital access shortfall: 100 − household internet access in the lowest stratum, normalised."],
  ["LQ", "Location quotient: a sector's share of state GDP ÷ its share across the 16 states. LQ > 1 = more concentrated."],
  ["IPTA", "Institut Pengajian Tinggi Awam — public universities. Counts exclude TVET, Politeknik, Kolej Komuniti and IPG."],
  ["SRU", "Skills-related underemployment (national LFS series; context only)."],
  ["Normalisation", "Min–max scaling to 0–1 using a fixed reference (the 16 states, 2025). Filters never re-normalise."],
  ["Priority band", "High / Medium / Lower assigned from rank under the selected scenario (not from score gaps)."],
  ["Ranking stability", "How consistent ranks are across weight assumptions. Not statistical confidence."],
];

const CHANGELOG = [
  { version: "v1.0", date: DATA.meta.buildTimestamp.slice(0, 10), notes: "First interactive prototype: 5 pages, client-side scoring with notebook parity, rule engine with sparse-evidence guard, evidence checklist, decision log." },
];

const GOVERNANCE = ["Review priorities", "Inspect evidence", "Validate with providers, employers and stakeholders", "Record decision & rationale", "Submit feedback / data corrections → next release"];

function Section({ id, title, children, right }: { id: string; title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <Card>
      <div id={id} className="scroll-mt-32" />
      <SectionTitle right={right}>{title}</SectionTitle>
      {children}
    </Card>
  );
}

export default function Evidence() {
  const d = useDashboard();
  const focus = d.state ?? d.scored[0].state;
  const [step, setStep] = useState(0);
  const parity = DATA.qc.find((q) => q.check.startsWith("App recompute"));
  const decisions = STATES.map((s) => ({ s, dec: decide(s, CTX) }));

  const TOC = [
    ["sources", "Source register"], ["weights", "Weights & thresholds"], ["dictionary", "Indicator dictionary"], ["coverage", "Coverage matrix"],
    ["strength", "Evidence strength"], ["missing", "Missing data"], ["quality", "Data-quality checks"], ["method", "How the score is built"],
    ["repro", "Reproducibility"], ["governance", "Limitations & governance"], ["sdg", "SDG alignment"], ["glossary", "Glossary"],
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Evidence & Accountability" scope={SCOPE.evidence} />
      <p className="-mt-3 text-sm text-ink-2">Can users audit the recommendation?</p>
      <nav aria-label="On this page" className="no-print flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {TOC.map(([id, l]) => <a key={id} href={`#${id}`} className="text-ink-2 underline underline-offset-2 hover:text-ink">{l}</a>)}
      </nav>

      <Section id="sources" title="Data source register">
        <DataTable
          data={sources.sources} rowKey={(r) => r.id} filename="source_register" searchable dense maxHeight={420}
          columns={[
            { key: "p", header: "Publisher", value: (r) => r.publisher },
            { key: "t", header: "Dataset", value: (r) => r.title },
            { key: "f", header: "Files", value: (r) => r.files.join("; "), cell: (r) => <span className="text-xs">{r.files.map((f) => f.split("/").pop()).join(", ")}</span> },
            { key: "rd", header: "Retrieved", value: (r) => r.retrieved },
            { key: "pe", header: "Reference period", value: (r) => r.period },
            { key: "a", header: "Access route", value: (r) => r.access },
            { key: "l", header: "Licence", value: (r) => r.licence },
            { key: "g", header: "Geography", value: (r) => r.geography },
            { key: "po", header: "Population", value: (r) => r.population },
            { key: "u", header: "Unit", value: (r) => r.unit },
            { key: "c", header: "Coverage / missingness", value: (r) => r.coverage },
            { key: "n", header: "Method notes", value: (r) => r.notes },
            { key: "s", header: "Suitability", value: (r) => r.suitability },
          ]}
        />
        <p className="mt-2 text-[11px] text-ink-3">{sources.note}</p>
      </Section>

      <Section id="weights" title="Weights & thresholds">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-semibold">Scenario weights (policy assumptions, not empirically validated)</h3>
            <DataTable
              data={SCENARIOS} rowKey={(r) => r.id} filename="scenario_weights" dense
              columns={[
                { key: "l", header: "Scenario", value: (r) => r.label },
                { key: "e", header: "wE", value: (r) => Number(r.weights.E.toFixed(4)), align: "right" },
                { key: "t", header: "wT", value: (r) => Number(r.weights.T.toFixed(4)), align: "right" },
                { key: "d", header: "wD", value: (r) => Number(r.weights.D.toFixed(4)), align: "right" },
                { key: "s", header: "Sum", value: (r) => Number((r.weights.E + r.weights.T + r.weights.D).toFixed(4)), align: "right" },
                { key: "r", header: "Rationale", value: (r) => r.rationale },
              ]}
            />
            <h3 className="mb-2 mt-4 text-sm font-semibold">Priority bands (rank-based)</h3>
            <DataTable data={BANDS} rowKey={(r) => r.id} filename="band_thresholds" dense columns={[
              { key: "b", header: "Band", value: (r) => r.id },
              { key: "a", header: "From rank", value: (r) => r.minRank, align: "right" },
              { key: "z", header: "To rank", value: (r) => r.maxRank, align: "right" },
            ]} />
            <p className="mt-2 text-[11px] text-ink-3">{BAND_NOTE}</p>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Intervention rules (config/rules.json)</h3>
            <DataTable data={RULES} rowKey={(r) => r.id} filename="intervention_rules" dense columns={[
              { key: "o", header: "#", value: (r) => r.order, align: "right" },
              { key: "l", header: "Rule", value: (r) => r.label },
              { key: "c", header: "Condition", value: (r) => r.condition },
              { key: "p", header: "Pathway", value: (r) => r.pathway },
            ]} />
            <p className="mt-2 text-[11px] text-ink-3">{RULES_NOTE} The wage/productivity median is the 16-state median: RM {fmt(CTX.wageMedian16, 0)} per worker.</p>
            <h3 className="mb-2 mt-4 text-sm font-semibold">Normalisation & formulas</h3>
            <ul className="space-y-1 text-xs text-ink-2">
              <li><b className="text-ink">Normalisation:</b> x_norm = (x − min) / (max − min) over the 16-state 2025 set; reference fixed — filters never re-normalise.</li>
              <li><b className="text-ink">T_s raw:</b> upper-secondary completion shortfall (pp, capped at 100%) + 1 / (IPTA per 100k youth + 0.1).</li>
              <li><b className="text-ink">D_s raw:</b> 100 − household internet access in the lowest stratum (min of urban/rural; urban where rural not published).</li>
              <li><b className="text-ink">Score:</b> 100 × (wE·E_norm + wT·T_norm + wD·D_norm).</li>
              <li><b className="text-ink">Reference values:</b> E {fmt(NORM_REF.E.min)}–{fmt(NORM_REF.E.max)} %; T {fmt(NORM_REF.T.min, 3)}–{fmt(NORM_REF.T.max, 3)}; D {fmt(NORM_REF.D.min)}–{fmt(NORM_REF.D.max)} pp.</li>
            </ul>
          </div>
        </div>
      </Section>

      <Section id="dictionary" title="Indicator dictionary">
        <DataTable
          data={indicators.indicators} rowKey={(r) => r.id} filename="indicator_dictionary" searchable dense maxHeight={420}
          columns={[
            { key: "l", header: "Indicator", value: (r) => r.label },
            { key: "dm", header: "Domain", value: (r) => r.domain },
            { key: "df", header: "Definition", value: (r) => r.definition },
            { key: "u", header: "Unit", value: (r) => r.unit },
            { key: "s", header: "Source", value: (r) => r.source },
            { key: "p", header: "Period", value: (r) => r.period },
            { key: "dr", header: "Direction", value: (r) => r.direction },
            { key: "us", header: "In score?", value: (r) => (r.usedInScore ? "Y" : "N") },
            { key: "c", header: "Caveat", value: (r) => r.caveat },
          ]}
        />
      </Section>

      <Section id="coverage" title="State data coverage matrix">
        <DataTable
          data={STATES.map(coverageOf)} rowKey={(r) => r.state} filename="coverage_matrix" dense highlight={d.state} maxHeight={600}
          columns={[
            { key: "s", header: "State", value: (r) => r.state },
            ...(["Employment", "IPTA", "Shortfall", "Digital", "Economic"] as const).map((k) => ({
              key: k, header: k === "Shortfall" ? "Completion shortfall" : k, align: "center" as const,
              value: (r: ReturnType<typeof coverageOf>) => (r[k] === "urban-only" ? "Partial (urban only)" : r[k] ? "Available" : "Missing"),
              cell: (r: ReturnType<typeof coverageOf>) => (r[k] === "urban-only" ? "◐ Partial" : r[k] ? "✓" : "Missing"),
            })),
            {
              key: "flags", header: "Flags", value: (r) => {
                const s = getState(r.state)!;
                return [s.lowReliability || s.reliability === "low" ? "Low reliability" : s.reliability === "moderate" ? "Moderate reliability" : "", s.ruralNotPublished ? "Rural not published" : "", (s.nIpta ?? 0) === 0 ? "0 IPTA" : ""].filter(Boolean).join("; ");
              },
            },
          ]}
        />
      </Section>

      <Section id="strength" title="Evidence-strength checklist">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-4">
            <dl className="space-y-2 text-xs">
              {CRITERIA_DEFS.map((c) => <div key={c.name}><dt className="font-semibold text-ink">{c.name}</dt><dd className="text-ink-2">{c.definition}</dd></div>)}
            </dl>
            <p className="mt-3 text-[11px] text-ink-3">{EVIDENCE_NOTE}</p>
          </div>
          <div className="xl:col-span-8">
            <DataTable
              data={decisions} rowKey={(r) => r.s.state} filename="evidence_strength" dense highlight={d.state} maxHeight={520}
              columns={[
                { key: "s", header: "State", value: (r) => r.s.state },
                ...CRITERIA_DEFS.map((c) => ({ key: c.name, header: c.name, value: (r: (typeof decisions)[number]) => r.dec.evidence.criteria.find((x) => x.name === c.name)!.result })),
                { key: "pts", header: "Points", value: (r) => r.dec.evidence.points, align: "right" },
                { key: "st", header: "Strength", value: (r) => r.dec.evidence.strength },
                { key: "h", header: "Headline pathway", value: (r) => ruleById(r.dec.headline).pathway },
              ]}
            />
          </div>
        </div>
      </Section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Section id="missing" title="Missing-data table">
          <DataTable data={DATA.gaps} rowKey={(r) => r.dataset + r.scope + r.issue} filename="missing_data" searchable dense maxHeight={420} columns={[
            { key: "d", header: "Dataset", value: (r) => r.dataset },
            { key: "s", header: "State / scope", value: (r) => r.scope },
            { key: "i", header: "Issue", value: (r) => r.issue },
            { key: "h", header: "Handling", value: (r) => r.handling },
          ]} />
        </Section>
        <Section id="quality" title="Data-quality checks">
          <DataTable data={DATA.qc} rowKey={(r) => r.check} filename="quality_checks" dense maxHeight={420} columns={[
            { key: "c", header: "Check", value: (r) => r.check },
            { key: "r", header: "Result", value: (r) => r.result },
            { key: "s", header: "Status", value: (r) => r.status, cell: (r) => <Tag>{r.status}</Tag> },
            { key: "src", header: "Source", value: (r) => r.source },
          ]} />
          <p className="mt-2 text-[11px] text-ink-3">Computed at data build time from the notebook outputs.</p>
        </Section>
      </div>

      <Section id="method" title={`How the score is built — example: ${focus}`}>
        <MethodStepper state={focus} step={step} setStep={setStep} weights={d.weights} scoreLabel={d.custom ? "custom weights" : d.scenario.label} />
      </Section>

      <Section id="repro" title="Reproducibility" right={parity && <Tag>Recompute check: {parity.status} — {parity.result}</Tag>}>
        <p className="mb-3 text-xs text-ink-2">All files are bundled with the app and work offline. Scores are recomputed in the browser and verified against the notebook at build time.</p>
        <div className="flex flex-wrap gap-2">
          {["dashboard.json", "data_manifest.json", "scenarios.json", "thresholds.json", "rules.json", "indicators.json", "sources.json"].map((f) => (
            <a key={f} href={`/data/${f}`} download className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:border-black">{f}</a>
          ))}
        </div>
        <h3 className="mb-2 mt-4 text-sm font-semibold">Input files (data manifest)</h3>
        <DataTable data={DATA.meta.files} rowKey={(r) => r.path} filename="data_manifest" dense maxHeight={320} columns={[
          { key: "p", header: "File", value: (r) => r.path, cell: (r) => r.path.endsWith(".csv") ? <a className="underline underline-offset-2" href={`/data/csv/${r.path.split("/").pop()}`} download>{r.path}</a> : r.path },
          { key: "r", header: "Rows", value: (r) => r.rows, align: "right" },
          { key: "h", header: "SHA-256 (16)", value: (r) => r.sha256, cell: (r) => <code className="text-[11px]">{r.sha256}</code> },
        ]} />
      </Section>

      <Section id="governance" title="Limitations, version & governance">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <div>
            <h3 className="mb-2 text-sm font-semibold">Limitations</h3>
            <ul className="list-disc space-y-1 pl-4 text-xs text-ink-2">{LIMITATIONS.map((l) => <li key={l}>{l}</li>)}</ul>
            <h3 className="mb-2 mt-4 text-sm font-semibold">Explicit exclusions</h3>
            <ul className="list-disc space-y-1 pl-4 text-xs text-ink-2">{EXCLUSIONS.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Release</h3>
            <dl className="grid grid-cols-[130px_1fr] gap-y-1 text-xs">
              <dt className="text-ink-3">App version</dt><dd>{VERSION}</dd>
              <dt className="text-ink-3">Data build</dt><dd>{DATA.meta.buildTimestamp}</dd>
              <dt className="text-ink-3">Notebook pipeline</dt><dd>{DATA.meta.notebookPipelineTimestamp ?? "n/a"}</dd>
              <dt className="text-ink-3">Notebook commit</dt><dd>Not recorded in outputs</dd>
              <dt className="text-ink-3">Input files</dt><dd>{DATA.meta.files.length} (see manifest)</dd>
            </dl>
            <h3 className="mb-2 mt-4 text-sm font-semibold">Change log</h3>
            <ul className="space-y-1 text-xs text-ink-2">{CHANGELOG.map((c) => <li key={c.version}><b className="text-ink">{c.version}</b> ({c.date}) — {c.notes}</li>)}</ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold">Agency review & feedback workflow</h3>
            <ol className="space-y-1 text-xs">
              {GOVERNANCE.map((g, i) => (
                <li key={g} className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-full border border-neutral-300 text-[10px]">{i + 1}</span>{g}</li>
              ))}
            </ol>
            <FeedbackForm />
          </div>
        </div>
      </Section>

      <Section id="sdg" title="SDG alignment">
        <DataTable data={SDG} rowKey={(r) => r.sdg} filename="sdg_alignment" dense columns={[
          { key: "s", header: "SDG", value: (r) => r.sdg },
          { key: "c", header: "Project contribution", value: (r) => r.contribution },
          { key: "w", header: "Where in the product", value: (r) => r.where },
        ]} />
      </Section>

      <Section id="glossary" title="Glossary">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm md:grid-cols-2">
          {GLOSSARY.map(([t, def]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="text-xs text-ink-2">{def}</dd></div>)}
        </dl>
      </Section>
    </div>
  );
}

function MethodStepper({ state, step, setStep, weights, scoreLabel }: { state: string; step: number; setStep: (n: number) => void; weights: { E: number; T: number; D: number }; scoreLabel: string }) {
  const d = useDashboard();
  const s = getState(state)!;
  const sc = d.byState[state];
  const dec = decide(s, CTX);
  const steps = [
    { t: "Indicators", body: <>Raw 2025 values: unemployment (all ages) <b>{fmt(s.E_raw)}%</b>; T_s = shortfall {fmt(s.T_shortfall)} + 1/({fmt(s.T_ipta, 3)} + 0.1) = <b>{fmt(s.T_constraint, 3)}</b>; D_s = 100 − {fmt(s.hhLowest)} = <b>{fmt(s.D_raw)} pp</b>.</> },
    { t: "Normalise", body: <>Fixed 16-state reference: E = ({fmt(s.E_raw)} − {fmt(NORM_REF.E.min)}) / ({fmt(NORM_REF.E.max)} − {fmt(NORM_REF.E.min)}) = <b>{fmt(sc.norm.E, 3)}</b>; T = <b>{fmt(sc.norm.T, 3)}</b>; D = <b>{fmt(sc.norm.D, 3)}</b>.</> },
    { t: "Weight", body: <>Under {scoreLabel}: {fmt(weights.E, 3)} × {fmt(sc.norm.E, 3)} + {fmt(weights.T, 3)} × {fmt(sc.norm.T, 3)} + {fmt(weights.D, 3)} × {fmt(sc.norm.D, 3)} → contributions {fmt(sc.contrib.E)} + {fmt(sc.contrib.T)} + {fmt(sc.contrib.D)} = <b>{fmt(sc.score)}</b>.</> },
    { t: "Rank", body: <>Sorted by score among 16 states: <b>rank {sc.rank}</b>.</> },
    { t: "Band", body: <>Rank {sc.rank} falls in <b>{BANDS.find((b) => sc.rank >= b.minRank && sc.rank <= b.maxRank)!.id}</b> ({BANDS.map((b) => `${b.id} ${b.minRank}–${b.maxRank}`).join(", ")}).</> },
    { t: "Rules", body: <>Fired: {dec.results.filter((r) => r.fired).map((r) => ruleById(r.id).label).join(", ")}. Evidence strength {dec.evidence.strength}. Headline: <b>{ruleById(dec.headline).pathway}</b>.</> },
  ];
  return (
    <div>
      <ol className="flex flex-wrap gap-2" aria-label="Method steps">
        {steps.map((x, i) => (
          <li key={x.t}>
            <button type="button" aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)} className={`rounded-md border px-3 py-1.5 text-xs ${i === step ? "border-black bg-black text-white" : "border-neutral-300 hover:border-black"}`}>
              {i + 1}. {x.t}
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-3 rounded-md border border-line bg-neutral-50 p-3 text-sm text-ink-2">{steps[step].body}</div>
      <p className="mt-2 text-[11px] text-ink-3">Select a state in the control bar to change the worked example.</p>
    </div>
  );
}

const FEEDBACK_KEY = "skillsbridge.feedback.v1";

function FeedbackForm() {
  const [text, setText] = useState("");
  const [kind, setKind] = useState("Data correction");
  const [saved, setSaved] = useState(0);
  return (
    <form
      className="mt-4 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        const prev = JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? "[]") as unknown[];
        const next = [{ timestamp: new Date().toISOString(), kind, text: text.trim().slice(0, 2000) }, ...prev];
        localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
        setSaved(next.length);
        setText("");
      }}
    >
      <h3 className="text-sm font-semibold">Feedback</h3>
      <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Feedback type" className="h-8 w-full rounded-md border border-neutral-300 px-2 text-sm">
        {["Data correction", "Rule or threshold", "Interpretation", "Other"].map((k) => <option key={k}>{k}</option>)}
      </select>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={3} aria-label="Feedback text" placeholder="Describe the issue or correction…" className="w-full rounded-md border border-neutral-300 p-2 text-sm" />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">Save locally</Button>
        <Button onClick={() => downloadText("feedback.csv", toCsv(JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? "[]")))}>Export feedback CSV</Button>
        {saved > 0 && <span className="text-xs text-ink-3">Saved ({saved} in this browser).</span>}
      </div>
      <p className="text-[11px] text-ink-3">Local-only demo: stored in this browser; nothing is sent to a server.</p>
      <Callout>Corrections are reviewed before the next data release.</Callout>
    </form>
  );
}
