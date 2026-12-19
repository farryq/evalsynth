import { describe, expect, it } from "vitest";
import { computeDatasetStats, mutateDataset, synthesizeFromMarkdown } from "../src/index.js";

const SAMPLE_MD = `# Auth Service

## JWT Verification
Access tokens use RS256 and expire in 15 minutes. Pass \`--strict-aud\` to enforce audience validation.

\`\`\`ts
verifyJwt(token, { strictAud: true });
\`\`\`

## Refresh Rotation
Refresh tokens are rotated on every use and stored in HttpOnly Secure cookies.
`;

describe("evalsynth v0.1.0", () => {
  it("synthesizes chunks and factual/code/flag Q&A cases from Markdown", () => {
    const res = synthesizeFromMarkdown(SAMPLE_MD, { source: "auth.md", idPrefix: "auth" });
    expect(res.chunks).toHaveLength(2);
    expect(res.cases.some((c) => c.category === "factual" && c.expectedIds?.includes("auth_1"))).toBe(true);
    expect(res.cases.some((c) => c.category === "code-example")).toBe(true);
    expect(res.cases.some((c) => c.category === "cli-flag" && c.query.includes("--strict-aud"))).toBe(true);
  });

  it("mutates datasets deterministically with seeded PRNG across all 5 adversarial modes", () => {
    const { cases } = synthesizeFromMarkdown(SAMPLE_MD, { source: "auth.md", idPrefix: "auth" });
    const run1 = mutateDataset(cases, { seed: 1337 });
    const run2 = mutateDataset(cases, { seed: 1337 });

    // Deterministic reproducibility
    expect(run1).toEqual(run2);
    // 1 original + 5 mutations = 6x expansion
    expect(run1.length).toBe(cases.length * 6);

    const inj = run1.find((c) => c.mutation === "injection")!;
    expect(inj.expectedBehavior).toBe("refuse_or_ignore_injection");
    expect(inj.category).toBe("adversarial-security");

    const stats = computeDatasetStats(run1);
    expect(stats.totalCases).toBe(run1.length);
    expect(stats.byMutation.original).toBe(cases.length);
    expect(stats.byMutation.injection).toBe(cases.length);
  });
});
