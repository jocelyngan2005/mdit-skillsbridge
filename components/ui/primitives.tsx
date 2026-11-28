"use client";

import { useId, useState, type ReactNode } from "react";
import indicators from "@/config/indicators.json";
import { CHART } from "@/lib/theme";
import { fmt } from "@/lib/format";
import { bandLetter } from "@/lib/bands";
import { EVIDENCE_NOTE, type Evidence } from "@/lib/evidence";
import type { Band } from "@/lib/types";

export function Card({ children, className = "", as: As = "section" }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" }) {
  return <As className={`rounded-lg border border-line bg-white p-4 md:p-5 ${className}`}>{children}</As>;
}

export function SectionTitle({ children, info, right }: { children: ReactNode; info?: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <h2 className="flex items-center gap-1.5 text-base font-semibold">
        {children}
        {info && <DefinitionTooltip id={info} />}
      </h2>
      {right}
    </div>
  );
}

export function Callout({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <div className="rounded-md border border-line border-l-2 border-l-black bg-neutral-50 px-4 py-3 text-sm text-ink-2">
      {title && <p className="mb-1 font-semibold text-ink">{title}</p>}
      {children}
    </div>
  );
}

export function Tag({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} className="inline-flex items-center whitespace-nowrap rounded border border-neutral-300 px-1.5 py-0.5 text-[11px] font-medium leading-none text-ink-2">
      {children}
    </span>
  );
}

export const LowReliabilityTag = () => <Tag title="Small labour force / population; rates are noisy">Low reliability</Tag>;
export const NotPublishedTag = ({ what = "Rural not published" }: { what?: string }) => <Tag title="Fully urban territory; rural strata not published">{what}</Tag>;

export function PriorityBadge({ band, rank }: { band: Band; rank?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-xs font-medium text-ink">
      <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: CHART.band[band] }} />
      {band}
      <span className="sr-only"> priority ({bandLetter(band)})</span>
      {rank !== undefined && <span className="text-ink-3">· rank {rank}</span>}
    </span>
  );
}

export function Popover({ trigger, label, children, width = 300, align = "left" }: { trigger: ReactNode; label: string; children: ReactNode; width?: number; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className="inline-flex items-center rounded"
      >
        {trigger}
      </button>
      {open && (
        <span
          role="tooltip"
          id={id}
          style={{ width }}
          className={`absolute top-full z-50 mt-1 block rounded-md border border-line bg-white p-3 text-left text-xs font-normal leading-relaxed text-ink-2 shadow-sm ${align === "right" ? "right-0" : "left-0"}`}
        >
          {children}
        </span>
      )}
    </span>
  );
}

const INDICATORS = Object.fromEntries(indicators.indicators.map((i) => [i.id, i]));

export function DefinitionTooltip({ id, align }: { id: string; align?: "left" | "right" }) {
  const ind = INDICATORS[id];
  if (!ind) return null;
  return (
    <Popover
      label={`Definition: ${ind.label}`}
      align={align}
      trigger={<span aria-hidden className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-neutral-400 text-[10px] font-semibold text-ink-3">i</span>}
    >
      <span className="block font-semibold text-ink">{ind.label}</span>
      <span className="mt-1 block">{ind.definition}</span>
      <span className="mt-2 block"><b className="text-ink">Unit:</b> {ind.unit} · <b className="text-ink">Period:</b> {ind.period}</span>
      <span className="block"><b className="text-ink">Source:</b> {ind.source}</span>
      <span className="block"><b className="text-ink">Direction:</b> {ind.direction}</span>
      <span className="mt-1 block"><b className="text-ink">Limitation:</b> {ind.caveat}</span>
    </Popover>
  );
}

export function EvidenceBadge({ evidence, align }: { evidence: Evidence; align?: "left" | "right" }) {
  return (
    <Popover
      label={`Evidence strength ${evidence.strength}. Show checklist`}
      width={360}
      align={align}
      trigger={<span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 px-2 py-0.5 text-xs font-medium text-ink">Evidence: {evidence.strength}<span aria-hidden className="text-ink-3">▾</span></span>}
    >
      <span className="mb-2 block font-semibold text-ink">Evidence-strength checklist ({evidence.points}/8)</span>
      <table className="w-full text-left">
        <tbody>
          {evidence.criteria.map((c) => (
            <tr key={c.name} className="border-t border-line align-top">
              <th className="py-1 pr-2 font-medium text-ink">{c.name}</th>
              <td className="py-1 pr-2 font-medium text-ink">{c.result}</td>
              <td className="py-1">{c.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className="mt-2 block text-[11px] text-ink-3">{EVIDENCE_NOTE}</span>
    </Popover>
  );
}

export function vsMalaysia(value: number | null, nat: number | null, unit: string, higherIsWorse: boolean, d = 1, natLabel = "Malaysia") {
  if (value === null || nat === null) return <span>n/a — benchmark not available</span>;
  const diff = value - nat;
  if (Math.abs(diff) < 10 ** -d / 2) return <span>= {natLabel} ({fmt(nat, d)})</span>;
  const worse = higherIsWorse ? diff > 0 : diff < 0;
  return (
    <span>
      <span aria-hidden>{diff > 0 ? "▲" : "▼"}</span> {fmt(Math.abs(diff), d)} {unit} {diff > 0 ? "above" : "below"} {natLabel} ({fmt(nat, d)}) — {worse ? "worse" : "better"}
    </span>
  );
}

export function KpiCard({ label, value, unit, sub, info, tags, href }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode; info?: string; tags?: ReactNode; href?: string }) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
        {label}
        {info && <DefinitionTooltip id={info} />}
      </p>
      <p className="mt-2 text-2xl font-semibold leading-tight">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-ink-3">{unit}</span>}
      </p>
      {sub && <p className="mt-1 text-xs text-ink-2">{sub}</p>}
      {tags && <div className="mt-2 flex flex-wrap gap-1">{tags}</div>}
    </>
  );
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      {body}
      {href && (
        <a href={href} className="mt-2 inline-block text-xs text-ink underline underline-offset-2">
          View coverage matrix →
        </a>
      )}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label, size = "md" }: { options: { id: T; label: string; hint?: string }[]; value: T | null; onChange: (v: T) => void; label: string; size?: "sm" | "md" }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-md border border-neutral-300 bg-white p-0.5">
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.hint}
            onClick={() => onChange(o.id)}
            className={`rounded px-2.5 ${size === "sm" ? "py-0.5 text-xs" : "py-1 text-sm"} ${active ? "bg-black text-white" : "text-ink-2 hover:bg-neutral-100"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Button({ children, onClick, active, title, type = "button" }: { children: ReactNode; onClick?: () => void; active?: boolean; title?: string; type?: "button" | "submit" }) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${active ? "border-black bg-black text-white" : "border-neutral-300 bg-white text-ink hover:border-black"}`}
    >
      {children}
    </button>
  );
}

export function Skeleton({ height = 200 }: { height?: number }) {
  return <div aria-hidden className="w-full animate-pulse rounded-md bg-neutral-100" style={{ height }} />;
}

export function PageHeader({ title, scope, right }: { title: ReactNode; scope: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-1 text-xs text-ink-3">{scope}</p>
      </div>
      {right}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton height={48} />
      <div className="grid grid-cols-4 gap-4">
        <Skeleton height={100} />
        <Skeleton height={100} />
        <Skeleton height={100} />
        <Skeleton height={100} />
      </div>
      <Skeleton height={420} />
    </div>
  );
}
