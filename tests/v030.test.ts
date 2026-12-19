import { describe, expect, it } from "vitest";
import { exportCases, synthesizeFromMarkdown } from "../src/index.js";

describe("evalsynth v0.3.0 — CSV exporter", () => {
  it("exports synthesized eval cases as RFC-4180 CSV", () => {
    const { cases } = synthesizeFromMarkdown("# Guide\n## Auth\nUse RS256 JWT tokens.\n", { source: "guide.md" });
    const csv = exportCases(cases, "csv");
    const lines = csv.split("\n");
    expect(lines[0]).toBe("id,category,mutation,expected_behavior,expected_ids,query");
    expect(lines.length).toBeGreaterThanOrEqual(2);
  });
});
