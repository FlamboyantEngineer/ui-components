import { expect, labTest } from './fixtures.js';

const test = labTest('status-dot');

/** The height of a box's middle. */
function middle(rect: { y: number; height: number } | null): number {
  return rect ? rect.y + rect.height / 2 : 0;
}

test.describe('Status dot', () => {
  test('UIC-STATUS-DOT-1.2 draws a 6 pixel round dot in its tone, level with the words beside it', async ({
    page,
  }) => {
    const dot = page.getByRole('img', { name: 'Unsaved changes' });
    const box = await dot.boundingBox();
    expect(box?.width).toBe(6);
    expect(box?.height).toBe(6);
    await expect(dot).toHaveCSS('border-radius', /px|%/u);
    const text = await page
      .locator('[data-lab-demo="beside-text"]')
      .getByText('report-draft.md')
      .boundingBox();
    expect(Math.abs(middle(box) - middle(text))).toBeLessThanOrEqual(2);
    const danger = page.getByRole('img', { name: 'danger status' });
    const warning = page.getByRole('img', { name: 'warning status' });
    const colors = await Promise.all(
      [danger, warning].map((one) =>
        one.evaluate((element) => getComputedStyle(element).backgroundColor),
      ),
    );
    expect(colors[0]).not.toBe(colors[1]);
    expect(colors[0]).not.toBe('rgba(0, 0, 0, 0)');
  });
});
