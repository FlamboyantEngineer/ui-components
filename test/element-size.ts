import { vi } from 'vitest';
import { stubReportedSize } from './observers.js';
import { boxRect } from './rects.js';

/**
 * Gives every element a client size, as a browser would, so a virtualized collection in jsdom
 * (which lays nothing out) draws the items that fit. The vitest config restores it after each test.
 */
export function stubElementSize(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
}

/** Gives every element a client size and reports it to every size observer, as a browser would. */
export function stubViewportSize(width: number, height: number) {
  stubElementSize(width, height);
  stubReportedSize({ width, height });
}

const sizeProperties = [
  'clientWidth',
  'clientHeight',
  'offsetWidth',
  'offsetHeight',
  'scrollWidth',
  'scrollHeight',
] as const;

/** A length in pixels, or how to measure it each time it is read. */
type Length = number | ((element: HTMLElement) => number);

/** What elements measure; `width` and `height` are those of `getBoundingClientRect`. */
type Sizes = Partial<Record<(typeof sizeProperties)[number] | 'width' | 'height', Length>>;

/**
 * Gives the elements matching each selector the sizes stated for it; the first selector that states
 * a size wins. Of the measures named at all, every other element has 0; the rest stay jsdom's own.
 */
export function stubSizes(sizes: Record<string, Sizes>) {
  const measure = (element: HTMLElement, name: keyof Sizes) => {
    const stated = Object.entries(sizes).find(
      ([selector, size]) => size[name] !== undefined && element.matches(selector),
    );
    const length = stated?.[1][name] ?? 0;
    return typeof length === 'function' ? length(element) : length;
  };
  const isStated = (name: keyof Sizes) => Object.values(sizes).some((size) => name in size);
  for (const name of sizeProperties.filter(isStated)) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return measure(this, name);
    });
  }
  if (!isStated('width') && !isStated('height')) return;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return boxRect({ width: measure(this, 'width'), height: measure(this, 'height') });
  });
}
