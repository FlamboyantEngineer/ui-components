// Math in a text part (UIC-CHAT-26.6): `$…$` and `$$…$$` read between the host's tokens with the
// comments' rules (UIC-COMMENT-THREAD-3.7), each carried through Markdown as a token of its own, so
// the Markdown reader never sees the math and code shows it as written.

import { splitCommentMath } from '../comment-thread/comment-math.js';
import type { ChatTextToken } from './chat-part.js';
import { listTextTokens, splitTextTokens } from './chat-text-tokens.js';

/** Math a token stands for: its LaTeX source, whether it is display math, and the text as written. */
export interface ChatMathAtom {
  source: string;
  display: boolean;
  raw: string;
}

/** The tokens this module made, which no host token is, whatever its fields, with their math. */
const mathTokens = new WeakMap<ChatTextToken, ChatMathAtom>();

/** The math `token` stands for, when it is a math token. */
export function readMathToken(token: ChatTextToken): ChatMathAtom | null {
  return mathTokens.get(token) ?? null;
}

function isSameMath(a: ChatTextToken, b: ChatTextToken): boolean {
  return a.start === b.start && a.end === b.end && a.label === b.label;
}

/**
 * The text's tokens, in order, with a token for each math span between them. A math token equal to
 * one of `previous` is that token, so a streamed text keeps the math it already showed.
 */
export function withMathTokens(
  text: string,
  tokens: readonly ChatTextToken[],
  previous: readonly ChatTextToken[] = [],
): readonly ChatTextToken[] {
  const listed = listTextTokens(text, tokens);
  const out: ChatTextToken[] = [];
  let at = 0;
  for (const piece of splitTextTokens(text, listed)) {
    if (typeof piece === 'number') {
      const token = listed[piece];
      if (token) {
        out.push(token);
        at = token.end;
      }
      continue;
    }
    for (const part of splitCommentMath(piece)) {
      if (part.kind === 'text') {
        at += part.text.length;
        continue;
      }
      const made: ChatTextToken = {
        start: at,
        end: at + part.raw.length,
        kind: 'reference',
        id: 'math',
        label: part.raw,
      };
      const kept = previous.find((token) => mathTokens.has(token) && isSameMath(token, made));
      const token = kept ?? made;
      if (!kept)
        mathTokens.set(made, { source: part.source, display: part.display, raw: part.raw });
      out.push(token);
      at = token.end;
    }
  }
  return out.length === listed.length ? tokens : out;
}
