// Mentions in a comment's stored text: the person a mention names, how a mention is written into
// the text and read back out of it (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-2).

import type { ReactNode } from 'react';

/**
 * What a mention names: a `person` (the default), a `group` of people, an `assistant`, or a kind of
 * the host's own, in lower-case letters, digits and hyphens.
 */
export type MentionKind = 'person' | 'group' | 'assistant' | (string & {});

/** Someone or something the reader can mention: a person, a group, an assistant. */
export interface MentionCandidate {
  /** What the mention names. Defaults to `person`. */
  kind?: MentionKind | undefined;
  /** The stable id within its kind. The default format takes up to 256 UTF-16 units on one line. */
  id: string;
  /** The displayed name. The default format takes up to 256 UTF-16 units on one line. */
  name: string;
  /** The address of the person's picture, shown in the suggestion list. */
  avatar?: string | undefined;
  /** A second line in the suggestion list, such as a role. */
  description?: string | undefined;
  /** How many people a group holds, shown in the suggestion list. */
  count?: number | undefined;
}

/**
 * A run of a comment's text: plain text, or one mention with the raw text it was written as and
 * what it names (`mentionKind`, a person when left out).
 */
export type CommentTextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'mention'; text: string; id: string; name: string; mentionKind?: MentionKind };

/** Where mentions come from, and how they are written into a comment's text. */
export interface CommentMentionOptions {
  /** The people matching the text typed after `@`. Aborted once the answer is no longer wanted. */
  search: (query: string, signal: AbortSignal) => Promise<readonly MentionCandidate[]>;
  /**
   * Writes a chosen candidate into the text. Defaults to `serializeMention`: `@[Name](id)` for a
   * person, `@kind[Name](id)` for another kind.
   */
  serialize?: ((candidate: MentionCandidate) => string) | undefined;
  /** Splits stored text into text and mentions; the inverse of `serialize`. Defaults to `parseMentions`. */
  parse?: ((text: string) => readonly CommentTextSegment[]) | undefined;
  /**
   * Turns pasted plain text into text and mentions, such as a reserved name into its mention
   * token. An empty answer inserts the original text. The parser recognizes complete tokens
   * however they enter the draft, including by typing or ordinary paste.
   */
  resolvePaste?: ((text: string) => readonly CommentTextSegment[] | null | undefined) | undefined;
  /** The element the suggestion list stays inside, such as an editor's stage. Defaults to the body. */
  getListBoundary?: (() => Element | null) | undefined;
}

/** What a comment composer hands the text box that takes mentions. */
export interface CommentMentionFieldProps {
  /** The text box's hook class, `ui-comment-composer__field`. */
  className: string;
  /** Names the text box. */
  label: string;
  placeholder: string;
  /** The draft, with each mention written as `serialize` writes it. */
  value: string;
  /** Opaque identity of the draft for editor history and pending searches. */
  draftKey?: string | undefined;
  onChange: (value: string) => void;
  isDisabled: boolean;
  autoFocus: boolean | undefined;
  /** The rows the text box shows at least while it is empty. */
  minRows: number;
}

/** Mentions for comments, made by `createCommentMentions` from the `comment-composer/rich` entry point. */
export interface CommentMentions
  extends
    Required<Pick<CommentMentionOptions, 'search' | 'serialize' | 'parse'>>,
    Pick<CommentMentionOptions, 'resolvePaste' | 'getListBoundary'> {
  /** Draws the text box that takes mentions, which needs the rich text peers. */
  renderField: (field: CommentMentionFieldProps) => ReactNode;
}

// `@[Name](id)` or `@kind[Name](id)`, where a backslash escapes `\`, `]` in the name and `\`, `)` in
// the id. The pattern is sticky: the scanner tries it where an `@` stands. The kind, name and id
// are bounded, so a failed try reads a bounded stretch of text and scanning stays linear in it.
const mentionPattern =
  /@([a-z][a-z0-9-]{0,63})?\[((?:\\.|[^\\\]\r\n]){0,256})\]\(((?:\\.|[^\\)\r\n]){0,256})\)/y;
const escapedPattern = /\\(.)/g;
const kindPattern = /^[a-z][a-z0-9-]{0,63}$/;

function escapeMentionPart(text: string, closer: string): string {
  return text.replaceAll('\\', String.raw`\\`).replaceAll(closer, `\\${closer}`);
}

function unescapeMentionPart(text: string): string {
  return text.replaceAll(escapedPattern, '$1');
}

/**
 * Writes a candidate as the default mention token: `@[Name](id)` for a person, `@kind[Name](id)`
 * for another kind. Rejects values the parser or the single-line editor token cannot preserve.
 */
export function serializeMention(
  candidate: Pick<MentionCandidate, 'id' | 'name' | 'kind'>,
): string {
  const kind = candidate.kind ?? 'person';
  if (!kindPattern.test(kind)) throw new Error(`Mention kind "${kind}" is not lower-case words.`);
  for (const part of [candidate.name, candidate.id]) {
    if (part.length > 256 || /[\r\n]/.test(part))
      throw new Error('Mention names and ids must each fit on one line of up to 256 UTF-16 units.');
  }
  const prefix = kind === 'person' ? '' : kind;
  return `@${prefix}[${escapeMentionPart(candidate.name, ']')}](${escapeMentionPart(candidate.id, ')')})`;
}

/** The end offsets of whole backtick runs by length, nearest last for the forward scanner. */
function indexCodeFences(text: string): Map<number, number[]> {
  const fences = new Map<number, number[]>();
  for (const { 0: run, index } of text.matchAll(/`+/g)) {
    const ends = fences.get(run.length);
    const end = index + run.length;
    if (ends) ends.push(end);
    else fences.set(run.length, [end]);
  }
  for (const ends of fences.values()) ends.reverse();
  return fences;
}

/** The mention token that starts at `at`, or null. */
export function readMention(text: string, at: number): CommentTextSegment | null {
  mentionPattern.lastIndex = at;
  const match = mentionPattern.exec(text);
  if (!match) return null;
  const [raw, kind = 'person', name = '', id = ''] = match;
  return {
    kind: 'mention',
    text: raw,
    id: unescapeMentionPart(id),
    name: unescapeMentionPart(name),
    mentionKind: kind,
  };
}

/**
 * Splits text into plain runs and the mentions that `serializeMention` writes. Text inside a code
 * span (between equal runs of backticks) and an `@` after a backslash stay plain, so a token can be
 * quoted literally; the runs always join back into the text.
 */
export function parseMentions(text: string): CommentTextSegment[] {
  const segments: CommentTextSegment[] = [];
  let fences: Map<number, number[]> | undefined;
  let plain = 0;
  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === '\\') {
      at += 2;
      continue;
    }
    if (char === '`') {
      let runEnd = at + 1;
      while (text[runEnd] === '`') runEnd += 1;
      fences ??= indexCodeFences(text);
      const ends = fences.get(runEnd - at);
      let close = ends?.pop();
      while (close !== undefined && close <= runEnd) close = ends?.pop();
      at = close ?? runEnd;
      continue;
    }
    const mention = char === '@' ? readMention(text, at) : null;
    if (!mention) {
      at += 1;
      continue;
    }
    if (at > plain) segments.push({ kind: 'text', text: text.slice(plain, at) });
    segments.push(mention);
    at += mention.text.length;
    plain = at;
  }
  if (plain < text.length) segments.push({ kind: 'text', text: text.slice(plain) });
  return segments;
}
