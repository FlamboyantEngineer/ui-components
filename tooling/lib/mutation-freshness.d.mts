// Types of mutation-freshness.mjs, for the TypeScript tests.

export declare const MAX_AGE_HOURS: number;
export declare const RECORD_TITLE: string;

export interface MutationRecord {
  policy: string;
  tree: string;
  sha: string;
  base: string;
  event: string;
  pr: number | null;
  score: number;
  floor: number;
  killed: number;
  survived: number;
  noCoverage: number;
  timeout: number;
  total: number;
  passed: boolean;
}

export interface Evidence {
  url: string;
  completedAt: string;
  conclusion: 'success' | 'failure';
  record: MutationRecord | null;
  scope: 'candidate' | 'baseline' | 'other';
}

export interface Decision {
  action: 'reuse' | 'run';
  reason: string;
  evidence: Evidence | null;
}

export interface MutationReport {
  files?: Record<string, { mutants?: { status: string }[] }>;
  thresholds?: { break?: number | null };
}

export type RecordContext = Pick<
  MutationRecord,
  'policy' | 'tree' | 'sha' | 'base' | 'event' | 'pr'
> & {
  exitCode: number;
};

export interface ClassifyContext {
  tree: string;
  headSha: string;
  base: string;
  landedTree: (pr: number) => Promise<string | null>;
  onBranch: (sha: string) => Promise<boolean>;
}

export interface HistoryRun {
  event: string;
  head_branch: string | null;
  head_sha: string;
}

export declare function policyId(root: string, files: string[]): string;
export declare function recordFromReport(
  report: MutationReport,
  context: RecordContext,
): MutationRecord;
export declare function parseRecord(message: string): MutationRecord | null;
export declare function ageHours(from: string, to: string): number;
export declare function decide(input: {
  now: string;
  policy: string;
  evidence: Evidence[];
  maxAgeHours?: number;
}): Decision;
export declare function classify(
  entry: { record: MutationRecord | null; run: HistoryRun },
  context: ClassifyContext,
): Promise<Evidence['scope']>;
export declare function fetchGitHub(
  path: string,
  options: {
    token: string | undefined;
    apiUrl?: string;
    fetchFn?: (url: string, init: RequestInit) => Promise<Response>;
    sleep?: (ms: number) => Promise<void>;
  },
): ReturnType<Response['json']>;
