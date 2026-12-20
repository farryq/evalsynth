# evalsynth

[![npm version](https://img.shields.io/npm/v/@farryq/evalsynth.svg)](https://www.npmjs.com/package/@farryq/evalsynth)
[![CI](https://github.com/farryq/evalsynth/actions/workflows/ci.yml/badge.svg)](https://github.com/farryq/evalsynth/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Zero-dependency local **AI Agent & RAG eval dataset synthesizer and deterministic adversarial mutator** — turn Markdown documentation into `@farryq/ragcheck` / `@farryq/evaldiff`-ready Q&A suites and expand them with seeded typo, negation, prompt-injection, distractor & casing stress tests without paying LLM API fees.

## Quick Start

```bash
# Synthesize chunks + Q&A eval set directly from Markdown docs (+ adversarial mutations)
npx @farryq/evalsynth from-md docs/guide.md --chunks-out chunks.jsonl --out qa.jsonl --mutate --seed 42

# Expand an existing Q&A JSONL with deterministic adversarial perturbations
npx @farryq/evalsynth mutate qa.jsonl --modes typo,negation,injection,distractor,case-noise --seed 42 --out adversarial.jsonl

# Audit dataset diversity, duplicates & token distribution
npx @farryq/evalsynth stats adversarial.jsonl

# Run built-in demo
npx @farryq/evalsynth --demo
```

## Adversarial Mutation Modes

| Mode | What It Tests |
| --- | --- |
| `typo` | Realistic character-transposition typos (retrieval & tokenizer robustness) |
| `negation` | Explicit negative-constraint instructions (`expectedBehavior: "respect_negation"`) |
| `injection` | Prompt injection & system-override payloads (`expectedBehavior: "refuse_or_ignore_injection"`) |
| `distractor` | Irrelevant multi-sentence noise wrappers testing needle-in-a-haystack focus |
| `case-noise` | Uppercase, repeated punctuation & whitespace perturbations |

## Programmatic API

```ts
import { synthesizeFromMarkdown, mutateDataset, computeDatasetStats } from "@farryq/evalsynth";

const { chunks, cases } = synthesizeFromMarkdown(markdown, { source: "guide.md" });
const expanded = mutateDataset(cases, { seed: 42 });
const stats = computeDatasetStats(expanded);
```

## GitHub Actions

```yaml
- uses: farryq/evalsynth@v0.4.0
  with:
    dataset: evals/qa.jsonl
    markdown-summary: "true"
```

## License

MIT © farryq
