// Element boxes read in the page and sent back as plain numbers (a DOMRect does not survive the
// trip, and its `toJSON` is untyped).
import type { Locator } from '@playwright/test';

/** An element's border box in viewport coordinates, as `getBoundingClientRect` reports it. */
export interface ViewportBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** The box of the one element the locator matches. */
export function viewportBox(locator: Locator): Promise<ViewportBox> {
  return locator.evaluate((node) => {
    const { x, y, width, height, top, right, bottom, left } = node.getBoundingClientRect();
    return { x, y, width, height, top, right, bottom, left };
  });
}

/** The boxes of every element the locator matches, in document order. */
export function viewportBoxes(locator: Locator): Promise<ViewportBox[]> {
  return locator.evaluateAll((nodes) =>
    nodes.map((node) => {
      const { x, y, width, height, top, right, bottom, left } = node.getBoundingClientRect();
      return { x, y, width, height, top, right, bottom, left };
    }),
  );
}
