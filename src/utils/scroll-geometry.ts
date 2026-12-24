// Where an element sits in a scrolling element, in the scroller's own CSS pixels: the pixels its
// scrollTop, clientHeight and scrollHeight count, whatever scale an ancestor transform draws it at.

import { clamp } from './clamp.js';
import { measureScale } from './element-scale.js';
import { isShadowRoot } from './is-element.js';
import { getOwnerWindow } from './owner-window.js';

/** A box in a scroller's content, in the scroller's own CSS pixels. */
interface ScrollerBox {
  /** From the top of the scroller's padding box with nothing scrolled, as `scrollTop` counts. */
  top: number;
  /** From the inline-start side as `scrollLeft` counts, so negative scroll offsets carry over. */
  left: number;
  width: number;
  height: number;
}

/**
 * Where `element` sits in the content of `scroller`, in the scroller's own pixels: comparable with
 * its `scrollTop`, `scrollLeft`, `clientHeight` and `clientWidth` under any ancestor scale.
 */
export function measureInScroller(element: Element, scroller: HTMLElement): ScrollerBox {
  const view = scroller.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = measureScale(scroller);
  return {
    top: (box.top - view.top) / scale.y - scroller.clientTop + scroller.scrollTop,
    left: (box.left - view.left) / scale.x - scroller.clientLeft + scroller.scrollLeft,
    width: box.width / scale.x,
    height: box.height / scale.y,
  };
}

function isRightToLeft(strip: HTMLElement): boolean {
  return getOwnerWindow(strip).getComputedStyle(strip).direction === 'rtl';
}

/** `left` kept within what `strip` can scroll to; right-to-left strips count down from 0. */
export function clampScrollLeft(strip: HTMLElement, left: number): number {
  const range = Math.max(0, strip.scrollWidth - strip.clientWidth);
  return isRightToLeft(strip) ? clamp(left, -range, 0) : clamp(left, 0, range);
}

interface RevealOptions {
  /** How much of each side of the strip is covered, in the strip's own pixels. Defaults to none. */
  insets?: { left: number; right: number } | undefined;
  /** The side of an item wider than the room that shows. Defaults to its inline start. */
  oversized?: 'start' | 'end' | undefined;
}

/** The `scrollLeft` that shows `item` clear of what covers `strip`, moving the strip the least. */
export function resolveRevealLeft(
  strip: HTMLElement,
  item: Element,
  { insets = { left: 0, right: 0 }, oversized = 'start' }: RevealOptions = {},
): number {
  const box = measureInScroller(item, strip);
  const position = strip.scrollLeft;
  const alignLeft = box.left - insets.left;
  const alignRight = box.left + box.width - strip.clientWidth + insets.right;
  let target = position;
  if (box.width > strip.clientWidth - insets.left - insets.right)
    target = (oversized === 'start') === isRightToLeft(strip) ? alignRight : alignLeft;
  else if (alignLeft < position) target = alignLeft;
  else if (alignRight > position) target = alignRight;
  return clampScrollLeft(strip, target);
}

/** The element holding a node, across a shadow root's boundary to its host. */
function composedParent(node: Node): Element | null {
  if (node.parentElement) return node.parentElement;
  const root = node.getRootNode();
  return isShadowRoot(root) ? root.host : null;
}

/** Whether an element scrolls its content vertically now. */
function scrollsVertically(element: Element): element is HTMLElement {
  const { overflowY } = getComputedStyle(element);
  return /auto|scroll|overlay/.test(overflowY) && element.scrollHeight > element.clientHeight;
}

/**
 * Scrolls `target` to the start of `boundary`, and of each scroller between them, leaving every
 * scroller outside `boundary` (the page among them) where it is, unlike `scrollIntoView`. Each
 * scroller stops the target's `scroll-margin-top` below its `scroll-padding-top`, and the scroll
 * follows the scroller's `scroll-behavior`. Positions are measured in each scroller's own pixels,
 * so an ancestor `transform: scale()` moves nothing off. `boundary` must hold `target`, across
 * shadow roots too.
 */
export function scrollToStartWithin(target: Element, boundary: HTMLElement): void {
  const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  for (let node = composedParent(target); node; node = composedParent(node)) {
    const isBoundary = node === boundary;
    const scroller = isBoundary ? boundary : scrollsVertically(node) ? node : null;
    if (scroller) {
      const padding = Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0;
      const top = measureInScroller(target, scroller).top - margin - padding;
      scroller.scrollTo({ top: Math.max(0, top) });
    }
    if (isBoundary) return;
  }
}

/**
 * Scrolls what moves `content` itself, the nearest scroller around it or the page, so that a place
 * in it is in the middle of that scroller's view. For content that does not scroll, such as a
 * virtualized collection that grows to its rows; `y` counts from the content's top.
 */
export function centerPlaceAround(content: HTMLElement, place: { y: number; height: number }) {
  const { ownerDocument } = content;
  const page = ownerDocument.scrollingElement;
  let scroller = composedParent(content);
  while (scroller && (scroller === page || !scrollsVertically(scroller)))
    scroller = composedParent(scroller);
  const around = scroller ?? page;
  if (!around) return;
  const start = scroller
    ? measureInScroller(content, scroller).top
    : content.getBoundingClientRect().top + around.scrollTop;
  around.scrollTop = Math.max(0, start + place.y - (around.clientHeight - place.height) / 2);
  // A virtualizer draws from the scroll event, which a browser sends only after this task.
  const view = ownerDocument.defaultView;
  if (view) (scroller ?? ownerDocument).dispatchEvent(new view.Event('scroll'));
}
