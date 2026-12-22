import type { Locator, Page } from '@playwright/test';
import { cellSelector, controlHeight, expect, matrixCell, test } from './fixtures.js';

function popovers(page: Page): Locator {
  return page.locator('.ui-menu-popover');
}

function section(page: Page, title: string): Locator {
  return page.locator(`[data-lab-section="${title}"]`);
}

test.describe('Dropdown Menu lab', () => {
  test('UIC-DROPDOWN-MENU-1.1 draws button triggers with a caret at every size', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const cells = page.locator('table[data-lab-matrix="variant size"] td[data-lab-cell]');
    expect(await cells.count()).toBe(9 * 4);
    for (const [size, height] of [
      ['xs', 20],
      ['sm', 24],
      ['md', 28],
      ['lg', 32],
    ] as const) {
      const trigger = page.locator(
        `${cellSelector(`variant=secondary size=${size}`)} .ui-dropdown-menu`,
      );
      expect((await trigger.boundingBox())?.height).toBe(height);
      await expect(trigger).toHaveClass(/ui-button/);
      await expect(trigger.locator('.ui-button__end-icon .ui-dropdown-menu__caret')).toBeVisible();
    }
    const noCaret = matrixCell(page, 'state=no caret size=md').locator('.ui-dropdown-menu');
    await expect(noCaret.locator('.ui-dropdown-menu__caret')).toHaveCount(0);
    const disabled = matrixCell(page, 'state=disabled size=md').locator('.ui-dropdown-menu');
    await expect(disabled).toBeDisabled();
    await lab.expectAccessible();
  });

  test('UIC-DROPDOWN-MENU-1.2 draws an icon-only trigger named by its label', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const trigger = matrixCell(page, 'state=icon only size=md').locator('.ui-dropdown-menu');
    await expect(trigger).toHaveClass(/ui-button/);
    await expect(trigger).toHaveAccessibleName('More options');
    const box = await trigger.boundingBox();
    const height = await controlHeight(page, 'md');
    expect(box?.width).toBe(height);
    expect(box?.height).toBe(height);
    await expect(trigger.locator('.ui-dropdown-menu__caret')).toHaveCount(0);
  });

  test('UIC-DROPDOWN-MENU-1.3 UIC-DROPDOWN-MENU-1.5 opens from the keyboard and returns focus', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const area = section(page, 'Actions');
    const trigger = area.getByRole('button', { name: 'Edit' });
    await expect(trigger).toHaveAttribute('aria-haspopup', 'true');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(trigger).toHaveAttribute('data-open', 'true');
    const menu = page.getByRole('menu', { name: 'Edit' });
    await expect(trigger).toHaveAttribute('aria-controls', (await menu.getAttribute('id')) ?? '');
    await expect(popovers(page).getByRole('menuitem', { name: /^Cut/ })).toBeFocused();
    const caret = trigger.locator('.ui-dropdown-menu__caret');
    await expect(caret).not.toHaveCSS('transform', 'none');
    await lab.expectAccessible('.ui-menu-popover');
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(trigger).not.toHaveAttribute('data-open');
    await page.keyboard.press('ArrowUp');
    await expect(popovers(page).getByRole('menuitem', { name: /^Select all/ })).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(popovers(page).getByRole('menuitem', { name: /^Copy/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(popovers(page)).toHaveCount(0);
    await expect(area.locator('[data-lab-output="action"]')).toHaveText('copy');
    await expect(trigger).toBeFocused();
  });

  test('UIC-DROPDOWN-MENU-1.4 aligns the menu to the trigger end and passes menu props', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const more = section(page, 'Actions').getByRole('button', { name: 'More actions' });
    await more.click();
    const triggerBox = await more.boundingBox();
    const menuBox = await popovers(page).boundingBox();
    expect(
      Math.abs(
        (menuBox?.x ?? 0) +
          (menuBox?.width ?? 0) -
          ((triggerBox?.x ?? 0) + (triggerBox?.width ?? 0)),
      ),
    ).toBeLessThan(1);
    await page.keyboard.press('Escape');

    const choice = section(page, 'Choice');
    await choice.getByRole('button', { name: /^Layout/ }).click();
    await expect(popovers(page).locator('.ui-menu')).toHaveAttribute('data-size', 'lg');
    await popovers(page).getByRole('menuitemradio', { name: 'Grid' }).click();
    await expect(choice.locator('[data-lab-output="layout"]')).toHaveText('grid');
    await expect(choice.getByRole('button', { name: 'Layout: grid' })).toBeFocused();
  });

  test('UIC-DROPDOWN-MENU-1.3 follows a controlled open state', async ({ page, lab }) => {
    await lab.open('dropdown-menu');
    const area = section(page, 'Controlled');
    await area.getByRole('button', { name: 'Controlled' }).click();
    await expect(area.locator('[data-lab-output="open"]')).toHaveText('true');
    await page.keyboard.press('Escape');
    await expect(area.locator('[data-lab-output="open"]')).toHaveText('false');
    await area.getByRole('button', { name: 'Open on the first item' }).click();
    await expect(popovers(page).getByRole('menuitem').first()).toBeFocused();
  });

  test('UIC-DROPDOWN-MENU-1.1 stays accessible in the dark theme', async ({ page, lab }) => {
    await lab.open('dropdown-menu', { theme: 'dark' });
    await lab.expectAccessible();
    await section(page, 'Actions').getByRole('button', { name: 'Edit' }).click();
    await expect(popovers(page)).toHaveCount(1);
    await lab.expectAccessible('.ui-menu-popover');
  });

  test('UIC-DROPDOWN-MENU-1.7 draws joined split buttons that run an action or open the menu', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    for (const [size, height] of [
      ['xs', 20],
      ['sm', 24],
      ['md', 28],
      ['lg', 32],
    ] as const) {
      const root = matrixCell(page, `action=primary size=${size}`).locator(`.ui-dropdown-menu`);
      await expect(root).toHaveAttribute('data-split', 'true');
      await expect(root).toHaveAttribute('role', 'group');
      const action = await root.locator('.ui-dropdown-menu__action').boundingBox();
      const toggle = await root.locator('.ui-dropdown-menu__toggle').boundingBox();
      if (!action || !toggle) throw new Error('split button not rendered');
      expect(action.height).toBe(height);
      expect(toggle.height).toBe(height);
      expect(toggle.y).toBe(action.y);
      expect(toggle.x).toBeCloseTo(action.x + action.width - 1, 0);
    }

    const area = section(page, 'Split action');
    const output = area.locator('[data-lab-output="split"]');
    await area.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(output).toHaveText('save');
    await expect(popovers(page)).toHaveCount(0);
    const toggle = area.getByRole('button', { name: 'More options' });
    await toggle.focus();
    await page.keyboard.press('ArrowDown');
    await expect(popovers(page).getByRole('menuitem', { name: 'Save a copy' })).toBeFocused();
    await expect(area.locator('.ui-dropdown-menu')).toHaveAttribute('data-open', 'true');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(output).toHaveText('save-copy');
    await expect(toggle).toBeFocused();
    await lab.expectAccessible();
  });

  test('UIC-DROPDOWN-MENU-1.4 opens a filterable menu', async ({ page, lab }) => {
    await lab.open('dropdown-menu');
    const area = section(page, 'Filterable');
    await area.getByRole('button', { name: 'Move to' }).click();
    await expect(popovers(page).getByRole('searchbox', { name: 'Search' })).toBeFocused();
    await page.keyboard.type('os');
    await expect(popovers(page).getByRole('menuitem')).toHaveText(['Oslo']);
    await expect(popovers(page).locator('mark')).toHaveText(['Os']);
    await page.keyboard.press('Enter');
    await expect(area.locator('[data-lab-output="moved"]')).toHaveText('oslo');
    await area.getByRole('button', { name: 'Move to' }).click();
    await page.keyboard.type('zz');
    await expect(popovers(page).getByText('No city matches')).toBeVisible();
  });

  test('UIC-DROPDOWN-MENU-1.9 UIC-DROPDOWN-MENU-1.10 names a value trigger and explains its lock', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const demo = page.locator('[data-lab-case="locked-mode"]');
    const trigger = demo.getByRole('button', { name: 'Mode Editing', exact: true });
    await expect(trigger).toHaveAttribute('aria-disabled', 'true');
    await trigger.focus();
    await expect(page.getByRole('tooltip')).toHaveText('Locked while the file is checked out');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await demo.getByRole('button', { name: 'Unlock' }).click();
    await trigger.click();
    await expect(page.getByRole('menu', { name: 'Modes' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });

  test('UIC-DROPDOWN-MENU-1.8 closes an open menu for good when its trigger turns disabled', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const demo = page.locator('[data-lab-case="disabled-while-open"]');
    await demo.getByRole('button', { name: 'Disable in a second' }).click();
    const trigger = demo.getByRole('button', { name: 'Lockable edit' });
    await trigger.click();
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(trigger).toBeDisabled();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await demo.getByRole('button', { name: 'Enable' }).click();
    await expect(trigger).toBeEnabled();
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expect(demo.locator('[data-lab-output="action"]')).toHaveText('none');
  });
  test('UIC-DROPDOWN-MENU-1.4 UIC-MENU-4.5 walks two submenu levels by keyboard and pointer', async ({
    page,
    lab,
  }) => {
    await lab.open('dropdown-menu');
    const demo = page.locator('[data-lab-case="Insert"]');
    const trigger = demo.getByRole('button', { name: 'Insert' });
    const result = demo.locator('[data-lab-output="inserted"]');
    const item = (name: string) => page.getByRole('menuitem', { name, exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(item('Text box')).toBeFocused();
    await expect(item('Comment')).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(item('Shape')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item('Square')).toBeFocused();
    await expect(item('Star')).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('End');
    await expect(item('Arrow')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(item('Arrow to start')).toBeFocused();
    await expect(popovers(page)).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(item('Arrow')).toBeFocused();
    await expect(popovers(page)).toHaveCount(2);
    await page.keyboard.press('ArrowLeft');
    await expect(item('Shape')).toBeFocused();
    await expect(popovers(page)).toHaveCount(1);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('End');
    await expect(item('Double arrow')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(popovers(page)).toHaveCount(0);
    await expect(result).toHaveText('arrow-both');
    await expect(trigger).toBeFocused();

    await trigger.click();
    await item('Chart').hover();
    await item('Line chart').click();
    await expect(popovers(page)).toHaveCount(0);
    await expect(result).toHaveText('line-chart');
    await trigger.click();
    await item('Chart').hover();
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the disabled item chooses nothing
    await item('Pie chart').click({ force: true });
    await expect(result).toHaveText('line-chart');
    await expect(item('Pie chart')).toBeVisible();
    await lab.expectAccessible();
  });

  test('UIC-MENU-4.5 keeps nested submenus inside the window at the edge and in right-to-left text', async ({
    page,
    lab,
  }) => {
    // Narrower than the lab's section outline needs (UIC-LABS-2.6), so the right-to-left case sits
    // against the window's own left edge.
    await page.setViewportSize({ width: 940, height: 720 });
    await lab.open('dropdown-menu');
    const width = page.viewportSize()?.width ?? 0;
    const item = (name: string) => page.getByRole('menuitem', { name, exact: true });
    const levels = async () => {
      const boxes = [];
      for (const popover of await popovers(page).all()) boxes.push(await popover.boundingBox());
      return boxes.map((box) => ({ left: box?.x ?? -1, right: (box?.x ?? 0) + (box?.width ?? 0) }));
    };
    for (const [label, open, close] of [
      ['Insert at the end', 'ArrowRight', 'ArrowLeft'],
      ['Insert right to left', 'ArrowLeft', 'ArrowRight'],
    ] as const) {
      const demo = page.locator(`[data-lab-case="${label}"]`);
      const trigger = demo.getByRole('button', { name: label });
      await trigger.scrollIntoViewIfNeeded();
      await trigger.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press(open);
      await page.keyboard.press('End');
      await page.keyboard.press(open);
      await expect(item('Arrow to start')).toBeFocused();
      const boxes = await levels();
      expect(boxes).toHaveLength(3);
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
      }
      // Each level opens past the one before, toward the start, without folding back over it.
      const towardStart = open === 'ArrowRight' ? -1 : 1;
      for (const [index, box] of boxes.slice(1).entries()) {
        const step = box.left - (boxes[index]?.left ?? box.left);
        expect(Math.sign(step)).toBe(towardStart);
        expect(Math.abs(step)).toBeGreaterThan(100);
      }
      // Their chevrons point to the side they open on.
      const chevron = open === 'ArrowRight' ? 'chevron-left' : 'chevron-right';
      for (const name of ['Shape', 'Arrow'])
        await expect(item(name).locator('.ui-menu-item__submenu-indicator')).toHaveAttribute(
          'data-glyph',
          chevron,
        );
      await page.keyboard.press(close);
      await expect(item('Arrow')).toBeFocused();
      await expect(popovers(page)).toHaveCount(2);
      await page.keyboard.press('Escape');
      await expect(item('Shape')).toBeFocused();
      await expect(popovers(page)).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(popovers(page)).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press(open);
      await page.keyboard.press('Enter');
      await expect(demo.locator('[data-lab-output="inserted"]')).toHaveText('square');
    }
  });
});

test('UIC-DROPDOWN-MENU-2.1 navigates composed submenus inside a dialog and restores focus', async ({
  lab,
  page,
}) => {
  await lab.open('dropdown-menu');
  const opener = page.getByRole('button', { name: 'Open workspace settings' });
  await opener.focus();
  await opener.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Workspace settings' });
  const trigger = dialog.getByRole('button', { name: 'View settings' });
  await trigger.focus();
  await trigger.press('ArrowDown');
  const menu = page.getByRole('menu', { name: 'View settings' });
  await expect(menu.getByRole('menuitemradio', { name: 'Comfortable' })).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  const timeline = page.getByRole('menuitemradio', { name: 'Timeline' });
  await expect(timeline).toBeVisible();
  await timeline.click();
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});
