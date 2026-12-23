'use client';

import {
  type RefCallback,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { measureScale } from './element-scale.js';
import {
  type MeasureCache,
  measureCommit,
  measureContentBox,
  measureLayoutWidth,
  type OverflowCollapseFrom,
  type RenderedItems,
  tolerance,
} from './overflow-measure.js';
import { useResizeObserver } from './use-resize-observer.js';

export type { OverflowCollapseFrom, OverflowCountInput } from './overflow-measure.js';

export interface OverflowItemsOptions<T> {
  /**
   * Every item, in order. A new list (other length or other entries) is measured afresh; with
   * `getKey`, entries compare by key, so a list rebuilt on each render with the same items keeps its
   * measurement.
   */
  items: readonly T[];
  /**
   * An item's identity, for a caller that builds its items afresh on each render. An item that keeps
   * its key keeps its place in the measurement; give a new key to an item whose size changes.
   */
  // oxlint-disable-next-line quality/no-unknown-returns -- a key of any type, compared only by identity
  getKey?: ((item: T) => unknown) | undefined;
  /** Which end hidden items leave from. Defaults to `end`. */
  collapseFrom?: OverflowCollapseFrom | undefined;
  /**
   * An item's priority. Items with a lower priority are hidden first; items of the same priority
   * leave from `collapseFrom`. Defaults to 0 for every item.
   */
  getPriority?: ((item: T, index: number) => number) | undefined;
  /**
   * How many items stay however little room there is: the first ones in keep order (the highest
   * priorities). The caller lets them shrink when the row is narrower than they are. Defaults to 0.
   */
  minVisible?: number | undefined;
}

export interface OverflowItems<T> {
  /**
   * The container's ref. Its element children must be the rendered `visibleItems`, one element
   * each and in order, plus one indicator while `hiddenItems` is not empty: the element given
   * `indicatorRef`, or else the child at the collapsing end. The container's content box is the
   * room the items share.
   */
  containerRef: RefCallback<HTMLElement>;
  /**
   * For items inside an element of their own (a list with its own role), a child of the container:
   * its element children are then the rendered items, the indicator is the element given
   * `indicatorRef` (or the item container's neighbour at the collapsing end), and the container's
   * other element children keep their size.
   */
  itemContainerRef: RefCallback<HTMLElement>;
  /** The indicator's ref, for an indicator the caller places anywhere among the items. */
  indicatorRef: RefCallback<HTMLElement>;
  /** The items to render in the container. */
  visibleItems: readonly T[];
  /** The items that do not fit, in order, for the indicator (a "+N" count or a "more" menu). */
  hiddenItems: readonly T[];
}

/** What the visible count was solved for; anything else is measured afresh. */
interface OverflowState<T> {
  items: readonly T[] | null;
  collapseFrom: OverflowCollapseFrom;
  order: string;
  generation: number;
  visibleCount: number;
}

interface RenderOptions {
  collapseFrom: OverflowCollapseFrom;
}

const maxCorrections = 4;
const noItems: readonly never[] = Object.freeze([]);

function isSameList<T>(
  left: readonly T[] | null,
  right: readonly T[],
  // oxlint-disable-next-line quality/no-unknown-returns -- a key of any type, compared only by identity
  getKey: ((item: T) => unknown) | undefined,
): boolean {
  if (left === right) return true;
  if (!left || left.length !== right.length) return false;
  return left.every((item, index) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- both lists have the same length, checked above
    const other = right[index] as T;
    return getKey ? Object.is(getKey(item), getKey(other)) : Object.is(item, other);
  });
}

/** Whether the solved state answers other items, another end, other priorities or a remeasure. */
function isStaleState<T>(
  state: OverflowState<T>,
  current: Omit<OverflowState<T>, 'order' | 'visibleCount'> & {
    items: readonly T[];
    // oxlint-disable-next-line quality/no-unknown-returns -- a key of any type, compared only by identity
    getKey: ((item: T) => unknown) | undefined;
    orderKey: string;
  },
): boolean {
  return (
    !isSameList(state.items, current.items, current.getKey) ||
    state.collapseFrom !== current.collapseFrom ||
    state.order !== current.orderKey ||
    state.generation !== current.generation
  );
}

