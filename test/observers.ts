// Complete stand-ins for the layout observers jsdom lacks, so a test's fake observer and the
// entries it reports keep the browser's contract instead of a partial object asserted to be one.

import { vi } from 'vitest';
import { requireDefined } from '../src/utils/require-defined.js';
import { boxRect } from './rects.js';

/** An IntersectionObserver that observes nothing until a test extends it and reports entries. */
export class IntersectionObserverStub implements IntersectionObserver {
  readonly root: Element | Document | null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds: readonly number[] = [0];

  constructor(
    readonly callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.root = options?.root ?? null;
  }

  observe(_target: Element): void {}

  unobserve(_target: Element): void {}

  disconnect(): void {}

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

/** A ResizeObserver that observes nothing until a test extends it and reports entries. */
export class ResizeObserverStub implements ResizeObserver {
  constructor(readonly callback: ResizeObserverCallback) {}

  observe(_target: Element, _options?: ResizeObserverOptions): void {}

  unobserve(_target: Element): void {}

  disconnect(): void {}
}

/** An entry saying whether `target` is in view, with an empty box: jsdom lays nothing out. */
export function intersectionEntry(
  target: Element,
  isIntersecting = true,
): IntersectionObserverEntry {
  const box = boxRect({});
  return {
    target,
    isIntersecting,
    intersectionRatio: isIntersecting ? 1 : 0,
    boundingClientRect: box,
    intersectionRect: box,
    rootBounds: null,
    time: 0,
  };
}

/** A box's width and height. */
export interface BoxSize {
  width?: number;
  height?: number;
}

/**
 * An entry reporting `target`'s new content size, the same in every box unless `border` gives the
 * border box its own size.
 */
export function resizeEntry(
  target: Element,
  { width = 0, height = 0 }: BoxSize = {},
  border: BoxSize = { width, height },
): ResizeObserverEntry {
  const size = [{ inlineSize: width, blockSize: height }];
  return {
    target,
    contentRect: boxRect({ width, height }),
    contentBoxSize: size,
    borderBoxSize: [{ inlineSize: border.width ?? width, blockSize: border.height ?? height }],
    devicePixelContentBoxSize: size,
  };
}

/**
 * Installs an IntersectionObserver stub that records each observed element. `reportInView` tells
 * the latest observer that an element came into view.
 */
export function recordIntersections() {
  const observed: Element[] = [];
  const observers: IntersectionObserverStub[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class extends IntersectionObserverStub {
      constructor(callback: IntersectionObserverCallback) {
        super(callback);
        observers.push(this);
      }

      override observe(target: Element): void {
        observed.push(target);
      }
    },
  );
  return {
    observed,
    reportInView(target: Element | undefined): void {
      const observer = requireDefined(observers.at(-1));
      observer.callback([intersectionEntry(requireDefined(target))], observer);
    },
  };
}
