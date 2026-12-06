// JSON text helpers for the JSON editor: highlighting tokens, parse checks and formatting.

import { requireDefined } from '../../utils/require-defined.js';
import type { CodeToken } from './code-editor.js';

/** Where a JSON text stops parsing, counted from 1. */
interface JsonErrorLocation {
  line: number;
  column: number;
}

/** A typed token and where it starts. */
export interface PlacedJsonToken {
  text: string;
  type: string;
  offset: number;
}

const whitespacePattern = /^\s+/;

const numberPattern = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/;

const literalPattern = /^(?:true|false|null)\b/;

const punctuationCharacters = new Set(['{', '}', '[', ']', ':', ',']);

const scalarKinds = new Set(['key', 'string', 'number', 'literal']);

const isLineBreak = (character: string | undefined) => character === '\n' || character === '\r';

/**
 * The end of the string token starting at `start` (a double quote): past its closing quote, or at
 * the end of its line when it has none, since a JSON string holds no raw line break.
 */
function endOfString(source: string, start: number): number {
  let index = start + 1;
  while (index < source.length) {
    const character = source[index];
    if (isLineBreak(character)) return index;
    if (character === '"') return index + 1;
    index += character === '\\' && !isLineBreak(source[index + 1]) ? 2 : 1;
  }
  return Math.min(index, source.length);
}

function isKey(source: string, end: number): boolean {
  return /^\s*:/.test(source.slice(end));
}

/** The JSON token at `index`: whitespace, a key or string, a number, a literal or one character. */
export function readJsonToken(source: string, index: number): CodeToken {
  const rest = source.slice(index);
  const space = whitespacePattern.exec(rest)?.[0];
  if (space) return { text: space };
  if (rest.startsWith('"')) {
    const end = endOfString(source, index);
    return { text: source.slice(index, end), type: isKey(source, end) ? 'key' : 'string' };
  }
  const number = numberPattern.exec(rest)?.[0];
  if (number) return { text: number, type: 'number' };
  const literal = literalPattern.exec(rest)?.[0];
  if (literal) return { text: literal, type: 'literal' };
  const character = rest.charAt(0);
  return {
    text: character,
    type: punctuationCharacters.has(character) ? 'punctuation' : 'invalid',
  };
}

function locationAt(source: string, offset: number): JsonErrorLocation {
  const before = source.slice(0, offset).split('\n');
  return { line: before.length, column: (before.at(-1)?.length ?? 0) + 1 };
}

/**
 * The typed tokens of JSON text (whitespace left out), with their offsets, read one at a time so a
 * caller can stop early.
 */
export function* readPlacedJsonTokens(source: string): Generator<PlacedJsonToken> {
  for (let offset = 0; offset < source.length;) {
    const { text, type } = readJsonToken(source, offset);
    if (type) yield { text, type, offset };
    offset += text.length;
  }
}

/** The typed tokens of JSON text (whitespace left out), with their offsets. */
export function placeJsonTokens(source: string): PlacedJsonToken[] {
  return [...readPlacedJsonTokens(source)];
}

interface GrammarFrame {
  kind: 'root' | 'array' | 'object';
  expects: 'first' | 'key' | 'colon' | 'value' | 'comma' | 'done';
}

function readGrammarValue(stack: GrammarFrame[], token: PlacedJsonToken): boolean {
  const frame = requireDefined(stack.at(-1));
  frame.expects = frame.kind === 'root' ? 'done' : 'comma';
  if (token.text === '{' || token.text === '[') {
    stack.push({ kind: token.text === '{' ? 'object' : 'array', expects: 'first' });
    return true;
  }
  return scalarKinds.has(token.type);
}

function readGrammarToken(stack: GrammarFrame[], token: PlacedJsonToken): boolean {
  const frame = requireDefined(stack.at(-1));
  const close = frame.kind === 'array' ? ']' : '}';
  if (frame.expects === 'first') {
    if (token.text === close) return Boolean(stack.pop());
    frame.expects = frame.kind === 'array' ? 'value' : 'key';
  }
  if (frame.expects === 'value') return readGrammarValue(stack, token);
  if (frame.expects === 'key') {
    if (token.type !== 'key' && token.type !== 'string') return false;
    frame.expects = 'colon';
    return true;
  }
  if (frame.expects === 'colon') {
    frame.expects = 'value';
    return token.text === ':';
  }
  if (frame.expects !== 'comma') return false;
  if (token.text === close) return Boolean(stack.pop());
  frame.expects = frame.kind === 'array' ? 'value' : 'key';
  return token.text === ',';
}

