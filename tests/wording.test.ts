import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function walk(dir: string, exts: string[]): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p, exts);
    return exts.some((x) => p.endsWith(x)) ? [p] : [];
  });
}

const rel = (p: string) => path.relative(ROOT, p).replace(/\\/g, "/");

describe("UI wording rules", () => {
  const FORBIDDEN = [
    /mismatch/i,
    /\bcause[sd]?\b/i,
    /\bconfidence\b/i,
    /\bforecast/i,
    /\bdrives\b/i,
    /talent trap/i,
    /skills gap detected/i,
    /youth unemployment/i,
    /labour demand/i,
    /best courses/i,
    /\bprobability\b/i,
    /because of/i,
  ];

  const files = [
    ...walk(path.join(ROOT, "app"), [".tsx", ".ts"]),
    ...walk(path.join(ROOT, "components"), [".tsx", ".ts"]),
    ...walk(path.join(ROOT, "lib"), [".ts", ".tsx"]),
    ...walk(path.join(ROOT, "config"), [".json"]),
  ].filter((f) => !rel(f).endsWith("lib/copy.ts"));

  // Extract quoted strings, including JSX attribute values.
  function extractStrings(source: string): string[] {
    const matches = source.match(
      /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g
    ) ?? [];

    return matches.map((s) => s.slice(1, -1));
  }

  it("no forbidden terms in UI string literals", () => {
    const ALLOWED_DISCLAIMERS = [
      "How consistent ranks are across weight assumptions. Not statistical confidence.",
      "These indicators co-occur with weaker outcomes; they are not shown to cause them.",
      "No state-level youth unemployment series (all-ages rate used).",
      "Growth is not labour demand.",
    ];

    const hits: string[] = [];

    for (const f of files) {
      const source = fs.readFileSync(f, "utf8");
      const strings = extractStrings(source);

      strings.forEach((str, i) => {
        if (ALLOWED_DISCLAIMERS.includes(str)) return;

        for (const re of FORBIDDEN) {
          if (re.test(str)) {
            hits.push(
              `${rel(f)}: string ${i + 1} /${re.source}/ → ${str.slice(0, 120)}`
            );
          }
        }
      });
    }

    expect(hits).toEqual([]);
  });
});

describe("colour discipline", () => {
  it("non-chart UI uses neutral tokens only", () => {
    const files = [...walk(path.join(ROOT, "app"), [".tsx"]), ...walk(path.join(ROOT, "components"), [".tsx"])].filter(
      (f) => !rel(f).startsWith("components/charts/"),
    );
    const HEX = /#[0-9a-fA-F]{3,8}\b/;
    const TW = /\b(bg|text|border|outline|ring|fill|stroke|accent|from|to|via|shadow)-(red|blue|green|amber|yellow|orange|sky|indigo|violet|purple|pink|rose|emerald|teal|cyan|lime|fuchsia|slate|gray|zinc|stone)-\d/;
    const hits: string[] = [];
    for (const f of files) {
      fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        if (HEX.test(line) || TW.test(line) || /rgba?\(/.test(line)) hits.push(`${rel(f)}:${i + 1} ${line.trim().slice(0, 120)}`);
      });
    }
    expect(hits).toEqual([]);
  });
});
