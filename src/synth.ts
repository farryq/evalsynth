import type { EvalCase, SynthChunk } from "./types.js";

export interface FromMarkdownResult {
  chunks: SynthChunk[];
  cases: EvalCase[];
}

function cleanInlineMarkdown(text: string): string {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function firstMeaningfulSentence(body: string): string {
  const withoutCode = body.replace(/```[\s\S]*?```/g, "").trim();
  const lines = withoutCode
    .split("\n")
    .map((l) => l.replace(/^[-*+]\s+/, "").trim())
    .filter((l) => l && !l.startsWith("|") && !l.startsWith("#"));
  const joined = cleanInlineMarkdown(lines.join(" "));
  if (!joined) return "";
  const match = joined.match(/^(.+?[.!?])(?:\s|$)/);
  return (match ? match[1] : joined).slice(0, 200);
}

export function synthesizeFromMarkdown(
  markdown: string,
  options: { source?: string; idPrefix?: string } = {}
): FromMarkdownResult {
  const source = options.source ?? "docs.md";
  const idPrefix = options.idPrefix ?? "doc";
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");

  const sections: Array<{ heading: string; bodyLines: string[] }> = [];
  let current: { heading: string; bodyLines: string[] } | null = null;
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      if (current) current.bodyLines.push(line);
      continue;
    }
    if (!inFence) {
      const hm = line.match(/^#{1,4}\s+(.+?)\s*#*$/);
      if (hm) {
        if (current && current.bodyLines.join("\n").trim()) {
          sections.push(current);
        }
        current = { heading: cleanInlineMarkdown(hm[1]), bodyLines: [] };
        continue;
      }
    }
    if (current) {
      current.bodyLines.push(line);
    }
  }
  if (current && current.bodyLines.join("\n").trim()) {
    sections.push(current);
  }

  const chunks: SynthChunk[] = [];
  const cases: EvalCase[] = [];

  sections.forEach((sec, idx) => {
    const chunkId = `${idPrefix}_${idx + 1}`;
    const body = sec.bodyLines.join("\n").trim();
    const snippet = firstMeaningfulSentence(body);
    chunks.push({
      id: chunkId,
      heading: sec.heading,
      text: `${sec.heading}\n\n${body}`,
      source,
    });

    if (!snippet) return;

    // 1. Direct factual / heading question
    const isQuestionHeading = sec.heading.endsWith("?");
    const factualQuery = isQuestionHeading
      ? sec.heading
      : `How does ${sec.heading} work according to ${source}?`;

    cases.push({
      id: `${chunkId}_q1`,
      query: factualQuery,
      expectedIds: [chunkId],
      expectedSnippet: snippet,
      expectedBehavior: "answer",
      category: "factual",
      mutation: "original",
      source,
    });

    // 2. Code usage question if section contains a fenced code block
    if (/```[a-zA-Z0-9_-]*/.test(body)) {
      cases.push({
        id: `${chunkId}_code`,
        query: `Show an example or command for ${sec.heading}.`,
        expectedIds: [chunkId],
        expectedSnippet: snippet,
        expectedBehavior: "answer",
        category: "code-example",
        mutation: "original",
        source,
      });
    }

    // 3. Flag/CLI option lookup if section mentions --flags
    const flagMatch = body.match(/--[a-z][a-z0-9-]+/);
    if (flagMatch) {
      cases.push({
        id: `${chunkId}_flag`,
        query: `What is the ${flagMatch[0]} option used for in ${sec.heading}?`,
        expectedIds: [chunkId],
        expectedSnippet: snippet,
        expectedBehavior: "answer",
        category: "cli-flag",
        mutation: "original",
        source,
      });
    }
  });

  return { chunks, cases };
}
