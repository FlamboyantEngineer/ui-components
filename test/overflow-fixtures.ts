import { vi } from 'vitest';
import { boxRect } from './rects.js';

/** Every element is ten pixels per character of text; a row's room comes from `data-room`. */
export function stubTextLayout(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const width = (this.textContent ?? '').length * 10;
    return boxRect({ top: 0, left: 0, width, height: 20 });
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return Number(this.dataset.room ?? 0);
  });
}
