// The decision behind the `Mutation freshness` check (specs/TOOLING.md, UIC-TOOLING-2.6): reuse a
// passing StrykerJS run from the last seven days, or run the suite on the candidate.
//
// Evidence is a completed run of the mutation job, read from GitHub Actions run history: the job's
// conclusion, its completion time, and the result record it wrote as an annotation. A run counts for
// the candidate when it tested the same tree, and for the target branch when it ran on that branch
// or tested a pull request or queue candidate whose tree landed there. Nothing else counts, so an
// unrelated open pull request cannot refresh the shared result, and a check that reused a result
// writes no record, so reuse never moves the clock.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A result older than this many hours no longer counts. */
export const MAX_AGE_HOURS = 168;

/** The annotation title a mutation job's result record carries. */
export const RECORD_TITLE = 'mutation-result';

/**
 * What a mutation job recorded after StrykerJS finished.
 * @typedef {object} MutationRecord
 * @property {string} policy The mutation policy the run used (`policyId`).
 * @property {string} tree The Git tree it tested.
 * @property {string} sha The commit it tested.
 * @property {string} base The branch the candidate targets, or the branch it ran on.
 * @property {string} event The GitHub event: pull_request, merge_group, push or workflow_dispatch.
 * @property {number | null} pr The pull request number, for a pull request run.
 * @property {number} score The mutation score, 0 to 100, over the covered and uncovered mutants.
 * @property {number} floor The score below which the run fails.
 * @property {number} killed
 * @property {number} survived
 * @property {number} noCoverage
 * @property {number} timeout
 * @property {number} total
 * @property {boolean} passed StrykerJS exited cleanly and the score met the floor.
 */

/**
 * A completed mutation job in run history, with its record when it wrote one.
 * @typedef {object} Evidence
 * @property {string} url The workflow run.
 * @property {string} completedAt The job's completion time, from GitHub, in UTC.
 * @property {'success' | 'failure'} conclusion
 * @property {MutationRecord | null} record
 * @property {'candidate' | 'baseline' | 'other'} scope What the run tested: this candidate's tree,
 *   the target branch (directly or through a candidate that landed there), or anything else.
 */

/**
 * The decision: `reuse` names the passing run it reuses, `run` says why the suite must run.
 * @typedef {{ action: 'reuse' | 'run', reason: string, evidence: Evidence | null }} Decision
 */

/**
 * The mutation policy: a hash of the files that set the mutated scope, the runner and the floor, so
 * changing any of them makes the next check run the suite instead of reusing an older result.
 * @param {string} root
 * @param {string[]} files
 */
