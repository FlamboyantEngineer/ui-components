// Pure text comparison for InlineTextDiff: one contiguous change, or every changed word run.

import { diffWords } from '../../utils/diff.js';
import { measureCommonEnds } from '../../utils/measure-common-ends.js';

export interface InlineTextDiffSegment {
  kind: 'text' | 'removed' | 'added';
  text: string;
}

export interface TextDiffParts {
  /** Unchanged text before the change. */
  prefix: string;
  removed: string;
  added: string;
  /** Unchanged text after the change. */
  suffix: string;
}

export interface TextDiffExcerptOptions {
  /** Characters of unchanged text kept on each side. Defaults to 24. */
  context?: number | undefined;
  /** Characters kept of each changed run. Defaults to 100. */
  run?: number | undefined;
}

/** Whether a UTF-16 offset lies between the two units of one code point. */
function splitsPair(text: string, at: number): boolean {
  const before = text.charCodeAt(at - 1);
  const after = text.charCodeAt(at);
  return before >= 0xd8_00 && before <= 0xdb_ff && after >= 0xdc_00 && after <= 0xdf_ff;
}

function shorten(value: string, limit: number, keepEnd: boolean): string {
  const count = Math.trunc(limit);
  if (!(count > 0)) return '';
  if (value.length <= count) return value;
  // Only visit the characters the excerpt can keep, from the end nearest the change.
  const step = keepEnd ? -1 : 1;
  const boundary = keepEnd ? 0 : value.length;
  let cut = keepEnd ? value.length : 0;
  for (let used = 0; used < count; used += 1) {
    cut += step;
    if (splitsPair(value, cut)) cut += step;
    if (cut === boundary) return value;
  }
  return keepEnd ? `…${value.slice(cut)}` : `${value.slice(0, cut)}…`;
}

/**
 * Splits two values around their one contiguous change: the longest common prefix and suffix are
 * kept, and the middle of each value is what was removed and added. A cut never divides a code point.
 */
export function splitTextDiff(before: string, after: string): TextDiffParts {
  const shared = measureCommonEnds(before, after);
  let start = shared.prefix;
  let leftEnd = before.length - shared.suffix;
  let rightEnd = after.length - shared.suffix;
  if (splitsPair(before, start) || splitsPair(after, start)) {
    start -= 1;
    // The unit the prefix gave back may belong to the shared end.
    const hasRoom = leftEnd > start && rightEnd > start;
    if (hasRoom && before.charCodeAt(leftEnd - 1) === after.charCodeAt(rightEnd - 1)) {
      leftEnd -= 1;
      rightEnd -= 1;
    }
  }
  if (splitsPair(before, leftEnd) || splitsPair(after, rightEnd)) {
    leftEnd += 1;
    rightEnd += 1;
  }
  return {
    prefix: after.slice(0, start),
    removed: before.slice(start, leftEnd),
    added: after.slice(start, rightEnd),
    suffix: after.slice(rightEnd),
  };
}

/**
 * Segments for `InlineTextDiff` showing the change from `before` to `after`, with the unchanged
 * context and each changed run cut to a bounded length (marked with an ellipsis). Empty segments
 * are left out, so a first value is one added run and a cleared value one removed run.
 */
export function createInlineTextDiffExcerpt(
  before: string,
  after: string,
  { context = 24, run = 100 }: TextDiffExcerptOptions = {},
): InlineTextDiffSegment[] {
  const parts = splitTextDiff(before, after);
  const segments: InlineTextDiffSegment[] = [
    { kind: 'text', text: shorten(parts.prefix, context, true) },
    { kind: 'removed', text: shorten(parts.removed, run, false) },
    { kind: 'added', text: shorten(parts.added, run, false) },
    { kind: 'text', text: shorten(parts.suffix, context, false) },
  ];
  return segments.filter((segment) => segment.text.length > 0);
}

/**
 * Segments for `InlineTextDiff` showing every changed run of words from `before` to `after`
 * (`diffWords`), whole and in reading order: each change's removed run before its added run.
 */
export function createInlineWordDiff(before: string, after: string): InlineTextDiffSegment[] {
  const kinds = { equal: 'text', delete: 'removed', insert: 'added' } as const;
  return diffWords(before, after).map((hunk) => ({ kind: kinds[hunk.kind], text: hunk.text }));
}
