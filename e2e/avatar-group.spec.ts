import type { Locator } from '@playwright/test';
import { expect, labTest, matrix, matrixCell } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('avatar-group');

test.describe('Avatar Group lab', () => {
  test('UIC-AVATAR-GROUP-1.1 UIC-AVATAR-GROUP-1.2 overlaps the avatars and counts the rest', async ({
    page,
  }) => {
    for (const [size, pixels] of [
      ['xs', 20],
      ['sm', 24],
      ['md', 32],
      ['lg', 40],
    ] as const) {
      const cell = matrixCell(page, `variant=filled size=${size}`, { family: 'avatar-group-main' });
      const avatars = cell.locator('.ui-avatar-group__avatar');
      await expect(avatars).toHaveCount(4);
      await expect(cell.locator('.ui-avatar-group__overflow')).toHaveText('+2');
      const first = await avatars.nth(0).boundingBox();
      const second = await avatars.nth(1).boundingBox();
      expect(first?.height).toBe(pixels);
      // Each avatar starts before the previous one ends.
      expect((second?.x ?? 0) - (first?.x ?? 0)).toBeLessThan(pixels);
    }
    const none = matrixCell(page, 'setup=max 0 list=no', { family: 'avatar-group-main' });
    await expect(none.locator('.ui-avatar-group__avatar')).toHaveCount(0);
    await expect(none.locator('.ui-avatar-group__overflow')).toHaveText('+6');
    const one = matrixCell(page, 'setup=one person list=no', { family: 'avatar-group-main' });
    await expect(one.locator('.ui-avatar-group__overflow')).toHaveCount(0);
  });

  test('UIC-AVATAR-GROUP-1.2 keeps the whole count clear of the last avatar', async ({ page }) => {
    for (const size of ['xs', 'sm', 'md', 'lg']) {
      const cell = matrixCell(page, `variant=filled size=${size}`, { family: 'avatar-group-main' });
      const last = await boxOf(cell.locator('.ui-avatar-group__avatar').last());
      const textStart = await cell.locator('.ui-avatar-group__overflow').evaluate((count) => {
        const range = document.createRange();
        range.selectNodeContents(count);
        return range.getBoundingClientRect().left;
      });
      expect(textStart).toBeGreaterThanOrEqual(last.x + last.width + 2);
    }
  });

  test('UIC-LABS-3.10 marks the focused person of a strip', async ({ page }) => {
    const people = page.locator('[data-lab-strip="cards"] button.ui-avatar');
    const [first, second] = [people.nth(0), people.nth(1)];
    await expect(first).toHaveCSS('box-shadow', 'none');
    await first.focus();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(first).toBeFocused();
    await expect(first).not.toHaveCSS('box-shadow', 'none');
    await expect(second).toHaveCSS('box-shadow', 'none');
  });

  test('UIC-AVATAR-GROUP-2.2 lists everyone from the keyboard and pointer, and passes axe', async ({
    page,
    lab,
  }) => {
    const group = matrix(page, 'avatar-group-main').locator('[data-lab-group="list"]');
    await expect(group).toHaveAccessibleName(
      'Maria Santos, Jon Berg, Lena Ortiz, Sam Okafor, Priya Nair, and Tom Li',
    );
    const trigger = group.getByRole('button');
    // Styled avatars are boxes, which the name computation pads with spaces.
    await expect(trigger).toHaveAccessibleName(
      /^Maria Santos ?, Jon Berg ?, Lena Ortiz ?, 3 more people: Sam Okafor, Priya Nair, Tom Li$/,
    );
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: '6 people' });
    await expect(dialog.locator('.ui-user-identity__name')).toHaveText([
      'Maria Santos',
      'Jon Berg',
      'Lena Ortiz',
      'Sam Okafor',
      'Priya Nair',
      'Tom Li',
    ]);
    await expect(dialog.locator('.ui-avatar-group__item').nth(1)).toContainText('Reviewer');
    await expect(dialog).not.toHaveAttribute('data-entering');
    await lab.expectAccessible('.ui-avatar-group__popover');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toHaveCount(0);
    await lab.expectAccessible('[data-lab-group="list"]');
  });
});

