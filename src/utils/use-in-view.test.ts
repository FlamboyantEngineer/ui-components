import { act, renderHook } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordIntersections, recordResizes } from '../../test/observers.js';
import { useInView } from './use-in-view.js';

let intersections: ReturnType<typeof recordIntersections>;

beforeEach(() => {
  intersections = recordIntersections();
});

describe('useInView', () => {
  it('UIC-MEASUREMENT-4.1 reports whether the element intersects the viewport', () => {
    const element = document.createElement('div');
    document.body.append(element);
    const other = document.createElement('div');
    const { result, unmount } = renderHook(() => useInView(element));
    expect(result.current).toBe(false);
    const observer = intersections.latest();
    expect([...observer.targets]).toEqual([element]);
    act(() => observer.report(element, true));
    expect(result.current).toBe(true);
    act(() => observer.report(other, false));
    expect(result.current).toBe(true);
    act(() => observer.report(element, false));
    expect(result.current).toBe(false);
    unmount();
    expect(observer.disconnects).toBeGreaterThan(0);
    element.remove();
  });

  it('UIC-MEASUREMENT-4.2 observes a ref element and stops while disabled', () => {
    const element = document.createElement('div');
    document.body.append(element);
    const ref = { current: element };
    const { result, rerender } = renderHook(({ enabled }) => useInView(ref, { enabled }), {
      initialProps: { enabled: true },
    });
    const first = intersections.latest();
    act(() => first.report(element, true));
    expect(result.current).toBe(true);
    rerender({ enabled: false });
    expect(result.current).toBe(false);
    expect(first.disconnects).toBeGreaterThan(0);
    rerender({ enabled: true });
    expect(result.current).toBe(false);
    expect(intersections.latest()).not.toBe(first);
    element.remove();
  });

  it('UIC-MEASUREMENT-4.2 follows a stable ref to an element that replaces the last', () => {
    const ref = createRef<Element>();
    const { result, rerender } = renderHook(() => useInView(ref));
    expect(intersections.observers).toHaveLength(0);
    const first = document.createElement('div');
    document.body.append(first);
    ref.current = first;
    rerender();
    act(() => intersections.latest().report(first, true));
    expect(result.current).toBe(true);
    const old = intersections.latest();
    const second = document.createElement('div');
    document.body.append(second);
    ref.current = second;
    rerender();
    expect(old.disconnects).toBeGreaterThan(0);
    expect(result.current).toBe(false);
    act(() => intersections.latest().report(second, true));
    expect(result.current).toBe(true);
    first.remove();
    second.remove();
  });

  it('UIC-MEASUREMENT-4.1 UIC-MEASUREMENT-4.2 ignores released observations after target or enabled changes', () => {
    const first = document.createElement('div');
    const second = document.createElement('div');
    const { result, rerender } = renderHook(
      ({ target, enabled }) => useInView(target, { enabled }),
      { initialProps: { target: first, enabled: true } },
    );
    const old = intersections.latest();
    act(() => old.report(first, true));
    expect(result.current).toBe(true);
    rerender({ target: second, enabled: true });
    const current = intersections.latest();
    act(() => old.report(first, true));
    expect(result.current).toBe(false);
    act(() => current.report(second, true));
    act(() => old.report(first, false));
    expect(result.current).toBe(true);
    rerender({ target: second, enabled: false });
    act(() => current.report(second, true));
    rerender({ target: second, enabled: true });
    act(() => current.report(second, true));
    expect(result.current).toBe(false);
    act(() => intersections.latest().report(second, true));
    expect(result.current).toBe(true);
  });

  it('UIC-MEASUREMENT-4.2 returns false without an element or IntersectionObserver', () => {
    const { result } = renderHook(() => useInView(null));
    expect(result.current).toBe(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    const element = document.createElement('div');
    const { result: unsupported } = renderHook(() => useInView(element));
    expect(unsupported.current).toBe(false);
    expect(intersections.observers).toHaveLength(0);
  });

  it('UIC-MEASUREMENT-4.3 extends the scrolling container view by the scroll offset', () => {
    const scroller = document.createElement('div');
    document.body.append(scroller);
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 400 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 100 });
    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 200 });
    const element = document.createElement('div');
    scroller.append(element);
    const { result, rerender } = renderHook(
      ({ scrollOffset }: { scrollOffset?: number }) => useInView(element, { scrollOffset }),
      { initialProps: {} },
    );
    expect(intersections.latest().init).toBeUndefined();

    rerender({ scrollOffset: 1.5 });
    const observer = intersections.latest();
    expect(observer.init).toEqual({ root: scroller, rootMargin: '0px 300px 150px 300px' });
    act(() => observer.report(element, true));
    expect(result.current).toBe(true);

    scroller.remove();
    document.body.append(element);
    rerender({ scrollOffset: -1 });
    expect(intersections.latest().init).toEqual({ root: null, rootMargin: '0px 0px 0px 0px' });
    element.remove();
  });

  it('UIC-MEASUREMENT-4.3 follows the viewport dimensions when it resizes', () => {
    const element = document.createElement('div');
    document.body.append(element);
    vi.stubGlobal('innerWidth', 800);
    vi.stubGlobal('innerHeight', 400);
    const { unmount } = renderHook(() => useInView(element, { scrollOffset: 0.5 }));
    const old = intersections.latest();
    expect(old.init).toEqual({ root: null, rootMargin: '0px 400px 200px 400px' });
    vi.stubGlobal('innerHeight', 600);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(intersections.latest().init).toEqual({
      root: null,
      rootMargin: '0px 400px 300px 400px',
    });
    expect(old.disconnects).toBeGreaterThan(0);
    unmount();
    const count = intersections.observers.length;
    window.dispatchEvent(new Event('resize'));
    expect(intersections.observers).toHaveLength(count);
    element.remove();
  });

  it('UIC-MEASUREMENT-4.3 follows resized containers and ignores their released observations', () => {
    const resizes = recordResizes();
    const scroller = document.createElement('div');
    document.body.append(scroller);
    scroller.style.overflowY = 'auto';
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 200 },
      clientWidth: { configurable: true, value: 400 },
    });
    const element = document.createElement('div');
    scroller.append(element);
    const { result, unmount } = renderHook(() => useInView(element, { scrollOffset: 1 }));
    const old = intersections.latest();
    expect(old.init?.rootMargin).toBe('0px 400px 200px 400px');
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 300 });
    act(() => resizes.report());
    expect(intersections.latest().init?.rootMargin).toBe('0px 400px 300px 400px');
    act(() => old.report(element, true));
    expect(result.current).toBe(false);
    act(() => intersections.latest().report(element, true));
    expect(result.current).toBe(true);
    unmount();
    expect(resizes.observers.at(-1)?.disconnects).toBeGreaterThan(0);
    scroller.remove();
  });

  it('UIC-MEASUREMENT-4.3 follows resizes after the scrolling container changes', () => {
    const resizes = recordResizes();
    const scroller = document.createElement('div');
    document.body.append(scroller);
    const element = document.createElement('div');
    scroller.append(element);
    Object.defineProperties(scroller, {
      scrollHeight: { value: 1000 },
      clientHeight: { configurable: true, value: 100 },
      clientWidth: { value: 200 },
    });
    try {
      renderHook(() => useInView(element, { scrollOffset: 1 }));
      expect(resizes.watched()).toEqual([document.documentElement]);
      scroller.style.overflowY = 'auto';
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      expect(intersections.latest().init).toEqual({
        root: scroller,
        rootMargin: '0px 200px 100px 200px',
      });
      expect(resizes.watched()).toEqual([scroller]);
      Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 150 });
      act(() => resizes.report());
      expect(intersections.latest().init?.rootMargin).toBe('0px 200px 150px 200px');
    } finally {
      scroller.remove();
    }
  });
});
