import { afterEach, describe, expect, it } from 'vitest';
import { findOverlayScrollContainer } from './find-scroll-container.js';

const cleanups: Array<() => void> = [];

function defineValue<T extends object, K extends keyof T & string>(
  target: T,
  property: K,
  value: T[K],
) {
  Object.defineProperty(target, property, { configurable: true, value });
  cleanups.push(() => Reflect.deleteProperty(target, property));
}

function attach<T extends HTMLElement>(element: T): T {
  document.body.append(element);
  cleanups.push(() => element.remove());
  return element;
}

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

describe('findOverlayScrollContainer', () => {
  it('UIC-OVERLAY-POSITION-3.2 finds the nearest scrolling ancestor, passing over skipped ones', () => {
    const host = attach(document.createElement('div'));
    const strip = document.createElement('div');
    const trigger = document.createElement('button');
    host.append(strip);
    strip.append(trigger);
    host.style.overflowY = 'auto';
    strip.style.overflowX = 'auto';
    defineValue(host, 'clientHeight', 600);
    defineValue(host, 'scrollHeight', 2000);
    defineValue(strip, 'clientWidth', 300);
    defineValue(strip, 'scrollWidth', 400);

    expect(findOverlayScrollContainer(trigger)).toBe(strip);
    expect(findOverlayScrollContainer(trigger, { skip: (element) => element === strip })).toBe(
      host,
    );
    defineValue(host, 'scrollHeight', 600);
    expect(findOverlayScrollContainer(trigger, { skip: (element) => element === strip })).toBe(
      null,
    );
    expect(findOverlayScrollContainer(null)).toBe(null);
  });

  it('UIC-OVERLAY-POSITION-3.2 finds the scroller of a shadow tree through its slot and its host', () => {
    const host = attach(document.createElement('div'));
    const scroller = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(scroller);
    scroller.style.overflowY = 'auto';
    defineValue(scroller, 'scrollHeight', 400);
    defineValue(scroller, 'clientHeight', 100);
    scroller.append(document.createElement('slot'));
    const slotted = document.createElement('div');
    host.append(slotted);
    expect(findOverlayScrollContainer(slotted)).toBe(scroller);
    const nested = document.createElement('i');
    slotted.attachShadow({ mode: 'open' }).append(nested);
    expect(findOverlayScrollContainer(nested)).toBe(scroller);
  });
});