function isSameRoom(container: HTMLElement, known: MeasureCache['room']): boolean {
  const { width, height } = measureContentBox(container);
  return Math.abs(width - known.width) <= tolerance && Math.abs(height - known.height) <= tolerance;
}

/** Item positions in the order they are kept: highest priority first, then from the kept end. */
function resolveKeepOrder(priorityKey: string, collapseFrom: OverflowCollapseFrom): number[] {
  const priorities = priorityKey === '' ? [] : priorityKey.split(',').map(Number);
  const order = priorities.map((_, index) => index);
  return order.sort(
    (left, right) =>
      (priorities[right] ?? 0) - (priorities[left] ?? 0) ||
      (collapseFrom === 'start' ? right - left : left - right),
  );
}

function splitItems<T>(
  items: readonly T[],
  visibleCount: number,
  order: readonly number[],
): RenderedItems<T> {
  const indices = items.map((_, index) => index);
  if (visibleCount >= items.length) {
    return { visibleItems: items, hiddenItems: noItems, visibleIndices: indices };
  }
  const kept = new Set(order.slice(0, visibleCount));
  const visibleIndices = indices.filter((index) => kept.has(index));
  return {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- indices are positions in items
    visibleItems: visibleIndices.map((index) => items[index] as T),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- indices are positions in items
    hiddenItems: indices.flatMap((index) => (!kept.has(index) ? [items[index] as T] : [])),
    visibleIndices,
  };
}

/**
 * Measures again, before the browser paints, once a renderer that commits after the hook (a React
 * Aria collection fills in its items one render later) puts the awaited children in place.
 */
function useLateChildren(
  elements: Pick<OverflowElements, 'container' | 'itemContainer'>,
  measured: RefObject<MeasureCache>,
  remeasure: () => void,
): void {
  useLayoutEffect(() => {
    const container = elements.container.current;
    const Observer = container?.ownerDocument.defaultView?.MutationObserver;
    if (!container || !Observer) return undefined;
    const observer = new Observer(() => {
      if (!measured.current.isAwaitingChildren) return;
      measured.current.isAwaitingChildren = false;
      flushSync(remeasure);
    });
    for (const target of [container, elements.itemContainer.current]) {
      if (target) observer.observe(target, { childList: true });
    }
    return () => observer.disconnect();
  }, [elements, measured, remeasure]);
}

/**
 * Whether the box around a container became wider since it was last seen. A container as wide as
 * what it shows never reports that room itself.
 */
function useParentGrowth() {
  const width = useRef<number | null>(null);
  return useCallback((parent: Element): boolean => {
    const next = parent.clientWidth;
    const previous = width.current ?? next;
    width.current = next;
    return next > previous;
  }, []);
}

/**
 * Asks for a new measurement when the container's box or a rendered element's size changes, or when
 * the box around it grows while items are hidden.
 */
function useOverflowObserver(
  elements: Pick<OverflowElements, 'container' | 'itemContainer'>,
  measured: RefObject<MeasureCache>,
  { hasHidden, remeasure }: { hasHidden: boolean; remeasure: () => void },
): void {
  const hasParentGrown = useParentGrowth();
  useResizeObserver(
    () => {
      const element = elements.container.current;
      if (!element) return [];
      const nested = elements.itemContainer.current;
      const children = [...element.children, ...(nested ? nested.children : [])].map((child) => ({
        element: child,
        box: 'border-box' as const,
      }));
      return [element, element.parentElement, ...children];
    },
    (entries) => {
      const container = elements.container.current;
      const scale = measureScale(container).x;
      const parent = container?.parentElement;
      const changes = entries.map(({ target }) => {
        if (target === container) return !isSameRoom(container, measured.current.room);
        if (target === parent) return hasParentGrown(target) && hasHidden;
        const known = measured.current.observed.get(target);
        const size = measureLayoutWidth(target, scale);
        return known === undefined || Math.abs(known - size) > tolerance;
      });
      if (changes.includes(true)) remeasure();
    },
  );
}

interface OverflowElements {
  container: RefObject<HTMLElement | null>;
  itemContainer: RefObject<HTMLElement | null>;
  indicator: RefObject<HTMLElement | null>;
}

