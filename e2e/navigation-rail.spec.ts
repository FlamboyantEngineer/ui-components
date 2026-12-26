import { cellSelector, expect, test } from './fixtures.js';
import { boxOf, drag } from './rects.js';

/** The top of the drawn capitals, below the top of their line. */
function readCapitalTop(node: Element): number {
  const range = document.createRange();
  range.selectNodeContents(node);
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return Number.NaN;
  context.font = getComputedStyle(node).font;
  const drawn = context.measureText(node.textContent);
  return (
    range.getBoundingClientRect().top + drawn.fontBoundingBoxAscent - drawn.actualBoundingBoxAscent
  );
}

const stateRail = (rail: string, width: string) =>
  `${cellSelector(`rail=${rail} width=${width}`)} .ui-navigation-rail`;

test.describe('Navigation Rail lab', () => {
  test('UIC-NAVIGATION-RAIL-1.4 keeps the last accepted width and collapse state on release', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const demo = page.locator('[data-lab-demo="handover"]');
    const rail = demo.getByRole('navigation', { name: 'Reading lists' });
    await rail.getByRole('separator').press('End');
    await expect(demo.locator('output')).toHaveText('Requested width of 400px');
    const collapse = rail.getByRole('button', { name: 'Collapse navigation' });
    await collapse.click();
    await expect(demo.locator('output')).toHaveText('Requested collapse');
    await demo.getByRole('switch', { name: 'Page controls the rail' }).press('Space');
    await expect(rail).toHaveCSS('--ui-navigation-rail-width', '286px');
    await expect(collapse).toBeVisible();
    await collapse.click();
    await expect(rail).toHaveAttribute('data-collapsed', 'true');
  });

  test('UIC-NAVIGATION-RAIL-1.1 UIC-NAVIGATION-RAIL-2.1 UIC-NAVIGATION-RAIL-2.2 renders sections of links with the current page', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const rail = page.getByRole('navigation', { name: 'Navigation, expanded, fixed' });
    await expect(rail.getByRole('list', { name: 'Pinned' })).toBeVisible();
    const inbox = rail.getByRole('link', { name: 'Inbox 4' });
    await expect(inbox).toHaveAttribute('aria-current', 'page');
    await expect(inbox).toHaveAccessibleDescription('4 unread');
    await expect(inbox).toHaveAttribute('href', '#inbox');
    await rail.getByRole('link', { name: 'Weekly menu' }).click();
    await expect(rail.getByRole('link', { name: 'Weekly menu' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(inbox).not.toHaveAttribute('aria-current');
  });

  test('UIC-NAVIGATION-RAIL-2.3 caps counts and hides zero', async ({ page, lab }) => {
    await lab.open('navigation-rail');
    const items = page.getByRole('navigation', { name: 'Items, expanded' });
    await expect(items.getByRole('link', { name: 'Market days 99+' })).toBeVisible();
    await expect(items.getByRole('link', { name: 'Shared lists 7' })).toHaveAccessibleDescription(
      '7 items',
    );
    const rail = page.getByRole('navigation', { name: 'Navigation, expanded, fixed' });
    await expect(rail.getByRole('link', { name: 'Alerts' }).locator('.ui-badge')).toHaveCount(0);
    const collapsed = page.getByRole('navigation', { name: 'Items, collapsed' });
    await expect(
      collapsed.getByRole('link', { name: 'Shared lists 7' }).locator('.ui-badge'),
    ).toHaveAttribute('data-placement', 'overlay');
  });

  test('UIC-NAVIGATION-RAIL-1.2 UIC-NAVIGATION-RAIL-2.4 collapses to icons with tooltips and initials', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const rail = page.locator(stateRail('expanded', 'fixed'));
    const wide = (await rail.boundingBox())?.width ?? 0;
    const toggle = rail.getByRole('button', { name: 'Collapse navigation' });
    const before = await toggle.boundingBox();
    await toggle.click();
    await expect(rail).toHaveAttribute('data-collapsed', 'true');
    await expect(rail.getByRole('button', { name: 'Expand navigation' })).toBeFocused();
    await expect.poll(async () => (await rail.boundingBox())?.width ?? 0).toBeLessThan(wide);
    // The toggle stays where it was, so a second press needs no pointer move.
    expect(await rail.locator('.ui-navigation-rail__toggle').boundingBox()).toEqual(before);
    const plan = rail.getByRole('link', { name: 'Weekly menu' });
    await expect(plan.locator('.ui-navigation-rail__label')).toHaveClass(/ui-visually-hidden/);
    await page.mouse.move(600, 5);
    await plan.hover();
    await expect(page.getByRole('tooltip')).toHaveText('Weekly menu');
    const market = page
      .getByRole('navigation', { name: 'Items, collapsed' })
      .getByRole('link', { name: 'Market days 99+' });
    await expect(market.locator('.ui-navigation-rail__monogram')).toHaveText('MD');
  });

  test('UIC-NAVIGATION-RAIL-2.5 UIC-NAVIGATION-RAIL-2.6 opens groups, marks the one holding the current page, and expands a collapsed rail', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const rail = page.getByRole('navigation', { name: 'Navigation, expanded, fixed' });
    const recipes = rail.getByRole('button', { name: 'Recipes' });
    await expect(recipes).toHaveAttribute('aria-expanded', 'false');
    await recipes.click();
    await rail.getByRole('button', { name: 'Desserts' }).click();
    await rail.getByRole('link', { name: 'Tarts 99+' }).click();
    await expect(rail.locator('.ui-navigation-rail__item[data-current]')).toHaveCount(3);
    await expect(recipes.locator('xpath=ancestor::li[1]')).toHaveAttribute('data-current', 'true');

    const collapsed = page.locator(stateRail('collapsed', 'fixed'));
    const group = collapsed.getByRole('button', { name: 'Recipes' });
    await expect(group).toHaveAttribute('aria-expanded', 'false');
    await group.click();
    await expect(collapsed).not.toHaveAttribute('data-collapsed');
    await expect(group).toHaveAttribute('aria-expanded', 'true');
    await expect(collapsed.getByRole('link', { name: 'Breakfast' })).toBeVisible();
  });

  test('UIC-NAVIGATION-RAIL-1.5 moves focus with the arrow keys', async ({ page, lab }) => {
    await lab.open('navigation-rail');
    const rail = page.getByRole('navigation', { name: 'Navigation, expanded, fixed' });
    await rail.getByRole('link', { name: 'Weekly menu' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(rail.getByRole('link', { name: 'Pantry' })).toBeFocused();
    await page.keyboard.press('End');
    await expect(rail.getByRole('link', { name: 'Alerts' })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    const profile = rail.getByRole('link', { name: 'Profile' });
    await expect(profile).toBeFocused();
    await page.keyboard.press('Control+Home');
    await expect(profile).toBeFocused();
    await expect(page.locator('[data-lab-output="home-shortcuts"]')).toHaveText('1');
    await page.keyboard.press('Home');
    await expect(rail.getByRole('link', { name: 'Weekly menu' })).toBeFocused();
  });

  test('UIC-NAVIGATION-RAIL-1.3 UIC-NAVIGATION-RAIL-1.4 resizes and keeps the state across reloads', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const demo = page.locator('[data-lab-demo="workspace"]');
    const rail = demo.getByRole('navigation', { name: 'Kitchen navigation' });
    const handle = rail.getByRole('separator', { name: 'Resize navigation' });
    await expect(handle).toHaveAttribute('aria-valuenow', '240');
    await handle.scrollIntoViewIfNeeded();
    const box = await boxOf(handle);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 });
    await expect(rail).toHaveAttribute('data-resizing', 'true');
    await page.mouse.up();
    await expect(demo.locator('[data-lab-width]')).toHaveText('Resized to 300px');
    await expect.poll(async () => (await rail.boundingBox())?.width).toBe(300);
    await handle.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(demo.locator('[data-lab-width]')).toHaveText('Resized to 280px');
    await rail.getByRole('button', { name: 'Collapse navigation' }).click();
    await expect(rail.getByRole('separator')).toHaveCount(0);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-lab-ready', 'true');
    const reloaded = page.getByRole('navigation', { name: 'Kitchen navigation' });
    await expect(reloaded).toHaveAttribute('data-collapsed', 'true');
    await reloaded.getByRole('button', { name: 'Expand navigation' }).click();
    await expect(reloaded.getByRole('separator')).toHaveAttribute('aria-valuenow', '280');
  });

  test('UIC-NAVIGATION-RAIL-1.3 drops a drag when the rail collapses during it', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('navigation-rail');
    const demo = page.locator('[data-lab-demo="collapsed-mid-drag"]');
    const rail = demo.getByRole('navigation', { name: 'Pantry navigation' });
    const handle = rail.getByRole('separator', { name: 'Resize navigation' });
    await handle.scrollIntoViewIfNeeded();
    const box = await boxOf(handle);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2, { steps: 3 });
    await expect(rail).toHaveAttribute('data-resizing', 'true');
    await page.clock.runFor(1000);
    await expect(rail).toHaveAttribute('data-collapsed', 'true');
    await page.mouse.up();
    await rail.getByRole('button', { name: 'Expand navigation' }).click();
    await expect(rail.getByRole('separator')).toHaveAttribute('aria-valuenow', '240');
    await expect(rail).not.toHaveAttribute('data-resizing');
    await expect(demo.locator('[data-lab-output="committed width"]')).toHaveText(
      'No width committed',
    );
  });

  test('UIC-NAVIGATION-RAIL-2.5 keeps a toggle and a disclosure in a group panel on their own state', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const rail = page.getByRole('navigation', { name: 'Tools navigation' });
    const details = rail.getByRole('button', { name: 'Details' });
    await expect(details).toHaveAttribute('aria-expanded', 'false');
    await details.click();
    await expect(details).toHaveAttribute('aria-expanded', 'true');
    const shortcuts = rail.getByRole('button', { name: 'Shortcuts' });
    await expect(shortcuts).toHaveAttribute('aria-expanded', 'false');
    await shortcuts.click();
    await expect(rail.getByText('Press G then I to open the inbox.')).toBeVisible();
    await expect(rail.getByRole('button', { name: /^Tools/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await rail.getByRole('button', { name: /^Lists/ }).click();
    await expect(rail.getByRole('link', { name: 'Groceries' })).toBeHidden();
    await lab.expectAccessible('[data-lab-section="Toggles in a group"]');
  });

  test('UIC-NAVIGATION-RAIL-1.3 UIC-NAVIGATION-RAIL-2.5 resizes within custom bounds and follows a page-controlled group', async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail');
    const demo = page.locator('[data-lab-demo="bounded"]');
    const rail = demo.getByRole('navigation', { name: 'Bounded navigation' });
    const handle = rail.getByRole('separator', { name: 'Resize navigation' });
    const width = demo.locator('[data-lab-output="width"]');
    await expect(handle).toHaveAttribute('aria-valuenow', '200');
    await expect(handle).toHaveAttribute('aria-valuemin', '160');
    await expect(handle).toHaveAttribute('aria-valuemax', '260');
    await handle.scrollIntoViewIfNeeded();
    const box = await boxOf(handle);
    await drag(
      page,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      { x: box.x + box.width / 2 + 200, y: box.y + box.height / 2 },
      4,
    );
    await expect(width).toHaveText('260px');
    await handle.focus();
    await page.keyboard.press('Home');
    await expect(width).toHaveText('160px');
    await page.keyboard.press('ArrowLeft');
    await expect(handle).toHaveAttribute('aria-valuenow', '160');

    await demo.getByRole('radio', { name: '220 to 360px' }).click();
    const wide = demo.getByRole('navigation', { name: 'Bounded navigation' });
    await expect(wide.getByRole('separator')).toHaveAttribute('aria-valuemin', '220');
    await wide.getByRole('separator').focus();
    await page.keyboard.press('End');
    await expect(width).toHaveText('360px');

    const lists = rail.getByRole('button', { name: 'Lists' });
    await expect(lists).toHaveAttribute('aria-expanded', 'false');
    await demo.getByRole('switch', { name: 'Lists group open' }).press('Space');
    await expect(lists).toHaveAttribute('aria-expanded', 'true');
    await expect(rail.getByRole('link', { name: 'Groceries' })).toBeVisible();
    await lists.click();
    await expect(lists).toHaveAttribute('aria-expanded', 'false');
    await expect(demo.getByRole('switch', { name: 'Lists group open' })).not.toBeChecked();
    await expect(demo.locator('[data-lab-output="group"]')).toHaveText('onExpandedChange(false)');

    await rail.getByRole('button', { name: 'Collapse navigation' }).click();
    await expect(rail).toHaveAttribute('data-collapsed', 'true');
    await rail.getByRole('button', { name: 'Expand navigation' }).click();
    await expect(rail.getByRole('separator')).toHaveAttribute('aria-valuenow', '360');
    await lab.expectAccessible('[data-lab-demo="bounded"]');
  });
});

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-NAVIGATION-RAIL-2.3 keeps a collapsed count inside its own item in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail', { stylesheet, section: 'Items' });
    const rail = page.locator('.ui-navigation-rail[data-collapsed]');
    for (const name of ['Shared lists', 'Market days']) {
      const link = rail.getByRole('link', { name });
      const item = await boxOf(link);
      const count = await boxOf(link.locator('.ui-navigation-rail__count'));
      expect(count.y, name).toBeGreaterThanOrEqual(item.y);
      expect(count.x + count.width, name).toBeLessThanOrEqual(item.x + item.width);
      expect(count.y + count.height, name).toBeLessThan(item.y + item.height / 2);
    }
  });

  test(`UIC-NAVIGATION-RAIL-2.3 keeps the initials clear of a count in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('navigation-rail', { stylesheet, section: 'Counts over initials' });
    const rail = page.getByRole('navigation', { name: 'Counts over initials' });
    for (const [name, shown] of [
      ['Market days', '3'],
      ['Garden work', '12'],
      ['Weekly offers', '99+'],
    ] as const) {
      const link = rail.getByRole('link', { name: `${name} ${shown}` });
      const item = await boxOf(link);
      const count = await boxOf(link.locator('.ui-navigation-rail__count'));
      const monogram = link.locator('.ui-navigation-rail__monogram');
      const tile = await boxOf(monogram);
      expect(tile.y + tile.height, name).toBeLessThanOrEqual(item.y + item.height);
      // The count's own ring is 1 pixel, and some of the tile stays free below it.
      expect(await monogram.evaluate(readCapitalTop), name).toBeGreaterThanOrEqual(
        count.y + count.height + 1.5,
      );
    }
  });
}
