/** Someone who wrote or committed a change. */
export interface GitGraphPerson {
  /** The name Git records. */
  name: string;
  /** The address Git records, when known. */
  email?: string | undefined;
  /** A picture of the person, when the host has one. */
  avatarSrc?: string | undefined;
}

/** What a ref names: the checked-out branch, a local branch, a remote branch or a tag. */
export type GitGraphRefKind = 'head' | 'branch' | 'remote' | 'tag';

/** A branch, remote branch or tag pointing at a commit. */
export interface GitGraphRef {
  /** The short name Git shows, such as `main`, `origin/main` or `v1.2.0`. */
  name: string;
  kind: GitGraphRefKind;
}

/** How much a commit changed, as `git log --shortstat` counts it. */
export interface GitGraphChangeStats {
  files: number;
  insertions: number;
  deletions: number;
}

/** A page about a commit that its card links to, such as the commit on the remote's site. */
export interface GitGraphCommitLink {
  href: string;
  /** The link's text, such as `Open on example.com`. */
  label: string;
}

/** One commit, with the hashes of its parents. */
export interface GitGraphCommit {
  /** The full commit hash. */
  hash: string;
  /** The parents' full hashes, first parent first. A parent outside the list draws a lane off the end. */
  parents: readonly string[];
  /** The first line of the message. */
  subject: string;
  /** The rest of the message, trimmed. */
  body?: string | undefined;
  author: GitGraphPerson;
  /** The people a `Co-authored-by:` trailer names. */
  coAuthors?: readonly GitGraphPerson[] | undefined;
  /** The committer, when it is someone other than the author. */
  committer?: GitGraphPerson | undefined;
  /** When the author made the change, as an ISO 8601 date and time. */
  date: string;
  /** The branches and tags at this commit. */
  refs?: readonly GitGraphRef[] | undefined;
  /** How much it changed against its first parent, when known. */
  stats?: GitGraphChangeStats | undefined;
}

/** A line in a row's graph cell, between lane columns. */
export interface GitGraphLine {
  /**
   * `pass` crosses the row from top to bottom; `in` comes from the top into the commit's node;
   * `out` leaves the node toward the bottom.
   */
  kind: 'pass' | 'in' | 'out';
  /** The lane it starts in: at the top for `pass` and `in`, the node's for `out`. */
  from: number;
  /** The lane it ends in: at the bottom for `pass` and `out`, the node's for `in`. */
  to: number;
  /** The lane's color slot. */
  color: number;
}

/** Where one commit's row draws its node and lines. */
export interface GitGraphRowLayout {
  hash: string;
  /** The lane of the commit's node, counted from 0 at the start edge. */
  column: number;
  /** The color slot of the commit's lane. */
  color: number;
  /** The lanes the row is wide. */
  width: number;
  lines: readonly GitGraphLine[];
}

interface Lane {
  hash: string;
  color: number;
}

/** The first free slot at or after `start`, else one past the end. */
function findFreeLane(lanes: readonly (Lane | null)[], start: number): number {
  for (let index = start; index < lanes.length; index += 1) {
    if (!lanes[index]) return index;
  }
  return Math.max(lanes.length, start);
}

function trimLanes(lanes: (Lane | null)[]): (Lane | null)[] {
  let end = lanes.length;
  while (end > 0 && !lanes[end - 1]) end -= 1;
  return lanes.slice(0, end);
}

interface LayoutState {
  lanes: (Lane | null)[];
  nextColor: number;
}

/** Sends the commit's parents down: the first in its own lane, the others into lanes of their own. */
function placeParents(
  commit: GitGraphCommit,
  { column, color }: { column: number; color: number },
  state: LayoutState,
) {
  const after = state.lanes;
  const lines: GitGraphLine[] = [];
  [...new Set(commit.parents)].forEach((parent, index) => {
    if (index === 0) {
      after[column] = { hash: parent, color };
      lines.push({ kind: 'out', from: column, to: column, color });
      return;
    }
    const waiting = after.findIndex((lane) => lane?.hash === parent);
    const lane = waiting >= 0 ? after[waiting] : undefined;
    if (lane) {
      lines.push({ kind: 'out', from: column, to: waiting, color: lane.color });
      return;
    }
    const slot = findFreeLane(after, column + 1);
    const newColor = state.nextColor;
    state.nextColor += 1;
    after[slot] = { hash: parent, color: newColor };
    lines.push({ kind: 'out', from: column, to: slot, color: newColor });
  });
  return lines;
}

/**
 * Lays the commits out in lanes, one row each, in the order given, which lists every commit before
 * its parents (`orderGitCommits`). A commit takes the leftmost lane waiting for it, or the first free
 * one; its first parent continues that lane and each other parent joins the lane waiting for it or
 * opens a new lane, with a new color, after it.
 */
export function layoutGitGraph(commits: readonly GitGraphCommit[]): GitGraphRowLayout[] {
  const state: LayoutState = { lanes: [], nextColor: 0 };
  return commits.map((commit) => {
    const before = state.lanes;
    const incoming = before.flatMap((lane, index) => (lane?.hash === commit.hash ? [index] : []));
    const first = incoming[0];
    const column = first ?? findFreeLane(before, 0);
    const firstLane = first === undefined ? undefined : before[first];
    const color = firstLane?.color ?? state.nextColor;
    if (!firstLane) state.nextColor += 1;
    const lines: GitGraphLine[] = incoming.map((index) => ({
      kind: 'in',
      from: index,
      to: column,
      color: before[index]?.color ?? color,
    }));
    const after = before.map((lane) => (lane?.hash === commit.hash ? null : lane));
    after.forEach((lane, index) => {
      if (lane) lines.push({ kind: 'pass', from: index, to: index, color: lane.color });
    });
    state.lanes = after;
    lines.push(...placeParents(commit, { column, color }, state));
    state.lanes = trimLanes(state.lanes);
    const width = Math.max(before.length, state.lanes.length, column + 1);
    return { hash: commit.hash, column, color, width, lines };
  });
}

/** The commit's date in milliseconds, or the earliest time when it does not parse. */
function readTime(commit: GitGraphCommit): number {
  const time = Date.parse(commit.date);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * Orders commits given in any order so that each comes before its parents, newest first among those
 * that may come next, as `git log --date-order` does. Commits that share a hash keep the first.
 */
export function orderGitCommits(commits: readonly GitGraphCommit[]): GitGraphCommit[] {
  const byHash = new Map<string, GitGraphCommit>();
  for (const commit of commits) if (!byHash.has(commit.hash)) byHash.set(commit.hash, commit);
  const children = new Map<string, number>();
  for (const commit of byHash.values()) {
    for (const parent of new Set(commit.parents)) {
      if (byHash.has(parent)) children.set(parent, (children.get(parent) ?? 0) + 1);
    }
  }
  const ready = [...byHash.values()].filter((commit) => !children.get(commit.hash));
  const ordered: GitGraphCommit[] = [];
  while (ready.length > 0) {
    let newest = 0;
    ready.forEach((commit, index) => {
      const best = ready[newest];
      if (best && readTime(commit) > readTime(best)) newest = index;
    });
    const [commit] = ready.splice(newest, 1);
    if (!commit) break;
    ordered.push(commit);
    for (const parent of new Set(commit.parents)) {
      const left = (children.get(parent) ?? 0) - 1;
      children.set(parent, left);
      const next = byHash.get(parent);
      if (left === 0 && next) ready.push(next);
    }
  }
  return ordered;
}
