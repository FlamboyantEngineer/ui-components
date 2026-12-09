import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireDefined } from './require-defined.js';
import { mapScrollOffset, type ScrollAnchor } from './scroll-offset-map.js';
import { useSyncedScroll } from './use-synced-scroll.js';

function createContainer(scrollHeight: number, clientHeight = 100): HTMLElement {
  const element = document.createElement('div');
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
  document.body.append(element);
  return element;
}

function scrollTo(element: HTMLElement, top: number) {
  element.scrollTop = top;
  element.dispatchEvent(new Event('scroll'));
}

const anchors = (offsets: number[]): ScrollAnchor[] =>
  offsets.map((offset, index) => ({ key: index, offset }));
const readAnchors = () => anchors([0, 100, 200]);

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('mapScrollOffset', () => {
  it('UIC-SYNCED-SCROLL-1.2 moves in proportion between matched anchors', () => {
    const from = anchors([0, 20, 40, 60]);
    const to = anchors([0, 20, 140, 160]);
    expect(mapScrollOffset(10, from, to)).toBe(10);
    expect(mapScrollOffset(30, from, to)).toBe(80);
    expect(mapScrollOffset(40, from, to)).toBe(140);
    expect(mapScrollOffset(90, from, to)).toBe(190);
  });

  it('UIC-SYNCED-SCROLL-1.2 keeps the distance before the first anchor and skips unmatched ones', () => {
    const from = [
      { key: 'a', offset: 50 },
      { key: 'gone', offset: 70 },
      { key: 'b', offset: 100 },
    ];
    const to = [
      { key: 'a', offset: 80 },
      { key: 'b', offset: 180 },
    ];
    expect(mapScrollOffset(30, from, to)).toBe(60);
    expect(mapScrollOffset(75, from, to)).toBe(130);
    expect(mapScrollOffset(42, [], to)).toBe(42);
    expect(mapScrollOffset(42, from, [{ key: 'other', offset: 0 }])).toBe(42);
  });

  it('UIC-SYNCED-SCROLL-1.4 pairs two anchor lists once', () => {
    const reads = vi.fn();
    const counted = (offsets: number[]) =>
      new Proxy(anchors(offsets), {
        get(target, property, receiver) {
          if (property === 'flatMap' || property === 'map') reads(property);
          // oxlint-disable-next-line quality/no-reflect-get -- a Proxy get trap forwards the read unchanged.
          return Reflect.get(target, property, receiver) as unknown;
        },
      });
    const from = counted([0, 20, 40]);
    const to = counted([0, 50, 100]);
    expect(mapScrollOffset(10, from, to)).toBe(25);
    expect(mapScrollOffset(30, from, to)).toBe(75);
    expect(reads).toHaveBeenCalledTimes(2);
    expect(mapScrollOffset(10, to, from)).toBe(4);
    expect(reads).toHaveBeenCalledTimes(4);
  });
});

