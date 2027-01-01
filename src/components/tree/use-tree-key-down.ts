'use client';

import { type KeyboardEvent, useCallback, useRef } from 'react';
import type { Key } from '../../core/props.js';
import { useLocale } from '../../primitives/index.js';
import { isEditableTarget } from '../../utils/is-editable-target.js';
import { isElement } from '../../utils/is-element.js';
import { isFreeEditKey } from '../../utils/is-free-edit-key.js';
import { isMoveChord } from '../../utils/key-chords.js';
import type { TreeMoveDirection } from '../../utils/tree-reorder.js';
import type { TreeDraftModel } from './tree-draft.js';
import type { TreeItemData, TreeProps } from './tree-props.js';
import type { TreeRename } from './use-tree-rename.js';
import type { TreeReorder } from './use-tree-reorder.js';

interface TreeKeyDownOptions<T extends TreeItemData> extends Pick<
  TreeProps<T>,
  'onItemKeyDown' | 'onItemActivate' | 'onAction'
> {
  /** Reordering, while the tree is reorderable. */
  reordering: TreeReorder | null;
  /** In-place renaming, while the owner takes renames. */
  rename: TreeRename<T> | null;
  /** The new item's row, while the owner holds a draft. */
  draft: TreeDraftModel | null;
}

/** The tree's handling of keys pressed in its rows, ahead of React Aria's. */
export interface TreeKeyDown<T> {
  /** Records which item a row element draws. */
  registerRow: (node: HTMLDivElement | null, item: T) => (() => void) | undefined;
  onAction: ((key: Key) => void) | undefined;
  /** Gives the owner, then reordering, each key pressed in a row. */
  onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => void;
}

/** Text widgets a host draws in a row, which keep the arrow keys for their caret. */
const textWidgets = '[role="textbox"], [role="combobox"]';

function findRow(target: EventTarget): Element | null {
  if (!isElement(target) || isEditableTarget(target, textWidgets)) return null;
  return target.closest('[role="row"]');
}

function toMoveDirection(key: string, isRightToLeft: boolean): TreeMoveDirection | null {
  if (key === 'ArrowUp') return 'up';
  if (key === 'ArrowDown') return 'down';
  if (key === 'ArrowRight') return isRightToLeft ? 'out' : 'in';
  if (key === 'ArrowLeft') return isRightToLeft ? 'in' : 'out';
  return null;
}

/**
 * Keys pressed in a row: the owner's `onItemKeyDown` sees each first and may claim it, then F2
 * renames the row when the owner takes renames and Alt+Arrow chords move it when the tree is
 * reorderable. Keys typed in the rename or new item field go to it alone; other editable elements are left alone.
 */
export function useTreeKeyDown<T extends TreeItemData>({
  onItemKeyDown,
  onItemActivate,
  onAction,
  reordering,
  rename,
  draft,
}: TreeKeyDownOptions<T>): TreeKeyDown<T> {
  const { direction } = useLocale();
  const rowItems = useRef(new WeakMap<Element, T>());
  const rows = useRef(new Map<Key, HTMLDivElement>());
  const registerRow = useCallback((node: HTMLDivElement | null, item: T) => {
    if (!node) return undefined;
    rowItems.current.set(node, item);
    rows.current.set(item.id, node);
    return () => {
      rowItems.current.delete(node);
      if (rows.current.get(item.id) === node) rows.current.delete(item.id);
    };
  }, []);
  const activate = (key: Key) => {
    const row = rows.current.get(key);
    const item = row && rowItems.current.get(row);
    if (item) onItemActivate?.(item, row);
    onAction?.(key);
  };
  const moveByChord = (item: T, event: KeyboardEvent<HTMLElement>) => {
    const moveDirection = toMoveDirection(event.key, direction === 'rtl');
    if (!reordering || !moveDirection || !isMoveChord(event)) return false;
    return reordering.moveByKeyboard({ key: item.id, direction: moveDirection });
  };
  const renameByKey = (item: T, event: KeyboardEvent<HTMLElement>) =>
    event.key === 'F2' && isFreeEditKey(event.nativeEvent) && rename !== null && rename.start(item);
  const onKeyDownCapture = (event: KeyboardEvent<HTMLElement>) => {
    const editor = [rename, draft].find((field) => field?.isEditorEvent(event));
    if (editor) {
      editor.onEditorKeyDown(event);
      return;
    }
    const row = findRow(event.target);
    const item = row ? rowItems.current.get(row) : undefined;
    if (!item) return;
    if (onItemKeyDown?.(item, event) || renameByKey(item, event) || moveByChord(item, event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  return { registerRow, onKeyDownCapture, onAction: onItemActivate ? activate : onAction };
}
