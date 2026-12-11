// How typed or pasted text becomes tags: where it splits, which tags a field refuses and why.

import type { TextOfModules } from '../../core/strings.js';
import type { commonStrings, contentStrings, fieldStrings } from '../../core/strings/index.js';
import type { FieldIssue } from '../field/field.js';

/** What a field accepts as a new tag. */
export interface TagRules {
  /** The characters that end a tag, besides a pasted line break. */
  delimiters: readonly string[];
  /** The most tags the field holds, or none. */
  maxValues: number | undefined;
  /** Accepts a tag equal to one the field already holds. */
  allowsDuplicates: boolean;
  /**
   * Compares tags for duplicates: equal under the collator (the provider locale's, at base
   * strength), or `null` for identical text only.
   */
  collator: Intl.Collator | null;
  /** The caller's check: a message refuses the tag. */
  validateTag: ((tag: string) => string | null | undefined) | undefined;
  strings: TextOfModules<[typeof commonStrings, typeof contentStrings, typeof fieldStrings]>;
}

/** The outcome of entering text: the tags it adds and what stays in the input. */
interface TagEntry {
  added: string[];
  /** The text left in the input: the refused tags, then what follows the last delimiter. */
  inputValue: string;
  /** The first tag the field refused, or `null` when it refused none. */
  rejected: string | null;
}

interface TagValues {
  length: number;
  has(tag: string): boolean;
}

/** Text that splits into several tags: a pasted line break always splits. */
const lineBreak = String.raw`\r\n?|\n`;

function escapePattern(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

/** The pattern of each set of delimiters, built once: typing tests the text on every key. */
const delimiterPatterns = new Map<string, RegExp>();

/** Matches any delimiter or a line break. Not global, so testing with it keeps no state. */
function createDelimiterPattern(delimiters: readonly string[]): RegExp {
  const key = delimiters.join('\0');
  let pattern = delimiterPatterns.get(key);
  if (!pattern) {
    const sources = delimiters.flatMap((delimiter) =>
      delimiter === '' ? [] : [escapePattern(delimiter)],
    );
    pattern = new RegExp([...sources, lineBreak].join('|'));
    delimiterPatterns.set(key, pattern);
  }
  return pattern;
}

/** Splits text at each delimiter and line break. */
export function splitTagText(text: string, delimiters: readonly string[]): string[] {
  return text.split(createDelimiterPattern(delimiters));
}

/** Whether the text holds a delimiter or a line break. */
export function hasTagDelimiter(text: string, delimiters: readonly string[]): boolean {
  return createDelimiterPattern(delimiters).test(text);
}

/**
 * Why the field refuses a tag, given the tags it already holds: it is full, it holds the tag
 * already, or the caller's check refuses it. `null` accepts the tag.
 */
function checkTagAgainst(tag: string, value: TagValues, rules: TagRules): FieldIssue | null {
  const { maxValues, strings } = rules;
  if (maxValues !== undefined && value.length >= maxValues) {
    return {
      severity: 'error',
      message: strings.tooManyValues(maxValues),
      validity: 'rangeOverflow',
    };
  }
  if (!rules.allowsDuplicates && value.has(tag)) {
    return { severity: 'error', message: strings.duplicateValue(tag), validity: 'customError' };
  }
  const message = rules.validateTag?.(tag);
  return message ? { severity: 'error', message, validity: 'customError' } : null;
}

/**
 * The tags a field holds, as the duplicate check reads them: not at all while duplicates are
 * allowed, else each tag once, into a set of identical texts or a list the collator compares.
 */
function createTagValues(value: readonly string[], rules: TagRules) {
  let length = value.length;
  const { collator } = rules;
  const exact = rules.allowsDuplicates || collator ? null : new Set(value);
  const held = !rules.allowsDuplicates && collator ? [...value] : [];
  return {
    get length() {
      return length;
    },
    has: (tag: string) =>
      exact ? exact.has(tag) : held.some((other) => collator?.compare(other, tag) === 0),
    add(tag: string) {
      length++;
      exact?.add(tag);
      if (collator) held.push(tag);
    },
  };
}

export function checkTag(
  tag: string,
  value: readonly string[],
  rules: TagRules,
): FieldIssue | null {
  return checkTagAgainst(tag, createTagValues(value, rules), rules);
}

/** Whether the tags hold no tag with text: a list of blank tags is as empty as no tags. */
export function hasNoTagText(value: readonly string[]): boolean {
  return value.every((tag) => tag.trim() === '');
}

/** The first tag a given value repeats, as an issue, while the field refuses duplicates. */
export function checkGivenTags(value: readonly string[], rules: TagRules): FieldIssue | null {
  if (rules.allowsDuplicates) return null;
  const tag = findFirstRepeat(value, rules.collator);
  return tag === undefined
    ? null
    : { severity: 'error', message: rules.strings.duplicateValue(tag), validity: 'customError' };
}

/**
 * The first tag, in order, that repeats an earlier one: by identical text with a set, or under the
 * collator by sorting a copy once. Either way each tag of the list is read once.
 */
function findFirstRepeat(value: readonly string[], collator: Intl.Collator | null) {
  if (!collator) {
    const seen = new Set<string>();
    return value.find((tag) => (seen.has(tag) ? true : (seen.add(tag), false)));
  }
  const tags = [...value];
  const text = (index: number) => tags[index] ?? '';
  const order = tags
    .map((_, index) => index)
    .sort((a, b) => collator.compare(text(a), text(b)) || a - b);
  let first: number | undefined;
  for (let at = 1; at < order.length; at++) {
    const index = order[at] ?? 0;
    const isRepeat = collator.compare(text(index), text(order[at - 1] ?? 0)) === 0;
    if (isRepeat && (first === undefined || index < first)) first = index;
  }
  return first === undefined ? undefined : tags[first];
}

/**
 * Turns entered text into tags, trimmed, skipping empty ones. With `keepLast` the text after the
 * last delimiter stays in the input, as it is still being typed. Refused tags stay in the input
 * too, ahead of it and joined by the first delimiter, so the reader can correct them.
 */
export function resolveTagEntry(
  text: string,
  options: { keepLast: boolean; value: readonly string[]; rules: TagRules },
): TagEntry {
  const { value, rules } = options;
  const parts = splitTagText(text, rules.delimiters);
  const last = options.keepLast ? parts.pop() : undefined;
  const added: string[] = [];
  const refused: string[] = [];
  const current = createTagValues(value, rules);
  for (const part of parts) {
    const tag = part.trim();
    if (tag === '') continue;
    if (checkTagAgainst(tag, current, rules)) refused.push(tag);
    else {
      added.push(tag);
      current.add(tag);
    }
  }
  const kept = last ? [...refused, last] : refused;
  return { added, inputValue: kept.join(rules.delimiters[0] ?? ' '), rejected: refused[0] ?? null };
}

/**
 * Replaces the tag at `index` with `text`, trimmed, checked as a new tag against the other tags,
 * so the tag's own earlier text never counts as a duplicate. An empty edit removes the tag, and an
 * unchanged one returns the same value.
 */
export function replaceTag(options: {
  value: readonly string[];
  index: number;
  text: string;
  rules: TagRules;
}): { ok: true; value: readonly string[] } | { ok: false; issue: FieldIssue } {
  const { value, index, rules } = options;
  const tag = options.text.trim();
  if (tag === value[index]) return { ok: true, value };
  const others = value.filter((_, at) => at !== index);
  if (tag === '') return { ok: true, value: others };
  const issue = checkTag(tag, others, rules);
  return issue ? { ok: false, issue } : { ok: true, value: value.with(index, tag) };
}
