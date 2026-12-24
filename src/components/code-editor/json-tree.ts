// JSON text read as a tree with source offsets, and the place a caret is at in text that may not
// parse yet: the path of the value it is in and whether it is at a key or a value.

import { requireDefined } from '../../utils/require-defined.js';
import type { JsonDecimal } from './json-decimal.js';
import {
  jsonClosers,
  jsonOpeners,
  parseJsonScalar,
  parseJsonString,
  type PlacedJsonToken,
  placeJsonTokens,
  readPlacedJsonTokens,
  unquoteJsonKey,
} from './json-text.js';

/** A JSON value and where its text is. */
export type JsonNode =
  | { kind: 'object'; start: number; end: number; properties: JsonPropertyNode[] }
  | { kind: 'array'; start: number; end: number; items: JsonNode[] }
  | { kind: 'scalar'; start: number; end: number; value: string | JsonDecimal | boolean | null };

/** An object member: its key, the key's text range and its value. */
interface JsonPropertyNode {
  key: string;
  start: number;
  end: number;
  value: JsonNode;
}

/** A step from a value to one inside it: a key or an index. */
export type JsonPathStep = string | number;

/** Where a caret is in JSON text. */
export interface JsonCaretContext {
  /** The value the caret's key or value belongs to, from the root. */
  path: JsonPathStep[];
  /** At a key of an object, or at a value. */
  position: 'key' | 'value';
  /** The token the caret is in, if any. */
  token: PlacedJsonToken | null;
  /** At a key, the keys of the object the caret is in; at a value, none. */
  keys: string[];
}

interface Frame {
  kind: 'object' | 'array';
  start: number;
  /** The key or index the next value goes under. */
  step: JsonPathStep | null;
  expects: 'key' | 'colon' | 'value' | 'comma';
}

const scalarKinds = new Set(['string', 'number', 'literal']);

type JsonContainer = Extract<JsonNode, { kind: 'object' | 'array' }>;

interface ReadFrame {
  node: JsonContainer;
  key?: PlacedJsonToken;
}

function appendNode(node: JsonNode, frame: ReadFrame | undefined) {
  if (!frame) return;
  if (frame.node.kind === 'array') frame.node.items.push(node);
  else {
    const key = requireDefined(frame.key);
    frame.node.properties.push({
      key: parseJsonString(key.text),
      start: key.offset,
      end: key.offset + key.text.length,
      value: node,
    });
    delete frame.key;
  }
}

/** Builds a tree from tokens already checked by the native parser. */
function readTree(tokens: readonly PlacedJsonToken[]): JsonNode | null {
  const stack: ReadFrame[] = [];
  let root: JsonNode | null = null;
  for (const token of tokens) {
    const frame = stack.at(-1);
    if (token.text === ':' || token.text === ',') continue;
    if (token.text === '}' || token.text === ']') {
      requireDefined(frame).node.end = token.offset + 1;
      stack.pop();
      continue;
    }
    if (frame?.node.kind === 'object' && !frame.key) {
      frame.key = token;
      continue;
    }
    const node: JsonNode =
      token.text === '{'
        ? { kind: 'object', start: token.offset, end: 0, properties: [] }
        : token.text === '['
          ? { kind: 'array', start: token.offset, end: 0, items: [] }
          : {
              kind: 'scalar',
              start: token.offset,
              end: token.offset + token.text.length,
              value: parseJsonScalar(token.text),
            };
    root ??= node;
    appendNode(node, frame);
    if (node.kind !== 'scalar') stack.push({ node });
  }
  return root;
}

/** The tree of JSON text, or `null` when it is blank or does not parse. */
export function parseJsonTree(source: string): JsonNode | null {
  if (source.trim() === '') return null;
  try {
    JSON.parse(source);
  } catch {
    return null;
  }
  return readTree(placeJsonTokens(source));
}