/** The elements the row measures, and the stable callback refs that record them. */
function useOverflowElements() {
  const container = useRef<HTMLElement | null>(null);
  const itemContainer = useRef<HTMLElement | null>(null);
  const indicator = useRef<HTMLElement | null>(null);
  const containerRef = useCallback((node: HTMLElement | null) => {
    container.current = node;
  }, []);
  const itemContainerRef = useCallback((node: HTMLElement | null) => {
    itemContainer.current = node;
  }, []);
  const indicatorRef = useCallback((node: HTMLElement | null) => {
    indicator.current = node;
  }, []);
  const elements = useMemo<OverflowElements>(() => ({ container, itemContainer, indicator }), []);
  return { elements, refs: { containerRef, itemContainerRef, indicatorRef } };
}

function createMeasureCache(): MeasureCache {
  return {
    sizes: [],
    indicatorSize: 0,
    room: { width: -1, height: -1 },
    observed: new WeakMap(),
    corrections: 0,
    isAwaitingChildren: false,
  };
}

/** The order items are kept in, and a key of the priorities it was resolved from. */
function useKeepOrder<T>(
  items: readonly T[],
  { getPriority, collapseFrom }: Pick<OverflowItemsOptions<T>, 'getPriority'> & RenderOptions,
) {
  const orderKey = items
    .map((item, index) => {
      const priority = getPriority?.(item, index) ?? 0;
      return Number.isFinite(priority) ? priority : 0;
    })
    .join(',');
  const order = useMemo(() => resolveKeepOrder(orderKey, collapseFrom), [orderKey, collapseFrom]);
  return { order, orderKey };
}

/**
 * Measures which items fit in one row of a container and which overflow, for a row that collapses
 * items into a "+N" count or a "more" menu. Hidden items are not rendered. A new item list, new
 * priorities, and any change to the container's box or a rendered element's size render every item
 * once to measure it; the measuring commit and the solved one run back to back, before the browser
 * paints.
 */
export function useOverflowItems<T>({
  items,
  collapseFrom = 'end',
  getPriority,
  getKey,
  minVisible = 0,
}: OverflowItemsOptions<T>): OverflowItems<T> {
  const { elements, refs } = useOverflowElements();
  const cache = useRef<MeasureCache>(createMeasureCache());
  const [generation, remeasure] = useReducer((count: number) => count + 1, 0);
  const { order, orderKey } = useKeepOrder(items, { getPriority, collapseFrom });
  const [state, setState] = useState<OverflowState<T>>({
    items: null,
    collapseFrom,
    order: orderKey,
    generation,
    visibleCount: items.length,
  });
  const hasHidden = state.visibleCount < items.length;
  useOverflowObserver(elements, cache, { hasHidden, remeasure });
  useLateChildren(elements, cache, remeasure);

  const isStale = isStaleState(state, { items, getKey, collapseFrom, orderKey, generation });
  const rendered = useMemo(() => {
    if (!isStale) return splitItems(items, state.visibleCount, order);
    // A measuring commit renders every item, keeping the indicator it had so it stays mounted.
    const previous = splitItems(
      state.items ?? items,
      state.visibleCount,
      resolveKeepOrder(state.order, state.collapseFrom),
    );
    return {
      visibleItems: items,
      hiddenItems: previous.hiddenItems,
      visibleIndices: items.map((_, index) => index),
    };
  }, [items, isStale, state, order]);

  useLayoutEffect(() => {
    const element = elements.container.current;
    if (!element) return;
    const measured = cache.current;
    const measuredCount = measureCommit({
      element,
      itemContainer: elements.itemContainer.current,
      indicator: elements.indicator.current,
      measured,
      items,
      rendered,
      order,
      collapseFrom,
      isStale,
    });
    measured.isAwaitingChildren = measuredCount === null;
    if (measuredCount === null) return;
    const visibleCount = Math.min(items.length, Math.max(minVisible, measuredCount));
    const changed = visibleCount !== state.visibleCount;
    if (!isStale && (!changed || measured.corrections >= maxCorrections)) {
      measured.corrections = 0;
      return;
    }
    measured.corrections = isStale ? 0 : measured.corrections + 1;
    setState({ items, collapseFrom, order: orderKey, generation, visibleCount });
  }, [
    elements,
    items,
    rendered,
    order,
    orderKey,
    collapseFrom,
    isStale,
    state.visibleCount,
    generation,
    minVisible,
  ]);

  return {
    ...refs,
    visibleItems: rendered.visibleItems,
    hiddenItems: rendered.hiddenItems,
  };
}
