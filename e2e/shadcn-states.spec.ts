import type { Locator } from '@playwright/test';
import { expect, labDemo, labSection, test } from './fixtures.js';
import { boxOf } from './rects.js';

const themes = ['light', 'dark'] as const;

function readFill(bar: Locator) {
  return bar
    .locator('.ui-progress-bar__fill, .ui-meter__fill')
    .first()
    .evaluate((fill) => getComputedStyle(fill).backgroundColor);
}

test.describe('shadcn/ui stylesheet states', () => {
  for (const theme of themes) {
    test(`UIC-LABS-3.11 UIC-PROGRESS-BAR-1.8 keeps each tone of a bar and a meter apart in ${theme}`, async ({
      page,
      lab,
    }) => {
      await lab.open('progress-bar', { stylesheet: 'shadcn', theme });
      for (const root of ['.ui-progress-bar', '.ui-meter']) {
        const linear = `${root}[data-shape="linear"]:not([data-complete])`;
        const fills = await Promise.all(
          ['success', 'warning', 'danger'].map((tone) =>
            readFill(page.locator(`${linear}[data-tone="${tone}"]`).first()),
          ),
        );
        const neutral = await readFill(
          page
            .locator(
              `${linear}:not([data-tone="success"], [data-tone="warning"], [data-tone="danger"])`,
            )
            .first(),
        );
        expect(new Set([...fills, neutral]).size).toBe(4);
      }
    });
  }

  test('UIC-LABS-3.11 keeps the cross of a media viewer off its header actions', async ({
    page,
    lab,
  }) => {
    await lab.open('media-viewer', { stylesheet: 'shadcn' });
    await page.locator('[data-lab-open="photos-last"]').click();
    const header = page.locator('.ui-media-viewer .ui-dialog__header');
    const cross = await boxOf(header.locator('.ui-dialog__close'));
    const actions = await boxOf(header.locator('.ui-dialog__header-actions'));
    expect(actions.x + actions.width).toBeLessThanOrEqual(cross.x);
  });

  test('UIC-LABS-3.11 UIC-DIALOG-4.4 leaves a closing button with a label whole in the footer', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog', { stylesheet: 'shadcn', section: ['Composed dialogs', 'Sheets'] });
    for (const name of ['View delivery details', 'Open end sheet']) {
      await page.getByRole('button', { name }).click();
      const done = page.getByRole('button', { name: 'Done' });
      await expect(done).toBeVisible();
      const button = await boxOf(done);
      const footer = await boxOf(page.locator('.ui-dialog__footer'));
      expect(button.y).toBeGreaterThanOrEqual(footer.y);
      expect(await done.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.ui-dialog')).toHaveCount(0);
    }
  });

  test('UIC-LABS-3.1 UIC-LABS-3.11 puts the cross of a dialog at the end of its title in both directions', async ({
    page,
    lab,
  }) => {
    await lab.open('dialog', { stylesheet: 'shadcn' });
    await labDemo(page, 'rtl').getByRole('button').first().click();
    const panel = await boxOf(page.locator('.ui-dialog__panel'));
    const cross = await boxOf(page.locator('.ui-dialog__header .ui-dialog__close'));
    const title = await boxOf(page.locator('.ui-dialog__title'));
    expect(cross.x - panel.x).toBe(8);
    expect(title.x).toBeGreaterThanOrEqual(cross.x + cross.width);
    await page.keyboard.press('Escape');
    await expect(page.locator('.ui-dialog')).toHaveCount(0);
    await labSection(page, 'Header, body and dismissal').getByRole('button').first().click();
    const wide = await boxOf(page.locator('.ui-dialog__panel'));
    const end = await boxOf(page.locator('.ui-dialog__header .ui-dialog__close'));
    expect(wide.x + wide.width - (end.x + end.width)).toBe(8);
  });
});
