// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { planShards } from '../scripts/lib/lab-shards.mjs';
import { checkPlan, recordFileDurations } from '../scripts/lib/unit-shards.mjs';

const report = (name: string, seconds: number) => ({
  testResults: [{ name, startTime: 1000, endTime: 1000 + seconds * 1000 }],
});

describe('unit shards', () => {
  it('UIC-LABS-1.7 deals plain files across shards by their seconds, a new file by the median', () => {
    const files = ['board.test.tsx', 'badge.test.tsx', 'new.test.ts', 'table.test.tsx'];
    const durations = { 'badge.test.tsx': 2, 'board.test.tsx': 9, 'table.test.tsx': 5 };
    const shards = planShards(
      files.map((file) => ({ file })),
      durations,
      2,
    );
    expect(shards.map((shard) => shard.tests.map((test) => test.file))).toEqual([
      ['board.test.tsx', 'badge.test.tsx'],
      ['new.test.ts', 'table.test.tsx'],
    ]);
    expect(shards.map((shard) => shard.seconds)).toEqual([11, 10]);
  });

  it('UIC-LABS-1.7 records the seconds of each file, its loading included, from every report', () => {
    expect(
      recordFileDurations(
        [report('/repo/test/tooling.test.ts', 3.21), report('/repo/src/core/provider.test.tsx', 0)],
        '/repo',
      ),
    ).toEqual({ 'src/core/provider.test.tsx': 0.5, 'test/tooling.test.ts': 3.7 });
  });

  it('UIC-LABS-1.7 refuses a plan that would leave a file unrun', () => {
    const files = ['a.test.ts', 'b.test.ts', 'c.test.ts'];
    const shards = [['a.test.ts', 'b.test.ts'], ['c.test.ts']];
    expect(() => checkPlan(files, shards, ['b.test.ts', 'a.test.ts'], 0)).not.toThrow();
    expect(() => checkPlan([...files, 'd.test.ts'], shards, ['c.test.ts'], 1)).toThrow(
      'no unit shard runs d.test.ts',
    );
    expect(() => checkPlan(files, shards, ['a.test.ts'], 0)).toThrow(
      'Vitest does not select b.test.ts for its shard',
    );
  });
});
