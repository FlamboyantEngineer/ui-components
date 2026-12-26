import { expect, test } from './fixtures.js';

test('UIC-TREE-3.8 UIC-TREE-3.9 activates and opens menus on a virtualized row', async ({
  page,
  lab,
}) => {
  await lab.open('tree', { section: 'Item actions and context menus on virtualized rows' });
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
  await lab.open('tree', { section: 'Refreshing branches' });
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

test('UIC-TREE-3.10 keeps focus in the tree when Collapse all hides the row', async ({
  page,
  lab,
}) => {
  await lab.open('tree', { section: 'Expand all and Collapse all' });
  const tree = page.locator('[data-lab-demo="expansion-menu"]').getByRole('treegrid');
  await tree.getByRole('row', { name: 'Notes' }).press('Shift+F10');
  const menu = page.getByRole('menu');
  await menu.getByRole('menuitem', { name: 'Expand all' }).press('Enter');
  await tree.getByRole('row', { name: 'Harbor' }).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Collapse all' }).press('Enter');
  await expect(tree.getByRole('row')).toHaveCount(3);
  await expect(tree.getByRole('row', { name: 'Stories' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(tree.getByRole('row', { name: 'Reference' })).toBeFocused();
});

test('UIC-TREE-3.10 expands and collapses every branch from a row menu', async ({ page, lab }) => {
  await lab.open('tree', { section: 'Expand all and Collapse all' });
  const area = page.locator('[data-lab-demo="expansion-menu"]');
  const tree = area.getByRole('treegrid');
  const expanded = area.locator('[data-lab-output="expanded"]');
  const notes = tree.getByRole('row', { name: 'Notes' });
  await notes.click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(['Open Notes', 'Expand all', 'Collapse all']);
  await expect(menu.getByRole('menuitem', { name: 'Collapse all' })).toBeDisabled();
  await menu.getByRole('menuitem', { name: 'Expand all' }).press('Enter');
  await expect(tree.getByRole('row', { name: 'Harbor' })).toBeVisible();
  await expect(expanded).toHaveText('reference, manuals, stories, short');
  await expect(notes).toBeFocused();
  await notes.press('Shift+F10');
  await expect(menu.getByRole('menuitem', { name: 'Expand all' })).toBeDisabled();
  await menu.getByRole('menuitem', { name: 'Collapse all' }).press('Enter');
  await expect(tree.getByRole('row')).toHaveCount(3);
  await expect(expanded).toHaveText('None');
  await expect(notes).toBeFocused();
  await expect(area.locator('[data-lab-output="action"]')).toHaveText('None');
  await lab.expectAccessible('[data-lab-demo="expansion-menu"]');
});
