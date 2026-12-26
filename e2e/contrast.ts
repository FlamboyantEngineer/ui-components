import type { Locator } from '@playwright/test';

/**
 * The contrast of `property`, a computed color of `element`, with `ground`, as the reader sees both:
 * each is painted over the page's canvas, so a translucent color counts as what it mixes to.
 */
export function contrastWith(
  element: Locator,
  property: 'color' | 'border-top-color',
  ground: 'canvas' | 'fill',
): Promise<number> {
  return element.evaluate(
    (node, [name, under]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('no canvas to read colors with');
      const paint = (color: string) => {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        const [red = 0, green = 0, blue = 0] = Array.from(
          context.getImageData(0, 0, 1, 1).data,
          (value) => {
            const channel = value / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          },
        );
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
      const style = getComputedStyle(node);
      let back = paint(getComputedStyle(document.documentElement).backgroundColor);
      if (under === 'fill') back = paint(style.backgroundColor);
      const front = paint(style.getPropertyValue(name));
      return (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05);
    },
    [property, ground] as const,
  );
}
