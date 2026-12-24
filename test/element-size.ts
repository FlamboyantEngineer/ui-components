import { vi } from 'vitest';
import { stubReportedSize } from './observers.js';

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
