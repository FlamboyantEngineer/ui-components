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

/** A ResizeObserver that remembers what it watches, so a test can report sizes through it. */
export class RecordedResizeObserver extends ResizeObserverStub {
  /** What it watches now, in the order it was asked. */
  readonly targets = new Set<Element>();
  /** The options of every `observe` call. */
  readonly options: Array<ResizeObserverOptions | undefined> = [];
  /** How often it was disconnected. */
  disconnects = 0;

  override observe(target: Element, options?: ResizeObserverOptions): void {
    this.targets.add(target);
    this.options.push(options);
  }

  override unobserve(target: Element): void {
    this.targets.delete(target);
  }

  override disconnect(): void {
    this.disconnects += 1;
    this.targets.clear();
  }
}

/** Installs a ResizeObserver that records every observer made and every element watched. */
export function recordResizes() {
  const observers: RecordedResizeObserver[] = [];
  const observed: Element[] = [];
  class Observer extends RecordedResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      super(callback);
      observers.push(this);
    }

    override observe(target: Element, options?: ResizeObserverOptions): void {
      super.observe(target, options);
      observed.push(target);
    }
  }
  vi.stubGlobal('ResizeObserver', Observer);
  return {
    /** The installed class, for a frame's window to use too. */
    Observer,
    observers,
    /** The element of every `observe` call. */
    observed,
    /** What is watched now, by all observers. */
    watched: () => observers.flatMap(({ targets }) => [...targets]),
    /**
     * Tells every observer of `target`, as a browser does, its new size. Without a target, tells
     * every observer that watches something, for code that measures anew instead of reading entries.
     */
    report(target?: Element, size?: BoxSize, border?: BoxSize): void {
      for (const observer of observers) {
        if (target ? !observer.targets.has(target) : observer.targets.size === 0) continue;
        observer.callback(target ? [resizeEntry(target, size, border)] : [], observer);
      }
    },
  };
}

/** Installs a ResizeObserver that reports the same size for every element as soon as it is watched. */
export function stubReportedSize(size: BoxSize, border?: BoxSize): void {
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserverStub {
      override observe(target: Element): void {
        this.callback([resizeEntry(target, size, border)], this);
      }
    },
  );
}

/** An IntersectionObserver that remembers what it watches, so a test can report through it. */
export class RecordedIntersectionObserver extends IntersectionObserverStub {
  /** What it watches now, in the order it was asked. */
  readonly targets = new Set<Element>();
  /** How often it was disconnected. */
  disconnects = 0;

  constructor(
    callback: IntersectionObserverCallback,
    readonly init?: IntersectionObserverInit,
  ) {
    super(callback, init);
  }

  override observe(target: Element): void {
    this.targets.add(target);
  }

  override unobserve(target: Element): void {
    this.targets.delete(target);
  }

  override disconnect(): void {
    this.disconnects += 1;
    this.targets.clear();
  }

  /** Reports `target` in or out of view, whether or not it is still watched. */
  report(target: Element, isIntersecting = true): void {
    this.callback([intersectionEntry(target, isIntersecting)], this);
  }
}

/** Installs an IntersectionObserver that records every observer made and every element watched. */
export function recordIntersections() {
  const observers: RecordedIntersectionObserver[] = [];
  const observed: Element[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class extends RecordedIntersectionObserver {
      constructor(callback: IntersectionObserverCallback, init?: IntersectionObserverInit) {
        super(callback, init);
        observers.push(this);
      }

      override observe(target: Element): void {
        super.observe(target);
        observed.push(target);
      }
    },
  );
  /** The observer made last; throws when none was. */
  const latest = () => requireDefined(observers.at(-1));
  /** Tells the latest observer that an element came into view. */
  const reportInView = (target: Element | undefined): void => {
    latest().report(requireDefined(target));
  };
  return {
    observers,
    /** The element of every `observe` call. */
    observed,
    latest,
    reportInView,
    /** Scrolls to the end of a list that loads pages: its last watched row came into view. */
    reachEnd: () => reportInView(observed.at(-1)),
  };
}

/**
 * Installs an IntersectionObserver that reports every element matching `selector` in view as soon as
 * it is watched, and returns its mock constructor.
 */
export function stubInView(selector = '*') {
  const Observer = vi.fn(
    class extends IntersectionObserverStub {
      override observe(target: Element): void {
        if (target.matches(selector)) this.callback([intersectionEntry(target)], this);
      }
    },
  );
  vi.stubGlobal('IntersectionObserver', Observer);
  return Observer;
}
