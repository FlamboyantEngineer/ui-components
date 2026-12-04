import { vi } from 'vitest';

/**
 * Gives every element a client size, as a browser would, so a virtualized collection in jsdom
 * (which lays nothing out) draws the items that fit. The vitest config restores it after each test.
 */
export function stubElementSize(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
}
