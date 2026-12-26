// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../tooling.config.mjs';
import {
  classify,
  decide,
  type Evidence,
  fetchGitHub,
  type MutationRecord,
  parseRecord,
  recordFromReport,
} from '../tooling/lib/mutation-freshness.mjs';
import { readManifest } from './manifest.js';

const decideRun = decide;

const POLICY = 'policy-a';
const NOW = '2026-12-10T12:00:00.000Z';

/** The time `hours` before NOW. */
function hoursAgo(hours: number) {
  return new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
}

function record(overrides: Partial<MutationRecord> = {}): MutationRecord {
  return {
    killed: 9,
    survived: 1,
    noCoverage: 0,
    timeout: 0,
    total: 10,
    policy: POLICY,
    tree: 'tree-landed',
    sha: 'sha-landed',
    base: 'dev',
    event: 'pull_request',
    pr: 10,
    score: 90,
    floor: 85,
    passed: true,
    ...overrides,
  };
}

function evidence(hours: number, overrides: Partial<Evidence> = {}): Evidence {
  return {
    url: `https://github.com/runs/${hours}`,
    completedAt: hoursAgo(hours),
    conclusion: 'success',
    record: record(),
    scope: 'baseline',
    ...overrides,
  };
}

describe('mutation freshness', () => {
  it('UIC-TOOLING-2.6 reuses a six-day-old pass on the target branch and keeps its completion time', () => {
    const pass = evidence(6 * 24);
    const decision = decideRun({ now: NOW, policy: POLICY, evidence: [pass] });
    expect(decision.action).toBe('reuse');
    expect(decision.evidence?.url).toBe(pass.url);
    expect(decision.evidence?.completedAt).toBe(hoursAgo(144));
    expect(decision.reason).toContain('score of 90');
  });

  it('UIC-TOOLING-2.6 runs the suite once the pass is exactly 168 hours old', () => {
    expect(decideRun({ now: NOW, policy: POLICY, evidence: [evidence(168)] }).action).toBe('run');
    expect(decideRun({ now: NOW, policy: POLICY, evidence: [evidence(167.99)] }).action).toBe(
      'reuse',
    );
  });

  it('UIC-TOOLING-2.6 runs the suite when no run exists yet', () => {
    const decision = decideRun({ now: NOW, policy: POLICY, evidence: [] });
    expect(decision).toEqual({
      action: 'run',
      reason: expect.stringContaining('no completed mutation run'),
      evidence: null,
    });
  });

  it('UIC-TOOLING-2.6 fails a score below the floor and never hides that failure behind an older pass', () => {
    const report = {
      thresholds: { break: 85 },
      files: {
        'src/a.ts': {
          mutants: [
            ...Array.from({ length: 8 }, () => ({ status: 'Killed' })),
            { status: 'Survived' },
            { status: 'NoCoverage' },
          ],
        },
      },
    };
    const context = { policy: POLICY, tree: 't', sha: 's', base: 'dev', event: 'push', pr: null };
    const below = recordFromReport(report, { ...context, exitCode: 1 });
    expect(below).toMatchObject({ score: 80, floor: 85, passed: false });
    const failed = evidence(1, { conclusion: 'failure', record: below });
    const decision = decideRun({ now: NOW, policy: POLICY, evidence: [evidence(48), failed] });
    expect(decision.action).toBe('run');
    expect(decision.evidence?.url).toBe(failed.url);
  });

  it('UIC-TOOLING-2.6 rejects an empty or unreadable report', () => {
    const context = { policy: POLICY, tree: 't', sha: 's', base: 'dev', event: 'push', pr: null };
    expect(() => recordFromReport({ files: {} }, { ...context, exitCode: 0 })).toThrow(
      'no mutants',
    );
    expect(parseRecord('not json')).toBeNull();
    expect(parseRecord(JSON.stringify({ policy: POLICY }))).toBeNull();
  });

  it('UIC-TOOLING-2.6 keeps the original timestamp across reuses, so the window still ends', () => {
    // A reuse writes no record, so the evidence the next check reads is the same run.
    const pass = evidence(24);
    const first = decideRun({ now: NOW, policy: POLICY, evidence: [pass] });
    const later = new Date(Date.parse(NOW) + 100 * 3_600_000).toISOString();
    const second = decideRun({ now: later, policy: POLICY, evidence: [pass] });
    const expired = new Date(Date.parse(NOW) + 144 * 3_600_000).toISOString();
    expect(first.evidence?.completedAt).toBe(pass.completedAt);
    expect(second).toMatchObject({ action: 'reuse', evidence: { completedAt: pass.completedAt } });
    expect(decideRun({ now: expired, policy: POLICY, evidence: [pass] }).action).toBe('run');
  });

  it('UIC-TOOLING-2.6 runs the suite after the policy changes', () => {
    const decision = decideRun({ now: NOW, policy: 'policy-b', evidence: [evidence(1)] });
    expect(decision.action).toBe('run');
  });

  it('UIC-TOOLING-2.6 prefers the candidate run and does not pass a candidate whose last run failed', () => {
    const own = evidence(2, { scope: 'candidate', record: record({ tree: 'tree-candidate' }) });
    expect(decideRun({ now: NOW, policy: POLICY, evidence: [evidence(1), own] }).evidence).toBe(
      own,
    );
    const ownFailed = evidence(1, { scope: 'candidate', conclusion: 'failure', record: null });
    expect(decideRun({ now: NOW, policy: POLICY, evidence: [evidence(3), ownFailed] }).action).toBe(
      'run',
    );
  });

  it.each(['candidate', 'baseline'] as const)(
    'UIC-TOOLING-2.6 runs again when the latest successful %s job has no readable record',
    (scope) => {
      const newer = evidence(1, { scope, record: parseRecord('unreadable') });
      const older = evidence(2, { scope });
      const decision = decideRun({ now: NOW, policy: POLICY, evidence: [older, newer] });
      expect(decision).toMatchObject({ action: 'run', evidence: newer });
    },
  );

  it('UIC-TOOLING-2.6 does not let an unrelated open pull request refresh the shared result', async () => {
    const context = {
      tree: 'tree-candidate',
      headSha: 'head-candidate',
      base: 'dev',
      landedTree: (pr: number) => Promise.resolve(pr === 10 ? 'tree-landed' : null),
      onBranch: () => Promise.resolve(false),
    };
    const run = { event: 'pull_request', head_branch: 'feature', head_sha: 'head-other' };
    const open = record({ pr: 11, tree: 'tree-open' });
    expect(await classify({ record: open, run }, context)).toBe('other');
    expect(await classify({ record: record(), run }, context)).toBe('baseline');
    expect(await classify({ record: record({ tree: 'tree-candidate' }), run }, context)).toBe(
      'candidate',
    );
    const otherBranch = record({ base: 'main', event: 'push' });
    expect(await classify({ record: otherBranch, run }, context)).toBe('other');
    const pushed = { event: 'push', head_branch: 'dev', head_sha: 'sha-dev' };
    expect(await classify({ record: null, run: pushed }, context)).toBe('baseline');
    const fresh = evidence(1, { scope: 'other', record: open });
    const decision = decideRun({ now: NOW, policy: POLICY, evidence: [fresh, evidence(200)] });
    expect(decision.action).toBe('run');
  });
});

