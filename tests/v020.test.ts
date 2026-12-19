import { describe, expect, it } from "vitest";
import { deduplicateCases, exportCases, mutateDataset, synthesizeFromMarkdown } from "../src/index.js";

describe("evalsynth v0.2.0 — deduplication & Promptfoo / OpenAI Evals exporters", () => {
  it("deduplicates normalized queries and exports promptfoo + openai-evals formats", () => {
    const { cases } = synthesizeFromMarkdown(
      `# Guide\n## Auth\nUse JWT tokens with --strict mode.\n`,
      { source: "guide.md", idPrefix: "g" }
    );
    const expanded = mutateDataset(cases, { seed: 7, modes: ["typo", "injection"] });
    const withDup = [...expanded, { ...expanded[0], id: "dup_copy" }];

    const { cases: deduped, removed } = deduplicateCases(withDup);
    expect(removed).toBe(1);
    expect(deduped.length).toBe(expanded.length);

    const pf = JSON.parse(exportCases(deduped, "promptfoo")) as Array<Record<string, unknown>>;
    expect(pf).toHaveLength(deduped.length);
    expect(pf.some((r) => JSON.stringify(r.assert).includes("not-contains"))).toBe(true);

    const oaiLines = exportCases(deduped, "openai-evals").split("\n").filter(Boolean);
    expect(oaiLines).toHaveLength(deduped.length);
    const first = JSON.parse(oaiLines[0]) as { item: { input: string } };
    expect(first.item.input.length).toBeGreaterThan(5);
  });
});
