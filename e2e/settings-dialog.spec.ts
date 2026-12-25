import type { Locator, Page } from '@playwright/test';
import { expect, labTest, matrixCell } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('settings-dialog');

function view(page: Page, cell: string): Locator {
  return matrixCell(page, cell).locator('.ui-settings-view');
}

test.describe('Settings Dialog lab', () => {
  test('UIC-SETTINGS-DIALOG-1.3 UIC-SETTINGS-DIALOG-1.4 UIC-SETTINGS-DIALOG-2.2 UIC-SETTINGS-DIALOG-5.2 draws every state', async ({
    page,
  }) => {
    const states = { page: 'page', nested: 'page', custom: 'page', results: 'results' } as const;
    for (const [state, value] of Object.entries(states)) {
      await expect(view(page, `state=${state} width=wide`)).toHaveAttribute('data-state', value);
    }
    await expect(view(page, 'state=no-results width=wide')).toHaveAttribute(
      'data-state',
      'no-results',
    );
    const custom = view(page, 'state=custom width=wide');
    await expect(
      custom.getByText('Data you share stays in your workspace.', { exact: false }),
    ).toBeVisible();
    await expect(custom.getByRole('button', { name: 'Export' })).toBeVisible();
    const results = view(page, 'state=results width=wide');
    await expect(results.getByRole('group', { name: 'Appearance › Accessibility' })).toBeVisible();
    await expect(results.locator('mark')).toHaveText('motion');
  });

  test('UIC-SETTINGS-DIALOG-5.1 puts the tree beside the page when wide', async ({ page }) => {
    const wide = view(page, 'state=page width=wide');
    const nav = await boxOf(wide.locator('.ui-settings-view__nav'));
    const pageArea = await boxOf(wide.locator('.ui-settings-view__page'));
    expect(nav.x + nav.width).toBeLessThanOrEqual(pageArea.x + 1);
    await expect(wide.getByRole('button', { name: 'Back' })).toBeHidden();
    const theme = wide.locator('[data-setting="theme"]');
    const label = await boxOf(theme.locator('.ui-property-row__label'));
    const control = await boxOf(theme.locator('.ui-property-row__control'));
    expect(control.x).toBeGreaterThan(label.x + label.width);
  });

  test('UIC-SETTINGS-DIALOG-1.3 ends every control at the right edge of its row', async ({
    page,
  }) => {
    const wide = view(page, 'state=page width=wide');
    const end = async (selector: string) => {
      const box = await boxOf(wide.locator(selector));
      return Math.round(box.x + box.width);
    };
    const edge = await end('[data-setting="theme"] .ui-segmented-choice');
    expect(await end('[data-setting="density"] .ui-select-field__trigger')).toBe(edge);
  });

  test('UIC-SETTINGS-DIALOG-1.2 shows another section from its top', async ({ page }) => {
    const wide = view(page, 'state=page width=wide');
    // Long pages: the lab's own fit the view.
    await page.addStyleTag({ content: '.ui-settings-view__page-body { min-height: 1500px; }' });
    const area = wide.locator('.ui-settings-view__page');
    await area.evaluate((node) => {
      node.scrollTop = 700;
    });
    await wide.getByRole('row', { name: 'Privacy' }).click();
    await expect(wide.getByRole('heading', { name: 'Privacy' })).toBeVisible();
    await expect(area).toHaveJSProperty('scrollTop', 0);
  });

  test('UIC-SETTINGS-DIALOG-5.1 shows one part at a time when narrow', async ({ page }) => {
    const narrow = view(page, 'state=page width=narrow');
    await expect(narrow.locator('.ui-settings-view__page')).toBeHidden();
    await narrow.getByRole('row', { name: 'Notifications' }).click();
    await expect(narrow).toHaveAttribute('data-pane', 'page');
    await expect(narrow.locator('.ui-settings-view__nav')).toBeHidden();
    await expect(narrow.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await narrow.getByRole('button', { name: 'Back' }).click();
    await expect(narrow.getByRole('row', { name: 'Notifications' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(narrow.getByRole('heading', { name: 'Notifications' })).toBeFocused();
  });

  test('UIC-SETTINGS-DIALOG-5.1 keeps the focus ring of a narrow page’s heading off its neighbours', async ({
    page,
  }) => {
    const narrow = view(page, 'state=page width=narrow');
    await narrow.getByRole('row', { name: 'Account' }).focus();
    await page.keyboard.press('Enter');
    const heading = narrow.getByRole('heading', { name: 'Account' });
    await expect(heading).toBeFocused();
    const ring = await heading.evaluate((element) => {
      const style = getComputedStyle(element);
      const reach = Number.parseFloat(style.outlineWidth) + Number.parseFloat(style.outlineOffset);
      const box = element.getBoundingClientRect();
      return { reach, top: box.top - reach, bottom: box.bottom + reach };
    });
    expect(ring.reach).toBeGreaterThan(0);
    const back = await narrow
      .getByRole('button', { name: 'Back' })
      .evaluate((element) => element.getBoundingClientRect().bottom);
    const description = await narrow
      .locator('.ui-settings-view__page-description')
      .evaluate((element) => element.getBoundingClientRect().top);
    expect(ring.top).toBeGreaterThan(back);
    expect(ring.bottom).toBeLessThanOrEqual(description);
  });

  test('UIC-SETTINGS-DIALOG-1.2 UIC-SETTINGS-DIALOG-2.1 UIC-SETTINGS-DIALOG-4.1 opens, searches and applies at once', async ({
    page,
  }) => {
    const area = page.locator('[data-lab-case="dialog-immediate"]');
    await area.getByRole('button', { name: 'Open settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('row', { name: 'Editor' }).click();
    await expect(dialog.getByRole('heading', { name: 'Editor' })).toBeVisible();
    await dialog.getByRole('searchbox', { name: 'Search settings' }).fill('digest');
    await dialog.locator('[data-setting="emailDigest"] .ui-switch').click();
    await expect(area.locator('[data-lab-output="values-immediate"]')).toContainText(
      'emailDigest=false',
    );
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('UIC-SETTINGS-DIALOG-4.2 saves a draft, and asks before dropping one', async ({ page }) => {
    const area = page.locator('[data-lab-case="dialog-save"]');
    const output = area.locator('[data-lab-output="values-save"]');
    await area.getByRole('button', { name: 'Open settings (save mode)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByRole('row', { name: 'Usage' }).click();
    await dialog.locator('[data-setting="shareUsage"] .ui-switch').click();
    await expect(output).toContainText('shareUsage=false');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    const ask = page.getByRole('alertdialog', { name: 'Unsaved changes' });
    await ask.getByRole('button', { name: 'Stay' }).click();
    await expect(ask).toBeHidden();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await expect(output).toContainText('shareUsage=true');
    await expect(area.locator('[data-lab-output="saves"]')).toHaveText('1');
  });

  test('UIC-SETTINGS-DIALOG-4.3 shows a refused Save on its page, whose heading takes focus', async ({
    page,
  }) => {
    const area = page.locator('[data-lab-case="dialog-save"]');
    await area.getByRole('button', { name: 'Open settings (save mode)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await dialog.getByRole('row', { name: 'Notifications' }).click();
    await dialog.locator('[data-setting="emailDigest"] .ui-switch').click();
    await dialog.getByRole('row', { name: 'Usage' }).click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Turn the digest on first.');
    await expect(dialog.getByRole('heading', { name: 'Notifications' })).toBeFocused();
  });
});
