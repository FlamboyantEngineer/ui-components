'use client';

// Images written in the rich composer's text: putting them in, on a line of their own or where a
// drop let go of them, and what an image's drawing reads and changes
// (specs/MESSAGE-COMPOSER.md, UIC-MESSAGE-COMPOSER-4.15).

import {
  type NodeViewComponentProps,
  useEditorEventCallback,
  useEditorStateSelector,
  useIsNodeSelected,
} from '@handlewithcare/react-prosemirror';
import type { Node } from 'prosemirror-model';
import { type EditorState, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { type PillAttributes, readPillAttributes } from './composer-schema.js';

/** An image in the text as its drawing sees it, with the changes the drawing can make. */
export interface ComposerImageView {
  /** The image's token: its raw text, with its source as id and alt text as label. */
  pill: PillAttributes;
  /** Whether it stands on a line of images and spaces only, rather than inside a sentence. */
  standsAlone: boolean;
  /** Whether the editor selects it. */
  isSelected: boolean;
  /** Writes the image again, as one undo step. */
  replace: (pill: PillAttributes) => void;
  /** Takes the image out of the text and returns focus to the editor. */
  remove: () => void;
}

/** The image nodes, separated by spaces, so images added together sit in one row. */
function toRow(state: EditorState, pills: readonly PillAttributes[]): Node[] {
  const { schema } = state;
  const nodes: Node[] = [];
  for (const pill of pills) {
    const node = schema.nodes.image?.create(pill);
    if (!node) continue;
    if (nodes.length > 0) nodes.push(schema.text(' '));
    nodes.push(node);
  }
  return nodes;
}

/**
 * Puts images where a drop let go of them, inside the text as it stands there, so an image
 * dropped inside a sentence sits in it.
 */
function dropImages(view: EditorView, pills: readonly PillAttributes[], pos: number): void {
  const row = toRow(view.state, pills);
  if (row.length === 0) return;
  const $pos = view.state.doc.resolve(Math.min(pos, view.state.doc.content.size));
  const at = $pos.parent.inlineContent ? $pos.pos : view.state.selection.from;
  view.dispatch(view.state.tr.insert(at, row).scrollIntoView());
  view.focus();
}

/**
 * Puts images on a line of their own at the caret, a row when there are several: on the caret's
 * line when it is empty, else after the text before the caret, which keeps its line, with the
 * text after the caret on the next line. The caret then starts the line after the images, so
 * the reader writes on below them. One step of the undo history.
 */
function insertImageLine(view: EditorView, pills: readonly PillAttributes[]): void {
  const { state } = view;
  const { paragraph } = state.schema.nodes;
  const row = toRow(state, pills);
  if (!paragraph || row.length === 0) return;
  const line = paragraph.create(null, row);
  const tr = state.tr.deleteSelection();
  const pos = tr.selection.from;
  const $pos = tr.doc.resolve(pos);
  const block = $pos.parent;
  let after: number;
  if ($pos.depth !== 1 || block.type.spec.code || !block.inlineContent) {
    // In a code block, where images do not occur, the images go on a new line after it.
    after = $pos.after(1);
    tr.insert(after, line);
    after += line.nodeSize;
  } else if (block.content.size === 0) {
    tr.replaceWith($pos.before(1), $pos.after(1), line);
    after = $pos.before(1) + line.nodeSize;
  } else if ($pos.parentOffset === 0) {
    tr.insert($pos.before(1), line);
    after = $pos.before(1) + line.nodeSize;
  } else {
    if ($pos.parentOffset < block.content.size) tr.split(pos);
    const at = tr.doc.resolve(pos).after(1);
    tr.insert(at, line);
    after = at + line.nodeSize;
  }
  // The caret starts the line after the images, a new one when none follows.
  if (after >= tr.doc.content.size) tr.insert(after, paragraph.create());
  tr.setSelection(TextSelection.create(tr.doc, after + 1));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

/** Puts images in: on a line of their own at the caret, or at `pos`, where a drop let go. */
export function addImages(view: EditorView, pills: readonly PillAttributes[], pos?: number) {
  if (pos === undefined) insertImageLine(view, pills);
  else dropImages(view, pills, pos);
}

/**
 * Writes the images `read` answers for again, such as those a host has stored meanwhile. The change
 * stays out of the undo history, whose earlier steps map through it, so Undo works on as if the
 * images had been written so from the start.
 */
export function rewriteImages(
  view: EditorView,
  read: (pill: PillAttributes) => PillAttributes | null,
): void {
  const { tr, doc } = view.state;
  doc.descendants((node, pos) => {
    if (node.type.name !== 'image') return;
    const pill = read(readPillAttributes(node));
    if (pill) tr.setNodeMarkup(pos, undefined, pill);
  });
  if (tr.docChanged) view.dispatch(tr.setMeta('addToHistory', false));
}

/**
 * Whether the image stands on a line holding only images and spaces, where it shows as a block or
 * in a row, rather than inside a sentence at the text's height.
 */
function standsAlone(state: EditorState, pos: number): boolean {
  if (pos < 0 || pos > state.doc.content.size) return false;
  const parent = state.doc.resolve(pos).parent;
  let alone = true;
  parent.forEach((child) => {
    if (child.type.name === 'image') return;
    if (!child.isText || (child.text ?? '').trim() !== '') alone = false;
  });
  return alone;
}

/** The image node a node view draws, as its drawing sees it. */
export function useComposerImageView(
  nodeProps: NodeViewComponentProps['nodeProps'],
): ComposerImageView {
  const isSelected = useIsNodeSelected();
  const isAlone = useEditorStateSelector((state) => standsAlone(state, nodeProps.getPos()));
  const replace = useEditorEventCallback((view, pill: PillAttributes) => {
    const pos = nodeProps.getPos();
    if (view.state.doc.nodeAt(pos)?.type.name !== 'image') return;
    view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, pill));
  });
  const remove = useEditorEventCallback((view) => {
    const pos = nodeProps.getPos();
    const node = view.state.doc.nodeAt(pos);
    if (!node) return;
    view.dispatch(view.state.tr.delete(pos, pos + node.nodeSize));
    view.focus();
  });
  return {
    pill: readPillAttributes(nodeProps.node),
    standsAlone: isAlone,
    isSelected,
    replace,
    remove,
  };
}
