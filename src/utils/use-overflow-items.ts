'use client';

import {
  type RefCallback,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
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
import {
  carrySizes,
  isElasticRow,
  isSameList,
  isSameMeasurement,
  type KnownRow,
  noItems,
  resolveKeepOrder,
  resolveVisibleCount,
  splitItems,
  toOrderKey,
} from './overflow-solution.js';
import { useLatest } from './use-latest.js';
import { useResizeObserver } from './use-resize-observer.js';
import { useRoomGrowth } from './use-room-growth.js';

export type { OverflowCollapseFrom, OverflowCountInput } from './overflow-measure.js';

export interface OverflowItemsOptions<T> {
  /**
   * Every item, in order. A list with an entry that was not in the last one is measured afresh;
   * with `getKey`, entries compare by key, so a list rebuilt on each render with the same items
   * keeps its measurement.
   */
  items: readonly T[];
  /**
   * An item's identity, for a caller that builds its items afresh on each render. An item that keeps
   * its key keeps its measured size; give a new key to an item whose size changes.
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

/** What the row is solved from, and whether that has to be measured afresh, from every item. */
interface OverflowState<T> {
  known: KnownRow<T> | null;
  isStale: boolean;
}

const maxCorrections = 4;

function isSameRoom(container: HTMLElement, known: MeasureCache['room']): boolean {
  const { width, height } = measureContentBox(container);
  return Math.abs(width - known.width) <= tolerance && Math.abs(height - known.height) <= tolerance;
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

/** Asks for a new measurement when the container's box or a rendered element's size changes. */
function useOverflowObserver(
  elements: Pick<OverflowElements, 'container' | 'itemContainer'>,
  measured: RefObject<MeasureCache>,
  remeasure: () => void,
): void {
  useResizeObserver(
    () => {
      const element = elements.container.current;
      if (!element) return [];
      const nested = elements.itemContainer.current;
      const children = [...element.children, ...(nested ? nested.children : [])].map((child) => ({
        element: child,
        box: 'border-box' as const,
      }));
      return [element, ...children];
    },
    (entries) => {
      const container = elements.container.current;
      const scale = measureScale(container).x;
      const changes = entries.map(({ target }) => {
        if (target === container) return !isSameRoom(container, measured.current.room);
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
    room: { width: -1, height: -1 },
    observed: new WeakMap(),
    corrections: 0,
    isAwaitingChildren: false,
  };
}

/** Which items this render shows: those that fit, or every item while one still has no known size. */
function useRenderedItems<T>(
  { known, isStale }: OverflowState<T>,
  { items, getKey, getPriority, collapseFrom = 'end', minVisible = 0 }: OverflowItemsOptions<T>,
) {
  const orderKey = toOrderKey(items, collapseFrom, getPriority);
  const order = useMemo(() => resolveKeepOrder(orderKey), [orderKey]);
  const isUnchanged = known?.orderKey === orderKey && isSameList(known.items, items, getKey);
  const canCarry = known && !isStale && (isUnchanged || known.isElastic !== true);
  const sizes = canCarry ? carrySizes(known, items, getKey) : null;
  const visibleCount =
    known && sizes ? resolveVisibleCount({ ...known, sizes }, order, minVisible) : null;
  const rendered = useMemo<RenderedItems<T>>(
    () => splitItems(items, visibleCount ?? items.length, order),
    [items, visibleCount, order],
  );
  if (sizes || !known) return { rendered, sizes, orderKey };
  // A measuring commit renders every item, keeping the indicator it had so it stays mounted.
  const oldOrder = resolveKeepOrder(toOrderKey(known.items, collapseFrom, getPriority));
  const oldCount = resolveVisibleCount(known, oldOrder, minVisible);
  const { hiddenItems } = splitItems(known.items, oldCount, oldOrder);
  return { rendered: { ...rendered, hiddenItems }, sizes, orderKey };
}

/**
 * Measures which items fit in one row of a container and which overflow, for a row that collapses
 * items into a "+N" count or a "more" menu. Hidden items are not rendered. A list with an item that
 * was never measured renders every item once; the measuring commit and the solved one run back to
 * back, before the browser paints. Other priorities, and any change to the container's box or a
 * rendered element's size, are solved from the sizes hidden items were last measured at, unless the
 * row is elastic: its sizes depend on what it shows, so it renders every item again.
 */
export function useOverflowItems<T>(options: OverflowItemsOptions<T>): OverflowItems<T> {
  const { items, getKey, collapseFrom = 'end' } = options;
  const { elements, refs } = useOverflowElements();
  const cache = useRef<MeasureCache>(createMeasureCache());
  const [state, setState] = useState<OverflowState<T>>({ known: null, isStale: false });
  const { rendered, sizes, orderKey } = useRenderedItems(state, options);

  const measure = useLatest((isCommit: boolean) => {
    const element = elements.container.current;
    // A row in a hidden panel has no sizes; what it shows stays until it is laid out again.
    if (!element || (element.clientWidth === 0 && element.clientHeight === 0)) return;
    const measured = cache.current;
    const { known } = state;
    const next = measureCommit({
      element,
      itemContainer: elements.itemContainer.current,
      indicator: elements.indicator.current,
      measured,
      rendered,
      collapseFrom,
      sizes: sizes ?? items.map(() => 0),
      indicatorSize: known?.indicatorSize ?? 0,
    });
    measured.isAwaitingChildren = next === null;
    if (!next) return;
    if (!known || !sizes) {
      measured.corrections = 0;
      setState({ known: { ...next, items, orderKey, isElastic: null }, isStale: false });
      return;
    }
    const solved = { ...known, sizes };
    // The first commit that hides items shows whether their absence changed the others.
    const isElastic =
      known.isElastic ??
      (isCommit && rendered.hiddenItems.length > 0 ? isElasticRow(solved, next) : null);
    const isSettled =
      isSameMeasurement(solved, next) &&
      isElastic === known.isElastic &&
      isSameList(known.items, items, getKey);
    if (isSettled || (isCommit && measured.corrections >= maxCorrections)) {
      measured.corrections = 0;
      return;
    }
    if (isCommit) measured.corrections += 1;
    setState({ known: { ...next, items, orderKey, isElastic }, isStale: false });
  });
  const measureCommitted = useCallback(() => measure.current(true), [measure]);
  useLayoutEffect(measureCommitted, [measure, items, rendered, orderKey, state]);

  const measureAfresh = useCallback(
    () => setState((last) => (last.known ? { known: last.known, isStale: true } : last)),
    [],
  );
  const isElastic = state.known?.isElastic === true && !state.isStale;
  useOverflowObserver(elements, cache, isElastic ? measureAfresh : () => measure.current(false));
  // A container as wide as what it shows never reports the room a box around it gained.
  useRoomGrowth(() => elements.container.current, {
    isActive: rendered.hiddenItems.length > 0,
    onGrow: measureAfresh,
  });
  useLateChildren(elements, cache, measureCommitted);

  return {
    ...refs,
    visibleItems: rendered.visibleItems,
    hiddenItems: rendered.hiddenItems,
  };
}
