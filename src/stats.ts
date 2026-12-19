import fs from "node:fs";
import type { DatasetStats, EvalCase } from "./types.js";

function estTokens(text: string): number {
  return Math.max(1, Math.ceil(text.trim().length / 3.8));
}

export function loadEvalJsonl(filePath: string): EvalCase[] {
  const raw = fs.readFileSync(filePath, "utf8").trim();
  if (!raw) return [];
  if (raw.startsWith("[")) return JSON.parse(raw) as EvalCase[];
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as EvalCase);
}

export function computeDatasetStats(cases: EvalCase[]): DatasetStats {
  const seen = new Set<string>();
  const byCategory: Record<string, number> = {};
  const byMutation: Record<string, number> = {};
  let sumTok = 0;
  let minTok = cases.length > 0 ? Infinity : 0;
  let maxTok = 0;

  for (const c of cases) {
    const norm = c.query.trim().toLowerCase().replace(/\s+/g, " ");
    seen.add(norm);
    const toks = estTokens(c.query);
    sumTok += toks;
    if (toks < minTok) minTok = toks;
    if (toks > maxTok) maxTok = toks;

    byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;
    const mut = c.mutation ?? "original";
    byMutation[mut] = (byMutation[mut] ?? 0) + 1;
  }

  return {
    totalCases: cases.length,
    uniqueQueries: seen.size,
    duplicateCount: cases.length - seen.size,
    avgQueryTokens: cases.length > 0 ? Math.round(sumTok / cases.length) : 0,
    minQueryTokens: minTok === Infinity ? 0 : minTok,
    maxQueryTokens: maxTok,
    byCategory,
    byMutation,
  };
}

export function renderDatasetStats(stats: DatasetStats): string {
  const lines = [
    `evalsynth stats — ${stats.totalCases} case(s) | ${stats.uniqueQueries} unique | ${stats.duplicateCount} duplicate(s) | avg ${stats.avgQueryTokens} tok (min ${stats.minQueryTokens}, max ${stats.maxQueryTokens})`,
    "",
    "  By Mutation:",
    ...Object.entries(stats.byMutation).map(([k, v]) => `    - ${k}: ${v}`),
    "",
    "  By Category:",
    ...Object.entries(stats.byCategory).map(([k, v]) => `    - ${k}: ${v}`),
  ];
  return lines.join("\n");
}
