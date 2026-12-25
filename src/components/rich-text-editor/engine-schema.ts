// The extension kit and ProseMirror schema behind each library schema.

import type { Mark, Node, Schema } from 'prosemirror-model';
import type { RichTextNode } from './rich-text-document.js';
import type { RichTextKit } from './rich-text-extension.js';
import type { RichTextSchema } from './rich-text-schema.js';

const kits = new WeakMap<RichTextSchema, RichTextKit>();
const kitsByEngine = new WeakMap<Schema, RichTextKit>();

/** Records the kit a library schema was built from; returns the library schema. */
export function registerEngineKit(schema: RichTextSchema, kit: RichTextKit): RichTextSchema {
  kits.set(schema, kit);
  kitsByEngine.set(kit.schema, kit);
  return schema;
}

/** The extension kit behind a library schema. */
export function getRichTextKit(schema: RichTextSchema): RichTextKit {
  const kit = kits.get(schema);
  if (!kit) throw new Error('Create rich-text schemas with createRichTextSchema.');
  return kit;
}

/** The ProseMirror schema behind a library schema. */
export function getEngineSchema(schema: RichTextSchema): Schema {
  return getRichTextKit(schema).schema;
}

/** The kit an engine schema was assembled by, when a library schema built it. */
export function findEngineKit(engine: Schema): RichTextKit | undefined {
  return kitsByEngine.get(engine);
}

/**
 * Whether an attribute's value is, or holds, a list that starts with text. A type that shows the
 * attribute as its text (`['span', node.attrs.label]`) would draw such a list as an element of its
 * own, scripts included, so ProseMirror's serializer refuses it too.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- an attribute's value comes from stored JSON and may be anything.
function holdsElementSpec(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (Array.isArray(value) && typeof value[0] === 'string') return true;
  return Object.values(value).some(holdsElementSpec);
}

function checkAttributes({ type, attrs }: Node | Mark) {
  for (const [name, value] of Object.entries(attrs)) {
    if (!holdsElementSpec(value)) continue;
    throw new RangeError(
      `The attribute "${name}" of "${type.name}" holds a list that starts with text.`,
    );
  }
}

function checkNode(node: Node) {
  checkAttributes(node);
  node.marks.forEach(checkAttributes);
}

/** Reads a stored document into the engine; throws a `RangeError` for one the schema refuses. */
export function readRichTextNode(schema: Schema, document: RichTextNode): Node {
  const doc = schema.nodeFromJSON(document);
  checkNode(doc);
  doc.descendants(checkNode);
  return doc;
}
