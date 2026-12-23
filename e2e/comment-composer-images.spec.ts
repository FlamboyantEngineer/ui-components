import { expect, test } from './fixtures.js';

/** A one-pixel PNG, as a file the chooser or the clipboard hands over. */
const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('Comment Composer images', () => {
  test('UIC-COMMENT-COMPOSER-3.2 UIC-COMMENT-COMPOSER-3.3 adds chosen and uploaded images on their own lines', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-composer');
    const section = page.locator('[data-lab-section="Images"]');
    const box = section.getByRole('textbox', { name: 'Comment' });
    await box.click();
    await page.keyboard.type('Look at these');
    await section.getByRole('button', { name: 'Add image' }).click();
    await page.getByRole('menuitem', { name: 'Choose image' }).click();
    await expect(box.getByRole('img', { name: 'Weekly harvest chart' })).toBeVisible();
    await page.keyboard.type('Thanks');

    await section.getByRole('button', { name: 'Add image' }).click();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: 'Upload image' }).click(),
    ]);
    await chooser.setFiles([{ name: 'shot.png', mimeType: 'image/png', buffer: pixel }]);
    const send = section.getByRole('button', { name: 'Comment', exact: true });
    await expect(box.getByRole('progressbar', { name: 'Uploading image' })).toBeVisible();
    await expect(send).toBeDisabled();
    await expect(box.getByRole('progressbar')).toHaveCount(0);
    await send.click();
    await expect(section.locator('[data-lab-output="images"] li')).toHaveText(
      [
        'Look at these\n![Flow diagram, page 4](asset:flow) ![Weekly harvest chart](asset:chart)\nThanks\n![](asset:upload-1)',
      ].map((text) => text),
    );
  });

  test('UIC-COMMENT-COMPOSER-3.3 UIC-COMMENT-COMPOSER-3.4 retries a failed upload and resizes an image', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-composer');
    const section = page.locator('[data-lab-section="Images without a picker"]');
    const box = section.getByRole('textbox', { name: 'Comment' });
    await expect(box.getByRole('img', { name: 'Valve symbol' })).toBeVisible();
    await expect(box.locator('.ui-comment-composer__image[data-status="missing"]')).toHaveText([
      'Lost scan',
      'Damaged scan',
    ]);
    await box.click();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      section.getByRole('button', { name: 'Add image' }).click(),
    ]);
    await chooser.setFiles([{ name: 'fail.png', mimeType: 'image/png', buffer: pixel }]);
    const failed = box.locator('.ui-comment-composer__image[data-status="failed"]');
    await expect(failed.getByRole('button', { name: 'Retry' })).toBeVisible();

    await failed.getByRole('button', { name: 'Image options' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Small' }).click();
    await expect(failed).toHaveAttribute('data-size', 'small');
    await failed.getByRole('button', { name: 'Image options' }).click();
    await page.getByRole('menuitem', { name: 'Remove image' }).click();
    await expect(failed).toHaveCount(0);
    await expect(section.getByRole('button', { name: 'Comment', exact: true })).toBeEnabled();
  });

  test('UIC-COMMENT-COMPOSER-3.2 uploads a pasted image', async ({ page, lab }) => {
    await lab.open('comment-composer');
    const section = page.locator('[data-lab-section="Images"]');
    const box = section.getByRole('textbox', { name: 'Comment' });
    await box.click();
    await page.keyboard.type('Before');
    await box.evaluate(
      (element, bytes) => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(bytes)], 'paste.png', { type: 'image/png' }));
        element.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
        );
      },
      [...pixel],
    );
    await expect(box.locator('.ui-comment-composer__image')).toHaveCount(1);
    await expect(box.getByRole('progressbar')).toHaveCount(0);
    await section.getByRole('button', { name: 'Comment', exact: true }).click();
    await expect(section.locator('[data-lab-output="images"] li')).toHaveText([
      /^Before\n!\[\]\(asset:upload-\d+\)\n?$/,
    ]);
  });

  test('UIC-COMMENT-COMPOSER-3.5 shows the description of an image that does not load', async ({
    page,
    lab,
  }) => {
    await lab.open('comment-composer');
    const box = page
      .locator('[data-lab-section="Images without a picker"]')
      .getByRole('textbox', { name: 'Comment' });
    const missing = box.locator('.ui-comment-composer__image[data-status="missing"]');
    await expect(missing).toHaveText(['Lost scan', 'Damaged scan']);
    await expect(box.getByRole('img', { name: 'Valve symbol' })).toBeVisible();
  });
});
