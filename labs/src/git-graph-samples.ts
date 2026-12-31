import type { GitCommandRunner } from '../../src/components/git-graph/index.js';
import type { Key } from '../../src/core/props.js';

/** A person of the sample histories. */
interface SamplePerson {
  name: string;
  email: string;
}

interface SampleCommit {
  hash: string;
  parents: string[];
  subject: string;
  body: string;
  author: SamplePerson;
  committer: SamplePerson;
  date: string;
  /** What `--shortstat` prints: nothing for a merge, as Git prints by default. */
  stat: string;
}

const people = {
  maria: { name: 'Maria Santos', email: 'maria@example.com' },
  kenji: { name: 'Kenji Watanabe', email: 'kenji@example.com' },
  amara: { name: 'Amara Okafor', email: 'amara@example.com' },
  lucas: { name: 'Lucas Martin', email: 'lucas@example.com' },
  priya: { name: 'Priya Nair', email: 'priya@example.com' },
  jonas: { name: 'Jonas Berg', email: 'jonas@example.com' },
} satisfies Record<string, SamplePerson>;

type PersonName = keyof typeof people;

/** A 40 digit hex hash from a counter, the same on every run. */
function sampleHash(seed: number): string {
  let value = seed + 7;
  let hex = '';
  while (hex.length < 40) {
    value = (value * 7919 + 104_729) % 65_521;
    hex += value.toString(16).padStart(4, '0');
  }
  return hex.slice(0, 40);
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** A `--shortstat` summary that varies with the commit's number, the same on every run. */
function sampleStat(seed: number): string {
  const files = 1 + (seed % 4);
  const insertions = 1 + ((seed * 13) % 40);
  const deletions = (seed * 7) % 15;
  return [
    ` ${plural(files, 'file')} changed`,
    `${plural(insertions, 'insertion')}(+)`,
    ...(deletions > 0 ? [`${plural(deletions, 'deletion')}(-)`] : []),
  ].join(', ');
}

/** A tiny repository: branches as tips, commits made in time order. */
class SampleRepository {
  readonly commits = new Map<string, SampleCommit>();
  readonly branches = new Map<string, string>();
  readonly remotes = new Map<string, string>();
  readonly tags = new Map<string, string>();
  head = 'main';
  private count = 0;
  private time: number;

  constructor(start: string) {
    this.time = Date.parse(start);
  }

  commit(
    branch: string,
    subject: string,
    by: PersonName,
    options: { coAuthors?: PersonName[]; merge?: string; body?: string; minutes?: number } = {},
  ) {
    this.time += (options.minutes ?? 47) * 60_000;
    const tip = this.branches.get(branch);
    const merged = options.merge === undefined ? undefined : this.branches.get(options.merge);
    const hash = sampleHash(this.count);
    this.count += 1;
    const trailers = (options.coAuthors ?? [])
      .map((name) => `Co-authored-by: ${people[name].name} <${people[name].email}>`)
      .join('\n');
    this.commits.set(hash, {
      hash,
      parents: [tip, merged].filter((parent): parent is string => parent !== undefined),
      subject,
      body: [options.body ?? '', trailers].filter(Boolean).join('\n\n'),
      author: people[by],
      committer: people[by],
      date: new Date(this.time).toISOString(),
      stat: merged === undefined ? sampleStat(this.count) : '',
    });
    this.branches.set(branch, hash);
    return hash;
  }

  branch(name: string, from: string) {
    const tip = this.branches.get(from);
    if (tip) this.branches.set(name, tip);
  }

  /** Commits reachable from the tips, or from every ref. */
  private reachable(tips: readonly string[]): SampleCommit[] {
    const seen = new Set<string>();
    const stack = [...tips];
    while (stack.length > 0) {
      const hash = stack.pop();
      if (!hash || seen.has(hash)) continue;
      seen.add(hash);
      stack.push(...(this.commits.get(hash)?.parents ?? []));
    }
    return [...this.commits.values()].filter((commit) => seen.has(commit.hash));
  }

  private decorate(hash: string): string {
    const names: string[] = [];
    for (const [name, tip] of this.branches) {
      if (tip !== hash) continue;
      names.push(name === this.head ? `HEAD -> refs/heads/${name}` : `refs/heads/${name}`);
    }
    for (const [name, tip] of this.remotes) if (tip === hash) names.push(`refs/remotes/${name}`);
    for (const [name, tip] of this.tags) if (tip === hash) names.push(`tag: refs/tags/${name}`);
    return names.join(', ');
  }

  /**
   * What `git log` would print, in a scrambled order: the graph orders commits itself, so the
   * lab shows that an out-of-order history still draws.
   */
  log(branch: string | null, limit: number): string {
    const tips =
      branch === null
        ? [...this.branches.values(), ...this.remotes.values(), ...this.tags.values()]
        : [this.branches.get(branch) ?? this.remotes.get(branch) ?? ''];
    const commits = this.reachable(tips)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
    const scrambled = commits
      .map((commit, index) => ({ commit, rank: (index * 7919) % (commits.length + 3) }))
      .sort((a, b) => a.rank - b.rank)
      .map(({ commit }) => commit);
    return scrambled
      .map((commit) =>
        [
          `\u001e${commit.hash}`,
          commit.parents.join(' '),
          commit.author.name,
          commit.author.email,
          commit.date,
          commit.committer.name,
          commit.committer.email,
          this.decorate(commit.hash),
          commit.subject,
          commit.body,
          commit.stat ? `\n\n${commit.stat}\n` : '',
        ].join('\u001f'),
      )
      .join('\n');
  }

  refs(): string {
    return [
      ...[...this.branches.keys()].map(
        (name) => `refs/heads/${name}\u001f${name === this.head ? '*' : ' '}`,
      ),
      ...[...this.remotes.keys()].map((name) => `refs/remotes/${name}\u001f `),
    ].join('\n');
  }
}

/** One branch of commits in a row, with two tags. */
function buildLinear(): SampleRepository {
  const repo = new SampleRepository('2026-11-02T09:00:00Z');
  const steps: [string, PersonName][] = [
    ['Start the handbook', 'maria'],
    ['Add the contributing guide', 'maria'],
    ['Describe the release steps', 'kenji'],
    ['Fix broken links in the setup page', 'maria'],
    ['Add a glossary', 'amara'],
    ['Reword the introduction', 'maria'],
    ['Add diagrams to the overview', 'kenji'],
    ['Spell-check every page', 'amara'],
    ['Move the FAQ under Help', 'maria'],
    ['Document the keyboard shortcuts', 'kenji'],
    ['Update the screenshots', 'maria'],
    ['Prepare the second edition', 'maria'],
  ];
  steps.forEach(([subject, by], index) => {
    repo.commit('main', subject, by, { minutes: 300 + index * 31 });
    if (index === 4) repo.tags.set('v1.0', repo.branches.get('main') ?? '');
  });
  repo.tags.set('v2.0', repo.branches.get('main') ?? '');
  repo.remotes.set('origin/main', repo.branches.get('main') ?? '');
  return repo;
}

/** Many branches that fork from and merge into each other, with co-authors and remotes. */
function buildBusy(): SampleRepository {
  const repo = new SampleRepository('2026-12-01T08:00:00Z');
  repo.commit('main', 'Set up the project', 'maria');
  repo.commit('main', 'Add the build script', 'kenji');
  repo.branch('feature/search', 'main');
  repo.branch('feature/themes', 'main');
  repo.commit('feature/search', 'Add a search index', 'amara');
  repo.commit('main', 'Add a changelog', 'maria', { minutes: 12 });
  repo.commit('feature/themes', 'Add color tokens', 'lucas', { coAuthors: ['priya'] });
  repo.commit('feature/search', 'Rank results by match', 'amara', {
    body: 'Exact words first, then prefixes, then fuzzy matches.',
  });
  repo.branch('feature/search-ui', 'feature/search');
  repo.commit('feature/search-ui', 'Draw the search box', 'priya');
  repo.commit('feature/themes', 'Add the dark theme', 'lucas');
  repo.commit('main', 'Fix the start script on Windows', 'jonas', { minutes: 20 });
  repo.branch('fix/crash', 'main');
  repo.commit('fix/crash', 'Guard against an empty list', 'jonas');
  repo.commit('feature/search-ui', 'Show results as you type', 'priya', { coAuthors: ['amara'] });
  repo.commit('main', 'Merge branch fix/crash', 'maria', { merge: 'fix/crash' });
  repo.commit('feature/search', 'Merge branch main into feature/search', 'amara', {
    merge: 'main',
  });
  repo.commit('feature/themes', 'Follow the system theme', 'lucas', {
    coAuthors: ['priya', 'kenji'],
    body: 'Reads the preferred color scheme and updates when it changes.',
  });
  repo.commit('feature/search', 'Merge branch feature/search-ui', 'amara', {
    merge: 'feature/search-ui',
  });
  repo.commit('main', 'Merge branch feature/themes', 'maria', { merge: 'feature/themes' });
  repo.tags.set('v0.2.0', repo.branches.get('main') ?? '');
  repo.branch('feature/export', 'main');
  repo.commit('feature/export', 'Export to Markdown', 'kenji');
  repo.commit('feature/search', 'Highlight matched words', 'amara');
  repo.commit('feature/export', 'Export to PDF', 'kenji', { coAuthors: ['jonas'] });
  repo.commit('main', 'Merge branch feature/search', 'maria', { merge: 'feature/search' });
  repo.remotes.set('origin/feature/export', repo.branches.get('feature/export') ?? '');
  repo.commit('feature/export', 'Keep page breaks in PDF', 'kenji');
  repo.commit('main', 'Update the dependencies', 'jonas', { minutes: 15 });
  repo.remotes.set('origin/main', repo.branches.get('main') ?? '');
  repo.commit('main', 'Merge branch feature/export', 'maria', { merge: 'feature/export' });
  repo.commit('main', 'Write the release notes', 'maria', { coAuthors: ['kenji'] });
  repo.branch('feature/sync', 'main');
  repo.commit('feature/sync', 'Sync settings between devices', 'priya');
  repo.commit('main', 'Bump the version to 0.3.0', 'maria');
  repo.tags.set('v0.3.0', repo.branches.get('main') ?? '');
  repo.branches.delete('fix/crash');
  repo.branches.delete('feature/search-ui');
  return repo;
}

export const sampleRepositories = [
  { key: 'app', label: 'app' },
  { key: 'handbook', label: 'handbook' },
  { key: 'archive', label: 'archive' },
];

const repositories = new Map<Key, SampleRepository>([
  ['app', buildBusy()],
  ['handbook', buildLinear()],
]);

/** The value of an option such as `--max-count=20`. */
const optionValue = (args: readonly string[], name: string) =>
  args.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);

/**
 * Answers `git log` and `git for-each-ref` from the sample repositories after a short delay, as a
 * host's runner would answer from a server; `archive` always fails.
 */
export function createSampleRunner(delay = 400): GitCommandRunner {
  return (repository, args) =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        const repo = repositories.get(repository);
        if (!repo) {
          reject(new Error(`fatal: not a git repository: ${String(repository)}`));
          return;
        }
        if (args[0] === 'for-each-ref') {
          resolve(repo.refs());
          return;
        }
        const end = args.indexOf('--end-of-options');
        const branch = end >= 0 ? (args[end + 1] ?? null) : null;
        resolve(repo.log(branch, Number(optionValue(args, '--max-count') ?? 200)));
      }, delay);
    });
}

/** The output of `git log` for a repository's branch, read at once. */
export function readSampleLog(repository: 'app' | 'handbook', branch: string | null = null) {
  return repositories.get(repository)?.log(branch, 200) ?? '';
}
