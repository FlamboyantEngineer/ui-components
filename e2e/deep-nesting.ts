import type { Page } from '@playwright/test';
import { expect, labDemo } from './fixtures.js';

/** Loads a lab's deeply nested input and expects its text drawn within the depth limit. */
export async function expectDeepNestingDrawn(page: Page, load: string, text: string) {
  const demo = labDemo(page, 'deep-nesting');
  await demo.getByRole('button', { name: load }).click();
  const region = demo.getByRole('region', { name: 'Large input' });
  await expect(region).toContainText(text);
  const depth = await region.evaluate((root) => {
    let deepest = 0;
    const pending: Array<[Element, number]> = [[root, 0]];
    for (let next = pending.pop(); next; next = pending.pop()) {
      deepest = Math.max(deepest, next[1]);
      for (const child of next[0].children) pending.push([child, next[1] + 1]);
    }
    return deepest;
  });
  expect(depth).toBeLessThanOrEqual(260);
}
