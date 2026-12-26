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

for (const theme of ['light', 'dark'] as const) {
  test(`UIC-TABLE-3.1 draws an empty selection box as an empty checkbox in the ${theme} shadcn look`, async ({
    page,
    lab,
  }) => {
    await lab.open('checkbox', { stylesheet: 'shadcn', theme });
    const empty = await page
      .locator('.ui-checkbox:not([data-selected], [data-indeterminate], [data-invalid])')
      .locator('.ui-checkbox__box')
      .first()
      .evaluate((box) => {
        const { borderRadius, borderTopColor } = getComputedStyle(box);
        return { borderRadius, borderTopColor };
      });
    await lab.open('table', { stylesheet: 'shadcn', theme, section: 'Selection and row actions' });
    const box = page
      .locator('.ui-table__checkbox:not([data-selected], [data-indeterminate])')
      .locator('.ui-table__checkbox-box')
      .first();
    await expect(box).toHaveCSS('border-radius', empty.borderRadius);
    await expect(box).toHaveCSS('border-top-color', empty.borderTopColor);
  });
}
