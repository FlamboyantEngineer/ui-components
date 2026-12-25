import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { intersectionEntry, recordResizes } from '../../../test/observers.js';
import { requireDefined } from '../../utils/require-defined.js';
import { useNearPages } from './use-near-pages.js';

/** An observer whose methods are spies; `report` tells its callback whether a target is in view. */
class RecordingObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '0px';
  readonly scrollMargin = '0px';
  readonly thresholds = [0];
  readonly observe = vi.fn<(target: Element) => void>();
  readonly unobserve = vi.fn<(target: Element) => void>();
  readonly disconnect = vi.fn<() => void>();

  constructor(private readonly callback: IntersectionObserverCallback) {}

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  report(target: Element, isIntersecting: boolean): void {
    this.callback([intersectionEntry(target, isIntersecting)], this);
  }
}

function createObserver() {
  const instances: RecordingObserver[] = [];
  const Observer = vi.fn(
    class extends RecordingObserver {
      constructor(callback: IntersectionObserverCallback) {
        super(callback);
        instances.push(this);
      }
    },
  );
  return { Observer, instances };
}

function createScroller(Observer: typeof IntersectionObserver | undefined) {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const owner = requireDefined(frame.contentDocument);
  Object.defineProperty(frame.contentWindow, 'IntersectionObserver', {
    configurable: true,
    value: Observer,
  });
  const scroller = owner.createElement('div');
  owner.body.append(scroller);
  Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 });
  return scroller;
}

afterEach(() => {
  document.querySelectorAll('iframe').forEach((frame) => frame.remove());
});