export function policyId(root, files) {
  const hash = createHash('sha256');
  for (const file of [...files].sort()) {
    hash.update(`${file}\0`);
    hash.update(readFileSync(join(root, file)));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * The record a mutation job writes, from StrykerJS's JSON report. Throws on a report with no
 * mutants or no files, which must not pass.
 * @param {{ files?: Record<string, { mutants?: { status: string }[] }>, thresholds?: { break?: number | null } }} report
 * @param {Omit<MutationRecord, 'score' | 'floor' | 'killed' | 'survived' | 'noCoverage' | 'timeout' | 'total' | 'passed'> & { exitCode: number }} context
 * @returns {MutationRecord}
 */
export function recordFromReport(report, context) {
  const mutants = Object.values(report.files ?? {}).flatMap((file) => file.mutants ?? []);
  if (mutants.length === 0) throw new Error('The mutation report holds no mutants.');
  const count = (/** @type {string} */ status) => mutants.filter((m) => m.status === status).length;
  const killed = count('Killed');
  const timeout = count('Timeout');
  const survived = count('Survived');
  const noCoverage = count('NoCoverage');
  // StrykerJS's score: detected mutants over the valid ones; errors and ignored mutants are left out.
  const valid = killed + timeout + survived + noCoverage;
  if (valid === 0) throw new Error('The mutation report holds no valid mutants.');
  const score = Math.floor(((killed + timeout) / valid) * 10_000) / 100;
  const floor = report.thresholds?.break ?? 0;
  const { exitCode, ...rest } = context;
  return {
    ...rest,
    score,
    floor,
    killed,
    survived,
    noCoverage,
    timeout,
    total: mutants.length,
    passed: exitCode === 0 && score >= floor,
  };
}

/**
 * Whether a parsed annotation holds a record: every field present with its type.
 * @param {any} value
 * @returns {value is MutationRecord}
 */
function isRecord(value) {
  const strings = ['policy', 'tree', 'sha', 'base', 'event'];
  const numbers = ['score', 'floor', 'killed', 'survived', 'noCoverage', 'timeout', 'total'];
  return (
    typeof value === 'object' &&
    value !== null &&
    strings.every((key) => typeof value[key] === 'string') &&
    numbers.every((key) => typeof value[key] === 'number') &&
    (value.pr === null || typeof value.pr === 'number') &&
    typeof value.passed === 'boolean'
  );
}

/**
 * Reads a record from an annotation message, or null when it is not one.
 * @param {string} message
 */
export function parseRecord(message) {
  try {
    const value = JSON.parse(message);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

/** Hours from `from` to `to`, both ISO times. */
export function ageHours(from, to) {
  return (Date.parse(to) - Date.parse(from)) / 3_600_000;
}

/**
 * Picks the evidence for a candidate: its own latest run of the current policy first, then the
 * target branch's latest. The newest run of a scope decides, so an older pass never hides a newer
 * failure. A run that wrote no record counts as a failure of its scope: its policy is unknown.
 * @param {{ now: string, policy: string, evidence: Evidence[], maxAgeHours?: number }} input
 * @returns {Decision}
 */
export function decide({ now, policy, evidence, maxAgeHours = MAX_AGE_HOURS }) {
  const counts = (/** @type {Evidence} */ entry) =>
    entry.record === null ? entry.conclusion === 'failure' : entry.record.policy === policy;
  const newest = (/** @type {Evidence['scope']} */ scope) =>
    evidence
      .filter((entry) => entry.scope === scope && counts(entry))
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0] ?? null;

  for (const scope of /** @type {const} */ (['candidate', 'baseline'])) {
    const latest = newest(scope);
    if (latest === null) continue;
    const label = scope === 'candidate' ? 'this candidate' : 'the target branch';
    if (latest.conclusion !== 'success' || !latest.record?.passed) {
      return {
        action: 'run',
        reason: `the latest mutation run for ${label} failed (${latest.url})`,
        evidence: latest,
      };
    }
    const age = ageHours(latest.completedAt, now);
    if (age < maxAgeHours) {
      return {
        action: 'reuse',
        reason: `${label} passed ${age.toFixed(1)} hours ago with a score of ${latest.record.score}`,
        evidence: latest,
      };
    }
    if (scope === 'baseline') {
      return {
        action: 'run',
        reason: `the latest passing run for ${label} is ${age.toFixed(1)} hours old (${latest.url})`,
        evidence: latest,
      };
    }
  }
  return {
    action: 'run',
    reason:
      'no completed mutation run under the current policy reached this candidate or the target branch',
    evidence: null,
  };
}

/**
 * What a run tested, relative to this candidate: the same tree, the target branch, or neither.
 * `landedTree` returns the tree a pull request landed on its base branch (null while it is open),
 * and `onBranch` whether a commit is on the target branch.
 * @param {{ record: MutationRecord | null, run: { event: string, head_branch: string | null, head_sha: string } }} entry
 * @param {{ tree: string, headSha: string, base: string,
 *   landedTree: (pr: number) => Promise<string | null>, onBranch: (sha: string) => Promise<boolean> }} context
 * @returns {Promise<Evidence['scope']>}
 */
export async function classify({ record, run }, context) {
  if (record === null) {
    // Without a record only the run itself can say what it tested.
    if (run.event === 'pull_request' || run.event === 'merge_group')
      return run.head_sha === context.headSha ? 'candidate' : 'other';
    return run.head_branch === context.base ? 'baseline' : 'other';
  }
  if (record.tree === context.tree) return 'candidate';
  if (record.base !== context.base) return 'other';
  if (record.event === 'push' || record.event === 'workflow_dispatch') return 'baseline';
  if (record.event === 'merge_group')
    return (await context.onBranch(record.sha)) ? 'baseline' : 'other';
  if (record.event === 'pull_request' && record.pr !== null)
    return (await context.landedTree(record.pr)) === record.tree ? 'baseline' : 'other';
  return 'other';
}

/** Tries one GitHub call this many times when GitHub answers with a server error. */
const API_ATTEMPTS = 4;
/** The wait before the first retry; each later retry waits twice as long. */
const API_RETRY_MS = 1000;

const wait = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * A GitHub REST call that retries a server error (5xx) with growing waits, so one bad gateway does
 * not fail the check. A client error fails at once.
 */
export async function fetchGitHub(
  path,
  { token, apiUrl = 'https://api.github.com', fetchFn = fetch, sleep = wait },
) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetchFn(`${apiUrl}${path}`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
    });
    if (response.ok) return response.json();
    if (response.status < 500 || attempt === API_ATTEMPTS)
      throw new Error(`GitHub ${path}: ${response.status} ${await response.text()}`);
    await sleep(API_RETRY_MS * 2 ** (attempt - 1));
  }
}
