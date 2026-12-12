import { expect, test } from './fixtures.js';

test('UIC-TREE-3.8 UIC-TREE-3.9 activates and opens menus on a virtualized row', async ({
  page,
  lab,
}) => {
  await lab.open('tree');
  const area = page.locator('[data-lab-demo="item-actions"]');
  const tree = area.getByRole('treegrid');
  const action = area.locator('[data-lab-output="action"]');
  const first = tree.getByRole('row', { name: 'Guides' });
  await first.click();
  await expect(first).toHaveAttribute('aria-selected', 'true');
  await expect(action).toHaveText('None');
  await first.press('Enter');
  await expect(action).toHaveText('Opened Guides');
  await first.press('End');
  const last = tree.getByRole('row', { name: 'Volume 120' });
  await expect(last).toBeFocused();
  await last.dblclick();
  await expect(action).toHaveText('Opened Volume 120');
  await expect(area.locator('[data-lab-output="double"]')).toHaveText('Volume 120');
  await last.click({ button: 'right' });
  const details = page.getByRole('menuitem', { name: 'Details for Volume 120' });
  await expect(details).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(last).toBeFocused();
  await last.press('Shift+F10');
  // The menu can still be settling into place when it opens, so a pointer click may land on the
  // item beside Details; activate the focused item from the keyboard instead.
  await expect(details).toBeFocused();
  await details.press('Enter');
  await expect(action).toHaveText('details for Volume 120');
  await expect(last).toBeFocused();
  await lab.expectAccessible('[data-lab-demo="item-actions"]');
});

test('UIC-TREE-2.5 refreshes a loaded branch on expansion and by handle, retaining selection', async ({
  page,
  lab,
}) => {
  await lab.open('tree');
  const area = page.locator('[data-lab-demo="refresh-branches"]');
  const list = (n: number) => area.getByRole('row', { name: `Plants list ${n}` });
  await area.getByRole('button', { name: 'Expand Plants' }).click();
  await expect(area.locator('[data-lab-output="request"]')).toHaveText('Plants (expand)');
  await list(2).click();
  await area.getByRole('button', { name: 'Refresh Plants' }).click();
  await expect(area.locator('[data-lab-output="request"]')).toHaveText('Plants (reload)');
  await expect(list(3)).toHaveAttribute('aria-selected', 'true');
  await area.getByRole('button', { name: 'Refresh open branches' }).click();
  await expect(list(4)).toHaveAttribute('aria-selected', 'true');
  await lab.expectAccessible('[data-lab-demo="refresh-branches"]');
});
