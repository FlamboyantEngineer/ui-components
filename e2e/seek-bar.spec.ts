import { expect, labTest } from './fixtures.js';

const test = labTest('seek-bar');

test.describe('Seek bar', () => {
  test('UIC-SEEK-BAR-1.1 puts the position where the track is clicked and follows a drag', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="player"]');
    const slider = demo.getByRole('slider', { name: 'Playback position' });
    const track = demo.locator('.ui-seek-bar__track');
    const box = await track.boundingBox();
    if (!box) throw new Error('No track');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(slider).toHaveValue(/^9[23]$/u);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 40, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    await expect(slider).toHaveValue('185');
    await expect(demo.locator('.ui-seek-bar__value')).toHaveText('3:05 of 3:05');
    await expect(demo.getByText('Seek ended at')).toBeVisible();
  });

  test('UIC-SEEK-BAR-1.4 draws its track and thumb by size, tall enough to press, and dims a still bar', async ({
    page,
  }) => {
    const sizes = page.locator('[data-lab-demo="sizes"]');
    const heights: number[] = [];
    const thumbs: number[] = [];
    for (const size of ['sm', 'md', 'lg']) {
      const bar = sizes.locator('.ui-seek-bar', {
        has: page.getByRole('slider', { name: `Size ${size}` }),
      });
      heights.push((await bar.locator('.ui-seek-bar__track').boundingBox())?.height ?? 0);
      thumbs.push((await bar.locator('.ui-seek-bar__thumb').boundingBox())?.width ?? 0);
    }
    expect(thumbs).toEqual([10, 14, 16]);
    expect(heights[0]).toBeLessThan(heights[1] ?? 0);
    expect(heights[1]).toBeLessThan(heights[2] ?? 0);
    const disabled = sizes.locator('.ui-seek-bar[data-disabled]');
    await expect(disabled).toHaveCount(2);
    await expect(disabled.first()).toHaveCSS('opacity', /^0\./u);
    await sizes.getByRole('slider', { name: 'Size md' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(sizes.locator('.ui-seek-bar__thumb[data-focus-visible]')).toHaveCount(1);
  });
});
