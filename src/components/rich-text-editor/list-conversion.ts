// Turns lists and list items into another kind in place: a bullet or numbered list into a task
// list and back, or one item of a list into a task.

import { Fragment, type Node, type NodeType, type ResolvedPos } from 'prosemirror-model';
import { TextSelection, type Transaction } from 'prosemirror-state';
import type { RichTextAttributes } from './rich-text-document.js';

/** The list item type a list holds. */
export function itemTypeOf(list: NodeType): NodeType | null {
  return list.contentMatch.defaultType ?? null;
}

/** The items of a list as items of `item`'s type, their content kept; a new task is open. */
function convertItems(list: Node, item: NodeType): Fragment {
  const items: Node[] = [];
  list.forEach((child) => {
    items.push(child.type === item ? child : item.create(null, child.content, child.marks));
  });
  return Fragment.fromArray(items);
}

/**
 * Replaces the list at `pos` with a list of `type` holding the same items, each turned into that
 * list's item type, and keeps the selection where it was: both item kinds hold the same content,
 * so every position inside the list stays the same.
 */
export function convertList(
  tr: Transaction,
  pos: number,
  { type, attrs }: { type: NodeType; attrs: RichTextAttributes | undefined },
): Transaction | null {
  const list = tr.doc.nodeAt(pos);
  const item = itemTypeOf(type);
  if (!list || !item) return null;
  const { anchor, head } = tr.selection;
  tr.replaceWith(pos, pos + list.nodeSize, type.create(attrs, convertItems(list, item)));
  return tr.setSelection(TextSelection.create(tr.doc, anchor, head));
}

/** The attributes of the part of a list that starts `skipped` items later. */
function continuedAttrs(list: Node, skipped: number): Node['attrs'] {
  const { start } = list.attrs;
  return typeof start === 'number' ? { ...list.attrs, start: start + skipped } : list.attrs;
}

/**
 * Makes the list item whose first paragraph holds `$pos` a task (`checked` or open) of
 * `taskList`: a task item takes the state; another item leaves its list for a task list of its
 * own, the items before and after it staying in lists of their kind (a numbered list after it
 * keeps counting). Returns `null` when `$pos` is not at the start of a list item's content.
 */
export function makeItemTask(
  tr: Transaction,
  $pos: ResolvedPos,
  { taskList, checked }: { taskList: NodeType; checked: boolean },
): Transaction | null {
  const task = itemTypeOf(taskList);
  const depth = $pos.depth - 2;
  if (!task || depth < 0 || $pos.index(depth + 1) !== 0) return null;
  const item = $pos.node(depth + 1);
  const list = $pos.node(depth);
  if (itemTypeOf(list.type) !== item.type) return null;
  if (item.type === task) return tr.setNodeMarkup($pos.before(depth + 1), null, { checked });
  const index = $pos.index(depth);
  const before: Node[] = [];
  const after: Node[] = [];
  list.forEach((child, _offset, at) => {
    if (at < index) before.push(child);
    else if (at > index) after.push(child);
  });
  const lead = before.length > 0 ? list.type.create(list.attrs, before) : null;
  const tail = after.length > 0 ? list.type.create(continuedAttrs(list, index + 1), after) : null;
  const tasks = taskList.create(null, task.create({ checked }, item.content, item.marks));
  const start = $pos.before(depth);
  tr.replaceWith(
    start,
    start + list.nodeSize,
    [lead, tasks, tail].filter((part) => part !== null),
  );
  // Into the task list, its item and the paragraph, at the same offset in the paragraph.
  const caret = start + (lead?.nodeSize ?? 0) + 3;
  return tr.setSelection(TextSelection.create(tr.doc, caret + $pos.parentOffset));
}
