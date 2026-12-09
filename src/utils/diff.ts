// Line, word and sequence diffs (specs/DIFF.md): Myers' algorithm in linear space.

/** What a hunk does to the old text: keeps, inserts or deletes its content. */
export type DiffKind = 'equal' | 'insert' | 'delete';

/** A run of lines that the two texts share, or that one of them adds. */
export interface LineDiffHunk {
  kind: DiffKind;
  /** The hunk's lines, without their line breaks. */
  lines: string[];
  /** The 1-based number the hunk's first line has, or would have, in the old text. */
  oldStart: number;
  /** The 1-based number the hunk's first line has, or would have, in the new text. */
  newStart: number;
}

/** A run of words, spaces and punctuation that the two texts share, or that one of them adds. */
export interface WordDiffHunk {
  kind: DiffKind;
  text: string;
}

/** A run of items that two sequences share, or that one of them adds. */
export interface SequenceDiffHunk<T> {
  kind: DiffKind;
  items: T[];
}

/** An edit on token lists: a kind and the tokens it covers. */
interface TokenEdit<T> {
  kind: DiffKind;
  tokens: T[];
}

/** The search state of one bisection: both texts, the furthest reach on each diagonal, both ways. */
interface Bisection<T> {
  a: readonly T[];
  b: readonly T[];
  /** The whole diff's work, charged with the comparisons each diagonal makes. */
  work: DiffWork;
  offset: number;
  delta: number;
  forward: Direction;
  backward: Direction;
}

/** One diagonal at one step of a search, forwards or backwards. */
interface DiagonalStep {
  d: number;
  k: number;
  isBackward: boolean;
}

/** The furthest reach on each diagonal of one direction, and the diagonals trimmed off the grid. */
interface Direction {
  reach: number[];
  trimStart: number;
  trimEnd: number;
}

// One search makes at most `maxSearchSteps` steps, whose diagonal bookkeeping grows with the
// square of the steps, and fewer on long texts, where each step may compare many tokens. A whole
// diff does at most `diffBudget` units of work over all its searches, counted as they are made
// (each comparison, and each token a comparison of two middles reads), so the limit follows the
// time spent rather than the texts' length: a unit costs about 20 to 40 ns, so a diff that spends
// its whole allowance stops within about a second.
const searchBudget = 200_000_000;
const diffBudget = 40_000_000;
const maxSearchSteps = 1000;
const minSearchSteps = 64;

/**
 * The token comparisons a diff may still make, shared by its recursive searches, and by several
 * diffs when a caller bounds their total. Once it is spent, each middle left is one deletion and
 * one insertion, so the diff is still correct but keeps fewer tokens in common.
 */
export interface DiffWork {
  remaining: number;
}

/** One diff's output, which its recursive comparisons append to, and the work it has left. */
interface DiffRun<T> {
  edits: Array<TokenEdit<T>>;
  work: DiffWork;
}

const wordToken = /[\p{L}\p{N}\p{M}_]+|\s+|[^\p{L}\p{N}\p{M}_\s]/gu;

function commonPrefixLength<T>(a: readonly T[], b: readonly T[]): number {
  let length = 0;
  while (length < a.length && length < b.length && a[length] === b[length]) length += 1;
  return length;
}

function commonSuffixLength<T>(a: readonly T[], b: readonly T[], prefix: number): number {
  let length = 0;
  while (
    length < a.length - prefix &&
    length < b.length - prefix &&
    a[a.length - 1 - length] === b[b.length - 1 - length]
  ) {
    length += 1;
  }
  return length;
}

/**
 * Extends diagonal `k` at step `d` in one direction and returns how far along the old text its
 * snake ends; the new text's position is that less `k`. Backwards, positions count from the ends of
 * both texts. It returns a number, with no result object or closure, since it runs once per diagonal and step.
 */
function extend<T>(search: Bisection<T>, { d, k, isBackward }: DiagonalStep): number {
  const { a, b, offset } = search;
  const { reach } = isBackward ? search.backward : search.forward;
  const index = offset + k;
  const below = reach[index - 1] ?? -1;
  const above = reach[index + 1] ?? -1;
  let x = k === -d || (k !== d && below < above) ? above : below + 1;
  let y = x - k;
  const start = x;
  if (isBackward) {
    const aEnd = a.length - 1;
    const bEnd = b.length - 1;
    while (x < a.length && y < b.length && a[aEnd - x] === b[bEnd - y]) {
      x += 1;
      y += 1;
    }
  } else {
    while (x < a.length && y < b.length && a[x] === b[y]) {
      x += 1;
      y += 1;
    }
  }
  reach[index] = x;
  // The tokens the snake matched, and the comparison that ended it.
  search.work.remaining -= x - start + 1;
  return x;
}

