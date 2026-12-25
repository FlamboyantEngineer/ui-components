// Code completion text: the word before the caret, and snippets with their fields.

import { requireDefined } from '../../utils/require-defined.js';
import type { CodeRange } from './code-ranges.js';

/** A snippet's text with its fields' defaults, and where each field sits in it. */
interface ParsedSnippet {
  text: string;
  fields: CodeRange[];
}

const wordCharacter = /[\p{L}\p{M}\p{Nd}_$.]/u;
const wordStart = /[\p{L}_$]/u;

/** The whole character that ends at `offset`, a surrogate pair as one. */
function characterBefore(value: string, offset: number): string {
  const pair = value.slice(Math.max(0, offset - 2), offset);
  return (pair.codePointAt(0) ?? 0) > 0xff_ff ? pair : value.slice(offset - 1, offset);
}

const quotedCharacters = new Set(['\\', '$', '}']);

/**
 * The identifier-like word that ends at `caret`, or `''`: the run of word characters before the
 * caret from its first letter, `_` or `$`. Only that run is read, so a long text costs nothing.
 */
export function findCompletionQuery(value: string, caret: number): string {
  let start = caret;
  let query = caret;
  while (start > 0) {
    const character = characterBefore(value, start);
    if (!wordCharacter.test(character)) break;
    start -= character.length;
    if (wordStart.test(character)) query = start;
  }
  return value.slice(query, caret);
}

/** Reads `${…}` fields; backslashes quote a dollar, closing brace or backslash. */
export function parseSnippet(snippet: string): ParsedSnippet {
  const fields: CodeRange[] = [];
  let text = '';
  let field: { start: number; source: number } | null = null;
  for (let index = 0; index < snippet.length; index += 1) {
    const character = requireDefined(snippet[index]);
    if (character === '\\' && quotedCharacters.has(snippet[index + 1] ?? '')) {
      text += snippet[++index];
      continue;
    }
    if (!field && character === '$' && snippet[index + 1] === '{') {
      field = { start: text.length, source: index };
      index += 1;
      continue;
    }
    if (field && character === '}') {
      fields.push({ start: field.start, end: text.length });
      field = null;
      continue;
    }
    text += character;
  }
  if (field) text = text.slice(0, field.start) + snippet.slice(field.source);
  return { text, fields };
}

/** Indents every line of a multiline insertion after the first like the line it goes into. */
export function indentInsertion(snippet: ParsedSnippet, indentation: string): ParsedSnippet {
  if (!indentation || !snippet.text.includes('\n')) return snippet;
  const shift = (offset: number) =>
    offset + indentation.length * (snippet.text.slice(0, offset).split('\n').length - 1);
  return {
    text: snippet.text.replaceAll('\n', `\n${indentation}`),
    fields: snippet.fields.map(({ start, end }) => ({ start: shift(start), end: shift(end) })),
  };
}
