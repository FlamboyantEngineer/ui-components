import { expect, test } from './fixtures.js';

test.describe('Table context menu', () => {
  test('UIC-TABLE-20.1 UIC-TABLE-20.2 opens one menu for a row, the header and the focused row', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Context menu' });
    const demo = page.locator('[data-lab-table-menu]');
    const review = demo.getByRole('row', { name: /Review the notes/ });
    await review.getByText('Lin').click({ button: 'right' });
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem').first()).toHaveText('Open “Review the notes”');
    await expect(review).toHaveAttribute('aria-selected', 'false');
    await lab.expectAccessible();
    await menu.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(demo.getByRole('row', { name: /Review the notes/ })).toHaveCount(0);
    await expect(demo.getByText('Chosen: delete Review the notes')).toBeVisible();
    await demo.getByRole('columnheader', { name: 'Owner' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Add a task' }).click();
    await expect(demo.getByRole('row', { name: /New task/ })).toHaveCount(1);
    // The keys open it below the focused cell and give the focus back.
    const cell = demo.getByRole('row', { name: /Plan the week/ }).getByText('Ada');
    await cell.click();
    const focused = await page.evaluateHandle(() => document.activeElement);
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menuitem', { name: 'Open “Plan the week”' })).toBeFocused();
    const opened = await page.getByRole('menu').boundingBox();
    const row = await demo.getByRole('row', { name: /Plan the week/ }).boundingBox();
    expect(opened && row && opened.y).toBeGreaterThanOrEqual(
      (row?.y ?? 0) + (row?.height ?? 0) - 1,
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect
      .poll(() => page.evaluate((node) => document.activeElement === node, focused))
      .toBe(true);
  });
});
