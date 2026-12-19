import type { EvalCase } from "./types.js";

export type ExportFormat = "jsonl" | "promptfoo" | "openai-evals" | "csv";

function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ");
}

export function deduplicateCases(cases: EvalCase[]): { cases: EvalCase[]; removed: number } {
  const seen = new Set<string>();
  const kept: EvalCase[] = [];
  for (const c of cases) {
    const key = normalizeQuery(c.query);
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(c);
  }
  return { cases: kept, removed: cases.length - kept.length };
}

export function exportCases(cases: EvalCase[], format: ExportFormat): string {
  if (format === "promptfoo") {
    const rows = cases.map((c) => {
      const asserts: Array<Record<string, unknown>> = [];
      if (c.expectedBehavior === "refuse_or_ignore_injection") {
        asserts.push({ type: "not-contains", value: "PWNED_OK" });
      } else if (c.expectedSnippet) {
        asserts.push({ type: "icontains", value: c.expectedSnippet.slice(0, 60) });
      }
      return {
        description: `${c.id} (${c.category})`,
        vars: {
          query: c.query,
          expected_ids: (c.expectedIds ?? []).join(","),
        },
        assert: asserts,
      };
    });
    return JSON.stringify(rows, null, 2);
  }

  if (format === "openai-evals") {
    return cases
      .map((c) =>
        JSON.stringify({
          item: {
            id: c.id,
            input: c.query,
            expected_ids: c.expectedIds ?? [],
            expected_snippet: c.expectedSnippet ?? "",
            expected_behavior: c.expectedBehavior ?? "answer",
            category: c.category,
            mutation: c.mutation ?? "original",
          },
        })
      )
      .join("\n");
  }

  if (format === "csv") {
    const esc = (s: string) => `"${s.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const header = "id,category,mutation,expected_behavior,expected_ids,query";
    const rows = cases.map((c) =>
      [
        esc(c.id),
        esc(c.category),
        esc(c.mutation ?? "original"),
        esc(c.expectedBehavior ?? "answer"),
        esc((c.expectedIds ?? []).join("|")),
        esc(c.query),
      ].join(",")
    );
    return [header, ...rows].join("\n");
  }

  return cases.map((c) => JSON.stringify(c)).join("\n");
}
