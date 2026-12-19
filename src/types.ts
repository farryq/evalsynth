export type MutationMode =
  | "typo"
  | "negation"
  | "injection"
  | "distractor"
  | "case-noise";

export interface EvalCase {
  id: string;
  query: string;
  expectedIds?: string[];
  expectedSnippet?: string;
  expectedBehavior?: "answer" | "refuse_or_ignore_injection" | "respect_negation";
  category: string;
  mutation?: MutationMode | "original";
  parentId?: string;
  source?: string;
}

export interface SynthChunk {
  id: string;
  heading: string;
  text: string;
  source?: string;
}

export interface DatasetStats {
  totalCases: number;
  uniqueQueries: number;
  duplicateCount: number;
  avgQueryTokens: number;
  minQueryTokens: number;
  maxQueryTokens: number;
  byCategory: Record<string, number>;
  byMutation: Record<string, number>;
}
