// An atom survives Markdown as one unit, even when a name contains punctuation, spaces or a
// table divider. Quoted tokens show their text in prose and keep their backslash in code.
import {
  type CommentImageSegment,
  type CommentSegment,
  isImageLine,
  parseCommentImages,
  readCommentImage,
} from '../comment-composer/comment-images.js';
import {
  type CommentTextSegment,
  parseMentions,
  readMention,
} from '../comment-composer/comment-mentions.js';
import type { CommentMathPart } from './comment-math.js';
import type { CommentTextProps } from './comment-text.js';

/**
 * An image of the text: its place among the text's images, and whether it stands on a line of
 * images only (`row`, how many the line holds), else inside the text.
 */
export type ImageAtom = CommentImageSegment & { index: number; row: number | null };

/** Math found in a comment's text (UIC-COMMENT-THREAD-3.7). */
type CommentMathAtom = Extract<CommentMathPart, { kind: 'math' }>;

type Atom =
  | Extract<CommentTextSegment, { kind: 'mention' }>
  | ImageAtom
  | CommentMathAtom
  | { kind: 'literal'; text: string; raw: string };

/** Records each image of a line of images only, by where it starts, with how many it holds. */
function addImageRow(rows: Map<number, number>, line: string, start: number) {
  const segments = parseCommentImages(line);
  if (!isImageLine(segments)) return;
  const count = segments.filter((segment) => segment.kind === 'image').length;
  let at = start;
  for (const segment of segments) {
    if (segment.kind === 'image') rows.set(at, count);
    at += segment.text.length;
  }
}

/** Where each line of images only starts in the text, with how many images it holds. */
function findImageRows(text: string): Map<number, number> {
  const rows = new Map<number, number>();
  let start = 0;
  for (const line of text.split('\n')) {
    if (line.includes('![')) addImageRow(rows, line, start);
    start += line.length + 1;
  }
  return rows;
}

/**
 * The parts of a plain comment as it renders: its text as written, its mentions, and its images
 * with their place among the text's images and lines. `segments` join back into `text`.
 */
export function readPlainParts(text: string, segments: readonly CommentSegment[]) {
  const rows = findImageRows(text);
  let offset = 0;
  let index = 0;
  return segments.map((segment) => {
    const at = offset;
    offset += segment.text.length;
    if (segment.kind === 'text') return segment.text;
    if (segment.kind === 'mention') return segment;
    const atom: ImageAtom = { ...segment, index, row: rows.get(at) ?? null };
    index += 1;
    return atom;
  });
}

/** How the text's images are read: off, or with the text's lines of images only. */
interface ImageReading {
  images: ImageAtom[];
  rows: Map<number, number>;
}

// The Markdown parser accepts a string. An unpaired high surrogate followed by a decimal index
// cannot come from Unicode text or entity decoding. Preserve even malformed UTF-16 by quoting
// unpaired occurrences in the input as literal atoms before encoding.
const reference = /\ud800(\d+)z/g;

/** How a text run is read: whether its mentions are atoms, and its images, if any. */
interface TextReading {
  readsMentions: boolean;
  images: (ImageReading & { offset: number }) | undefined;
}

/** An atom found at a token, with the text it replaces, or where to look on when it is none. */
type Found = { atom: Atom; begin: number; end: number } | { skipTo: number | undefined };

function findImage(text: string, at: number, images: TextReading['images']): Found {
  const image = images ? readCommentImage(text, at) : null;
  if (!images || !image) return { skipTo: at + 1 };
  const atom: ImageAtom = {
    ...image,
    index: images.images.length,
    row: images.rows.get(images.offset + at) ?? null,
  };
  images.images.push(atom);
  return { atom, begin: at, end: at + image.text.length };
}

function findMention(text: string, token: RegExpExecArray, readsMentions: boolean): Found {
  const [run] = token;
  const match = token.index;
  // An even number of backslashes are pairs left for Markdown to unescape.
  const quoted = run !== '@';
  if (quoted && run.length % 2 === 0) return { skipTo: undefined };
  const at = quoted ? match + run.length : match;
  // An escaped `!` starts no image; Markdown shows the `!` and reads the rest.
  if (quoted && text[at] === '!') return { skipTo: at + 1 };
  const mention = readMention(text, at);
  if (!mention) return { skipTo: undefined };
  const begin = quoted ? at - 1 : at;
  const end = at + mention.text.length;
  const atom: Atom =
    readsMentions && !quoted && mention.kind === 'mention'
      ? mention
      : { kind: 'literal', text: mention.text, raw: text.slice(begin, end) };
  return { atom, begin, end };
}

