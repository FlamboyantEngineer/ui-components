// An atom survives Markdown as one unit, even when a name contains punctuation, spaces or a
// table divider. Quoted tokens show their text in prose and keep their backslash in code.
import {
  type CommentTextSegment,
  parseMentions,
  readMention,
} from '../comment-composer/comment-mentions.js';
import { type CommentMathPart, splitCommentMath } from './comment-math.js';
import type { CommentTextProps } from './comment-text.js';

/** Math found in a comment's text (UIC-COMMENT-THREAD-3.6). */
export type CommentMathAtom = Extract<CommentMathPart, { kind: 'math' }>;

type Atom =
  | Extract<CommentTextSegment, { kind: 'mention' }>
  | { kind: 'literal'; text: string; raw: string }
  | CommentMathAtom;

// The Markdown parser accepts a string. An unpaired high surrogate followed by a decimal index
// cannot come from Unicode text or entity decoding. Preserve even malformed UTF-16 by quoting
// unpaired occurrences in the input as literal atoms before encoding.
const reference = /\ud800(\d+)z/g;

function writeText(text: string, write: (atom: Atom) => string, readsMentions: boolean): string {
  const tokens = /\\+|@|\ud800(?![\udc00-\udfff])/g;
  const parts: string[] = [];
  let start = 0;
  for (let match = tokens.exec(text); match; match = tokens.exec(text)) {
    const run = match[0];
    if (run === '\ud800') {
      parts.push(text.slice(start, match.index), write({ kind: 'literal', text: run, raw: run }));
    } else {
      // An even number of backslashes are pairs left for Markdown to unescape.
      const quoted = run !== '@';
      if (quoted && run.length % 2 === 0) continue;
      const at = quoted ? tokens.lastIndex : match.index;
      const mention = readMention(text, at);
      if (!mention) continue;
      const begin = quoted ? at - 1 : at;
      tokens.lastIndex = at + mention.text.length;
      const atom: Atom =
        readsMentions && !quoted && mention.kind === 'mention'
          ? mention
          : { kind: 'literal', text: mention.text, raw: text.slice(begin, tokens.lastIndex) };
      parts.push(text.slice(start, begin), write(atom));
    }
    start = tokens.lastIndex;
  }
  parts.push(text.slice(start));
  return parts.join('');
}

/**
 * Markdown owns code boundaries, which end at block boundaries even with unmatched backticks. With
 * `hasMath`, math is found first and kept whole, so Markdown never reads its source.
 */
export function tokenizeComment(
  text: string,
  parse: CommentTextProps['parse'] = parseMentions,
  hasMath = false,
) {
  const atoms: Atom[] = [];
  const write = (atom: Atom) => `\ud800${atoms.push(atom) - 1}z`;
  const writePlain = (plain: string, readsMentions: boolean) =>
    hasMath
      ? splitCommentMath(plain)
          .map((part) =>
            part.kind === 'math' ? write(part) : writeText(part.text, write, readsMentions),
          )
          .join('')
      : writeText(plain, write, readsMentions);
  const source =
    parse === parseMentions
      ? writePlain(text, true)
      : parse(text)
          .map((part) => (part.kind === 'text' ? writePlain(part.text, false) : write(part)))
          .join('');

  function restore(value: string): string {
    return value.replaceAll(reference, (match, index: string) => {
      const atom = atoms[Number(index)];
      if (atom === undefined) return match;
      return atom.kind === 'mention' ? atom.text : atom.raw;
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

  return { source, restore, read, literal };
}
