// Element boxes read in the page and sent back as plain numbers (a DOMRect does not survive the
// trip, and its `toJSON` is untyped).
import type { Locator, Page } from '@playwright/test';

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

/** The bounding box of the element, which waits for it and fails when it is not drawn. */
export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${locator.toString()} is not drawn, so it has no box`);
  return box;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Presses at `from`, moves to `to` in a straight line of `steps` moves and lets go. */
export async function drag(page: Page, from: Point, to: Point, steps = 1) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
}

/**
 * Where the first and last characters of `text`'s first occurrence inside `root` are drawn, from
 * the left: left to right text draws the first one further left.
 */
export function characterLefts(
  root: Element,
  text: string,
): { first: number; last: number } | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let whole = '';
  const nodes: Array<{ node: Text; start: number }> = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) {
      nodes.push({ node, start: whole.length });
      whole += node.data;
    }
  }
  const at = whole.indexOf(text);
  if (at < 0) return null;
  const leftOf = (offset: number) => {
    const holder = nodes.findLast((entry) => entry.start <= offset);
    if (!holder) return Number.NaN;
    const range = document.createRange();
    range.setStart(holder.node, offset - holder.start);
    range.setEnd(holder.node, offset - holder.start + 1);
    return range.getBoundingClientRect().left;
  };
  return { first: leftOf(at), last: leftOf(at + text.length - 1) };
}
