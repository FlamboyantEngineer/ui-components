// An atom survives Markdown as one unit, even when a name contains punctuation, spaces or a
// table divider. Quoted tokens show their text in prose and keep their backslash in code.
import {
  type CommentImageSegment,
  isImageLine,
  parseCommentImages,
  readCommentImage,
} from '../comment-composer/comment-images.js';
import {
  type CommentTextSegment,
  parseMentions,
  readMention,
} from '../comment-composer/comment-mentions.js';
import type { CommentTextProps } from './comment-text.js';

/**
 * An image of the text: its place among the text's images, and whether it stands on a line of
 * images only (`row`, how many the line holds), else inside the text.
 */
export type ImageAtom = CommentImageSegment & { index: number; row: number | null };

type Atom =
  | Extract<CommentTextSegment, { kind: 'mention' }>
  | ImageAtom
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

/** Markdown owns code boundaries, which end at block boundaries even with unmatched backticks. */
export function tokenizeComment(
  text: string,
  parse: CommentTextProps['parse'] = parseMentions,
  readsImages = false,
) {
  const atoms: Atom[] = [];
  const write = (atom: Atom) => `\ud800${atoms.push(atom) - 1}z`;
  const reading: ImageReading | undefined = readsImages
    ? { images: [], rows: findImageRows(text) }
    : undefined;
  let offset = 0;
  const source =
    parse === parseMentions
      ? writeText(text, write, {
          readsMentions: true,
          images: reading && { ...reading, offset: 0 },
        })
      : parse(text)
          .map((part) => {
            const at = offset;
            offset += part.text.length;
            return part.kind === 'text'
              ? writeText(part.text, write, {
                  readsMentions: false,
                  images: reading && { ...reading, offset: at },
                })
              : write(part);
          })
          .join('');

  function restore(value: string): string {
    return value.replaceAll(reference, (match, index: string) => {
      const atom = atoms[Number(index)];
      return atom?.kind === 'literal' ? atom.raw : (atom?.text ?? match);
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
