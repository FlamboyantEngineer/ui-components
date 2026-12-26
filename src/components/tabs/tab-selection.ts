'use client';

import { type RefObject, useContext, useLayoutEffect, useMemo, useRef } from 'react';
import type { Key } from '../../core/props.js';
import { containsFocus, isFocusLost } from '../../utils/composed-focus.js';
import { isSameList } from '../../utils/is-same-list.js';
import { getOwnerWindow } from '../../utils/owner-window.js';
import {
  findTabElement,
  type TabListModel,
  type TabsShared,
  TabsSharedContext,
} from './tab-actions.js';
import { tabsHooks as hooks } from './tab-hooks.js';

/**
 * The tab to select in place of `removed`, from the list's order before it went: the first
 * selectable tab after it, else the nearest before it, else none.
 */
function findTabSuccessor(
  order: readonly Key[],
  removed: Key,
  isSelectable: (key: Key) => boolean,
): Key | null {
  const index = order.indexOf(removed);
  if (index === -1) return null;
  const after = order.slice(index + 1).find(isSelectable);
  if (after !== undefined) return after;
  return order.slice(0, index).findLast(isSelectable) ?? null;
}

/**
 * Selects another tab when the selected one leaves the list: the one that followed it, else the
 * one before it, as focus moves; a selected key the list never held selects its first enabled tab,
 * which, when the host keeps that key, still takes the list's tab stop.
 * It selects through the list's state, after the commit's effects: an uncontrolled list's React
 * Aria state picks its first tab in its own effect, which this choice then replaces. Only the
 * successor of a tab that left is reported (`reportsSelection`). It acts once for each change of
 * the tabs, or when a tab is enabled while none could stand in, so a host that keeps a removed key selected is not asked again. Returns the tab it chose
 * at the last change of the tabs, or null when it chose none.
 */
export function useRemovedTabSuccessor(state: TabListModel): RefObject<Key | null> {
  const { successorKey, reportRef, fallbackKey, isControlled, stateRef } =
    useContext(TabsSharedContext);
  const previous = useRef<Key[]>([]);
  const chosenRef = useRef<Key | null>(null);
  useLayoutEffect(() => {
    const order = Array.from(state.collection, (node) => node.key);
    const before = previous.current;
    previous.current = order;
    const selected = state.selectedKey;
    const isMissing = selected !== null && !state.collection.getItem(selected);
    // With every tab disabled none could stand in, so a tab enabled later is asked too.
    if (isSameList(before, order) && !(isMissing && chosenRef.current === null)) return;
    chosenRef.current = null;
    if (selected === null || !isMissing) return;
    const isSelectable = (key: Key) =>
      state.collection.getItem(key) !== null && !state.selectionManager.isDisabled(key);
    const successor = findTabSuccessor(before, selected, isSelectable);
    const next = successor ?? order.find(isSelectable);
    if (next === undefined) return;
    chosenRef.current = next;
    // The state reports synchronously, so the marks hold only while it selects.
    const mark = successor === null ? fallbackKey : successorKey;
    queueMicrotask(() => {
      // The host selected another tab meanwhile.
      if (isControlled && stateRef.current?.selectedKey !== selected) return;
      mark.current = next;
      state.setSelectedKey(next);
      // React Aria's pick was the successor already, so selecting it again told the host nothing.
      if (successorKey.current !== null && !isControlled) reportRef.current(next);
      mark.current = null;
      // A controlled key the list never held stays: the tab takes the tab stop, so the reader can
      // reach the list and select.
      if (successor === null && !state.selectionManager.isFocused) {
        state.selectionManager.setFocusedKey(next);
      }
    });
  });
  return chosenRef;
}

/**
 * Whether a selection of `key` is news for the host: the reader's change from the selected tab to
 * another, or the successor of a selected tab that left. The list's own picks are not: the first
 * enabled tab in place of a key the list never held, React Aria's pick while an uncontrolled list
 * has no selected tab (on mount, or once the selected tab left), and a repeat of the selected tab.
 * A controlled key that names no tab leaves the reader's selections news, so the host can repair it.
 * It takes the successor's mark, which then stands for a successor not reported yet.
 */
export function reportsSelection(shared: TabsShared, key: Key): boolean {
  if (shared.successorKey.current === key) {
    shared.successorKey.current = null;
    return true;
  }
  if (shared.fallbackKey.current === key) return false;
  const state = shared.stateRef.current;
  if (!state) return true;
  const current = state.selectedKey;
  if (current === key) return false;
  return shared.isControlled || (current !== null && state.collection.getItem(current) !== null);
}

function focusEmptyList(list: HTMLElement) {
  const add = list
    .closest(`.${hooks.slotClass('bar')}`)
    ?.querySelector<HTMLElement>(`.${hooks.slotClass('add')}`);
  if (add) {
    add.focus({ preventScroll: true });
    return;
  }
  // An empty list takes focus for as long as it holds it, then leaves the tab order as it was.
  if (!list.hasAttribute('tabindex')) {
    list.tabIndex = -1;
    list.addEventListener('blur', () => list.removeAttribute('tabindex'), { once: true });
  }
  list.focus({ preventScroll: true });
}

/** Focuses the selected tab, else what stands in for a list without one. */
function focusSelectedTab(list: HTMLElement, state: TabListModel) {
  const target = state.selectedKey === null ? null : findTabElement(list, state.selectedKey);
  if (!target || target.getAttribute('aria-disabled') === 'true') focusEmptyList(list);
  else target.focus({ preventScroll: true });
}

