import { expect, test } from './fixtures.js';

test.describe('Comment Thread images', () => {
  test('UIC-COMMENT-THREAD-3.6 lays out an agent comment and opens its images', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread');
    const thread = page.locator('[data-lab-thread="images"]');
    const full = thread.locator('.ui-comment-text__image[data-size="full"]');
    await expect(full).toHaveAttribute('data-placement', 'block');
    const row = thread.locator('.ui-comment-text__images[data-count="2"]');
    await expect(row.getByRole('button')).toHaveCount(2);
    const symbol = thread.getByRole('button', { name: 'View image: Valve symbol' });
    await expect(
      thread.locator('.ui-comment-text__image[data-placement="inline"]', {
        has: page.getByRole('button', { name: 'View image: Valve symbol' }),
      }),
    ).toHaveCount(1);
    const box = (await symbol.boundingBox()) ?? { height: 0 };
    expect(box.height).toBeLessThan(32);

    await thread.getByRole('button', { name: 'View image: Weekly harvest chart' }).click();
    const viewer = page.getByRole('dialog');
    await expect(viewer.getByRole('img', { name: 'Weekly harvest chart' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
  });

  test('UIC-COMMENT-THREAD-3.6 shows descriptions without a host and for lost images', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread');
    const demo = page.locator('[data-lab-demo="image-text"]');
    await expect(demo.locator('dd').first()).toContainText('Flow diagram, page 4');
    await expect(demo.locator('dd').first().getByRole('img')).toHaveCount(0);
    await expect(demo.locator('.ui-comment-text__image[data-missing]')).toContainText('Lost scan');
  });

  test('UIC-COMMENT-THREAD-3.6 shows the description of an image that does not load', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread');
    const demo = page.locator('[data-lab-demo="image-damaged"]');
    // Images load only near the viewport.
    await demo.scrollIntoViewIfNeeded();
    await expect(demo.locator('.ui-comment-text__image[data-missing]')).toHaveText('Damaged scan');
    await expect(demo.getByRole('button')).toHaveCount(1);
  });

  test('UIC-COMMENT-COMPOSER-2.6 opens the image menu of an unused reply box on the first press', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread');
    const thread = page.locator('[data-lab-thread="images"]');
    await thread.getByRole('button', { name: 'Add image' }).click();
    await page.getByRole('menuitem', { name: 'Choose image' }).click();
    await expect(
      thread.getByRole('textbox').getByRole('img', { name: 'Weekly harvest chart' }),
    ).toBeVisible();
  });

  test('UIC-COMMENT-COMPOSER-2.6 takes an image dropped on an unused reply box', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-thread');
    const box = page.locator('[data-lab-thread="images"]').getByRole('textbox');
    const areLeft = await box.evaluate((element) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([new Uint8Array([1])], 'shot.png', { type: 'image/png' }));
      const init = { dataTransfer, bubbles: true, cancelable: true };
      return ['dragover', 'drop'].map((type) => element.dispatchEvent(new DragEvent(type, init)));
    });
    expect(areLeft).toEqual([false, false]);
    await expect(box.locator('.ui-comment-composer__image')).toHaveCount(1);
  });
});
