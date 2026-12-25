'use client';

// The engine state behind the editor: created from a document, replaced when the value changes.

import { reactKeys } from '@handlewithcare/react-prosemirror';
import { closeHistory } from 'prosemirror-history';
import type { Node, Schema } from 'prosemirror-model';
import { EditorState, type Plugin, type Transaction } from 'prosemirror-state';
import { ReplaceStep } from 'prosemirror-transform';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { requireDefined } from '../../utils/require-defined.js';
import { readRichTextNode } from './engine-schema.js';
import {
  isRichTextEqual,
  isSameData,
  type RichTextDocument,
  type RichTextMark,
  type RichTextNode,
} from './rich-text-document.js';
import type { RichTextKit } from './rich-text-extension.js';

/** The document of a new editor: the top node holding one empty default block. */
export function createEmptyDocument(schema: Schema): RichTextDocument {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the schema's top node serializes to the document JSON shape
  return requireDefined(schema.topNodeType.createAndFill()).toJSON() as RichTextDocument;
}

/**
 * Whether a node holds nothing a reader would count as content, whatever structure it has: text
 * that is only whitespace, line breaks (leaves whose text is whitespace) and blocks holding only
 * those. Any other leaf, such as a divider or a caller's atom, is content.
 */
export function isDocumentBlank(node: RichTextNode, schema: Schema): boolean {
  if (node.type === 'text') return !node.text?.trim();
  const type = schema.nodes[node.type];
  if (type?.isLeaf) {
    const text = type.spec.leafText?.(type.create(node.attrs));
    return text !== undefined && text.trim() === '';
  }
  return (node.content ?? []).every((child) => isDocumentBlank(child, schema));
}

/**
 * The plugins an editor runs: `reactKeys`, which lets the React view keep node identities, then
 * the kit's plugins in priority order.
 */
export function createEditorPlugins(kit: RichTextKit): Plugin[] {
  return [reactKeys(), ...kit.buildPlugins(undefined)];
}

/** The JSON of each engine node, built once: nodes are immutable and edits share unchanged ones. */
const nodeJson = new WeakMap<Node, RichTextNode>();

/**
 * The node as JSON, in the engine's own form (`Node.toJSON`), built once per node. An edit makes
 * new nodes only along its path, so the JSON of the edited document is new along that path and is
 * the earlier JSON everywhere else: building it and comparing it with earlier values (`isRichTextEqual`)
 * cost as much as the edited path, not as the document.
 */
export function toRichTextJson(node: Node): RichTextNode {
  let json = nodeJson.get(node);
  if (json) return json;
  if (node.childCount === 0) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a node serializes to the node JSON shape
    json = node.toJSON() as RichTextNode;
  } else {
    const content: RichTextNode[] = [];
    node.forEach((child) => content.push(toRichTextJson(child)));
    const built: RichTextNode = { type: node.type.name };
    if (Object.keys(node.attrs).length > 0) built.attrs = node.attrs;
    built.content = content;
    if (node.marks.length > 0) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a mark serializes to the mark JSON shape
      built.marks = node.marks.map((mark) => mark.toJSON() as RichTextMark);
    }
    json = built;
  }
  nodeJson.set(node, json);
  return json;
}

/** Records `json` as the JSON of `node` and of each of its descendants. */
function adoptJson(node: Node, json: RichTextNode) {
  nodeJson.set(node, json);
  node.forEach((child, _offset, index) => adoptJson(child, requireDefined(json.content?.[index])));
}

/**
 * Reads a document into the engine. When the document is already in the engine's form, it becomes
 * the JSON of the nodes read from it, so the documents of later edits share its unchanged parts.
 */
function readDocument(schema: Schema, document: RichTextNode): Node {
  const node = readRichTextNode(schema, document);
  if (isRichTextEqual(toRichTextJson(node), document)) adoptJson(node, document);
  return node;
}

export function createEditorState(
  schema: Schema,
  document: RichTextNode,
  plugins: readonly Plugin[],
): EditorState {
  return EditorState.create({ schema, doc: readDocument(schema, document), plugins });
}

/**
 * Replaces the part of the content that differs from `next`'s, so the caret and the nodes outside it
 * keep their place. Where the difference does not start and end at matching depths, the top-level
 * blocks that differ are replaced whole.
 */
function replaceContent(tr: Transaction, next: Node) {
  const { doc } = tr;
  const start = doc.content.findDiffStart(next.content);
  const end = doc.content.findDiffEnd(next.content);
  if (start === null || end === null) return;
  // Repeated text can match from both sides; the ends then move to where the difference starts.
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  const [from, to] = [end.a + overlap, end.b + overlap];
  const step = new ReplaceStep(start, from, next.slice(start, to));
  if (step.apply(doc).doc?.content.eq(next.content)) tr.step(step);
  else replaceBlocks(tr, next);
}

/** Replaces the run of top-level blocks that differ from `next`'s. */
function replaceBlocks(tr: Transaction, next: Node) {
  const { doc } = tr;
  const shared = Math.min(doc.childCount, next.childCount);
  let first = 0;
  while (first < shared && doc.child(first).eq(next.child(first))) first += 1;
  let last = 0;
  while (
    last < shared - first &&
    doc.child(doc.childCount - 1 - last).eq(next.child(next.childCount - 1 - last))
  ) {
    last += 1;
  }
  const blocks: Node[] = [];
  next.forEach((block, _offset, index) => {
    if (index >= first && index < next.childCount - last) blocks.push(block);
  });
  let from = 0;
  let to = doc.content.size;
  doc.forEach((block, offset, index) => {
    if (index < first) from = offset + block.nodeSize;
    if (index === doc.childCount - last) to = offset;
  });
  tr.replaceWith(from, to, blocks);
}

/**
 * The state with its document replaced by `document`, its content and its root attributes, as one
 * step of the undo history of its own, or the same state when the documents are equal.
 */
export function replaceDocument(state: EditorState, document: RichTextNode): EditorState {
  const next = readDocument(state.schema, document);
  if (next.eq(state.doc)) return state;
  const { tr } = state;
  replaceContent(tr, next);
  for (const [name, value] of Object.entries(next.attrs)) {
    if (!isSameData(state.doc.attrs[name], value)) tr.setDocAttribute(name, value);
  }
  // The kept nodes take the given document's JSON, so later edits share its parts.
  if (toRichTextJson(next) === document) adoptJson(tr.doc, document);
  return state.apply(closeHistory(tr));
}

/** Marks the empty document's only block with the placeholder text. */
export function decoratePlaceholder(
  state: EditorState,
  placeholder: string | undefined,
  className: string,
): DecorationSet {
  const { doc } = state;
  const first = doc.firstChild;
  const isEmpty = doc.childCount === 1 && first?.isTextblock && first.content.size === 0;
  if (!placeholder || !first || !isEmpty) return DecorationSet.empty;
  const attrs = { class: className, 'data-placeholder': placeholder };
  return DecorationSet.create(doc, [Decoration.node(0, first.nodeSize, attrs)]);
}