/**
 * When a menu closes its own tab, the menu's focus scope cannot return to the trigger. Let
 * collection changes and successor selection commit first, then recover only lost focus.
 */
function useTabMenuFocus(listRef: RefObject<HTMLElement | null>) {
  const { controller, menuKey, stateRef } = useContext(TabsSharedContext);
  useLayoutEffect(() => {
    let open = controller.isOpen();
    const view = getOwnerWindow(listRef.current);
    let frame = 0;
    const unsubscribe = controller.subscribe(() => {
      const wasOpen = open;
      open = controller.isOpen();
      if (!wasOpen || open) return;
      const key = menuKey.current;
      view.cancelAnimationFrame(frame);
      frame = view.requestAnimationFrame(() => {
        const list = listRef.current;
        const state = stateRef.current;
        if (!list || !state || key === null || !isFocusLost(list) || controller.isOpen()) return;
        if (state.collection.getItem(key)) return;
        focusSelectedTab(list, state);
      });
    });
    return () => {
      unsubscribe();
      view.cancelAnimationFrame(frame);
    };
  }, [controller, listRef, menuKey, stateRef]);
}

function hasEnabledTab(state: TabListModel): boolean {
  for (const node of state.collection) {
    if (!state.selectionManager.isDisabled(node.key)) return true;
  }
  return false;
}

/**
 * Keeps focus in the list's place when its last enabled tab closes and focus went with it: on the list's
 * add button when it has one, else on the list itself. Focus went with it only when the list held
 * focus at its previous commit: a list that empties for one commit while hydrating (React Aria
 * swaps its server collection for an empty client one) never held it, so a loading page keeps
 * focus where it was.
 */
export function useLastTabFocus(state: TabListModel, listRef: RefObject<HTMLElement | null>) {
  useTabMenuFocus(listRef);
  const hadEnabledTab = useRef(false);
  const heldFocus = useRef(false);
  useLayoutEffect(() => {
    const hasTarget = hasEnabledTab(state);
    const lostLastTab = hadEnabledTab.current && !hasTarget;
    const list = listRef.current;
    const wasFocused = heldFocus.current;
    hadEnabledTab.current = hasTarget;
    heldFocus.current = containsFocus(list);
    if (!lostLastTab || !wasFocused || !list || !isFocusLost(list)) return;
    focusEmptyList(list);
  });
}

/** How many frames the tab chosen in place of a closed one may take to become the selected one. */
const settlingFrames = 10;

/**
 * Hands the focus a panel takes with it, as its closed tab leaves, to the tab selected in its place,
 * else to the emptied list, once the selection has settled. React reports no blur for an element it
 * removes, so the panel still counts as focused then; focus that sits anywhere else stays there.
 * `chosenRef` is the tab `useRemovedTabSuccessor` chose.
 */
export function useClosedPanelFocus(
  state: TabListModel,
  listRef: RefObject<HTMLElement | null>,
  chosenRef: RefObject<Key | null>,
) {
  const { focusedPanelKey: panelKey, stateRef } = useContext(TabsSharedContext);
  const { collection } = state;
  useLayoutEffect(() => {
    const key = panelKey.current;
    const list = listRef.current;
    if (key === null || !list || collection.getItem(key) || !isFocusLost(list)) return undefined;
    const view = getOwnerWindow(list);
    let frame = 0;
    // On a busy page a frame comes before the render that selects the chosen tab, or shows React
    // Aria's own pick, the first tab. A host may also select another tab, or none.
    const handOver = (framesLeft: number) => {
      const current = stateRef.current;
      const chosen = chosenRef.current;
      if (framesLeft > 0 && chosen !== null && current?.selectedKey !== chosen) {
        frame = view.requestAnimationFrame(() => handOver(framesLeft - 1));
        return;
      }
      panelKey.current = null;
      if (current && isFocusLost(list)) focusSelectedTab(list, current);
    };
    frame = view.requestAnimationFrame(() => handOver(settlingFrames));
    return () => view.cancelAnimationFrame(frame);
  }, [collection, listRef, panelKey, stateRef, chosenRef]);
}

/** The fields of the list state its tabs draw from. */
interface SteadyListState extends TabListModel {
  isDisabled: boolean;
  selectionManager: TabListModel['selectionManager'] & {
    childFocusStrategy: unknown;
    selectionBehavior: unknown;
  };
}

/**
 * The list's state as its drawn tabs read it: the same object until something a tab shows
 * changes. React Aria makes a new state object on every render of the `Tabs`, and every tab reads
 * it from context, so without this a parent's render with equal props draws every tab again. A
 * change of the selection, of focus or the focused tab, of the tabs or of the disabled ones gives
 * the new object; an earlier object's selection manager reads focus through refs, so it stays live.
 */
export function useSteadyTabListState<State extends SteadyListState>(state: State | null) {
  const manager = state?.selectionManager;
  return useMemo(
    () => state,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- The fields tabs draw from decide, not the object React Aria makes on every render.
    [
      state?.collection,
      state?.selectedKey,
      state?.disabledKeys,
      state?.isDisabled,
      manager?.focusedKey,
      manager?.isFocused,
      manager?.childFocusStrategy,
      manager?.selectionBehavior,
    ],
  );
}