/** A fetch that answers each call with the next status, and records the calls. */
function answering(statuses: number[]) {
  const calls: string[] = [];
  const fetchFn = (url: string) => {
    calls.push(url);
    const status = statuses[calls.length - 1] ?? 200;
    return Promise.resolve(new Response(JSON.stringify({ status }), { status }));
  };
  return { calls, fetchFn };
}
const noWait = () => Promise.resolve();

describe('mutation freshness GitHub calls', () => {
  it('UIC-TOOLING-2.6 retries a GitHub server error and returns the answer that follows', async () => {
    const { calls, fetchFn } = answering([502, 503, 200]);
    const body = await fetchGitHub('/runs', { fetchFn, sleep: noWait, token: 't' });
    expect(body).toEqual({ status: 200 });
    expect(calls).toHaveLength(3);
  });

  it('UIC-TOOLING-2.6 fails at once on a client error and after the last retry on server errors', async () => {
    const client = answering([404]);
    await expect(
      fetchGitHub('/runs', { fetchFn: client.fetchFn, sleep: noWait, token: 't' }),
    ).rejects.toThrow('GitHub /runs: 404');
    expect(client.calls).toHaveLength(1);
    const server = answering([500, 500, 500, 500]);
    await expect(
      fetchGitHub('/runs', { fetchFn: server.fetchFn, sleep: noWait, token: 't' }),
    ).rejects.toThrow('GitHub /runs: 500');
    expect(server.calls).toHaveLength(4);
  });

  it('UIC-TOOLING-2.6 waits longer before each retry', async () => {
    const waits: number[] = [];
    const { fetchFn } = answering([502, 502, 502, 200]);
    const sleep = (ms: number) => {
      waits.push(ms);
      return Promise.resolve();
    };
    await fetchGitHub('/runs', { fetchFn, sleep, token: 't' });
    expect(waits).toEqual([1000, 2000, 4000]);
  });
});

describe('mutation run install', () => {
  it('UIC-TOOLING-2.6 installs StrykerJS only for a mutation run, at an exact version the policy holds', () => {
    const manifest = readManifest();
    const stryker = Object.keys(manifest.devDependencies).filter((name) =>
      name.startsWith('@stryker-mutator/'),
    );
    expect(stryker).toEqual([]);
    expect(manifest.scripts['test:mutation']).toBe('node scripts/test-mutation.mjs');
    expect(readFileSync('scripts/test-mutation.mjs', 'utf8')).toMatch(
      /^const STRYKER_VERSION = '\d+\.\d+\.\d+';$/m,
    );
    expect(config.mutation.policyFiles).toContain('scripts/test-mutation.mjs');
  });
});
