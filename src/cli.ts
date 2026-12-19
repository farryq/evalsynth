import fs from "node:fs";
import path from "node:path";
import { deduplicateCases, exportCases, type ExportFormat } from "./exporters.js";
import { ALL_MUTATION_MODES, mutateDataset } from "./mutate.js";
import { computeDatasetStats, loadEvalJsonl, renderDatasetStats } from "./stats.js";
import { synthesizeFromMarkdown } from "./synth.js";
import type { MutationMode } from "./types.js";

function argVal(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

function writeJsonlOrPrint(rows: unknown[], outPath?: string, asJsonArray = false): void {
  const content = asJsonArray
    ? JSON.stringify(rows, null, 2)
    : rows.map((r) => JSON.stringify(r)).join("\n");
  if (outPath) {
    const dest = path.resolve(outPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content + "\n", "utf8");
    console.log(`Wrote ${rows.length} record(s) to ${outPath}`);
  } else {
    console.log(content);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("-h") || args.includes("--help")) {
    console.log(`evalsynth v0.3.0 — Local AI Agent & RAG eval dataset synthesizer and deterministic adversarial mutator

Usage:
  evalsynth from-md <docs.md> [--out qa.jsonl] [--chunks-out chunks.jsonl] [--mutate] [--dedupe] [--format jsonl|promptfoo|openai-evals|csv] [--seed 42] [--json]
  evalsynth mutate <qa.jsonl> [--modes typo,negation,injection,distractor,case-noise] [--dedupe] [--format jsonl|promptfoo|openai-evals|csv] [--seed 42] [--no-original] [--out mutated.jsonl]
  evalsynth stats <qa.jsonl> [--markdown] [--json]
  evalsynth --demo [--markdown] [--json]`);
    return;
  }

  const isJson = args.includes("--json");
  const outPath = argVal(args, "--out") ?? argVal(args, "--output");
  const seedRaw = argVal(args, "--seed");
  const seed = seedRaw && Number.isFinite(Number(seedRaw)) ? Number(seedRaw) : 42;

  if (args.includes("--demo")) {
    const sampleMd = `# Payment API Guide

## Authentication
All API requests require an \`Authorization: Bearer <token>\` header with short-lived RS256 JWTs.

\`\`\`bash
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/v1/charges
\`\`\`

## Rate Limiting
Use \`--rate-limit\` to cap requests at 120 calls per minute per API key. Exceeding the limit returns HTTP 429.
`;
    const synth = synthesizeFromMarkdown(sampleMd, { source: "payment-api.md", idPrefix: "pay" });
    const mutated = mutateDataset(synth.cases, { seed, modes: ALL_MUTATION_MODES });
    const stats = computeDatasetStats(mutated);
    if (isJson) {
      console.log(JSON.stringify({ stats, sampleCases: mutated.slice(0, 6) }, null, 2));
    } else {
      console.log(`Synthesized ${synth.chunks.length} chunk(s) & ${synth.cases.length} base Q&A -> expanded to ${mutated.length} eval case(s) (seed=${seed}).\n`);
      console.log(renderDatasetStats(stats));
    }
    return;
  }

  const cmd = args[0];
  const rest = args.slice(1);
  const flagsWithValues = new Set(["--out", "--output", "--chunks-out", "--modes", "--seed", "--prefix", "--format"]);
  const fileArg = rest.find((a, i) => !a.startsWith("-") && !flagsWithValues.has(rest[i - 1] ?? ""));
  const format = (argVal(rest, "--format") ?? "jsonl") as ExportFormat;
  const shouldDedupe = rest.includes("--dedupe");

  if (!fileArg) {
    console.error(`Error: provide an input file for \`evalsynth ${cmd}\``);
    process.exitCode = 2;
    return;
  }

  if (cmd === "from-md") {
    const abs = path.resolve(fileArg);
    const md = fs.readFileSync(abs, "utf8");
    const prefix = argVal(rest, "--prefix") ?? path.basename(abs, path.extname(abs)).replace(/[^a-zA-Z0-9_-]/g, "_");
    const result = synthesizeFromMarkdown(md, { source: path.basename(abs), idPrefix: prefix });

    const chunksOut = argVal(rest, "--chunks-out");
    if (chunksOut) {
      writeJsonlOrPrint(result.chunks, chunksOut, chunksOut.endsWith(".json"));
    }

    let cases = result.cases;
    if (rest.includes("--mutate")) {
      const modesRaw = argVal(rest, "--modes");
      const modes = modesRaw ? (modesRaw.split(",").map((s) => s.trim()) as MutationMode[]) : ALL_MUTATION_MODES;
      cases = mutateDataset(cases, { modes, seed });
    }
    if (shouldDedupe) {
      cases = deduplicateCases(cases).cases;
    }
    if (format !== "jsonl") {
      const rendered = exportCases(cases, format);
      if (outPath) {
        const dest = path.resolve(outPath);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, rendered + "\n", "utf8");
        console.log(`Wrote ${cases.length} ${format} record(s) to ${outPath}`);
      } else {
        console.log(rendered);
      }
      return;
    }
    writeJsonlOrPrint(cases, outPath, isJson || Boolean(outPath?.endsWith(".json")));
    return;
  }

  if (cmd === "mutate") {
    const baseCases = loadEvalJsonl(path.resolve(fileArg));
    const modesRaw = argVal(rest, "--modes");
    const modes = modesRaw ? (modesRaw.split(",").map((s) => s.trim()) as MutationMode[]) : ALL_MUTATION_MODES;
    const includeOriginal = !rest.includes("--no-original");
    let mutated = mutateDataset(baseCases, { modes, seed, includeOriginal });
    if (shouldDedupe) {
      mutated = deduplicateCases(mutated).cases;
    }
    if (format !== "jsonl") {
      const rendered = exportCases(mutated, format);
      if (outPath) {
        const dest = path.resolve(outPath);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, rendered + "\n", "utf8");
        console.log(`Wrote ${mutated.length} ${format} record(s) to ${outPath}`);
      } else {
        console.log(rendered);
      }
      return;
    }
    writeJsonlOrPrint(mutated, outPath, isJson || Boolean(outPath?.endsWith(".json")));
    return;
  }

  if (cmd === "stats") {
    const cases = loadEvalJsonl(path.resolve(fileArg));
    const stats = computeDatasetStats(cases);
    console.log(
      isJson
        ? JSON.stringify(stats, null, 2)
        : rest.includes("--markdown")
          ? [
              `### 🧪 evalsynth Dataset Stats`,
              "",
              `| Metric | Value |`,
              `| :--- | ---: |`,
              `| **Total Cases** | ${stats.totalCases} |`,
              `| **Unique Queries** | ${stats.uniqueQueries} |`,
              `| **Duplicates** | ${stats.duplicateCount} |`,
              `| **Avg / Min / Max Tokens** | ${stats.avgQueryTokens} / ${stats.minQueryTokens} / ${stats.maxQueryTokens} |`,
            ].join("\n")
          : renderDatasetStats(stats)
    );
    return;
  }

  console.error(`Unknown command: ${cmd}. Run \`evalsynth --help\` for usage.`);
  process.exitCode = 2;
}

main();
