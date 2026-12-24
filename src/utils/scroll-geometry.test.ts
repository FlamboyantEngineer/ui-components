import { describe, expect, it } from 'vitest';
import { boxRect } from '../../test/rects.js';
import { measureInScroller, resolveRevealLeft, scrollToStartWithin } from './scroll-geometry.js';

/** A scroller drawn at `scale`: 200 by 100 own pixels, a 2px border, scrolled 40 down. */
function scaledScroller(scale: number) {
  const scroller = document.createElement('div');
  Object.defineProperties(scroller, {
    offsetWidth: { value: 204 },
    offsetHeight: { value: 104 },
    clientTop: { value: 2 },
    clientLeft: { value: 2 },
    clientHeight: { value: 100 },
    clientWidth: { value: 200 },
  });
  scroller.scrollTop = 40;
  scroller.getBoundingClientRect = () =>
    boxRect({ top: 10, left: 20, width: 204 * scale, height: 104 * scale });
  return scroller;
}

/** What reveals an item at `left`, `width` wide, in a strip scrolled to 200 of 800, 200 in view. */
function reveal(
  { left, width, rtl = false }: { left: number; width: number; rtl?: boolean },
  options?: Parameters<typeof resolveRevealLeft>[2],
) {
  return [0.5, 1, 2].map((scale) => {
    const strip = scaledScroller(scale);
    Object.defineProperty(strip, 'scrollWidth', { value: 1000 });
    strip.style.direction = rtl ? 'rtl' : 'ltr';
    strip.scrollLeft = rtl ? -200 : 200;
    const item = document.createElement('button');
    item.getBoundingClientRect = () =>
      boxRect({
        top: 0,
        left: 20 + (2 + left - strip.scrollLeft) * scale,
        width: width * scale,
        height: 10,
      });
    return resolveRevealLeft(strip, item, options);
  });
}

/** The same answer at each of the three scales. */
function every(left: number) {
  return [left, left, left];
}

describe('scroll geometry', () => {
  it('UIC-SCROLL-REGION-4.5 reads a fractional box as unscaled, as offset sizes round', () => {
    const scroller = scaledScroller(1);
    // 104.5 pixels tall on screen while offsetHeight rounds it to 104: no scale at all.
    scroller.getBoundingClientRect = () =>
      boxRect({ top: 10, left: 20, width: 204, height: 104.5 });
    const element = document.createElement('div');
    element.getBoundingClientRect = () => boxRect({ top: 12_010, left: 22, width: 50, height: 30 });
    expect(measureInScroller(element, scroller).top).toBe(12_000 - 2 + 40);
  });

  it('UIC-SCROLL-REGION-4.5 measures an element in the scroller own pixels under a scale', () => {
    for (const scale of [0.5, 1, 2]) {
      const scroller = scaledScroller(scale);
      // An element 130 own pixels into the content, 30 tall, seen with 40 scrolled away.
      const element = document.createElement('div');
      element.getBoundingClientRect = () =>
        boxRect({
          top: 10 + (2 + 130 - 40) * scale,
          left: 20 + (2 + 8) * scale,
          width: 50 * scale,
          height: 30 * scale,
        });
      expect(measureInScroller(element, scroller)).toEqual({
        top: 130,
        left: 8,
        width: 50,
        height: 30,
      });
    }
  });

  it('UIC-TOOLBAR-ROW-1.4 UIC-DOCK-PANEL-2.5 reveals an item clear of the insets under any scale', () => {
    const insets = { left: 20, right: 30 };
    // In view already, hidden under each inset, and at either end of the range.
    expect(reveal({ left: 230, width: 50 }, { insets })).toEqual(every(200));
    expect(reveal({ left: 210, width: 50 }, { insets })).toEqual(every(190));
    expect(reveal({ left: 350, width: 50 }, { insets })).toEqual(every(230));
    expect(reveal({ left: 0, width: 50 }, { insets })).toEqual(every(0));
    expect(reveal({ left: 950, width: 50 }, { insets })).toEqual(every(800));
    expect(reveal({ left: -300, width: 50, rtl: true })).toEqual(every(-300));
  });

  it('UIC-ACTION-ROW-2.1 aligns an item wider than the strip by its start, or its end when asked', () => {
    expect(reveal({ left: 100, width: 300 })).toEqual([100, 100, 100]);
    expect(reveal({ left: 100, width: 300 }, { oversized: 'end' })).toEqual([200, 200, 200]);
    expect(reveal({ left: -400, width: 300, rtl: true })).toEqual([-300, -300, -300]);
    expect(reveal({ left: -400, width: 300, rtl: true }, { oversized: 'end' })).toEqual([
      -400, -400, -400,
    ]);
  });

  it('UIC-OUTLINE-3.1 scrolls a target to the start of its boundary and leaves outer scrollers', () => {
    const outer = document.createElement('div');
    outer.style.overflowY = 'auto';
    Object.defineProperties(outer, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
    outer.scrollTop = 25;
    const boundary = scaledScroller(1);
    boundary.style.scrollPaddingTop = '4px';
    const target = document.createElement('h2');
    target.style.scrollMarginTop = '40px';
    // 130 own pixels into the content, seen with 40 scrolled away.
    target.getBoundingClientRect = () =>
      boxRect({ top: 10 + 2 + 130 - 40, left: 30, width: 50, height: 20 });
    const scrolls: { element: string; top: number }[] = [];
    for (const [element, name] of [
      [outer, 'outer'],
      [boundary, 'boundary'],
    ] as const) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the fake takes the options form, the only one the code calls
      element.scrollTo = ((options: ScrollToOptions) =>
        scrolls.push({ element: name, top: options.top ?? 0 })) as typeof element.scrollTo;
    }
    outer.append(boundary);
    boundary.append(target);
    document.body.append(outer);
    scrollToStartWithin(target, boundary);
    // The heading's 130px, less its 40px margin and the scroller's 4px padding.
    expect(scrolls).toEqual([{ element: 'boundary', top: 86 }]);
    expect(outer.scrollTop).toBe(25);
    outer.remove();
  });
});