describe('useNearPages', () => {
  it('UIC-PDF-VIEWER-2.1 observes through the scroller window and keeps unchanged reports stable', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const { Observer, instances } = createObserver();
    const scroller = createScroller(Observer);
    const scrollerRef = { current: scroller };
    const page = scroller.ownerDocument.createElement('div');
    const renders: Array<ReadonlySet<number> | null> = [];
    const { result } = renderHook(() => {
      const pages = useNearPages(scrollerRef);
      renders.push(pages.nearPages);
      return pages;
    });
    expect(renders.length).toBeGreaterThan(0);
    expect(renders.every((pages) => pages !== null)).toBe(true);
    act(() => result.current.registerPage(0, page));
    expect(Observer).toHaveBeenCalledWith(expect.any(Function), {
      root: scroller,
      rootMargin: '600px 0px',
    });
    expect(instances[0]?.observe).toHaveBeenCalledWith(page);
    act(() => instances[0]?.report(page, true));
    const near = result.current.nearPages;
    expect(near).toEqual(new Set([0]));
    act(() => instances[0]?.report(page, true));
    expect(result.current.nearPages).toBe(near);
  });

  it('UIC-PDF-VIEWER-2.1 tracks a screen by height and ignores old reports after the scroller resizes', () => {
    const { Observer, instances } = createObserver();
    const scroller = createScroller(Observer);
    const resized = vi.fn();
    const ResizeObserver = vi.fn(
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(callback: ResizeObserverCallback) {
          resized.mockImplementation(callback);
        }
      },
    );
    Object.defineProperty(scroller.ownerDocument.defaultView, 'ResizeObserver', {
      configurable: true,
      value: ResizeObserver,
    });
    const page = scroller.ownerDocument.createElement('div');
    const scrollerRef = { current: scroller };
    const { result } = renderHook(() => useNearPages(scrollerRef));
    act(() => result.current.registerPage(0, page));
    act(() => instances[0]?.report(page, true));
    const before = result.current.nearPages;
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 900 });
    act(() => {
      resized();
    });
    expect(Observer).toHaveBeenLastCalledWith(expect.any(Function), {
      root: scroller,
      rootMargin: '900px 0px',
    });
    expect(instances[0]?.disconnect).toHaveBeenCalledOnce();
    expect(instances[1]?.observe).toHaveBeenCalledWith(page);
    expect(result.current.nearPages).toBe(before);
    act(() => instances[0]?.report(page, false));
    expect(result.current.nearPages).toBe(before);
    act(() => instances[1]?.report(page, false));
    expect(result.current.nearPages).toEqual(new Set());
  });

  it('UIC-PDF-VIEWER-2.1 keeps the near pages while a hidden scroller has no height', () => {
    const { Observer, instances } = createObserver();
    const scroller = createScroller(Observer);
    const { Observer: Resizes, observers } = recordResizes();
    Object.defineProperty(scroller.ownerDocument.defaultView, 'ResizeObserver', {
      configurable: true,
      value: Resizes,
    });
    const resize = (height: number) => {
      Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: height });
      act(() => observers.forEach((observer) => observer.callback([], observer)));
    };
    const page = scroller.ownerDocument.createElement('div');
    const scrollerRef = { current: scroller };
    const { result } = renderHook(() => useNearPages(scrollerRef));
    act(() => result.current.registerPage(0, page));
    act(() => instances[0]?.report(page, true));
    const near = result.current.nearPages;
    expect(near).toEqual(new Set([0]));
    resize(0);
    act(() => instances[0]?.report(page, false));
    expect(result.current.nearPages).toBe(near);
    // Shown again, the pages are observed anew.
    resize(600);
    act(() => instances[1]?.report(page, false));
    expect(result.current.nearPages).toEqual(new Set());
  });

  it('UIC-PDF-VIEWER-2.1 ignores retired page elements when their intersection arrives late', () => {
    const { Observer, instances } = createObserver();
    const scroller = createScroller(Observer);
    const scrollerRef = { current: scroller };
    const first = scroller.ownerDocument.createElement('div');
    const next = scroller.ownerDocument.createElement('div');
    const { result } = renderHook(() => useNearPages(scrollerRef));
    act(() => result.current.registerPage(0, first));
    act(() => instances[0]?.report(first, true));
    expect(result.current.nearPages).toEqual(new Set([0]));

    act(() => result.current.registerPage(0, next));
    expect(instances[0]?.unobserve).toHaveBeenCalledWith(first);
    expect(result.current.nearPages).toEqual(new Set());
    act(() => instances[0]?.report(first, true));
    expect(result.current.nearPages).toEqual(new Set());
    act(() => instances[0]?.report(next, true));
    expect(result.current.nearPages).toEqual(new Set([0]));

    act(() => result.current.registerPage(0, null));
    expect(result.current.elements.current.has(0)).toBe(false);
    act(() => instances[0]?.report(next, true));
    expect(result.current.nearPages).toEqual(new Set());
  });

  it('UIC-PDF-VIEWER-2.1 keeps the pages that hold the selection or the focus once they leave the view', () => {
    const { Observer, instances } = createObserver();
    const scroller = createScroller(Observer);
    const owner = scroller.ownerDocument;
    const pages = ['One', 'Two', 'Three'].map((text) => {
      const page = owner.createElement('div');
      page.append(text, owner.createElement('input'));
      scroller.append(page);
      return page;
    });
    const [first, second, third] = [0, 1, 2].map((index) => requireDefined(pages[index]));
    const scrollerRef = { current: scroller };
    const { result } = renderHook(() => useNearPages(scrollerRef));
    const report = (page: HTMLElement | undefined, isNear: boolean) =>
      act(() => instances[0]?.report(requireDefined(page), isNear));
    act(() => pages.forEach((page, index) => result.current.registerPage(index, page)));
    for (const page of pages) report(page, true);

    const selection = requireDefined(owner.getSelection());
    selection.setBaseAndExtent(requireDefined(first?.firstChild), 0, requireDefined(third), 0);
    report(first, false);
    report(second, false);
    // The page between the ends is part of what Copy reads.
    expect(result.current.nearPages).toEqual(new Set([2]));
    expect(result.current.keptPages).toEqual(new Set([0, 1]));

    act(() => {
      selection.removeAllRanges();
      owner.dispatchEvent(new Event('selectionchange'));
    });
    expect(result.current.keptPages).toEqual(new Set());

    report(first, true);
    act(() => first?.querySelector('input')?.focus());
    report(first, false);
    expect(result.current.keptPages).toEqual(new Set([0]));
    act(() => third?.querySelector('input')?.focus());
    expect(result.current.keptPages).toEqual(new Set());
  });

  it('UIC-PDF-VIEWER-2.1 ignores disconnected observers and renders every page without owner support', () => {
    const { Observer, instances } = createObserver();
    vi.stubGlobal('IntersectionObserver', Observer);
    const scroller = createScroller(Observer);
    const fallback = createScroller(undefined);
    const page = scroller.ownerDocument.createElement('div');
    const { result, rerender } = renderHook(({ root }) => useNearPages(root), {
      initialProps: { root: { current: scroller } },
    });
    act(() => result.current.registerPage(0, page));
    act(() => instances[0]?.report(page, true));
    expect(result.current.nearPages).toEqual(new Set([0]));
    rerender({ root: { current: fallback } });
    expect(instances[0]?.disconnect).toHaveBeenCalledOnce();
    expect(result.current.nearPages).toBeNull();
    expect(Observer).toHaveBeenCalledOnce();
    act(() => instances[0]?.report(page, true));
    expect(result.current.nearPages).toBeNull();
  });
});
