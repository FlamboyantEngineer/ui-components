'use client';

// Where a draft row takes the focus from and gives it back to, and the rows it opens (UIC-TREE-10.2,
// 10.3).
import { type RefObject, useEffect, useRef } from 'react';
import type { CollectionHandle } from '../../core/events.js';
import type { Key } from '../../core/props.js';
import { getComposedActiveElement, isFocusLost } from '../../utils/composed-focus.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useLatest } from '../../utils/use-latest.js';
import { toDraftSession, type TreeDraftModel } from './tree-draft.js';
import type { TreeItemData } from './tree-props.js';
import type { TreeExpansion } from './use-tree-expansion.js';

interface DraftFocusOptions<T extends TreeItemData> {
  /** Every item, as the caller gives them, and how to reach their children. */
  all: { items: readonly T[]; getChildren: (item: T) => readonly T[] | undefined };
  /** The reader's own expansion, which the draft opens its parent and the rows above it in. */
  expansion: TreeExpansion;
  /** The rows the tree shows expanded now, a filter's included. */
  shownExpandedKeys: ReadonlySet<Key>;
  rootRef: RefObject<HTMLElement | null>;
  revealRef: RefObject<CollectionHandle | null>;
}

/** Frames the draft row gets to be drawn, and then to keep its focus from a closing menu. */
const drawFrames = 30;
const holdFrames = 6;

/** The ids of the rows from the top down to `key`, or `null` when no item has it. */
function findPath<T extends TreeItemData>(
  key: Key,
  { items, getChildren }: DraftFocusOptions<T>['all'],
): Key[] | null {
  const stack: { item: T; path: Key[] }[] = items.map((item) => ({ item, path: [item.id] }));
  for (let next = stack.pop(); next; next = stack.pop()) {
    if (next.item.id === key) return next.path;
    for (const child of getChildren(next.item) ?? [])
      stack.push({ item: child, path: [...next.path, child.id] });
  }
  return null;
}

/** Waits for the next frame, or a short while on a page that draws none. */
function nextFrame(root: HTMLElement | null): Promise<void> {
  const view = getOwnerWindow(root);
  return new Promise((resolve) => {
    const timer = view.setTimeout(resolve, 100);
    view.requestAnimationFrame(() => {
      view.clearTimeout(timer);
      resolve();
    });
  });
}

/** The row of the draft's parent, while it is drawn. */
function findParentRow(root: HTMLElement, parentId: Key | null | undefined) {
  if (parentId === null || parentId === undefined) return null;
  // Collection keys are URI-encoded, so they never hold a quote or a backslash.
  const key = toCollectionKey(parentId);
  return root.querySelector<HTMLElement>(`[role="row"][data-key="${key}"]`);
}

/**
 * Whether focus went where a closing menu or a removed row leaves it, not where the reader chose:
 * to the page, to the tree itself, or back to the parent's row, whose menu started the draft.
 */
function isFocusTakenBack(root: HTMLElement, parentRow: HTMLElement | null) {
  if (isFocusLost(root)) return true;
  const active = getComposedActiveElement(root);
  return active === root || (parentRow !== null && active === parentRow);
}

/**
 * Focuses the draft's field once it is drawn: a virtualized tree first scrolls to its parent, or
 * to its top. For a few frames after, the field takes back focus a closing menu gave its row.
 */
async function focusDraft(
  parts: { model: TreeDraftModel; rootRef: DraftFocusOptions<never>['rootRef'] },
  reveal: () => void,
  signal: AbortSignal,
) {
  let held = 0;
  for (let frame = 0; frame < drawFrames + holdFrames && held < holdFrames; frame += 1) {
    const root = parts.rootRef.current;
    const input = parts.model.controller.inputRef.current;
    if (root && input?.isConnected) {
      if (held === 0 || isFocusTakenBack(root, findParentRow(root, parts.model.parentId))) {
        input.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        input.focus({ preventScroll: true });
      }
      held += 1;
    } else if (frame === 0) reveal();
    await nextFrame(root);
    if (signal.aborted) return;
  }
}

/** Opens the draft's parent and the rows above it; cancels the draft when its parent is gone. */
function useOpenParent<T extends TreeItemData>(
  model: TreeDraftModel | null,
  session: string | null,
  options: DraftFocusOptions<T>,
) {
  const latest = useLatest({ model, ...options });
  const openedRef = useRef<string | null>(null);
  useEffect(() => {
    const { model: current, all, expansion } = latest.current;
    const parentId = current?.parentId;
    if (!current || parentId === null || parentId === undefined) return;
    const path = findPath(parentId, all);
    if (!path) {
      current.controller.cancel();
      return;
    }
    if (path.some((key) => !expansion.expandedKeys.has(key)))
      expansion.setExpandedKeys(new Set([...expansion.expandedKeys, ...path]));
  }, [session, latest]);
  // A parent that closes, or leaves the tree, after it opened for the draft cancels it.
  const { shownExpandedKeys, all } = options;
  useEffect(() => {
    const current = latest.current.model;
    const parentId = current?.parentId;
    if (!current || parentId === null || parentId === undefined) return;
    if (shownExpandedKeys.has(parentId) && findPath(parentId, all)) {
      openedRef.current = session;
      return;
    }
    if (openedRef.current === session) current.controller.cancel();
  }, [session, shownExpandedKeys, all, latest]);
}

/**
 * Forgets what the ended draft's row held and, when its field had the focus, gives it to the
 * parent's row, or the tree's first, once React Aria dropped the row at its next render.
 */
function endDraft(
  model: TreeDraftModel,
  ended: string,
  refs: Pick<DraftFocusOptions<never>, 'rootRef' | 'revealRef'>,
) {
  const { controller, parentId } = model;
  if (controller.memory.current.session === ended)
    controller.memory.current = { session: null, text: '', isErrorHidden: false };
  const input = controller.inputRef.current;
  if (!input || getComposedActiveElement(input) !== input) return;
  const root = refs.rootRef.current;
  void nextFrame(root).then(() => {
    if (!root?.isConnected || !isFocusLost(root)) return;
    if (parentId !== null && parentId !== undefined)
      void refs.revealRef.current?.focusKey(parentId);
    else root.querySelector<HTMLElement>('[role="row"]')?.focus();
  });
}

/**
 * A new draft opens the rows above it and takes the focus; the focus it had goes to its parent's
 * row, or the tree's first, when the owner drops it (UIC-TREE-10.2, 10.3).
 */
export function useTreeDraftFocus<T extends TreeItemData>(
  model: TreeDraftModel | null,
  options: DraftFocusOptions<T>,
) {
  const session = model ? toDraftSession(model.draft) : null;
  useOpenParent(model, session, options);
  const latest = useLatest({ model, ...options });
  useEffect(() => {
    const { model: current, rootRef, revealRef } = latest.current;
    if (!current) return undefined;
    const { parentId } = current;
    const ended = toDraftSession(current.draft);
    const abort = new AbortController();
    const reveal = () => {
      if (parentId !== null && parentId !== undefined) void revealRef.current?.revealKey(parentId);
      else if (rootRef.current) rootRef.current.scrollTop = 0;
    };
    void focusDraft({ model: current, rootRef }, reveal, abort.signal);
    return () => {
      abort.abort();
      endDraft(current, ended, { rootRef, revealRef });
    };
  }, [session, latest]);
}
