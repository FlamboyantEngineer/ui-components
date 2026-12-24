import { afterEach, describe, expect, it } from 'vitest';
import { isBoxInView } from './box-in-view.js';

/** Gives the element a box in the viewport and an inside of the same size. */
function place(element: HTMLElement, left: number, top: number, width: number, height: number) {
  element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
  Object.defineProperty(element, 'clientWidth', { value: width });
  Object.defineProperty(element, 'clientHeight', { value: height });
}

function frame() {
  const scroller = document.createElement('div');
  scroller.style.overflow = 'auto';
  const content = document.createElement('div');
  scroller.append(content);
  document.body.append(scroller);
  place(scroller, 0, 100, 300, 200);
  return content;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('isBoxInView', () => {
  it('UIC-FLOATING-TOOLBAR-1.1 sees a box inside every scroller around the element', () => {
    const content = frame();
    expect(isBoxInView(content, new DOMRect(10, 150, 50, 16))).toBe(true);
    expect(isBoxInView(content, new DOMRect(10, 290, 50, 16))).toBe(true);
  });

  it('UIC-FLOATING-TOOLBAR-1.1 does not see a box scrolled past a scroller or the viewport', () => {
    const content = frame();
    expect(isBoxInView(content, new DOMRect(10, 40, 50, 16))).toBe(false);
    expect(isBoxInView(content, new DOMRect(10, 320, 50, 16))).toBe(false);
    expect(isBoxInView(content, new DOMRect(400, 150, 50, 16))).toBe(false);
    expect(isBoxInView(document.body, new DOMRect(10, window.innerHeight + 10, 50, 16))).toBe(
      false,
    );
  });

  it('UIC-FLOATING-TOOLBAR-1.1 counts a box of no height on the scroller edge', () => {
    const content = frame();
    expect(isBoxInView(content, new DOMRect(10, 300, 0, 0))).toBe(true);
  });

  it('UIC-FLOATING-TOOLBAR-1.1 counts the scroller an element is drawn in through a slot', () => {
    const host = document.createElement('div');
    const content = document.createElement('p');
    host.append(content);
    document.body.append(host);
    const scroller = document.createElement('div');
    scroller.style.overflow = 'auto';
    scroller.append(document.createElement('slot'));
    host.attachShadow({ mode: 'open' }).append(scroller);
    place(scroller, 0, 100, 300, 200);
    expect(isBoxInView(content, new DOMRect(10, 150, 50, 16))).toBe(true);
    expect(isBoxInView(content, new DOMRect(10, 320, 50, 16))).toBe(false);
  });
});
