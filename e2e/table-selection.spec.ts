import { expect, labTest } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('table', { section: 'Selection and row actions' });

for (const enabled of [false, true]) {
  test(`UIC-TABLE-3.5 repeats reader selection events only when enabled=${String(enabled)}`, async ({
    page,
    lab,
  }) => {
    const name = enabled ? 'enabled' : 'default';
    const demo = page.locator(`[data-lab-demo="repeat-selection-${name}"]`);
    const row = demo.getByRole('row', { name: 'Alpha', exact: true });
    await row.click();
    await row.click();
    await row.press('Enter');
    await row.press('Enter');
    const count = enabled ? '4' : '0';
    await expect(demo.locator(`[data-lab-output="repeat-events-${name}"]`)).toHaveText(count);
    const disabled = await boxOf(
      demo.getByRole('row', { name: 'Blue', exact: true }).getByRole('rowheader'),
    );
    await page.mouse.click(disabled.x + disabled.width / 2, disabled.y + disabled.height / 2);
    await row.getByRole('button', { name: 'Inspect' }).click();
    await expect(demo.locator(`[data-lab-output="repeat-inspections-${name}"]`)).toHaveText('1');
    await demo.getByRole('button', { name: `Rerender ${name}` }).click();
    await expect(demo.locator(`[data-lab-output="repeat-renders-${name}"]`)).toHaveText('1');
    await expect(demo.locator(`[data-lab-output="repeat-events-${name}"]`)).toHaveText(count);
    await lab.expectAccessible(`[data-lab-demo="repeat-selection-${name}"]`);
  });
}

test('UIC-TABLE-3.1 draws the selection box with the corner of a checkbox in the shadcn look', async ({
  page,
  lab,
}) => {
  await lab.open('checkbox', { stylesheet: 'shadcn' });
  const corner = await page
    .locator('.ui-checkbox__box')
    .first()
    .evaluate((box) => getComputedStyle(box).borderRadius);
  await lab.open('table', { stylesheet: 'shadcn', section: 'Selection and row actions' });
  const box = page.locator('.ui-table__checkbox-box').first();
  await expect(box).toHaveCSS('border-radius', corner);
});
