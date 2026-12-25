// Placing an overlay React Aria positions where CSS `zoom` applies, such as a zoomed page root, and
// in the document of another window, a same-origin frame or a popup window.

import { getOwnerWindow } from './owner-window.js';

/** What React Aria writes on an overlay or its arrow in viewport pixels. */
const placedProperties = ['left', 'top', 'right', 'bottom', 'max-height', '--trigger-width'];

const layoutSizes = ['offsetWidth', 'offsetHeight'] as const;

/** How far each length named here has to move, in pixels. */
type EdgeShift = ReadonlyMap<string, number>;

const noShift: EdgeShift = new Map();

/** The box an absolutely positioned element is placed in, from its window's top left corner. */
function readContainingBox(element: HTMLElement) {
  const view = getOwnerWindow(element);
  const { body, documentElement } = element.ownerDocument;
  const parent = element.offsetParent;
  const isPage = !parent || (parent === body && view.getComputedStyle(body).position === 'static');
  if (isPage) {
    const { clientWidth, clientHeight } = documentElement;
    return { left: -view.scrollX, top: -view.scrollY, width: clientWidth, height: clientHeight };
  }
  const { left, top } = parent.getBoundingClientRect();
  return {
    left: left + parent.clientLeft - parent.scrollLeft,
    top: top + parent.clientTop - parent.scrollTop,
    width: parent.clientWidth,
    height: parent.clientHeight,
  };
}

/**
 * What an overlay in another window's document has to move by. React Aria 3.53 takes such an
 * overlay's containing block for the script's own page, scrolled as that page is, and its anchor's
 * place from the anchor's own window.
 */
function readWindowShift(element: HTMLElement): EdgeShift {
  const page = document.documentElement;
  const box = readContainingBox(element);
  const left = page.clientLeft - page.scrollLeft - box.left;
  const top = page.clientTop - page.scrollTop - box.top;
  return new Map([
    ['left', left],
    ['top', top],
    ['right', box.width - page.clientWidth - left],
    ['bottom', box.height - page.clientHeight - top],
  ]);
}

/** Rewrites each length React Aria wrote as the zoomed and shifted length that is right on screen. */
function correctLengths(element: HTMLElement, shift: EdgeShift) {
  for (const name of placedProperties) {
    const value = element.style.getPropertyValue(name);
    // React Aria writes plain pixels, so a `calc()` is a length already rewritten here.
    if (!value.endsWith('px')) continue;
    const length = Number.parseFloat(value) + (shift.get(name) ?? 0);
    element.style.setProperty(name, `calc(${length}px / ${element.currentCSSZoom ?? 1})`);
  }
}

/** Reports the element's layout size in viewport pixels, as the anchor and window are measured. */
function measureOnScreen(element: HTMLElement) {
  for (const name of layoutSizes) {
    Object.defineProperty(element, name, {
      configurable: true,
      get: () =>
        // oxlint-disable-next-line quality/no-reflect-get -- the browser's own getter, which this property shadows on the element, can be read no other way
        Number(Reflect.get(Object.getPrototypeOf(element), name, element)) * element.currentCSSZoom,
    });
  }
}

/** Corrects each write of the element's place before the browser paints it. */
function watchPlacement(element: HTMLElement, readShift: () => EdgeShift): () => void {
  const isZoomed = (element.currentCSSZoom ?? 1) !== 1;
  if (isZoomed) measureOnScreen(element);
  const correct = () => correctLengths(element, readShift());
  const observer = new MutationObserver(correct);
  observer.observe(element, { attributeFilter: ['style'] });
  correct();
  return () => {
    observer.disconnect();
    if (isZoomed) for (const name of layoutSizes) Reflect.deleteProperty(element, name);
  };
}

/**
 * A callback ref that keeps the arrow of an overlay React Aria positions in place under CSS `zoom`.
 * React Aria 3.53 places by viewport pixels, except for the overlay's own size, and writes the
 * result as CSS pixels, which `zoom` multiplies again. Without zoom, or in a browser that does not
 * report it, nothing is watched.
 */
export function keepArrowPlacement(element: HTMLElement | null): (() => void) | undefined {
  if (!element || (element.currentCSSZoom ?? 1) === 1) return undefined;
  return watchPlacement(element, () => noShift);
}

/**
 * A callback ref that keeps an overlay React Aria positions beside its anchor under CSS `zoom`, as
 * its arrow, and in the document of another window, however that window and the page are scrolled.
 */
export function keepOverlayPlacement(element: HTMLElement | null): (() => void) | undefined {
  if (!element) return undefined;
  if (element.ownerDocument === document) return keepArrowPlacement(element);
  return watchPlacement(element, () => readWindowShift(element));
}
