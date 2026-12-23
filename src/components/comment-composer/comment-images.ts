// Images in a comment's stored text: how an image is written into the text and read back out of
// it, with its size word (specs/COMMENT-COMPOSER.md, UIC-COMMENT-COMPOSER-3).

import type { ReactNode } from 'react';
import type { CommentMentionFieldProps, CommentTextSegment } from './comment-mentions.js';

/**
 * How wide an image alone on its line, or in a row of images, shows: `small`, `medium` or `full`
 * width. An image inside a sentence shows at the text's height whatever its size.
 */
export type CommentImageSize = 'small' | 'medium' | 'full';

/** The sizes, in the order a menu offers them. */
export const commentImageSizes: readonly CommentImageSize[] = ['small', 'medium', 'full'];

/** An image as a comment's text names it. */
export interface CommentImageData {
  /**
   * The host's name for the stored image, such as `asset:7f3a`: what `upload` answered with and
   * `resolve` turns into an address. A nonblank run of up to 2048 UTF-16 units without spaces or
   * line breaks.
   */
  source: string;
  /** The text alternative: what the image shows, read by assistive technology. May be empty. */
  alt: string;
  /** The image's width when it stands alone or in a row; left out, it takes the row's share. */
  size?: CommentImageSize | undefined;
}

/** An image segment of a comment's text: the raw text it was written as, and what it names. */
export interface CommentImageSegment extends CommentImageData {
  kind: 'image';
  text: string;
}

/** What `upload` and `choose` answer with for each image: its source, and its alt text when known. */
export interface CommentImageUpload {
  source: string;
  alt?: string | undefined;
}

/** How an upload reports on its way: progress as a share from 0 to 1, and its cancellation. */
export interface CommentImageUploadOptions {
  signal: AbortSignal;
  onProgress: (share: number) => void;
}

/** Where a comment's images are stored and shown from. */
export interface CommentImageOptions {
  /**
   * Stores a pasted, dropped or chosen image file and answers with its source. The signal aborts
   * when the reader removes the image before it is stored. A rejection shows on the image, with
   * Retry.
   */
  upload: (file: File, options: CommentImageUploadOptions) => Promise<CommentImageUpload>;
  /**
   * The address to load a stored image from, or nothing for a source the host does not keep, which
   * then shows as its alt text. Only sources the host resolves ever load, so a comment never makes
   * the reader's browser fetch an address its writer chose.
   */
  resolve: (source: string) => string | null | undefined;
  /**
   * The host's own picker of images it already stores: answers with the chosen images, or nothing
   * when the reader picks none. With it, the add image button opens a menu of "Upload image" and
   * "Choose image".
   */
  choose?: (() => Promise<readonly CommentImageUpload[] | null | undefined>) | undefined;
  /** The media types the file chooser offers and a paste or drop takes. Defaults to `image/*`. */
  accept?: string | undefined;
  /** The largest file an upload takes, in bytes; a larger one is refused without calling `upload`. */
  maxBytes?: number | undefined;
}

/** Images for comments, made by `createCommentImages` from the `comment-composer/rich` entry point. */
export interface CommentImages extends Required<
  Pick<CommentImageOptions, 'upload' | 'resolve' | 'accept'>
> {
  choose: CommentImageOptions['choose'];
  maxBytes: CommentImageOptions['maxBytes'];
  /** Draws the text box that takes images, which needs the rich text peers. */
  renderField: (field: CommentMentionFieldProps) => ReactNode;
}

const maxAltLength = 1000;
const maxSourceLength = 2048;
/** The size a word names, if it is one of the size words. */
const toSize = (word: string): CommentImageSize | undefined =>
  commentImageSizes.find((size) => size === word);
const pendingPrefix = 'pending-upload:';

/** Whether a source names an upload still on its way, which only this page knows. */
export function isPendingImageSource(source: string): boolean {
  return source.startsWith(pendingPrefix);
}

/** The source standing for an upload on its way until the host answers. */
export function toPendingImageSource(id: string): string {
  return `${pendingPrefix}${id}`;
}

/** The upload id a pending source names. */
export function readPendingImageId(source: string): string {
  return source.slice(pendingPrefix.length);
}

/** Whether a character is whitespace or a control character, which no source holds. */
const isBreak = (char: string) => char.charCodeAt(0) < 0x20 || /\s/.test(char);

/** Whether an image token can hold a source, so the reader reads back what was written. */
export function isImageSource(source: string): boolean {
  return source.length > 0 && source.length <= maxSourceLength && !Array.from(source).some(isBreak);
}

/**
 * Writes an image as `![alt|size](source)` (Markdown's image syntax, with the size after a bar in
 * the alt text, as some note editors write a width). Backslashes quote `\`, `[`, `]` and `|` in the
 * alt text and `\`, `(` and `)` in the source; line breaks in the alt text become spaces. Throws an
 * `Error` for a source the parser cannot read back.
 */
