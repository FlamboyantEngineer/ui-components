// Mentions in a comment's stored text: the person a mention names, how a mention is written into
// the text and read back out of it (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-2).

import type { ReactNode } from 'react';
import type { CommentImages } from './comment-images.js';

/**
 * What a mention names: a `person` (the default), a `group` of people, an `assistant`, or a kind of
 * the host's own, in lower-case letters, digits and hyphens.
 */
export type MentionKind = 'person' | 'group' | 'assistant' | (string & {});

/** Someone or something the reader can mention: a person, a group, an assistant. */
export interface MentionCandidate {
  /** What the mention names. Defaults to `person`. */
  kind?: MentionKind | undefined;
  /** The stable id within its kind. The default format requires a nonblank line of up to 256 UTF-16 units. */
  id: string;
  /** The displayed name. The default format requires a nonblank line of up to 256 UTF-16 units. */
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
  /** The composer's mentions, when `@` mentions people. */
  mentions?: CommentMentions | undefined;
  /** The composer's images, when it takes pasted, dropped and chosen images. */
  images?: CommentImages | undefined;
  /** Hears of files a paste, a drop or the add image button brought that images refuse. */
  onImagesRefused?: ((files: readonly File[]) => void) | undefined;
  /** Receives the field's way to add images at the caret, for the composer's add image button. */
  imageInsertRef?:
    { current: ((images: readonly CommentImageInsert[]) => void) | null } | undefined;
}

/** An image the composer's button adds: a file to upload, or an image the host already stores. */
export type CommentImageInsert = { file: File } | { source: string; alt?: string | undefined };

/** Mentions for comments, made by `createCommentMentions` from the `comment-composer/rich` entry point. */
export interface CommentMentions
  extends
    Required<Pick<CommentMentionOptions, 'search' | 'serialize' | 'parse'>>,
    Pick<CommentMentionOptions, 'resolvePaste' | 'getListBoundary'> {
  /** Draws the text box that takes mentions, which needs the rich text peers. */
  renderField: (field: CommentMentionFieldProps) => ReactNode;
}

const maxPartLength = 256;
const kindPattern = /^[a-z][a-z0-9-]{0,63}$/;
const openerPattern = /@([a-zA-Z0-9_-]*)\[/y;

/** An id is unique within its kind, both in a list of suggestions and in a preview. */
export function toMentionKey(id: string, kind = 'person') {
  return JSON.stringify([kind, id]);
}

function isMentionPart(text: string): boolean {
  return text.length <= maxPartLength && text.trim() !== '' && !/[\r\n]/.test(text);
}

function escapeMentionPart(text: string, closer: string): string {
  return text
    .replaceAll('\\', String.raw`\\`)
    .replaceAll(closer, `\\${closer}`)
    .replaceAll(/@(?=[a-zA-Z0-9_-]*\[)/g, String.raw`\@`);
}

/**
 * A fresh opener belongs to a later mention. The writer quotes embedded openers so even
 * an unfinished token before a valid one cannot swallow the second person's name or id.
 * Allow room for a backslash before each code unit, then check the decoded length.
 */
function readMentionPart(text: string, start: number, closer: string) {
  let value = '';
  const limit = Math.min(text.length, start + 2 * maxPartLength + 1);
  for (let at = start; at < limit; at += 1) {
    const char = text[at];
    if (char === closer) return { value, end: at + 1 };
    if (char === '\n' || char === '\r') break;
    if (char === '@') {
      openerPattern.lastIndex = at;
      if (openerPattern.test(text)) break;
    }
    if (char === '\\') {
      const next = text[at + 1];
      if (next === '\\' || next === closer || next === '@') {
        value += next;
        at += 1;
        continue;
      }
    }
    value += char;
  }
  return null;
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
    if (!isMentionPart(part))
      throw new Error(
        'Mention names and ids must each be a nonblank line of up to 256 UTF-16 units.',
      );
  }
  const prefix = kind === 'person' ? '' : kind;
  return `@${prefix}[${escapeMentionPart(candidate.name, ']')}](${escapeMentionPart(candidate.id, ')')})`;
}

/** Track the paragraph at each closing run so an unmatched backtick cannot span a blank line. */
function indexCodeFences(text: string) {
  const fences = new Map<number, { end: number; paragraph: number }[]>();
  let paragraph = 0;
  for (const { 0: run, index } of text.matchAll(/`+|(?:\r\n|\r(?!\n)|\n)[ \t]*[\r\n]/g)) {
    const end = index + run.length;
    if (run[0] !== '`') {
      paragraph = end;
      continue;
    }
    const ends = fences.get(run.length);
    if (ends) ends.push({ end, paragraph });
    else fences.set(run.length, [{ end, paragraph }]);
  }
  for (const ends of fences.values()) ends.reverse();
  return fences;
}

/** Malformed tokens and unfinished openers stay literal even where Markdown would read links. */
export function readMention(text: string, at: number): CommentTextSegment | null {
  openerPattern.lastIndex = at;
  const opener = openerPattern.exec(text);
  if (!opener) return null;
  const kind = opener[1] || 'person';
  const name = readMentionPart(text, openerPattern.lastIndex, ']');
  const id = name && text[name.end] === '(' ? readMentionPart(text, name.end + 1, ')') : null;
  if (!name || !id) return { kind: 'text', text: opener[0] };
  const raw = text.slice(at, id.end);
  if (!kindPattern.test(kind) || !isMentionPart(name.value) || !isMentionPart(id.value))
    return { kind: 'text', text: raw };
  return { kind: 'mention', text: raw, id: id.value, name: name.value, mentionKind: kind };
}

/** Walk quoted spans and complete tokens once. Only unquoted text can start a lookup. */
function* scanMentions(text: string) {
  let fences: ReturnType<typeof indexCodeFences> | undefined;
  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === '\\') {
      yield { start: at, end: at + 2 };
      at += 2;
      continue;
    }
    if (char === '`') {
      let runEnd = at + 1;
      while (text[runEnd] === '`') runEnd += 1;
      fences ??= indexCodeFences(text);
      const ends = fences.get(runEnd - at);
      let close = ends?.pop();
      while (close && close.end <= runEnd) close = ends?.pop();
      const end = close && close.paragraph <= at ? close.end : runEnd;
      if (end !== runEnd) yield { start: at, end };
      at = end;
      continue;
    }
    const mention = char === '@' ? readMention(text, at) : null;
    if (!mention) {
      at += 1;
      continue;
    }
    const end = at + mention.text.length;
    yield { start: at, end, mention };
    at = end;
  }
}

/** Apply the default parser's quoting rules to a prospective mention before asking the source. */
export function canMentionAt(text: string, offset: number): boolean {
  if (!text.includes('`') && !text.includes('\\')) return true;
  for (const span of scanMentions(text)) {
    if (span.start > offset) break;
    if (offset < span.end) return false;
  }
  return true;
}

/**
 * Splits text into plain runs and the mentions that `serializeMention` writes. Text inside a code
 * span (between equal runs of backticks in one paragraph) and an escaped `@` stay plain so a token can be
 * quoted literally; the runs always join back into the text.
 */
export function parseMentions(text: string): CommentTextSegment[] {
  const segments: CommentTextSegment[] = [];
  let plain = 0;
  for (const { start, end, mention } of scanMentions(text)) {
    if (mention?.kind !== 'mention') continue;
    if (start > plain) segments.push({ kind: 'text', text: text.slice(plain, start) });
    segments.push(mention);
    plain = end;
  }
  if (plain < text.length) segments.push({ kind: 'text', text: text.slice(plain) });
  return segments;
}
