import type { GitGraphCommit } from '../src/components/git-graph/git-graph-model.js';

const maria = { name: 'Maria Santos', email: 'maria@example.com' };
const kenji = { name: 'Kenji Watanabe', email: 'kenji@example.com' };

/** A commit of the test histories, hashed by its letter. */
export function commitOf(
  letter: string,
  parents: string[],
  date: string,
  extra: Partial<GitGraphCommit> = {},
): GitGraphCommit {
  return {
    hash: letter.repeat(40),
    parents: parents.map((parent) => parent.repeat(40)),
    subject: `Commit ${letter}`,
    author: maria,
    date,
    ...extra,
  };
}

/**
 * a ← b ← d (main, merge of c) and a ← c (feature): a fork and a merge, given out of order.
 */
export const forkAndMerge: GitGraphCommit[] = [
  commitOf('b', ['a'], '2026-12-01T10:00:00Z'),
  commitOf('a', [], '2026-12-01T09:00:00Z', { refs: [{ name: 'v1.0', kind: 'tag' }] }),
  commitOf('d', ['b', 'c'], '2026-12-01T12:00:00Z', {
    subject: 'Merge branch feature',
    body: 'Brings the feature in.\n\nCo-authored-by: Kenji Watanabe <kenji@example.com>',
    coAuthors: [kenji],
    stats: { files: 1, insertions: 2, deletions: 1 },
    refs: [
      { name: 'origin/main', kind: 'remote' },
      { name: 'main', kind: 'head' },
    ],
  }),
  commitOf('c', ['a'], '2026-12-01T11:00:00Z', {
    author: kenji,
    refs: [{ name: 'feature', kind: 'branch' }],
  }),
];
