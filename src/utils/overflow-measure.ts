// DOM measurement for `useOverflowItems`: item sizes, the room a row offers and which rendered
// element is which (specs/OVERFLOW-LIST.md).

import { measureScale } from './element-scale.js';

/** The end of a row that hidden items leave from: `end` keeps the first items, `start` the last. */
export type OverflowCollapseFrom = 'start' | 'end';

/** The elements one commit rendered: the items, the indicator and the parts that keep their size. */
interface OverflowParts {
  items: Element[];
  indicator: Element | null;
  fixed: Element[];
}

/** The room the items share and the gaps that separate them. */
interface OverflowRoom {
  /** The container's content box. */
  width: number;
  height: number;
  /** What the items and the indicator share, after the parts that keep their size. */
  available: number;
  /** The gap between neighbouring items. */
  gap: number;
  /** The gap before the indicator. */
  indicatorGap: number;
}

interface RenderedLayout {
  /** Whether this commit rendered the indicator. */
  hasIndicator: boolean;
  /** The indicator element when the caller marked it, wherever it stands. */
  indicator: Element | null;
  collapseFrom: OverflowCollapseFrom;
}

/** Sub-pixel slack, so rounding never hides an item that fits. */
export const tolerance = 0.5;

export function readPixels(value: string | undefined): number {
  const pixels = Number.parseFloat(value ?? '');
  return Number.isFinite(pixels) ? pixels : 0;
}

export function getStyle(element: Element): CSSStyleDeclaration | undefined {
  return element.ownerDocument.defaultView?.getComputedStyle(element);
}

/** The inline space an element's box adds around its content: margins, borders and padding. */
export function measureInlineChrome(style: CSSStyleDeclaration | undefined): number {
  if (!style) return 0;
  return [
    style.marginLeft,
    style.marginRight,
    style.borderLeftWidth,
    style.borderRightWidth,
    style.paddingLeft,
    style.paddingRight,
  ].reduce((sum, value) => sum + readPixels(value), 0);
}

/**
 * An element's border-box width in layout pixels: its client rect, in viewport pixels, over
 * `scale`, the viewport pixels per layout pixel of the row it sits in.
 */
export function measureLayoutWidth(element: Element, scale: number): number {
  return element.getBoundingClientRect().width / scale;
}

function measureInlineMargins(element: Element): number {
  const style = getStyle(element);
  return style ? readPixels(style.marginLeft) + readPixels(style.marginRight) : 0;
}

/** An element's width with its inline margins, in layout pixels (see `measureLayoutWidth`). */
export function measureOuterWidth(element: Element, scale: number): number {
  return measureLayoutWidth(element, scale) + measureInlineMargins(element);
}

/** The container's content box. */
export function measureContentBox(container: HTMLElement, style = getStyle(container)) {
  const inline = style ? readPixels(style.paddingLeft) + readPixels(style.paddingRight) : 0;
  const block = style ? readPixels(style.paddingTop) + readPixels(style.paddingBottom) : 0;
  return {
    width: Math.max(0, container.clientWidth - inline),
    height: Math.max(0, container.clientHeight - block),
  };
}

/** The room of a flat row, or of a nested item container beside the indicator and fixed parts. */
function measureRoom(
  container: HTMLElement,
  { itemContainer, fixed }: { itemContainer: HTMLElement | null; fixed: readonly Element[] },
  readOuterSize: (element: Element) => number,
): OverflowRoom {
  const style = getStyle(container);
  const { width, height } = measureContentBox(container, style);
  const outerGap = readPixels(style?.columnGap);
  if (!itemContainer) {
    return { width, height, available: width, gap: outerGap, indicatorGap: outerGap };
  }
  const fixedSize = fixed.reduce((sum, part) => sum + readOuterSize(part) + outerGap, 0);
  const itemStyle = getStyle(itemContainer);
  return {
    width,
    height,
    available: Math.max(0, width - fixedSize - measureInlineChrome(itemStyle)),
    gap: readPixels(itemStyle?.columnGap),
    indicatorGap: outerGap,
  };
}

/** The marked indicator among `children`, or else the fallback while an indicator is rendered. */
function findIndicator(
  children: readonly Element[],
  layout: RenderedLayout,
  fallback: Element | undefined,
): Element | null {
  if (layout.indicator && children.includes(layout.indicator)) return layout.indicator;
  return layout.hasIndicator ? (fallback ?? null) : null;
}

/**
 * The items, indicator and fixed parts this commit rendered. A flat row's element children are the
 * items and the indicator (the marked element, or else the child at the collapsing end). With a
 * nested item container, its element children are the items, the indicator is the marked element
 * or else the item container's neighbour at the collapsing end, and the container's other element
 * children are fixed parts.
 */
function readParts(
  container: HTMLElement,
  itemContainer: HTMLElement | null,
  layout: RenderedLayout,
): OverflowParts {
  const children = Array.from(container.children);
  const fromStart = layout.collapseFrom === 'start';
  if (itemContainer && itemContainer.parentElement === container) {
    const at = children.indexOf(itemContainer);
    const indicator = findIndicator(children, layout, children[fromStart ? at - 1 : at + 1]);
    return {
      items: Array.from(itemContainer.children),
      indicator,
      fixed: children.filter((child) => child !== itemContainer && child !== indicator),
    };
  }
  const indicator = findIndicator(children, layout, fromStart ? children[0] : children.at(-1));
  return { items: children.filter((child) => child !== indicator), indicator, fixed: [] };
}

