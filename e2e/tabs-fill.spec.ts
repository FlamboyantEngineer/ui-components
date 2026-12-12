import { expect, test } from './fixtures.js';

test('UIC-TABS-1.8 keeps long panels inside the available space and leaves the strip in place', async ({
  page,
  lab,
}) => {
  await lab.open('tabs');
  const demo = page.locator('[data-lab-demo="fill"]');
  const panel = demo.getByRole('tabpanel');
  const bar = demo.locator('.ui-tabs__bar');
  await expect(demo.locator('.ui-tabs__panel')).toHaveCount(7);
  await expect(demo.locator('.ui-tabs__panel:visible')).toHaveCount(1);
  await expect(panel).toHaveCSS('padding', '0px');
  await expect(panel).toHaveCSS('overflow', 'auto');
  await expect(async () => {
    const root = await demo.locator('.ui-tabs').boundingBox();
    const before = await bar.boundingBox();
    const content = await panel.boundingBox();
    if (!root || !before || !content) throw new Error('The tabs are hidden');
    expect(root.height).toBe(200);
    expect(content.height + before.height).toBeCloseTo(root.height, 0);
    const offset = await panel.evaluate((element) => {
      element.scrollTop = 100;
      return element.scrollTop;
    });
    expect(offset).toBe(100);
    expect(await bar.boundingBox()).toEqual(before);
  }).toPass();
});

test('UIC-TABS-2.8 closes a linked tab without navigating and focuses Add', async ({
  page,
  lab,
}) => {
  await lab.open('tabs');
  const demo = page.locator('[data-lab-demo="linked-tabs"]');
  const draft = demo.getByRole('tab', { name: 'Draft' });
  const add = demo.getByRole('button', { name: 'Add tab' });
  const destination = page.url();
  await draft.focus();
  await draft.locator('.ui-tabs__remove').click();
  await expect(draft).toHaveCount(0);
  await expect(add).toBeFocused();
  await expect(page).toHaveURL(destination);
  await add.press('Enter');
  await draft.press('Delete');
  await expect(add).toBeFocused();
  await expect(draft).toHaveCount(0);
});

test('UIC-TABS-3.12 closes overflow tabs and hands focus to the enabled successor', async ({
  page,
  lab,
}) => {
  await lab.open('tabs');
  const demo = page.locator('[data-lab-demo="fill"]');
  const north = demo.getByRole('tab', { name: 'North' });
  const output = demo.locator('[data-lab-output="removal"]');
  await expect(demo.getByRole('button', { name: /more item/ })).toBeVisible();
  await north.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Close others' }).click();
  await expect(output).toHaveText('close-others — South, East, West');
  await expect(north).toBeFocused();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByRole('menuitem', { name: 'Close others' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(output).toHaveText('close-all — North');
  await expect(demo.getByRole('tab', { name: 'Guide' })).toBeFocused();
  await expect(demo.getByRole('tabpanel', { name: 'Guide' })).toBeVisible();
  await expect(demo.getByRole('tab')).toHaveText(['Start', 'Archive', 'Guide']);
  await lab.expectAccessible('[data-lab-demo="fill"]');
});