export function serializeCommentImage({ source, alt, size }: CommentImageData): string {
  if (!isImageSource(source))
    throw new Error(
      'An image source must be a nonblank run of up to 2048 UTF-16 units without spaces.',
    );
  const text = alt
    .replaceAll(/[\r\n]+/g, ' ')
    .slice(0, maxAltLength)
    .replaceAll(/[\\[\]|]/g, (char) => `\\${char}`);
  const quoted = source.replaceAll(/[\\()]/g, (char) => `\\${char}`);
  return `![${text}${size ? `|${size}` : ''}](${quoted})`;
}

/** The alt text from `start` to its closing `]`, with its size word when it ends with one. */
function readAlt(text: string, start: number) {
  let value = '';
  // Where the last unquoted bar sits in `value`, so a size word after it can be split off.
  let bar = -1;
  const limit = Math.min(text.length, start + 2 * maxAltLength + 32);
  for (let at = start; at < limit; at += 1) {
    const char = text[at];
    if (char === ']') {
      const size = bar < 0 ? undefined : toSize(value.slice(bar + 1).trim());
      if (size) return { alt: value.slice(0, bar).trim(), size, end: at + 1 };
      return { alt: value, size: undefined, end: at + 1 };
    }
    if (char === '[' || char === '\n' || char === '\r') return null;
    if (char === '\\' && /[\\[\]|]/.test(text[at + 1] ?? '')) {
      value += text[at + 1];
      at += 1;
      continue;
    }
    if (char === '|') bar = value.length;
    value += char;
  }
  return null;
}

/** The source from `start` to its closing `)`. */
function readSource(text: string, start: number) {
  let value = '';
  const limit = Math.min(text.length, start + 2 * maxSourceLength + 1);
  for (let at = start; at < limit; at += 1) {
    const char = text[at] ?? '';
    if (char === ')') return isImageSource(value) ? { source: value, end: at + 1 } : null;
    if (char === '(' || isBreak(char)) return null;
    if (char === '\\' && /[\\()]/.test(text[at + 1] ?? '')) {
      value += text[at + 1];
      at += 1;
      continue;
    }
    value += char;
  }
  return null;
}

/** The image written at `at`, or null when the text there is not a whole image token. */
export function readCommentImage(text: string, at: number): CommentImageSegment | null {
  if (text[at] !== '!' || text[at + 1] !== '[') return null;
  const alt = readAlt(text, at + 2);
  if (!alt || text[alt.end] !== '(') return null;
  const source = readSource(text, alt.end + 1);
  if (!source) return null;
  const image: CommentImageSegment = {
    kind: 'image',
    text: text.slice(at, source.end),
    source: source.source,
    alt: alt.alt,
  };
  if (alt.size) image.size = alt.size;
  return image;
}

/**
 * Splits text into plain runs and images. An image inside a code span (between equal runs of
 * backticks on one line) or after a backslash stays text; the runs always join back into the text.
 */
export function parseCommentImages(
  text: string,
): (CommentImageSegment | { kind: 'text'; text: string })[] {
  const segments: (CommentImageSegment | { kind: 'text'; text: string })[] = [];
  if (!text.includes('![')) return text ? [{ kind: 'text', text }] : [];
  let plain = 0;
  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === '\\') {
      at += 2;
      continue;
    }
    if (char === '`') {
      at = skipCodeSpan(text, at);
      continue;
    }
    const image = char === '!' ? readCommentImage(text, at) : null;
    if (!image) {
      at += 1;
      continue;
    }
    if (at > plain) segments.push({ kind: 'text', text: text.slice(plain, at) });
    segments.push(image);
    at += image.text.length;
    plain = at;
  }
  if (plain < text.length) segments.push({ kind: 'text', text: text.slice(plain) });
  return segments;
}

/** Past the code span opening at `at`, or past its backticks when no run closes it on the line. */
function skipCodeSpan(text: string, at: number): number {
  let runEnd = at + 1;
  while (text[runEnd] === '`') runEnd += 1;
  const run = text.slice(at, runEnd);
  const lineEnd = text.indexOf('\n', runEnd);
  const line = text.slice(runEnd, lineEnd < 0 ? text.length : lineEnd);
  for (const match of line.matchAll(/`+/g)) {
    if (match[0] === run) return runEnd + match.index + run.length;
  }
  return runEnd;
}

/** Whether a line holds only images and spaces, so its images stand as a block or a row. */
export function isImageLine(segments: readonly { kind: string; text: string }[]): boolean {
  return (
    segments.some((segment) => segment.kind === 'image') &&
    segments.every((segment) => segment.kind === 'image' || segment.text.trim() === '')
  );
}

/** Whether a draft holds an image still uploading, which holds its submit back. */
export function holdsPendingImage(text: string): boolean {
  return (
    text.includes(pendingPrefix) &&
    parseCommentImages(text).some(
      (segment) => segment.kind === 'image' && isPendingImageSource(segment.source),
    )
  );
}

/** A run of a comment's text: plain text, a mention or an image. */
export type CommentSegment = CommentTextSegment | CommentImageSegment;

/** The images in the text runs of a comment's segments, each split out of its run. */
export function splitCommentImages(segments: readonly CommentTextSegment[]): CommentSegment[] {
  return segments.flatMap((segment): CommentSegment[] =>
    segment.kind === 'text' ? parseCommentImages(segment.text) : [segment],
  );
}
