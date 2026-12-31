import { describe, expect, it, vi } from 'vitest';
import type { Key } from '../../core/props.js';
import {
  createGitLogSource,
  GIT_GRAPH_BRANCH_FORMAT,
  GIT_GRAPH_LOG_FORMAT,
  readGitBranches,
  readGitLog,
} from './git-log.js';

const field = '\u001f';
const record = (fields: string[]) => `\u001e${fields.join(field)}`;
const hashA = 'a'.repeat(40);
const hashB = 'b'.repeat(40);

const log = [
  record([
    hashB,
    hashA,
    'Maria Santos',
    'maria@example.com',
    '2026-12-01T10:00:00+01:00',
    'Kenji Watanabe',
    'kenji@example.com',
    'HEAD -> refs/heads/main, refs/remotes/origin/main, refs/remotes/origin/HEAD, tag: refs/tags/v1.0',
    'Add the search box',
    'Draws a field above the list.\n\nCo-authored-by: Amara Okafor <amara@example.com>\n',
    '\n\n 3 files changed, 12 insertions(+), 1 deletion(-)\n',
  ]),
  '\n',
  record([
    hashA,
    '',
    'Maria Santos',
    'maria@example.com',
    '2026-12-01T09:00:00+01:00',
    'Maria Santos',
    'maria@example.com',
    '',
    'Start',
    '',
    '\n\n 1 file changed, 4 insertions(+)\n',
  ]),
  record(['not a hash', '', '', '', '', '', '', '', '', '']),
].join('');

describe('git log reading', () => {
  it('UIC-GIT-GRAPH-2.1 reads commits, co-authors, the committer and refs', () => {
    const [b, a, ...rest] = readGitLog(log);
    expect(rest).toEqual([]);
    expect(b).toEqual({
      hash: hashB,
      parents: [hashA],
      subject: 'Add the search box',
      body: 'Draws a field above the list.',
      author: { name: 'Maria Santos', email: 'maria@example.com' },
      coAuthors: [{ name: 'Amara Okafor', email: 'amara@example.com' }],
      committer: { name: 'Kenji Watanabe', email: 'kenji@example.com' },
      date: '2026-12-01T10:00:00+01:00',
      refs: [
        { name: 'main', kind: 'head' },
        { name: 'origin/main', kind: 'remote' },
        { name: 'v1.0', kind: 'tag' },
      ],
      stats: { files: 3, insertions: 12, deletions: 1 },
    });
    expect(a).toEqual({
      hash: hashA,
      parents: [],
      subject: 'Start',
      author: { name: 'Maria Santos', email: 'maria@example.com' },
      date: '2026-12-01T09:00:00+01:00',
      refs: [],
      stats: { files: 1, insertions: 4, deletions: 0 },
    });
  });

  it('UIC-GIT-GRAPH-2.1 reads branches, local first, the checked-out one current', () => {
    const output = [
      `refs/remotes/origin/HEAD${field} `,
      `refs/remotes/origin/main${field} `,
      `refs/heads/feature/search${field} `,
      `refs/heads/main${field}*`,
      `refs/tags/v1${field} `,
    ].join('\n');
    expect(readGitBranches(output)).toEqual([
      { name: 'feature/search', kind: 'branch', isCurrent: false },
      { name: 'main', kind: 'branch', isCurrent: true },
      { name: 'origin/main', kind: 'remote' },
    ]);
  });

  it('UIC-GIT-GRAPH-2.2 runs git through the host runner for branches and commits', async () => {
    const run = vi.fn(async (_repository: Key, args: readonly string[]) =>
      args[0] === 'log' ? log : `refs/heads/main${field}*`,
    );
    const source = createGitLogSource(run);
    expect(await source.readBranches('app')).toEqual([
      { name: 'main', kind: 'branch', isCurrent: true },
    ]);
    expect(run).toHaveBeenLastCalledWith('app', [
      'for-each-ref',
      `--format=${GIT_GRAPH_BRANCH_FORMAT}`,
      'refs/heads',
      'refs/remotes',
    ]);
    const all = await source.readCommits('app', { branch: null, limit: 50 });
    expect(all).toHaveLength(2);
    expect(run).toHaveBeenLastCalledWith('app', [
      'log',
      '--date-order',
      '--decorate=full',
      '--shortstat',
      `--format=${GIT_GRAPH_LOG_FORMAT}`,
      '--max-count=50',
      '--all',
      '--',
    ]);
    await source.readCommits('app', { branch: '--output=x', limit: 10 });
    expect(run.mock.lastCall?.[1].slice(-3)).toEqual(['--end-of-options', '--output=x', '--']);
  });
});
