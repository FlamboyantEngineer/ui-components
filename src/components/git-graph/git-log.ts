import type { Key } from '../../core/props.js';
import type {
  GitGraphChangeStats,
  GitGraphCommit,
  GitGraphPerson,
  GitGraphRef,
} from './git-graph-model.js';

/** A branch the graph can show alone. */
export interface GitGraphBranch {
  /** The short name, such as `main` or `origin/main`, which `git log` takes. */
  name: string;
  /** `branch` for a local branch, `remote` for a remote-tracking one. */
  kind: 'branch' | 'remote';
  /** The branch checked out in the repository. */
  isCurrent?: boolean | undefined;
}

/** What to read from a repository. */
export interface GitGraphReadOptions {
  /** The branch whose history to read, or `null` for every branch. */
  branch: string | null;
  /** The most commits to read, newest first. */
  limit: number;
}

/**
 * Where a graph's history comes from: the branches of a repository and its commits. The graph data
 * does not depend on how they are read, so a source may run Git, call a server or read a file.
 */
export interface GitGraphSource {
  readBranches: (repository: Key) => Promise<readonly GitGraphBranch[]>;
  readCommits: (
    repository: Key,
    options: GitGraphReadOptions,
  ) => Promise<readonly GitGraphCommit[]>;
}

/**
 * Runs `git` with the arguments in the repository and resolves with its standard output: the host's
 * way to reach Git (a server endpoint, a desktop shell's process call).
 */
export type GitCommandRunner = (repository: Key, args: readonly string[]) => Promise<string>;

/** Starts each commit record. */
const RECORD = '\u001e';
/** Separates a record's fields. */
const FIELD = '\u001f';

/**
 * The `git log --format` that `readGitLog` reads: hash, parents, author name, address and date,
 * committer name and address, full ref names (with `--decorate=full`), subject and body, then a
 * last field that `--shortstat` writes its summary into.
 */
export const GIT_GRAPH_LOG_FORMAT =
  '%x1e%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%cn%x1f%ce%x1f%D%x1f%s%x1f%b%x1f';

/** The `git for-each-ref --format` that `readGitBranches` reads: full name, then `*` if checked out. */
export const GIT_GRAPH_BRANCH_FORMAT = '%(refname)%1f%(HEAD)';

const shortStat = /(\d+) files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?/;

const countOf = (value: string | undefined) => Number(value ?? '0');

/** The summary `--shortstat` writes, or undefined without one (a merge, an empty commit). */
function readStats(text: string | undefined): GitGraphChangeStats | undefined {
  const match = shortStat.exec(text ?? '');
  if (!match) return undefined;
  return {
    files: countOf(match[1]),
    insertions: countOf(match[2]),
    deletions: countOf(match[3]),
  };
}

const coAuthorLine = /^co-authored-by:\s*(.+?)\s*(?:<([^>]*)>)?\s*$/i;

function readPerson(name: string | undefined, email: string | undefined): GitGraphPerson {
  const address = email?.trim() ?? '';
  const person: GitGraphPerson = { name: name?.trim() || address || '?' };
  if (address) person.email = address;
  return person;
}

/** One decoration of `%D` with `--decorate=full`, or null for one the graph leaves out. */
function readRef(decoration: string): GitGraphRef | null {
  const head = /^HEAD -> refs\/heads\/(.+)$/.exec(decoration);
  if (head?.[1]) return { name: head[1], kind: 'head' };
  if (decoration === 'HEAD') return { name: 'HEAD', kind: 'head' };
  const tag = /^tag: refs\/tags\/(.+)$/.exec(decoration);
  if (tag?.[1]) return { name: tag[1], kind: 'tag' };
  const branch = /^refs\/heads\/(.+)$/.exec(decoration);
  if (branch?.[1]) return { name: branch[1], kind: 'branch' };
  const remote = /^refs\/remotes\/(.+)$/.exec(decoration);
  // A remote's HEAD only repeats its default branch.
  if (remote?.[1] && !remote[1].endsWith('/HEAD')) return { name: remote[1], kind: 'remote' };
  return null;
}

function readRefs(decorations: string): GitGraphRef[] {
  return decorations
    .split(', ')
    .map((decoration) => readRef(decoration.trim()))
    .filter((ref): ref is GitGraphRef => ref !== null);
}