/** Runs step `d` forwards; returns the split point where a path meets the backward paths. */
function scanForward<T>(search: Bisection<T>, d: number): [number, number] | null {
  const { a, b, forward, backward, offset, delta } = search;
  for (let k = -d + forward.trimStart; k <= d - forward.trimEnd; k += 2) {
    const x = extend(search, { d, k, isBackward: false });
    const y = x - k;
    if (x > a.length) forward.trimEnd += 2;
    else if (y > b.length) forward.trimStart += 2;
    else if (delta % 2 !== 0) {
      const other = backward.reach[offset + delta - k] ?? -1;
      if (other !== -1 && x >= a.length - other) return [x, y];
    }
  }
  return null;
}

/** Runs step `d` backwards; returns the split point where a path meets the forward paths. */
function scanBackward<T>(search: Bisection<T>, d: number): [number, number] | null {
  const { a, b, forward, backward, offset, delta } = search;
  for (let k = -d + backward.trimStart; k <= d - backward.trimEnd; k += 2) {
    const x = extend(search, { d, k, isBackward: true });
    const y = x - k;
    if (x > a.length) backward.trimEnd += 2;
    else if (y > b.length) backward.trimStart += 2;
    else if (delta % 2 === 0) {
      const index = offset + delta - k;
      const other = forward.reach[index] ?? -1;
      if (other !== -1 && other >= a.length - x) return [other, offset + other - index];
    }
  }
  return null;
}

/**
 * The point either direction's search reached furthest along the texts (the most tokens of both
 * behind it), as a split of the old and new text, or null when neither left the start or the end.
 * Each direction's path to it is an edit path, so splitting there keeps the diff correct; only its
 * minimality is lost, and only around that one point.
 */
function furthestReach<T>(search: Bisection<T>): [number, number] | null {
  const { a, b, offset } = search;
  let best: [number, number] | null = null;
  let bestProgress = 0;
  const consider = (x: number, y: number, isBackward: boolean) => {
    if (x < 0 || y < 0 || x > a.length || y > b.length || x + y <= bestProgress) return;
    bestProgress = x + y;
    best = isBackward ? [a.length - x, b.length - y] : [x, y];
  };
  search.forward.reach.forEach((x, index) => consider(x, x - (index - offset), false));
  search.backward.reach.forEach((x, index) => consider(x, x - (index - offset), true));
  const total = a.length + b.length;
  return bestProgress > 0 && bestProgress < total ? best : null;
}

/**
 * Finds a point on a shortest edit path by searching from both ends until the paths meet (Myers'
 * middle snake), so the diff needs memory linear in the texts' lengths. The search stops after
 * `maxSearchSteps` steps, or fewer on long texts (`searchBudget` over their length), and
 * then splits at the point it reached furthest, so texts that differ in many places diff in pieces
 * instead of blocking the page. It returns `null` (one deletion and one insertion) only once the
 * whole diff's work is spent. Only the diagonals the steps can reach are kept.
 */
function findSplit<T>(a: readonly T[], b: readonly T[], work: DiffWork): [number, number] | null {
  const length = a.length + b.length;
  const maxD = Math.ceil(length / 2);
  const steps = Math.min(
    maxD,
    maxSearchSteps,
    Math.max(minSearchSteps, Math.floor(searchBudget / length)),
  );
  const direction = (): Direction => {
    const reach = new Array<number>(2 * steps + 2).fill(-1);
    reach[steps + 1] = 0;
    return { reach, trimStart: 0, trimEnd: 0 };
  };
  const search: Bisection<T> = {
    a,
    b,
    offset: steps,
    work,
    delta: a.length - b.length,
    forward: direction(),
    backward: direction(),
  };
  for (let d = 0; d < steps; d += 1) {
    if (work.remaining <= 0) return null;
    const split = scanForward(search, d) ?? scanBackward(search, d);
    if (split) return split;
  }
  return furthestReach(search);
}

/** Whether two sequences share no token, found in linear time. */
function isDisjoint<T>(a: readonly T[], b: readonly T[]): boolean {
  const seen = new Set(a);
  return !b.some((token) => seen.has(token));
}

function diffTokens<T>(
  a: readonly T[],
  b: readonly T[],
  run: DiffRun<T> = { edits: [], work: { remaining: diffBudget } },
): Array<TokenEdit<T>> {
  const { edits, work } = run;
  // The linear reading below (prefix, suffix, slices and the shared-token check) is work too.
  work.remaining -= a.length + b.length;
  const prefix = commonPrefixLength(a, b);
  const suffix = commonSuffixLength(a, b, prefix);
  const oldMiddle = a.slice(prefix, a.length - suffix);
  const newMiddle = b.slice(prefix, b.length - suffix);
  edits.push({ kind: 'equal', tokens: a.slice(0, prefix) });
  // Middles with nothing in common have one shortest edit, which the search would take quadratic
  // time to find: delete the one and insert the other.
  if (oldMiddle.length === 0 || newMiddle.length === 0 || isDisjoint(oldMiddle, newMiddle)) {
    edits.push({ kind: 'delete', tokens: oldMiddle }, { kind: 'insert', tokens: newMiddle });
  } else {
    const split = findSplit(oldMiddle, newMiddle, work);
    if (split) {
      const [x, y] = split;
      diffTokens(oldMiddle.slice(0, x), newMiddle.slice(0, y), run);
      diffTokens(oldMiddle.slice(x), newMiddle.slice(y), run);
    } else {
      edits.push({ kind: 'delete', tokens: oldMiddle }, { kind: 'insert', tokens: newMiddle });
    }
  }
  edits.push({ kind: 'equal', tokens: a.slice(a.length - suffix) });
  return edits;
}

