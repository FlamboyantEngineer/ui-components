// Reads JSON that labs print (rich text documents, lists) back into typed values, checking each
// part, so a test fails with the reason instead of reading a field that is not there.
import type {
  RichTextAttributes,
  RichTextAttributeValue,
  RichTextMark,
  RichTextNode,
} from '../src/components/rich-text-editor/rich-text-document.js';

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from the lab output and returns a typed one
function readList<T>(value: unknown, readItem: (item: unknown) => T, what: string): T[] {
  if (!Array.isArray(value)) throw new Error(`${what} is not a list.`);
  const items: unknown[] = value;
  return items.map((item) => readItem(item));
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from the lab output and returns a typed one
function readAttributes(value: unknown): RichTextAttributes | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null) throw new Error('attrs is not an object.');
  const attributes = new Map<string, RichTextAttributeValue>();
  for (const [name, entry] of Object.entries(value)) {
    const scalar: unknown = entry;
    if (scalar === null || typeof scalar === 'string' || typeof scalar === 'number')
      attributes.set(name, scalar);
    else if (typeof scalar === 'boolean') attributes.set(name, scalar);
    else throw new Error(`Attribute ${name} is not a scalar.`);
  }
  return Object.fromEntries(attributes);
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from the lab output and returns a typed one
function readMark(value: unknown): RichTextMark {
  if (typeof value !== 'object' || value === null || !('type' in value))
    throw new Error('A mark has no type.');
  const { type } = value;
  if (typeof type !== 'string') throw new Error('A mark type is not text.');
  return { type, attrs: readAttributes('attrs' in value ? value.attrs : undefined) };
}

// oxlint-disable-next-line anti-slop/no-unknown-parameters -- boundary reader: it checks a value parsed from the lab output and returns a typed one
function readNode(value: unknown): RichTextNode {
  if (typeof value !== 'object' || value === null || !('type' in value))
    throw new Error('A node has no type.');
  const { type } = value;
  if (typeof type !== 'string') throw new Error('A node type is not text.');
  const text = 'text' in value ? value.text : undefined;
  if (text !== undefined && typeof text !== 'string') throw new Error(`${type} text is not text.`);
  return {
    type,
    attrs: readAttributes('attrs' in value ? value.attrs : undefined),
    content: 'content' in value ? readList(value.content, readNode, `${type} content`) : undefined,
    text,
    marks: 'marks' in value ? readList(value.marks, readMark, `${type} marks`) : undefined,
  };
}

/** The document (or node) a JSON text holds. */
export function readRichTextJson(text: string): RichTextNode {
  return readNode(JSON.parse(text));
}

/** The `id` of each object in a JSON list, such as a list editor's items. */
export function readIdListJson(text: string): string[] {
  return readList(
    JSON.parse(text),
    (item) => {
      if (typeof item !== 'object' || item === null || !('id' in item)) throw new Error('No id.');
      const { id } = item;
      if (typeof id !== 'string') throw new Error(`Not a text id: ${String(id)}`);
      return id;
    },
    'The JSON',
  );
}

/** The strings a JSON list of strings holds. */
export function readStringListJson(text: string): string[] {
  return readList(
    JSON.parse(text),
    (item) => {
      if (typeof item !== 'string') throw new Error(`Not a string: ${String(item)}`);
      return item;
    },
    'The JSON',
  );
}