function open(stack: Frame[], token: PlacedJsonToken): false {
  const isObject = token.text === '{';
  stack.push({
    kind: isObject ? 'object' : 'array',
    start: token.offset,
    step: isObject ? null : 0,
    expects: isObject ? 'key' : 'value',
  });
  return false;
}

/** Moves a container past a token inside it: a key, a colon, a comma or a value. */
function step(frame: Frame, { text, type }: PlacedJsonToken) {
  if (frame.expects === 'key' && (type === 'key' || type === 'string')) {
    frame.step = unquoteJsonKey(text);
    frame.expects = 'colon';
  } else if (text === ':') frame.expects = 'value';
  else if (text === ',') {
    frame.expects = frame.kind === 'object' ? 'key' : 'value';
    if (frame.kind === 'array') frame.step = Number(frame.step) + 1;
  } else if (scalarKinds.has(type) || jsonClosers.has(text)) frame.expects = 'comma';
}

/** Moves the reader past one token; returns whether a whole root value has been read. */
function advance(stack: Frame[], token: PlacedJsonToken): boolean {
  const { text, type } = token;
  if (jsonOpeners.has(text)) return open(stack, token);
  if (jsonClosers.has(text)) stack.pop();
  const frame = stack.at(-1);
  if (!frame) return jsonClosers.has(text) || scalarKinds.has(type);
  step(frame, token);
  return false;
}

/** The keys directly inside the object whose `{` is at `start`. */
function collectKeys(tokens: Iterable<PlacedJsonToken>, start: number): string[] {
  const keys: string[] = [];
  let depth = 0;
  for (const token of tokens) {
    if (token.offset <= start) continue;
    if (jsonOpeners.has(token.text)) depth += 1;
    else if (jsonClosers.has(token.text)) depth -= 1;
    else if (depth === 0 && token.type === 'key') keys.push(unquoteJsonKey(token.text));
    if (depth < 0) break;
  }
  return keys;
}

/** Whether a token is the key, string, number or literal the caret is in or right after. */
function isAtCaret({ offset: start, text, type }: PlacedJsonToken, offset: number): boolean {
  return (
    (scalarKinds.has(type) || type === 'key') && start < offset && offset <= start + text.length
  );
}

/** The tokens read so far and the reader's rest, as one sequence. */
function* chain(read: readonly PlacedJsonToken[], rest: Iterator<PlacedJsonToken>) {
  yield* read;
  for (let next = rest.next(); !next.done; next = rest.next()) yield next.value;
}

/**
 * Where the caret at `offset` is: the path of the value its key or value belongs to, whether it
 * is at a key or a value, the token it is in and, at a key, the keys of its object. Text that does
 * not parse yet is read as far as it goes; `null` after a complete root value. The text is read up
 * to the caret, and past it only to the end of the object whose keys a key completion needs.
 */
export function findJsonContext(source: string, offset: number): JsonCaretContext | null {
  const reader = readPlacedJsonTokens(source);
  const tokens: PlacedJsonToken[] = [];
  for (let next = reader.next(); !next.done; next = reader.next()) {
    tokens.push(next.value);
    if (next.value.offset >= offset) break;
  }
  const lastBefore = tokens.findLast((entry) => entry.offset < offset);
  const token = lastBefore && isAtCaret(lastBefore, offset) ? lastBefore : null;
  const stack: Frame[] = [];
  let isDone = false;
  for (const entry of tokens) {
    if (entry.offset >= offset || entry === token) break;
    isDone = advance(stack, entry);
  }
  const frame = stack.at(-1);
  if (!frame) return isDone ? null : { path: [], position: 'value', token, keys: [] };
  const steps = stack.map(({ step }) => step ?? '');
  const position = frame.kind === 'object' && frame.expects === 'key' ? 'key' : 'value';
  return {
    path: position === 'key' ? steps.slice(0, -1) : steps,
    position,
    token,
    keys: position === 'key' ? collectKeys(chain(tokens, reader), frame.start) : [],
  };
}
