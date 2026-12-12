import { requireDefined } from '../../utils/require-defined.js';
import { compareDecimal } from './json-decimal.js';
import type { JsonNode } from './json-tree.js';

interface ValuePair {
  node: JsonNode;
  value: unknown;
}

interface ValueFrame {
  entries: Array<[string, unknown]>;
  index: number;
  isArray: boolean;
}

function appendObjectPairs({ node, value }: ValuePair, pending: ValuePair[]): boolean {
  if (node.kind !== 'object' || typeof value !== 'object' || value === null) return false;
  const properties = new Map(node.properties.map((property) => [property.key, property.value]));
  const members = new Map<string, unknown>(Object.entries(value));
  if (properties.size !== members.size) return false;
  for (const [key, child] of properties) {
    if (!members.has(key)) return false;
    pending.push({ node: child, value: members.get(key) });
  }
  return true;
}

/** JSON objects compare by their own keys and values, independently of key order. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- JSON data is any value; this walks it by its runtime type.
export function isJsonValueEqual(node: JsonNode, value: unknown): boolean {
  const pending: ValuePair[] = [{ node, value }];
  while (pending.length > 0) {
    const pair = requireDefined(pending.pop());
    const { node: current, value: expected } = pair;
    if (current.kind === 'scalar') {
      const isEqual =
        current.value !== null && typeof current.value === 'object'
          ? typeof expected === 'number' && compareDecimal(current.value, expected) === 0
          : current.value === expected;
      if (!isEqual) return false;
    } else if (current.kind === 'array') {
      if (!Array.isArray(expected) || current.items.length !== expected.length) return false;
      current.items.forEach((item, index) => pending.push({ node: item, value: expected[index] }));
    } else if (Array.isArray(expected) || !appendObjectPairs(pair, pending)) return false;
  }
  return true;
}

// oxlint-disable-next-line quality/no-object-parameters -- walks any JSON object or array by its entries
function createValueFrame(value: object): ValueFrame {
  const isArray = Array.isArray(value);
  const entries = isArray
    ? Array.from(value, (entry, index) => [String(index), entry] as [string, unknown])
    : Object.entries(value).filter(
        ([, entry]) =>
          entry !== undefined && typeof entry !== 'function' && typeof entry !== 'symbol',
      );
  return { entries, index: 0, isArray };
}

/** Serializes plain JSON values without consuming a call frame for each container. */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- JSON data is any value; this walks it by its runtime type.
export function stringifyJsonValue(value: unknown, indent = 0): string {
  const gap = ' '.repeat(Math.min(10, Math.max(0, Math.trunc(indent) || 0)));
  const parts: string[] = [];
  const stack: ValueFrame[] = [];
  let padding = '';
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- JSON data is any value; this walks it by its runtime type.
  const append = (entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) {
      parts.push(JSON.stringify(entry) ?? 'null');
      return;
    }
    const frame = createValueFrame(entry);
    parts.push(frame.isArray ? '[' : '{');
    stack.push(frame);
    padding += gap;
  };
  append(value);
  while (stack.length > 0) {
    const frame = requireDefined(stack.at(-1));
    const entry = frame.entries[frame.index];
    if (!entry) {
      padding = padding.slice(0, Math.max(0, padding.length - gap.length));
      if (gap && frame.index > 0) parts.push('\n', padding);
      parts.push(frame.isArray ? ']' : '}');
      stack.pop();
      continue;
    }
    if (frame.index > 0) parts.push(',');
    if (gap) parts.push('\n', padding);
    if (!frame.isArray) parts.push(JSON.stringify(entry[0]), gap ? ': ' : ':');
    frame.index += 1;
    append(entry[1]);
  }
  return parts.join('');
}
