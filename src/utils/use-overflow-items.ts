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
import { listenFontsLoaded } from './listen-fonts-loaded.js';
import {
  isResized,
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
  discardsSizes,
  isSameList,
  isSettledRow,
  type KnownRow,
  resolveKeepOrder,
  resolveVisibleCount,
  splitItems,
  toOrderKey,
  updateRow,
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
        if (!measured.current.observed.has(target)) return true;
        return isResized(measured.current, target, measureLayoutWidth(target, scale));
      });
      if (changes.includes(true)) remeasure();
    },
  );
}

/** Measures afresh once fonts load, which can resize hidden items without resizing a shown one. */
function useLateFonts(
  elements: Pick<OverflowElements, 'container'>,
  hidesItems: boolean,
  measureAfresh: () => void,
): void {
  useLayoutEffect(() => {
    const container = elements.container.current;
    if (!hidesItems || !container) return undefined;
    return listenFontsLoaded(container, measureAfresh);
  }, [elements, hidesItems, measureAfresh]);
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
    shown: [],
    isDoubtful: false,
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
 * row is elastic: its sizes depend on what it shows, so it renders every item again. A shown item
 * that changes its own size, or a font that loads, throws the kept sizes away and measures every
 * item again: a stylesheet that arrives late, for example, resizes the hidden items too.
 */
export function useOverflowItems<T>(options: OverflowItemsOptions<T>): OverflowItems<T> {
  const { items, getKey, collapseFrom = 'end', minVisible } = options;
  const { elements, refs } = useOverflowElements();
  const cache = useRef<MeasureCache>(createMeasureCache());
  const [state, setState] = useState<OverflowState<T>>({ known: null, isStale: false });
  const { rendered, sizes, orderKey } = useRenderedItems(state, options);

  const measure = useLatest((isCommit: boolean) => {
    const element = elements.container.current;
    const measured = cache.current;
    const { known } = state;
    if (!element) {
      // The row shows another way for now, where its items can change size: it returns unmeasured.
      if (known) setState({ known: null, isStale: false });
      return;
    }
    const next = measureCommit({
      element,
      itemContainer: elements.itemContainer.current,
      indicator: elements.indicator.current,
      measured,
      rendered,
      collapseFrom,
      sizes,
      indicatorSize: known?.indicatorSize ?? 0,
    });
    measured.isAwaitingChildren = next === null;
    if (!next) return;
    const row = { ...next, items, orderKey };
    if (!known || !sizes) {
      measured.isDoubtful = false;
      setState({ known: { ...row, isElastic: null }, isStale: false });
      return;
    }
    const solved = { ...known, sizes };
    const updated = updateRow(solved, row, isCommit && rendered.hiddenItems.length > 0);
    const isOutdated = discardsSizes(known, next, { measured, rendered, minVisible });
    const isExhausted = isCommit && measured.corrections >= maxCorrections;
    if (isExhausted || (!isOutdated && isSettledRow(solved, updated, getKey))) {
      measured.corrections = 0;
      return;
    }
    if (isCommit) measured.corrections += 1;
    const solution = isOutdated ? { known, isStale: true } : { known: updated, isStale: false };
    // A measurement afresh asked for since this render, by a font that loaded, outlives this one.
    setState((last) => (last !== state && last.isStale ? last : solution));
  });
  const measureCommitted = useCallback(() => measure.current(true), [measure]);
  useLayoutEffect(measureCommitted, [measureCommitted, items, rendered, orderKey, state]);

  const measureAfresh = useCallback(
    () => setState((last) => (last.known ? { known: last.known, isStale: true } : last)),
    [],
  );
  const isElastic = state.known?.isElastic === true && !state.isStale;
  useOverflowObserver(elements, cache, isElastic ? measureAfresh : () => measure.current(false));
  useLateFonts(elements, rendered.hiddenItems.length > 0, measureAfresh);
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