/** Where the tokens stop following JSON's grammar, or `null` when they follow it. */
function findGrammarError(source: string): number | null {
  const stack: GrammarFrame[] = [{ kind: 'root', expects: 'value' }];
  for (const token of placeJsonTokens(source)) {
    if (!readGrammarToken(stack, token)) return token.offset;
  }
  return stack.length === 1 && stack[0]?.expects === 'done' ? null : source.length;
}

/**
 * Splits JSON text into highlighting tokens that cover it exactly: object keys, strings, numbers,
 * literals (`true`, `false`, `null`), punctuation and characters JSON does not allow.
 */
export function tokenizeJson(source: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  for (let index = 0; index < source.length;) {
    const token = readJsonToken(source, index);
    tokens.push(token);
    index += token.text.length;
  }
  return tokens;
}

/**
 * Where the text fails to parse, read from the parser's message when it says (`line 3 column 5`
 * or `position 12`); `null` when the message gives no place.
 */
export function locateJsonError(source: string, message: string): JsonErrorLocation | null {
  const lineColumn = /line (\d+) column (\d+)/.exec(message);
  if (lineColumn) return { line: Number(lineColumn[1]), column: Number(lineColumn[2]) };
  const position = /position (\d+)/.exec(message);
  return position ? locationAt(source, Number(position[1])) : null;
}

/**
 * The parse error of a JSON text, or `null` when it parses. Blank text parses as nothing. The
 * location is the first token that breaks JSON's grammar, or else the place the parser reports.
 */
export function findJsonError(source: string): { location: JsonErrorLocation | null } | null {
  if (source.trim() === '') return null;
  try {
    JSON.parse(source);
    return null;
  } catch (error) {
    const offset = findGrammarError(source);
    if (offset !== null) return { location: locationAt(source, offset) };
    return { location: locateJsonError(source, error instanceof Error ? error.message : '') };
  }
}

const openers = new Set(['{', '[']);
const closers = new Set(['}', ']']);

/**
 * The text rewritten with `indent` spaces per level (0 to 10, none on one line), or `null` when it is blank
 * or not JSON. It lays out the source's own tokens, so every number, string and repeated key keeps
 * its text: formatting never changes a value, as reading it into JavaScript values would.
 */
export function formatJson(source: string, indent: number): string | null {
  if (source.trim() === '' || findJsonError(source)) return null;
  // Strings keep their quotes, so only punctuation reads as a bare bracket, colon or comma.
  const tokens = placeJsonTokens(source).map(({ text }) => text);
  const width = Math.min(10, Math.max(0, Math.trunc(indent) || 0));
  const breakAt = (depth: number) => (width > 0 ? `\n${' '.repeat(width * depth)}` : '');
  let depth = 0;
  let text = '';
  tokens.forEach((token, index) => {
    if (closers.has(token) && !openers.has(tokens[index - 1] ?? '')) {
      depth -= 1;
      text += breakAt(depth);
    }
    text += token === ':' && width > 0 ? ': ' : token;
    if (openers.has(token) && !closers.has(tokens[index + 1] ?? '')) {
      depth += 1;
      text += breakAt(depth);
    } else if (token === ',') text += breakAt(depth);
  });
  return text;
}

/** A JSON string literal's value; throws a `SyntaxError` for any other text. */
export function parseJsonString(text: string): string {
  const value: unknown = JSON.parse(text);
  if (typeof value !== 'string') throw new SyntaxError('Expected a JSON string');
  return value;
}

/** A JSON scalar literal's value: a string, number, boolean or `null`. */
export function parseJsonScalar(text: string): string | number | boolean | null {
  const value: unknown = JSON.parse(text);
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  throw new SyntaxError('Expected a JSON scalar');
}
