// A small vertical layout for transcript tests: jsdom computes no geometry, so the scroll viewport,
// the blocks in it and their rectangles are derived here from the markup.
import { act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import { htmlElement } from './elements.js';

/** The sizes the fake layout gives the transcript's parts, in pixels. Tests change them freely. */
export interface TranscriptLayout {
  /** The scroll viewport's visible height. */
  viewportHeight: number;
  /** Every message's height, unless `heights` names its id. */
  messageHeight: number;
  /** Message heights by the message's id. */
  heights: Map<string, number>;
  /** The height of the indicator shown while older messages load. */
  historyHeight: number;
  /** The height of any other element holding only text, such as a separator. */
  textHeight: number;
  /**
   * How far short of `scrollHeight - clientHeight` the viewport stops, as a browser's can when it
   * rounds fractional heights to whole pixels.
   */
  endShortfall: number;
}

const VIEWPORT = 'ui-scroll-region__viewport';

function isViewport(element: Element): boolean {
  return (
    element.classList.contains(VIEWPORT) ||
    element.classList.contains('ui-message-scroller__viewport')
  );
}
/** The callbacks of the resize observers the transcript created, until it disconnects them. */
const resizeCallbacks = new Set<() => void>();
const scrollTops = new WeakMap<Element, number>();
const patched = ['clientHeight', 'scrollHeight', 'scrollTop'] as const;
let layout: TranscriptLayout | null = null;

function current(): TranscriptLayout {
  if (!layout) throw new Error('installTranscriptLayout() first');
  return layout;
}

/** An element's block height: its inline height, a message's or the viewport's size, or its children's sum. */
function heightOf(element: Element): number {
  const sizes = current();
  const inline = element instanceof HTMLElement ? element.style.height : '';
  if (inline) return Number.parseFloat(inline) || 0;
  if (element.tagName === 'ARTICLE')
    return (
      sizes.heights.get(element.getAttribute('data-message-id') ?? element.id) ??
      sizes.messageHeight
    );
  if (isViewport(element)) return sizes.viewportHeight;
  if (element.classList.contains('ui-chat-transcript__history')) return sizes.historyHeight;
  if (element.children.length === 0) return element.textContent ? sizes.textHeight : 0;
  let sum = 0;
  for (const child of element.children) sum += heightOf(child);
  return sum;
}

function contentHeight(viewport: Element): number {
  let sum = 0;
  for (const child of viewport.children) sum += heightOf(child);
  return sum;
}

/** Where an element starts inside its viewport's content, or `null` outside a viewport. */
function contentTop(element: Element): { top: number; viewport: Element } | null {
  let top = 0;
  let node: Element | null = element;
  while (node && !isViewport(node)) {
    for (
      let sibling = node.previousElementSibling;
      sibling;
      sibling = sibling.previousElementSibling
    ) {
      top += heightOf(sibling);
    }
    node = node.parentElement;
  }
  return node ? { top, viewport: node } : null;
}

function rect(top: number, height: number): DOMRect {
  return {
    x: 0,
    y: top,
    top,
    left: 0,
    right: 0,
    bottom: top + height,
    width: 0,
    height,
    toJSON: () => ({}),
  };
}

function readScrollTop(element: Element): number {
  return scrollTops.get(element) ?? 0;
}

/** The furthest the viewport scrolls, short of its rounded heights' difference by `endShortfall`. */
function scrollRange(viewport: HTMLElement): number {
  return Math.max(0, viewport.scrollHeight - viewport.clientHeight - current().endShortfall);
}

/** Where the fake layout puts an element, relative to the viewport. */
function fakeBoundingRect(this: Element) {
  if (isViewport(this)) return rect(0, current().viewportHeight);
  const position = contentTop(this);
  if (!position) return rect(0, 0);
  return rect(position.top - htmlElement(position.viewport).scrollTop, heightOf(this));
}

/** Installs the fake layout on the element prototypes; undo it with `uninstallTranscriptLayout`. */
export function installTranscriptLayout(sizes: Partial<TranscriptLayout> = {}): TranscriptLayout {
  layout = {
    viewportHeight: 200,
    messageHeight: 50,
    heights: new Map(),
    historyHeight: 30,
    textHeight: 20,
    endShortfall: 0,
    ...sizes,
  };
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return isViewport(this) ? current().viewportHeight : heightOf(this);
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return isViewport(this)
        ? Math.max(current().viewportHeight, contentHeight(this))
        : heightOf(this);
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) {
      // A viewport whose content shrank scrolls back within its range, as a browser's does.
      if (!isViewport(this)) return 0;
      return Math.min(readScrollTop(this), scrollRange(this));
    },
    set(this: HTMLElement, value: number) {
      if (!isViewport(this)) return;
      scrollTops.set(this, Math.min(Math.max(0, Math.round(value)), scrollRange(this)));
    },
  });
  Element.prototype.getBoundingClientRect = fakeBoundingRect;
  // Observers notice size changes only when a test says the layout changed (`resizeContent`).
  Object.assign(window, {
    ResizeObserver: class {
      readonly #callback: () => void;
      constructor(callback: () => void) {
        this.#callback = () => callback();
      }
      observe() {
        resizeCallbacks.add(this.#callback);
      }
      unobserve() {}
      disconnect() {
        resizeCallbacks.delete(this.#callback);
      }
    },
  });
  return layout;
}

const originalRect = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect');

export function uninstallTranscriptLayout() {
  for (const key of patched) Reflect.deleteProperty(HTMLElement.prototype, key);
  if (originalRect) Object.defineProperty(Element.prototype, 'getBoundingClientRect', originalRect);
  Reflect.deleteProperty(window, 'ResizeObserver');
  resizeCallbacks.clear();
  layout = null;
}

/**
 * Tells the transcript's resize observers the content or viewport changed size, as a browser does
 * after a message grows (a streamed token) or the viewport resizes.
 */
export function resizeContent() {
  act(() => {
    for (const callback of resizeCallbacks) callback();
  });
}

/** The transcript's scroll viewport. */
export function getViewport(container: Element = document.body): HTMLElement {
  const viewport = container.querySelector<HTMLElement>(`.ui-chat-transcript .${VIEWPORT}`);
  if (!viewport) throw new Error('No transcript viewport');
  return viewport;
}

/** Scrolls the viewport as a reader would, firing the scroll event. */
export function scrollViewport(viewport: HTMLElement, top: number) {
  viewport.scrollTop = top;
  fireEvent.scroll(viewport);
}

/** How far the viewport is from its bottom. */
export function distanceToBottom(viewport: HTMLElement): number {
  return viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
}

/** Where an element's top sits below the viewport's top. */
export function offsetInViewport(element: Element): number {
  return element.getBoundingClientRect().top;
}

/** Animation frames the test runs itself, at the times it names. */
export interface FrameClock {
  /** Runs frames 16 ms apart until `ms` more have passed, or none are left. */
  advance(ms: number): void;
  /** Runs frames until none are left. */
  finish(): void;
  /** Whether a frame is waiting. */
  isWaiting(): boolean;
}

/** Queues the window's animation frames for the test to run; undo it with `vi.unstubAllGlobals`. */
export function stubFrameClock(): FrameClock {
  const queued = new Map<number, FrameRequestCallback>();
  let id = 0;
  let now = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    queued.set(++id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (frame: number) => queued.delete(frame));
  const step = () =>
    act(() => {
      now += 16;
      const callbacks = [...queued.values()];
      queued.clear();
      for (const callback of callbacks) callback(now);
    });
  return {
    advance(ms) {
      for (let left = ms; left > 0 && queued.size > 0; left -= 16) step();
    },
    finish() {
      for (let guard = 0; queued.size > 0 && guard < 1000; guard += 1) step();
    },
    isWaiting: () => queued.size > 0,
  };
}

/** Says the reader asks for reduced motion, or not; undo it with `vi.unstubAllGlobals`. */
export function stubReducedMotion(reduces: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduces && query.includes('prefers-reduced-motion'),
    addEventListener() {},
    removeEventListener() {},
  }));
}