/** The body without its `Co-authored-by:` trailers, and the people they name. */
function readBody(body: string) {
  const coAuthors: GitGraphPerson[] = [];
  const lines = body.split('\n').filter((line) => {
    const match = coAuthorLine.exec(line.trim());
    if (!match) return true;
    coAuthors.push(readPerson(match[1], match[2]));
    return false;
  });
  return { body: lines.join('\n').trim(), coAuthors };
}

function readRecord(record: string): GitGraphCommit | null {
  const [
    hash,
    parents,
    authorName,
    authorEmail,
    date,
    committerName,
    committerEmail,
    refs,
    subject,
    rest,
    stat,
  ] = record.split(FIELD);
  if (!hash || !/^[0-9a-f]{4,64}$/i.test(hash.trim())) return null;
  const author = readPerson(authorName, authorEmail);
  const commit: GitGraphCommit = {
    hash: hash.trim(),
    parents: (parents ?? '').split(' ').filter((parent) => parent !== ''),
    subject: subject?.trim() ?? '',
    author,
    date: date?.trim() ?? '',
    refs: readRefs(refs ?? ''),
  };
  const committer = committerName ? readPerson(committerName, committerEmail) : undefined;
  return addDetails(commit, { ...readBody(rest ?? ''), committer, stats: readStats(stat) });
}

/** The commit with the details it has: the body, co-authors, another committer and the counts. */
function addDetails(
  commit: GitGraphCommit,
  {
    body,
    coAuthors,
    committer,
    stats,
  }: ReturnType<typeof readBody> & {
    committer: GitGraphPerson | undefined;
    stats: GitGraphChangeStats | undefined;
  },
): GitGraphCommit {
  const { author } = commit;
  if (body) commit.body = body;
  if (coAuthors.length > 0) commit.coAuthors = coAuthors;
  if (committer && (committer.name !== author.name || committer.email !== author.email))
    commit.committer = committer;
  if (stats) commit.stats = stats;
  return commit;
}

/**
 * Reads the output of `git log --decorate=full --shortstat --format=<GIT_GRAPH_LOG_FORMAT>` into
 * commits, in the order Git wrote them, with their change counts when Git wrote them. A record
 * without a hash is skipped.
 */
export function readGitLog(output: string): GitGraphCommit[] {
  return output
    .split(RECORD)
    .map(readRecord)
    .filter((commit): commit is GitGraphCommit => commit !== null);
}

/**
 * Reads the output of `git for-each-ref --format=<GIT_GRAPH_BRANCH_FORMAT> refs/heads refs/remotes`
 * into branches, local ones first, leaving out each remote's HEAD.
 */
export function readGitBranches(output: string): GitGraphBranch[] {
  const branches = output.split('\n').flatMap((line): GitGraphBranch[] => {
    const [name = '', head = ''] = line.trim().split(FIELD);
    const local = /^refs\/heads\/(.+)$/.exec(name);
    if (local?.[1]) return [{ name: local[1], kind: 'branch', isCurrent: head.trim() === '*' }];
    const remote = /^refs\/remotes\/(.+)$/.exec(name);
    if (remote?.[1] && !remote[1].endsWith('/HEAD')) return [{ name: remote[1], kind: 'remote' }];
    return [];
  });
  return [
    ...branches.filter((branch) => branch.kind === 'branch'),
    ...branches.filter((branch) => branch.kind === 'remote'),
  ];
}

/**
 * A source that runs Git through the host's runner and reads its output: `for-each-ref` for the
 * branches, and `log` for the commits of one branch or of every branch, newest first.
 */
export function createGitLogSource(run: GitCommandRunner): GitGraphSource {
  return {
    async readBranches(repository) {
      const output = await run(repository, [
        'for-each-ref',
        `--format=${GIT_GRAPH_BRANCH_FORMAT}`,
        'refs/heads',
        'refs/remotes',
      ]);
      return readGitBranches(output);
    },
    async readCommits(repository, { branch, limit }) {
      const output = await run(repository, [
        'log',
        '--date-order',
        '--decorate=full',
        '--shortstat',
        `--format=${GIT_GRAPH_LOG_FORMAT}`,
        `--max-count=${Math.max(1, Math.floor(limit))}`,
        // A branch name never starts an option, even one a reader typed.
        ...(branch === null ? ['--all'] : ['--end-of-options', branch]),
        '--',
      ]);
      return readGitLog(output);
    },
  };
}
