// Commands that insert nodes and set links.

import { setBlockType } from 'prosemirror-commands';
import type { Mark, MarkType, Node, NodeType, ResolvedPos } from 'prosemirror-model';
import {
  type Command,
  type EditorState,
  Selection,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';
import { isSafeUrl } from '../../utils/safe-url.js';
import type { RichTextAttributes } from './rich-text-document.js';

/** Puts the caret after an inserted leaf block, adding an empty text block when none follows. */
export function placeAfterLeaf(tr: Transaction, end: number): Transaction {
  const $end = tr.doc.resolve(end);
  if (!$end.nodeAfter?.isTextblock) {
    const filler = $end.parent.contentMatchAt($end.index()).defaultType;
    if (filler?.isTextblock) tr.insert(end, filler.create());
  }
  return tr.setSelection(Selection.near(tr.doc.resolve(end + 1)));
}

/** Where a block goes: in place of an empty text block, else after the text block at the caret. */
function findBlockSlot(state: EditorState, type: NodeType) {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock || $from.depth === 0) return null;
  const container = $from.node(-1);
  const isEmpty = $from.parent.content.size === 0;
  const [from, to] = isEmpty
    ? [$from.index(-1), $from.indexAfter(-1)]
    : [$from.indexAfter(-1), $from.indexAfter(-1)];
  if (!container.canReplaceWith(from, to, type)) return null;
  return isEmpty
    ? { from: $from.before(), to: $from.after() }
    : { from: $from.after(), to: $from.after() };
}

/**
 * Inserts a node: an inline node in place of the selection, a text block by turning the current
 * block into it, and another block in place of an empty text block or after the current one.
 */
export function insertNode(type: NodeType, attrs: RichTextAttributes | undefined): Command {
  return (state, dispatch) => {
    if (type.isTextblock) return setBlockType(type, attrs)(state, dispatch);
    const node = type.createAndFill(attrs);
    const slot = type.isInline ? null : findBlockSlot(state, type);
    if (!node || (!type.isInline && !slot)) return false;
    if (!dispatch) return true;
    if (!slot) {
      dispatch(state.tr.replaceSelectionWith(node).scrollIntoView());
      return true;
    }
    const tr = state.tr.replaceWith(slot.from, slot.to, node);
    if (node.isLeaf) placeAfterLeaf(tr, slot.from + node.nodeSize);
    else tr.setSelection(Selection.near(tr.doc.resolve(slot.from + 1)));
    dispatch(tr.scrollIntoView());
    return true;
  };
}

/** A run of adjacent children carrying an equal mark. */
interface MarkRun {
  from: number;
  to: number;
  mark: Mark;
}

/**
 * The extent of the mark of `type` around a position, within its text block: the run of adjacent
 * children that carry an equal mark, before and after the position's own child, so a link whose
 * middle is bold is changed whole.
 */
function findMarkRange($pos: ResolvedPos, type: MarkType): { from: number; to: number } | null {
  const holds = (range: MarkRun | null): range is MarkRun =>
    range !== null && $pos.pos >= range.from && $pos.pos <= range.to;
  let from = $pos.start();
  let run: MarkRun | null = null;
  for (let index = 0; index < $pos.parent.childCount; index += 1) {
    const child = $pos.parent.child(index);
    const to = from + child.nodeSize;
    const own = type.isInSet(child.marks);
    if (own && run?.mark.eq(own)) run.to = to;
    else if (holds(run)) break;
    else run = own ? { from, to, mark: own } : null;
    from = to;
  }
  return holds(run) ? { from: run.from, to: run.to } : null;
}

/** Whether a mark of `type` excludes a link: code text, say. */
const excludesLink = (marks: readonly Mark[], type: MarkType) =>
  marks.some((mark) => mark.type !== type && mark.type.excludes(type));

/**
 * Whether a link can go from `from` to `to`: at a caret, in a block whose text takes links and
 * outside a mark that excludes them; over a range, on at least one such run of text.
 */
function canLink(doc: Node, { from, to }: { from: number; to: number }, type: MarkType): boolean {
  if (from === to) {
    const $from = doc.resolve(from);
    return $from.parent.type.allowsMarkType(type) && !excludesLink($from.marks(), type);
  }
  let found = false;
  doc.nodesBetween(from, to, (node, _pos, parent) => {
    if (found) return false;
    if (node.isInline && parent?.type.allowsMarkType(type) && !excludesLink(node.marks, type)) {
      found = true;
    }
    return !found;
  });
  return found;
}

/**
 * Links the selection to `href`; at a caret, changes the link around it or inserts the address as
 * linked text. `null` removes the link from the selection or around the caret. Unsafe addresses
 * (`javascript:`) are refused, and so is a place no link can go (a code block, code text).
 */
export function setLink(href: string | null): Command {
  return (state, dispatch) => {
    const type = state.schema.marks.link;
    if (!type || (href !== null && (!href.trim() || !isSafeUrl(href)))) return false;
    const { selection } = state;
    const around = selection.empty ? findMarkRange(selection.$from, type) : null;
    const { from, to } = around ?? selection;
    if (href === null && from === to) return false;
    if (href !== null && !canLink(state.doc, { from, to }, type)) return false;
    if (!dispatch) return true;
    const tr = state.tr.removeMark(from, to, type);
    if (href !== null && from === to) {
      tr.insertText(href, from).addMark(from, from + href.length, type.create({ href }));
      tr.setSelection(TextSelection.create(tr.doc, from + href.length));
    } else if (href !== null) {
      tr.addMark(from, to, type.create({ href }));
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
}
