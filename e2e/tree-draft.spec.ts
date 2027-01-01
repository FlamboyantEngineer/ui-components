import { expect, labTest } from './fixtures.js';

const test = labTest('tree', { section: 'New items' });

test.describe('Tree new items', () => {
  test('UIC-TREE-10.1 UIC-TREE-10.2 UIC-TREE-10.3 starts a draft from a row menu and creates the note', async ({
    page,
    lab,
  }) => {
    const demo = page.locator('[data-lab-demo="draft"]');
    const tree = demo.getByRole('treegrid', { name: 'Notes' });
    await tree.getByRole('row', { name: 'Reading' }).focus();
    await page.keyboard.press('Shift+F10');
    await page.getByRole('menuitem', { name: 'New note here' }).press('Enter');
    // The menu gives the focus back to its row as it closes; the field keeps it.
    const field = tree.getByRole('textbox', { name: 'Note name' });
    await expect(field).toBeFocused();
    const rows = tree.getByRole('row');
    await expect(rows.nth(1)).toHaveAccessibleName('Reading');
    await expect(rows.nth(2)).toHaveAttribute('data-draft', 'true');
    await expect(rows.nth(3)).toHaveAccessibleName('Novels');
    await lab.expectAccessible();
    await page.keyboard.type('Poems');
    await page.keyboard.press('Enter');
    await expect(demo.locator('[data-lab-output="draft"]')).toHaveText('Created Poems');
    await expect(tree.getByRole('row', { name: 'Reading' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(tree.getByRole('row', { name: 'Poems' })).toBeFocused();
  });

  test('UIC-TREE-10.2 UIC-TREE-10.3 opens and scrolls a virtualized tree to the draft, and Escape drops it', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="draft-virtual"]');
    await demo.getByRole('button', { name: 'New note on Shelf 48' }).click();
    const field = demo.getByRole('textbox', { name: 'Note name' });
    await expect(field).toBeFocused();
    await expect(field).toBeInViewport();
    await expect(demo.getByRole('row', { name: 'Shelf 48' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    await expect(demo.getByRole('row', { name: 'Shelf 48' })).toBeFocused();
  });

  test('UIC-TREE-10.2 UIC-TREE-10.4 keeps the focus a pointer menu gives back, and shows a refused name', async ({
    page,
  }) => {
    const demo = page.locator('[data-lab-demo="draft"]');
    await demo.getByRole('row', { name: 'Garden' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'New note here' }).click();
    const field = demo.getByRole('textbox', { name: 'Note name' });
    await expect(field).toBeFocused();
    await page.keyboard.type('Novels');
    await page.keyboard.press('Enter');
    await expect(demo.getByRole('alert')).toHaveText('A note named Novels exists');
    await expect(field).toBeFocused();
    await page.keyboard.type('!');
    await expect(demo.getByRole('alert')).toHaveCount(0);
  });
});
