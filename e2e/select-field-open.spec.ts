import { expect, labOutput, test } from './fixtures.js';

for (const mode of ['list', 'tree'] as const) {
  test(`UIC-SELECT-FIELD-3.1 UIC-SELECT-FIELD-9.2 lets the host own the ${mode} open state`, async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('select-field', { section: 'Open state' });
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = page.locator(`[data-lab-demo="host-open-${mode}"]`);
    const popup = page.locator('.ui-select-field__popover');
    const trigger = demo.getByRole('button', { name: new RegExp(`Host-opened ${mode}`) });
    await demo.getByRole('button', { name: `Open the ${mode}`, exact: true }).click();
    await expect(labOutput(page, `Host open ${mode}`)).toHaveText('true');
    await expect(popup).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(labOutput(page, `Open requests ${mode}`)).toHaveText('close');
    await expect(labOutput(page, `Host open ${mode}`)).toHaveText('false');

    await demo.getByRole('button', { name: `Close the ${mode} in 2 s` }).click();
    await trigger.click();
    await expect(popup).toBeVisible();
    await expect(labOutput(page, `Open requests ${mode}`)).toHaveText('close, open');
    await page.clock.runFor(2000);
    await expect(popup).toBeHidden();
    await expect(labOutput(page, `Host open ${mode}`)).toHaveText('false');

    await demo.getByRole('button', { name: `Disable the ${mode} in 2 s` }).click();
    await trigger.click();
    await expect(popup).toBeVisible();
    await page.clock.runFor(2000);
    await expect(popup).toBeHidden();
    await expect(labOutput(page, `Host open ${mode}`)).toHaveText('false');
    await demo.getByRole('button', { name: `Enable the ${mode}` }).click();
    await expect(trigger).toBeEnabled();
    await expect(popup).toBeHidden();
  });

  test(`UIC-SELECT-FIELD-3.1 opens the ${mode} on its first render with defaultOpen`, async ({
    page,
    lab,
  }) => {
    await lab.open('select-field', { section: 'Open state' });
    await page.getByRole('button', { name: `Mount an initially open ${mode}` }).click();
    const popup = page.locator('.ui-select-field__popover');
    await expect(popup).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(labOutput(page, `Open at first ${mode}`)).toHaveText('close');
  });
}