function appendTokens<T>(target: T[], source: readonly T[]) {
  for (const token of source) target.push(token);
}

/**
 * Merges edits into hunks: empty edits go, neighbours of one kind join, and each run of changes
 * between two equal hunks becomes one deletion followed by one insertion.
 */
function toHunks<T>(edits: Array<TokenEdit<T>>): Array<TokenEdit<T>> {
  const hunks: Array<TokenEdit<T>> = [];
  let deleted: T[] = [];
  let inserted: T[] = [];
  const flush = () => {
    if (deleted.length > 0) hunks.push({ kind: 'delete', tokens: deleted });
    if (inserted.length > 0) hunks.push({ kind: 'insert', tokens: inserted });
    deleted = [];
    inserted = [];
  };
  for (const edit of edits) {
    if (edit.kind === 'delete') appendTokens(deleted, edit.tokens);
    else if (edit.kind === 'insert') appendTokens(inserted, edit.tokens);
    else if (edit.tokens.length > 0) {
      flush();
      const last = hunks.at(-1);
      if (last?.kind === 'equal') appendTokens(last.tokens, edit.tokens);
      else hunks.push({ kind: 'equal', tokens: edit.tokens });
    }
  }
  flush();
  return hunks;
}

/** Splits a text into lines at `\n`, `\r\n` or `\r`; a final line break ends the last line. */
export function splitLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

/**
 * Folds a run of only spaces between two changes into them, so "quick brown" replaced by
 * "slow red" reads as one change rather than two around a shared space.
 */
function joinSpacedChanges(hunks: Array<TokenEdit<string>>): Array<TokenEdit<string>> {
  const edits = hunks.flatMap((hunk, index): Array<TokenEdit<string>> => {
    const isSpace = hunk.kind === 'equal' && hunk.tokens.every((token) => token.trim() === '');
    const isBetweenChanges =
      index > 0 && index < hunks.length - 1 && hunks[index + 1]?.kind !== 'equal';
    if (!isSpace || !isBetweenChanges) return [hunk];
    return [
      { kind: 'delete', tokens: hunk.tokens },
      { kind: 'insert', tokens: hunk.tokens },
    ];
  });
  return toHunks(edits);
}

/**
 * The line diff of two texts: equal, deleted and inserted runs of lines in order, each with the
 * numbers its first line has in the old and the new text. A change deletes before it inserts.
 */
export function diffLines(oldText: string, newText: string): LineDiffHunk[] {
  const hunks = toHunks(diffTokens(splitLines(oldText), splitLines(newText)));
  let oldStart = 1;
  let newStart = 1;
  return hunks.map(({ kind, tokens }) => {
    const hunk = { kind, lines: tokens, oldStart, newStart };
    if (kind !== 'insert') oldStart += tokens.length;
    if (kind !== 'delete') newStart += tokens.length;
    return hunk;
  });
}

/** The tokens `diffWords` compares whole: words, runs of spaces and single punctuation marks. */
export function splitWords(text: string): string[] {
  return text.match(wordToken) ?? [];
}

/**
 * The word diff of two texts: equal, deleted and inserted runs of text in order. Words (letters,
 * digits and underscores), runs of spaces and single punctuation marks are compared whole. `work`
 * bounds the comparisons it makes (a diff's own allowance by default) and is spent by them.
 */
export function diffWords(
  oldText: string,
  newText: string,
  work: DiffWork = { remaining: diffBudget },
): WordDiffHunk[] {
  const oldTokens = splitWords(oldText);
  const newTokens = splitWords(newText);
  const edits = diffTokens(oldTokens, newTokens, { edits: [], work });
  return joinSpacedChanges(toHunks(edits)).map(({ kind, tokens }) => ({
    kind,
    text: tokens.join(''),
  }));
}

/**
 * The diff of two sequences of items compared with `===`, such as ids: equal, deleted and inserted
 * runs in order. A change deletes before it inserts.
 */
export function diffSequences<T>(
  oldItems: readonly T[],
  newItems: readonly T[],
): Array<SequenceDiffHunk<T>> {
  return toHunks(diffTokens(oldItems, newItems)).map(({ kind, tokens }) => ({
    kind,
    items: tokens,
  }));
}