test('UIC-AVATAR-GROUP-1.1 carries identity overrides and the palette size into the menu and the list', async ({
  page,
}) => {
  const demo = page.locator('[data-lab-demo="group-identity"]');
  const expected = async () =>
    Object.fromEntries(
      (await demo.locator('[data-lab-output="slots"] li').allInnerTexts()).map(
        (text): [string, string] => {
          const [name = '', slot = ''] = text.split(': ');
          return [name, slot];
        },
      ),
    );
  const checkAvatars = async (scope: Locator) => {
    const slots = await expected();
    const avatars = scope.locator('.ui-avatar');
    const count = await avatars.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
      const avatar = avatars.nth(index);
      const name = (await avatar.getAttribute('aria-label'))?.split(',')[0] ?? '';
      const slot = slots[name];
      if (slot !== undefined && slot !== 'undefined')
        await expect(avatar, name).toHaveAttribute('data-color', slot);
    }
  };

  await demo.getByRole('textbox', { name: "First person's name" }).fill('Maria Ortega');
  await demo.getByRole('button', { name: 'Reverse the order' }).click();
  const menuGroup = demo.locator('[data-lab-group="identity-menu"]');
  await checkAvatars(menuGroup);
  await menuGroup.getByRole('button', { name: /more people/ }).click();
  const menu = page.getByRole('menu', { name: /more people/ });
  await expect(menu.getByRole('menuitem')).toHaveCount(3);
  await checkAvatars(menu);
  await expect(menu.locator('.ui-avatar[data-shape="square"]')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await demo.locator('[data-lab-group="identity-list"]').getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: '5 people' });
  await checkAvatars(dialog);
  await expect(dialog.locator('.ui-avatar[data-shape="square"]')).toHaveCount(2);
  await expect(dialog.getByText('K', { exact: true })).toBeVisible();
  await expect(dialog.locator('img[loading="lazy"][referrerpolicy="no-referrer"]')).toHaveCount(1);
  await expect(dialog.locator('.ui-user-identity__name')).toHaveText([
    'Omar Haddad',
    'Ana Ruiz',
    'Jon Berg',
    'Kim Lee',
    'Maria Ortega',
  ]);
});

test('UIC-AVATAR-GROUP-13.1 sizes and stacks composed avatars and the count', async ({ page }) => {
  const group = page.getByRole('group', { name: 'Hiking club' });
  const first = await group.getByRole('img', { name: 'Avery Chen' }).boundingBox();
  const second = await group.getByRole('img', { name: 'Sam Lee' }).boundingBox();
  expect(first?.height).toBe(24);
  expect(second?.height).toBe(24);
  expect((second?.x ?? 0) - (first?.x ?? 0)).toBeLessThan(24);
  await expect(group.getByRole('img', { name: /3 more/i })).toHaveText('+3');
});

test('UIC-AVATAR-GROUP-1.1 leaves both initials of a covered person in view', async ({ page }) => {
  for (const size of ['sm', 'md', 'lg']) {
    const group = matrixCell(page, `variant=filled size=${size}`);
    const [covered, next] = await group.locator('.ui-avatar').evaluateAll((nodes) => {
      const range = document.createRange();
      range.selectNodeContents(nodes[0]?.querySelector('.ui-avatar__initials') ?? document.body);
      return [range.getBoundingClientRect().right, nodes[1]?.getBoundingClientRect().left ?? 0];
    });
    expect(covered, size).toBeLessThanOrEqual((next ?? 0) + 1);
  }
});

for (const stylesheet of ['reference', 'shadcn']) {
  test(`UIC-AVATAR-GROUP-1.1 fills every circle and shows the last one whole in ${stylesheet}`, async ({
    page,
    lab,
  }) => {
    await lab.open('avatar-group', { stylesheet, section: 'Sizes and variants' });
    for (const size of ['xs', 'sm', 'md', 'lg']) {
      const avatars = matrixCell(page, `variant=filled size=${size}`).locator('.ui-avatar');
      for (const avatar of await avatars.filter({ hasText: /./ }).all()) {
        const circle = await boxOf(avatar);
        expect(await boxOf(avatar.locator('.ui-avatar__initials')), size).toEqual(circle);
        await expect(avatar.locator('.ui-avatar__surface')).toHaveCSS('border-radius', '50%');
      }
      const last = await avatars.last().evaluate((node) => {
        const circle = node.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(node.querySelector('.ui-avatar__initials') ?? node);
        const text = range.getBoundingClientRect();
        const middle = circle.top + circle.height / 2;
        return {
          isOverCount: node.contains(document.elementFromPoint(circle.right - 1, middle)),
          shift: text.left + text.width / 2 - (circle.left + circle.width / 2),
        };
      });
      expect(last.isOverCount, size).toBe(true);
      expect(Math.abs(last.shift), size).toBeLessThan(0.75);
    }
  });
}
