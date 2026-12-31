import { describe, expect, it } from 'vitest';
import { commitOf, forkAndMerge } from '../../../test/git-graph-fixtures.js';
import { layoutGitGraph, orderGitCommits } from './git-graph-model.js';

const letters = (hashes: readonly { hash: string }[]) => hashes.map((entry) => entry.hash[0]);

describe('git graph model', () => {
  it('UIC-GIT-GRAPH-1.1 orders commits given out of order, children first, newest first', () => {
    expect(letters(orderGitCommits(forkAndMerge))).toEqual(['d', 'c', 'b', 'a']);
  });

  it('UIC-GIT-GRAPH-1.1 keeps a commit before its parent even when its date is older', () => {
    const skewed = [
      commitOf('a', [], '2026-12-02T00:00:00Z'),
      commitOf('b', ['a'], '2026-12-01T00:00:00Z'),
      commitOf('b', ['a'], '2026-12-03T00:00:00Z', { subject: 'A repeat' }),
    ];
    const ordered = orderGitCommits(skewed);
    expect(letters(ordered)).toEqual(['b', 'a']);
    expect(ordered[0]?.subject).toBe('Commit b');
  });

  it('UIC-GIT-GRAPH-1.1 lays a fork and a merge out in two lanes with their own colors', () => {
    const rows = layoutGitGraph(orderGitCommits(forkAndMerge));
    const [d, c, b, a] = rows;
    // The merge opens a lane for its second parent after its own.
    expect(d).toMatchObject({ column: 0, color: 0, width: 2 });
    expect(d?.lines).toEqual([
      { kind: 'out', from: 0, to: 0, color: 0 },
      { kind: 'out', from: 0, to: 1, color: 1 },
    ]);
    expect(c).toMatchObject({ column: 1, color: 1 });
    expect(c?.lines).toEqual([
      { kind: 'in', from: 1, to: 1, color: 1 },
      { kind: 'pass', from: 0, to: 0, color: 0 },
      { kind: 'out', from: 1, to: 1, color: 1 },
    ]);
    expect(b).toMatchObject({ column: 0, color: 0 });
    // Both lanes wait for the root, which takes the leftmost and ends the other.
    expect(a).toMatchObject({ column: 0, color: 0, width: 2 });
    expect(a?.lines).toEqual([
      { kind: 'in', from: 0, to: 0, color: 0 },
      { kind: 'in', from: 1, to: 0, color: 1 },
    ]);
  });

  it('UIC-GIT-GRAPH-1.1 joins a second parent to the lane already waiting for it', () => {
    const rows = layoutGitGraph([
      commitOf('c', ['a'], '2026-12-01T03:00:00Z'),
      commitOf('m', ['b', 'a'], '2026-12-01T02:00:00Z'),
      commitOf('b', ['a'], '2026-12-01T01:00:00Z'),
      commitOf('a', [], '2026-12-01T00:00:00Z'),
    ]);
    expect(rows[1]).toMatchObject({ column: 1 });
    expect(rows[1]?.lines).toContainEqual({ kind: 'out', from: 1, to: 0, color: 0 });
  });

  it('UIC-GIT-GRAPH-1.1 draws a parent outside the list off the end', () => {
    const [row] = layoutGitGraph([commitOf('b', ['a'], '2026-12-01T00:00:00Z')]);
    expect(row?.lines).toEqual([{ kind: 'out', from: 0, to: 0, color: 0 }]);
  });
});