describe('useSyncedScroll', () => {
  it('UIC-SYNCED-SCROLL-1.1 aligns the same fraction of each scroll range', () => {
    const first = createContainer(300);
    const second = createContainer(500);
    renderHook(() => useSyncedScroll([first, { current: second }]));
    scrollTo(first, 100);
    expect(second.scrollTop).toBe(200);
    scrollTo(second, 400);
    expect(first.scrollTop).toBe(200);
  });

  it('UIC-SYNCED-SCROLL-1.2 aligns matched anchors and clamps to the scroll range', () => {
    const first = createContainer(300);
    const second = createContainer(250);
    const offsets = new Map([
      [first, anchors([0, 100, 200])],
      [second, anchors([0, 50, 150])],
    ]);
    renderHook(() =>
      useSyncedScroll([first, second], {
        getAnchors: (container) => offsets.get(container) ?? [],
      }),
    );
    scrollTo(first, 150);
    expect(second.scrollTop).toBe(100);
    scrollTo(first, 200);
    expect(second.scrollTop).toBe(150);
  });

  it('UIC-SYNCED-SCROLL-1.3 ignores the scroll events of positions it set', () => {
    const first = createContainer(300);
    const second = createContainer(500);
    renderHook(() => useSyncedScroll([first, second]));
    scrollTo(first, 100);
    expect(second.scrollTop).toBe(200);
    first.scrollTop = 150;
    second.dispatchEvent(new Event('scroll'));
    expect(first.scrollTop).toBe(150);
  });

  it('UIC-SYNCED-SCROLL-1.3 stops when disabled, when a target is missing and on unmount', () => {
    const first = createContainer(300);
    const second = createContainer(500);
    const { rerender, unmount } = renderHook<void, { enabled: boolean; other: HTMLElement | null }>(
      ({ enabled, other }) => useSyncedScroll([first, other], { enabled }),
      { initialProps: { enabled: false, other: second } },
    );
    scrollTo(first, 100);
    expect(second.scrollTop).toBe(0);
    rerender({ enabled: true, other: null });
    scrollTo(first, 50);
    expect(second.scrollTop).toBe(0);
    rerender({ enabled: true, other: second });
    scrollTo(first, 100);
    expect(second.scrollTop).toBe(200);
    unmount();
    scrollTo(first, 0);
    expect(second.scrollTop).toBe(200);
  });
  it("UIC-SYNCED-SCROLL-1.4 reads each container's anchors once per scroll without observers", () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const containers = [createContainer(300), createContainer(400), createContainer(500)];
    const getAnchors = vi.fn((_container: HTMLElement) => anchors([0, 100, 200]));
    renderHook(() => useSyncedScroll(containers, { getAnchors }));
    scrollTo(requireDefined(containers[0]), 100);
    for (const container of containers) expect(container.scrollTop).toBe(100);
    expect(getAnchors.mock.calls.map(([container]) => container)).toEqual(containers);
    scrollTo(requireDefined(containers[0]), 50);
    expect(getAnchors).toHaveBeenCalledTimes(6);
  });

  it('UIC-SYNCED-SCROLL-1.4 keeps anchors across scrolls until the containers change', async () => {
    const resized: Array<() => void> = [];
    const observed: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized.push(callback);
        }
        observe(element: Element) {
          observed.push(element);
        }
        disconnect() {
          observed.length = 0;
        }
      },
    );
    const first = createContainer(300);
    const second = createContainer(400);
    first.append(document.createElement('p'));
    const getAnchors = vi.fn((_container: HTMLElement) => anchors([0, 100, 200]));
    const { unmount } = renderHook(() => useSyncedScroll([first, second], { getAnchors }));
    expect(observed).toEqual([first, requireDefined(first.firstElementChild), second]);
    for (const top of [20, 60, 100, 140]) scrollTo(first, top);
    expect(second.scrollTop).toBe(140);
    expect(getAnchors).toHaveBeenCalledTimes(2);

    second.append(document.createElement('p'));
    await Promise.resolve();
    expect(observed).toContain(second.firstElementChild);
    scrollTo(first, 120);
    expect(getAnchors).toHaveBeenCalledTimes(4);
    requireDefined(resized[0])();
    scrollTo(first, 80);
    expect(getAnchors).toHaveBeenCalledTimes(6);
    Object.defineProperty(second, 'scrollHeight', { configurable: true, value: 450 });
    scrollTo(first, 40);
    expect(getAnchors).toHaveBeenCalledTimes(7);
    expect(getAnchors).toHaveBeenLastCalledWith(second);
    unmount();
    expect(observed).toHaveLength(0);
  });

  it('UIC-SYNCED-SCROLL-1.4 releases anchor observers while aligning by fraction and resumes anchor alignment', () => {
    const observed = new Set<Element>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(element: Element) {
          observed.add(element);
        }
        disconnect() {
          observed.clear();
        }
      },
    );
    const first = createContainer(300);
    const second = createContainer(500);
    const { rerender } = renderHook(
      ({ withAnchors }) =>
        useSyncedScroll([first, second], { getAnchors: withAnchors ? readAnchors : undefined }),
      { initialProps: { withAnchors: true } },
    );
    scrollTo(first, 50);
    expect(second.scrollTop).toBe(50);
    expect(observed).toEqual(new Set([first, second]));

    rerender({ withAnchors: false });
    expect(observed.size).toBe(0);
    scrollTo(first, 75);
    expect(second.scrollTop).toBe(150);

    rerender({ withAnchors: true });
    expect(observed).toEqual(new Set([first, second]));
    scrollTo(first, 100);
    expect(second.scrollTop).toBe(100);
  });

  it("UIC-SYNCED-SCROLL-1.4 switches to a frame's observers when its containers move there", () => {
    const observedOnPage = new Set<Element>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(element: Element) {
          observedOnPage.add(element);
        }
        disconnect() {
          observedOnPage.clear();
        }
      },
    );
    const frame = document.createElement('iframe');
    document.body.append(frame);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a same-origin frame's window is a full window realm
    const view = requireDefined(frame.contentWindow) as Window & typeof globalThis;
    const observed: Element[] = [];
    view.ResizeObserver = class {
      observe(element: Element) {
        observed.push(element);
      }
      unobserve() {}
      disconnect() {}
    };
    const containers = [300, 400].map((height) => {
      const element = view.document.createElement('div');
      Object.defineProperty(element, 'scrollHeight', { configurable: true, value: height });
      Object.defineProperty(element, 'clientHeight', { configurable: true, value: 100 });
      view.document.body.append(element);
      return element;
    });
    const pageContainers = [createContainer(300), createContainer(400)];
    const { rerender } = renderHook(
      ({ targets }) => useSyncedScroll(targets, { getAnchors: readAnchors }),
      { initialProps: { targets: pageContainers } },
    );
    expect(observedOnPage).toEqual(new Set(pageContainers));
    rerender({ targets: containers });
    expect(observedOnPage.size).toBe(0);
    expect(observed).toEqual(containers);
  });

  it('UIC-SYNCED-SCROLL-1.3 retains pending echoes across a re-render', () => {
    const first = createContainer(300);
    const second = createContainer(500);
    const { rerender } = renderHook(() => useSyncedScroll([first, second]));
    scrollTo(first, 100);
    rerender();
    first.scrollTop = 150;
    second.dispatchEvent(new Event('scroll'));
    expect(first.scrollTop).toBe(150);
  });

  it('UIC-SYNCED-SCROLL-1.1 keeps listeners on unchanged targets and reads replaced refs', () => {
    const first = createContainer(300);
    const second = createContainer(500);
    const third = createContainer(700);
    const add = vi.spyOn(first, 'addEventListener');
    const remove = vi.spyOn(first, 'removeEventListener');
    const other = { current: second };
    const { rerender, unmount } = renderHook(() => useSyncedScroll([first, other]));
    rerender();
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    other.current = third;
    rerender();
    scrollTo(first, 100);
    expect(second.scrollTop).toBe(0);
    expect(third.scrollTop).toBe(300);
    scrollTo(second, 200);
    expect(first.scrollTop).toBe(100);
    unmount();
    expect(remove).toHaveBeenCalledOnce();
  });
  it('UIC-SYNCED-SCROLL-1.3 treats repeated targets as one container', () => {
    const first = createContainer(300);
    const add = vi.spyOn(first, 'addEventListener');
    renderHook(() => useSyncedScroll([first, { current: first }]));
    expect(add).not.toHaveBeenCalled();
  });
});