export interface OverflowCountInput {
  /** Each item's outer inline size, margins included. */
  sizes: readonly number[];
  /** The container's content-box inline size. */
  available: number;
  /** The space between neighbouring items and before the indicator. */
  gap: number;
  /** The indicator's outer inline size. */
  indicatorSize: number;
  collapseFrom?: OverflowCollapseFrom | undefined;
}

/** What a row was last solved from: the outer sizes of its items and the room they share. */
export interface OverflowMeasurement {
  /** Each item's outer inline size, by position. */
  sizes: readonly number[];
  available: number;
  gap: number;
  indicatorSize: number;
  /** The container's content-box inline size. */
  roomWidth: number;
}

export interface MeasureCache {
  /** The container's content box at the last measurement. */
  room: { width: number; height: number };
  /** Border-box widths of the observed elements, to ignore reports that change nothing. */
  observed: WeakMap<Element, number>;
  /** The item elements on the page at the last measurement. */
  shown: readonly Element[];
  /** An item changed size while the row was too full to show more: measure afresh once it is not. */
  isDoubtful: boolean;
  /** Consecutive corrections; a guard against a renderer whose indicator never settles. */
  corrections: number;
  /** The last commit's elements did not match its items yet; their renderer commits later. */
  isAwaitingChildren: boolean;
}

/**
 * How many items fit in a row of `available` pixels: all of them when they fit together, otherwise
 * as many as fit from the kept end beside the indicator.
 */
export function resolveOverflowCount(input: OverflowCountInput): number {
  const { sizes, available, gap, indicatorSize } = input;
  const total = sizes.reduce((sum, size) => sum + size, 0) + gap * Math.max(0, sizes.length - 1);
  if (total <= available + tolerance) return sizes.length;
  const ordered = input.collapseFrom === 'start' ? [...sizes].reverse() : sizes;
  const room = available - indicatorSize - gap + tolerance;
  let used = 0;
  let count = 0;
  for (const size of ordered) {
    used += size + (count > 0 ? gap : 0);
    if (used > room) break;
    count += 1;
  }
  return count;
}

/** The items one render shows and those it hides. */
export interface RenderedItems<T> {
  visibleItems: readonly T[];
  hiddenItems: readonly T[];
  /** The positions in `items` of the visible items. */
  visibleIndices: readonly number[];
}

/** What one commit measured, and what changed size since the measurement before it. */
export interface MeasuredCommit extends OverflowMeasurement {
  /** The row shows the same item elements as at the last measurement. */
  isSameShown: boolean;
  /**
   * An item that stayed changed its own size, or the indicator did beside the same items: its
   * styles, font or content changed, and the sizes kept for hidden items may be wrong too.
   */
  hasResized: boolean;
}

interface CommitMeasurement {
  element: HTMLElement;
  itemContainer: HTMLElement | null;
  indicator: HTMLElement | null;
  measured: MeasureCache;
  rendered: Pick<RenderedItems<unknown>, 'hiddenItems' | 'visibleIndices'>;
  collapseFrom: OverflowCollapseFrom;
  /** The outer sizes known so far, which hidden items keep; null while every item is rendered. */
  sizes: readonly number[] | null;
  /** The indicator's size so far, kept while no indicator is rendered. */
  indicatorSize: number;
}

/** Whether an element measured before has another width now. */
export function isResized(measured: MeasureCache, element: Element, width: number): boolean {
  const known = measured.observed.get(element);
  return known !== undefined && Math.abs(known - width) > tolerance;
}

function isSameElements(left: readonly Element[], right: readonly Element[]): boolean {
  return left.length === right.length && left.every((element, index) => element === right[index]);
}

/** Whether a row has no layout, as in a hidden panel: neither it nor any of its items has a size. */
function isWithoutLayout(container: HTMLElement, items: readonly Element[]): boolean {
  if (container.clientWidth > 0 || container.clientHeight > 0) return false;
  return items.every((item) => item.getBoundingClientRect().width === 0);
}

/**
 * Measures the elements on the page. Returns null while they are not the rendered items yet, and
 * for a row without layout, which keeps what it shows until it is laid out again.
 */
export function measureCommit(input: CommitMeasurement): MeasuredCommit | null {
  const { element, itemContainer, measured, rendered, collapseFrom } = input;
  const parts = readParts(element, itemContainer, {
    hasIndicator: rendered.hiddenItems.length > 0,
    indicator: input.indicator,
    collapseFrom,
  });
  if (parts.items.length !== rendered.visibleIndices.length) return null;
  if (isWithoutLayout(element, parts.items)) return null;
  // Client rects scale with a transformed ancestor; the row's own sizes do not.
  const scale = measureScale(element).x;
  const resized = new Set<Element | null>();
  const record = (part: Element) => {
    const width = measureLayoutWidth(part, scale);
    if (isResized(measured, part, width)) resized.add(part);
    measured.observed.set(part, width);
    return width + measureInlineMargins(part);
  };
  const sizes = [...(input.sizes ?? [])];
  for (const [index, child] of parts.items.entries()) {
    sizes[rendered.visibleIndices[index] ?? index] = record(child);
  }
  const room = measureRoom(element, { itemContainer, fixed: parts.fixed }, record);
  const indicatorSize = parts.indicator
    ? record(parts.indicator) + room.indicatorGap - room.gap
    : input.indicatorSize;
  const isSameShown = isSameElements(measured.shown, parts.items);
  measured.room = { width: room.width, height: room.height };
  measured.shown = parts.items;
  return {
    sizes,
    available: room.available,
    gap: room.gap,
    indicatorSize,
    roomWidth: room.width,
    isSameShown,
    hasResized:
      parts.items.some((item) => resized.has(item)) ||
      (isSameShown && resized.has(parts.indicator)),
  };
}