function findAtom(text: string, token: RegExpExecArray, reading: TextReading): Found {
  const [run] = token;
  const match = token.index;
  if (run === '\ud800') {
    return { atom: { kind: 'literal', text: run, raw: run }, begin: match, end: match + 1 };
  }
  if (run === '![') return findImage(text, match, reading.images);
  return findMention(text, token, reading.readsMentions);
}

function writeText(text: string, write: (atom: Atom) => string, reading: TextReading): string {
  const tokens = /\\+|@|!\[|\ud800(?![\udc00-\udfff])/g;
  const parts: string[] = [];
  let start = 0;
  for (let match = tokens.exec(text); match; match = tokens.exec(text)) {
    const found = findAtom(text, match, reading);
    if ('skipTo' in found) {
      if (found.skipTo !== undefined) tokens.lastIndex = found.skipTo;
      continue;
    }
    parts.push(text.slice(start, found.begin), write(found.atom));
    tokens.lastIndex = found.end;
    start = found.end;
  }
  parts.push(text.slice(start));
  return parts.join('');
}

/** Finds the math of a text (`splitCommentMath`). */
type MathSplitter = (text: string) => CommentMathPart[];

const textPart = (text: string): CommentMathPart => ({ kind: 'text', text });

/** The text's math, outside its image tokens when it reads images, so alt text keeps its dollars. */
function splitMathOutsideImages(
  text: string,
  splitMath: MathSplitter,
  readsImages: boolean,
): CommentMathPart[] {
  if (!readsImages || !text.includes('![')) return splitMath(text);
  return parseCommentImages(text).flatMap((segment) =>
    segment.kind === 'image' ? [textPart(segment.text)] : splitMath(segment.text),
  );
}

/** What a comment's text reads besides mentions: images, math, or both. */
interface CommentReading {
  readsImages?: boolean | undefined;
  /** Finds the math; without it the text has none. Plain text leaves its code out of the page. */
  splitMath?: MathSplitter | undefined;
}

/**
 * Markdown owns code boundaries, which end at block boundaries even with unmatched backticks. With
 * `splitMath`, math is found first and kept whole, so Markdown never reads its source.
 */
export function tokenizeComment(
  text: string,
  parse: CommentTextProps['parse'] = parseMentions,
  { readsImages = false, splitMath }: CommentReading = {},
) {
  const atoms: Atom[] = [];
  const write = (atom: Atom) => `\ud800${atoms.push(atom) - 1}z`;
  const reading: ImageReading | undefined = readsImages
    ? { images: [], rows: findImageRows(text) }
    : undefined;
  /** Writes a run of plain text that starts at `at` in the whole text. */
  const writePlain = (plain: string, at: number, readsMentions: boolean) => {
    const parts = splitMath
      ? splitMathOutsideImages(plain, splitMath, readsImages)
      : [textPart(plain)];
    let offset = at;
    return parts
      .map((part) => {
        const start = offset;
        offset += part.kind === 'math' ? part.raw.length : part.text.length;
        return part.kind === 'math'
          ? write(part)
          : writeText(part.text, write, {
              readsMentions,
              images: reading && { ...reading, offset: start },
            });
      })
      .join('');
  };
  let offset = 0;
  const source =
    parse === parseMentions
      ? writePlain(text, 0, true)
      : parse(text)
          .map((part) => {
            const at = offset;
            offset += part.text.length;
            return part.kind === 'text' ? writePlain(part.text, at, false) : write(part);
          })
          .join('');

  function restore(value: string): string {
    return value.replaceAll(reference, (match, index: string) => {
      const atom = atoms[Number(index)];
      if (atom === undefined) return match;
      return atom.kind === 'literal' || atom.kind === 'math' ? atom.raw : atom.text;
    });
  }

  function* read(value: string) {
    let start = 0;
    for (const match of value.matchAll(reference)) {
      const atom = atoms[Number(match[1])];
      if (!atom) continue;
      if (match.index > start) yield value.slice(start, match.index);
      yield atom.kind === 'literal' ? atom.text : atom;
      start = match.index + match[0].length;
    }
    if (start < value.length) yield value.slice(start);
  }

  /** Preserve the alt text's literal tokens when an image loses its destination. */
  function literal(value: string) {
    const raw = restore(value);
    return write({ kind: 'literal', text: raw, raw });
  }

  return { source, restore, read, literal, images: reading?.images ?? [] };
}
