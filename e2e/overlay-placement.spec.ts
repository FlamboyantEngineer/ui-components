import { expect, test } from './fixtures.js';

test('UIC-PRIMITIVES-3.4 ignores a press on a menu or list that is fading out', async ({
  page,
  lab,
}) => {
  await lab.open('menubar');
  await page.addStyleTag({
    content: `.ui-menu-popover, .ui-select-field__popover { transition: opacity 1500ms }
      .ui-menu-popover[data-exiting], .ui-select-field__popover[data-exiting] { opacity: 0 }`,
  });
  await page.locator('#lab-root [role=menubar] [role=menuitem]:visible').first().click();
  const menu = page.locator('.ui-menu-popover');
  const item = await box(menu.locator('[role=menuitem]:not([aria-disabled=true])').first());
  const press = () => page.mouse.click(item.x + item.width / 2, item.y + item.height / 2);
  await press();
  await expect(menu).toHaveAttribute('data-exiting', 'true');
  await expect(menu).toHaveAttribute('inert', '');
  await expect(menu).toHaveCount(0);

  await lab.open('select-field');
  await page.addStyleTag({
    content: `.ui-select-field__popover { transition: opacity 1500ms }
      .ui-select-field__popover[data-exiting] { opacity: 0 }`,
  });
  const select = page.locator('#lab-root .ui-select-field__trigger:enabled').first();
  await select.click();
  const list = page.locator('.ui-select-field__popover');
  const options = list.getByRole('option');
  const first = await box(options.nth(0));
  const second = await box(options.nth(1));
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
  await expect(list).toHaveAttribute('data-exiting', 'true');
  const chosen = await select.textContent();
  await page.mouse.click(second.x + second.width / 2, second.y + second.height / 2);
  await expect(list).toHaveCount(0);
  await expect(select).toHaveText(chosen ?? '');
  await expect(select).toBeFocused();
});
