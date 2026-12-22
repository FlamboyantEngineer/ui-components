// Types of oxlint-baseline.mjs, for the TypeScript tests.

export interface Diagnostic {
  filename: string;
  code?: string;
  message: string;
  labels?: { span: { line: number; column: number } }[];
}

export type Baseline = Record<string, Record<string, number>>;

export interface BaselineEntry {
  file: string;
  rule: string;
  allowed: number;
  found: number;
}

export declare function ruleName(code: string | undefined): string | null;
export declare function countFindings(diagnostics: Diagnostic[]): Baseline;
export declare function sortBaseline(baseline: Baseline): Baseline;
export declare function compareBaseline(
  counts: Baseline,
  baseline: Baseline,
): { added: BaselineEntry[]; stale: BaselineEntry[]; pruned: Baseline };
export declare function unusedDirective(diagnostic: Diagnostic): 'oxlint' | 'eslint' | null;
export declare function countDisables(sources: string[]): Map<string, number>;
