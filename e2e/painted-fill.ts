import type { Locator } from '@playwright/test';

/** Red, green and blue, 0 to 255. */
export type PaintedColor = readonly [red: number, green: number, blue: number];

/**
 * The color an element's fill gives the page: its background laid over those of the elements around
 * it, so a see-through fill reads as the reader sees it. Pseudo elements and siblings do not count.
 */
export function paintedFill(locator: Locator): Promise<PaintedColor> {
  return locator.evaluate((element) => {
    const context = new OffscreenCanvas(1, 1).getContext('2d');
    if (!context) throw new Error('This browser draws no canvas');
    const fills: string[] = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      fills.unshift(getComputedStyle(node).backgroundColor);
    }
    for (const fill of ['Canvas', ...fills]) {
      context.fillStyle = fill;
      context.fillRect(0, 0, 1, 1);
    }
    const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
    return [red, green, blue];
  });
}

/** How far apart two colors are: the largest difference of one channel. */
export function colorDistance(left: PaintedColor, right: PaintedColor): number {
  return Math.max(...left.map((channel, index) => Math.abs(channel - (right[index] ?? 0))));
}
