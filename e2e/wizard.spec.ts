import { cellSelector, expect, familySelector, test } from './fixtures.js';
import { boxOf } from './rects.js';

const cell = (id: string) => `${cellSelector(id)} .ui-wizard`;

test.describe('Wizard lab', () => {
  test('UIC-WIZARD-3.1 keeps outside focus when the host picks a previously refused step', async ({
    page,
    lab,
  }) => {
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="host-moves"]');
    await demo.getByRole('checkbox', { name: 'Hold requested moves' }).check();
    await demo.getByRole('button', { name: 'Show Room' }).press('Enter');
    await demo.getByRole('button', { name: 'Next' }).press('Enter');
    await expect(demo.getByRole('heading', { name: 'Room' })).toBeVisible();
    const confirm = demo.getByRole('button', { name: 'Show Confirm' });
    await confirm.press('Enter');
    await expect(demo.getByRole('heading', { name: 'Confirm' })).toBeVisible();
    await expect(confirm).toBeFocused();
  });

  test('UIC-WIZARD-3.1 keeps newer focus when an asynchronous check advances the wizard', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('wizard');
    await page.clock.pauseAt(Date.now() + 1000);
    const demo = page.locator('[data-lab-demo="inline"]');
    const name = demo.getByRole('textbox', { name: 'Project name' });
    await name.fill('Hermes');
    await name.press('Enter');
    await expect(demo.getByRole('button', { name: 'Next' })).toHaveAttribute(
      'data-pending',
      'true',
    );
    const notes = demo.getByRole('textbox', { name: 'Workspace notes' });
    await notes.focus();
    await page.clock.runFor(700);
    await expect(demo.getByRole('heading', { name: 'Members' })).toBeVisible();
    await expect(notes).toBeFocused();
  });

  test('UIC-WIZARD-1.3 waits for steps before offering progression', async ({ page, lab }) => {
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="arriving-steps"]');
    await expect(demo.getByRole('button', { name: 'Finish' })).toHaveCount(0);
    await demo.getByRole('button', { name: 'Load steps' }).press('Enter');
    await expect(demo.getByRole('heading', { name: 'Title' })).toBeVisible();
    await expect(demo.getByRole('button', { name: 'Next' })).toBeEnabled();
  });

  test('UIC-WIZARD-2.5 keeps skip marks within their workflow', async ({ page, lab }) => {
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="replace-workflow"]');
    const details = demo.locator('.ui-steps__item').first();
    await demo.getByRole('button', { name: 'Skip' }).press('Enter');
    await expect(demo.getByRole('heading', { name: 'Review draft' })).toBeFocused();
    await expect(details).toHaveAttribute('data-status', 'skipped');
    await demo.getByRole('button', { name: 'Show report review' }).press('Enter');
    await expect(demo.getByRole('heading', { name: 'Publish report' })).toBeVisible();
    await expect(details).toHaveText(/Report details/);
    await expect(details).toHaveAttribute('data-status', 'complete');
  });

  test('UIC-WIZARD-1.1 UIC-WIZARD-1.3 UIC-WIZARD-1.4 shows each step with its buttons and layout', async ({
    page,
    lab,
  }) => {
    await lab.open('wizard');
    const buttons = (id: string) =>
      page
        .locator(`${cell(id)} .ui-wizard__action`)
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-action')));
    expect(await buttons('step=one orientation=horizontal')).toEqual(['cancel', 'next']);
    expect(await buttons('step=two orientation=horizontal')).toEqual([
      'cancel',
      'back',
      'skip',
      'next',
    ]);
    expect(await buttons('step=three orientation=horizontal')).toEqual([
      'cancel',
      'back',
      'finish',
    ]);
    const horizontal = page.locator(cell('step=two orientation=horizontal'));
    await expect(horizontal.getByRole('heading', { name: 'Map columns' })).toBeVisible();
    await expect(horizontal.locator('.ui-steps__item').nth(0)).toHaveAttribute(
      'data-status',
      'complete',
    );
    const stepsBox = async (id: string) =>
      await boxOf(page.locator(`${cell(id)} .ui-wizard__steps`));
    const formBox = async (id: string) => await boxOf(page.locator(`${cell(id)} .ui-wizard__form`));
    const above = 'step=two orientation=horizontal';
    expect((await formBox(above)).y).toBeGreaterThan((await stepsBox(above)).y);
    const beside = 'step=two orientation=vertical';
    expect((await formBox(beside)).x).toBeGreaterThan((await stepsBox(beside)).x);
  });

  test('UIC-WIZARD-2.2 UIC-WIZARD-2.3 UIC-WIZARD-3.1 checks fields, then the async check, then moves focus', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="inline"]');
    const next = demo.getByRole('button', { name: 'Next' });
    const name = demo.getByRole('textbox', { name: 'Project name' });
    await next.click();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await name.fill('Apollo');
    // Hold the pretend server's 600 ms check until the pending state has been seen.
    await page.clock.pauseAt(Date.now() + 1000);
    await next.click();
    await expect(next).toHaveAttribute('data-pending', 'true');
    await expect(demo.locator('.ui-wizard')).toHaveAttribute('data-pending', 'true');
    await page.clock.runFor(700);
    await expect(demo.getByRole('alert')).toHaveText('“Apollo” is taken.');
    await expect(demo.locator('.ui-steps__item').first()).toHaveAttribute('data-status', 'error');
    await name.fill('Hermes');
    await name.press('Enter');
    await page.clock.runFor(700);
    await expect(demo.getByRole('heading', { name: 'Members' })).toBeFocused();
    await expect(demo.getByRole('alert')).toHaveCount(0);
  });

  test('UIC-WIZARD-2.1 UIC-WIZARD-2.4 UIC-WIZARD-2.5 UIC-WIZARD-2.7 skips, goes back and finishes', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="inline"]');
    await demo.getByRole('textbox', { name: 'Project name' }).fill('Hermes');
    await demo.getByRole('button', { name: 'Next' }).click();
    await page.clock.runFor(700);
    await demo.getByRole('button', { name: 'Skip' }).click();
    await expect(demo.getByRole('heading', { name: 'Review' })).toBeFocused();
    const items = demo.locator('.ui-steps__item');
    await expect(items.nth(1)).toHaveAttribute('data-status', 'skipped');
    await expect(demo.locator('dd').first()).toHaveText('Hermes');
    await demo.getByRole('button', { name: 'Details Completed Name the project' }).click();
    await expect(demo.getByRole('heading', { name: 'Details' })).toBeFocused();
    await expect(demo.getByRole('textbox', { name: 'Project name' })).toHaveValue('Hermes');
    await demo.getByRole('button', { name: 'Next' }).click();
    await page.clock.runFor(700);
    await demo.getByRole('button', { name: 'Back' }).click();
    await expect(demo.getByRole('heading', { name: 'Details' })).toBeFocused();
    await demo.getByRole('button', { name: 'Next' }).click();
    await page.clock.runFor(700);
    await demo.getByRole('textbox', { name: 'Email addresses' }).fill('ana@example.com');
    await demo.getByRole('button', { name: 'Next' }).click();
    await expect(items.nth(1)).toHaveAttribute('data-status', 'complete');
    await demo.getByRole('button', { name: 'Create project' }).click();
    await expect(demo.getByRole('button', { name: 'Create project' })).toHaveAttribute(
      'data-pending',
      'true',
    );
    await page.clock.runFor(700);
    await expect(demo.locator('[data-lab-result]')).toHaveText('Created Hermes');
    for (const item of await items.all())
      await expect(item).toHaveAttribute('data-status', 'complete');
    await expect(demo.locator('.ui-steps [aria-current]')).toHaveCount(0);
    await expect(demo.locator('.ui-wizard')).toHaveAttribute('data-finished', 'true');
    await expect(demo.getByRole('button', { name: 'Create project' })).toBeDisabled();
  });

  test('UIC-WIZARD-2.6 sends nothing once the panel closes during the check', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="closing"]');
    const log = demo.locator('[data-lab-log]');
    await demo.getByRole('button', { name: 'Send' }).click();
    await page.clock.runFor(500);
    await demo.getByRole('button', { name: 'Close panel' }).click();
    await page.clock.runFor(2000);
    await expect(log).toHaveText('Check aborted');
    await demo.getByRole('button', { name: 'Open panel' }).click();
    await demo.getByRole('button', { name: 'Send' }).click();
    await page.clock.runFor(2000);
    await expect(log).toHaveText('Check aborted · Report sent');
  });

  test('UIC-WIZARD-2.6 aborts the check of a record the reader switched away from', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="records"]');
    const log = demo.locator('[data-lab-log]');
    await demo.getByRole('button', { name: 'Save' }).click();
    await page.clock.runFor(500);
    await demo.getByRole('radio', { name: 'South office' }).click();
    await page.clock.runFor(2000);
    await expect(log).toHaveText('North office check aborted');
    await demo.getByRole('button', { name: 'Save' }).click();
    await page.clock.runFor(2000);
    await expect(log).toHaveText('North office check aborted · South office saved');
  });

  test('UIC-WIZARD-3.2 runs inside a modal', async ({ page, lab }) => {
    await page.clock.install();
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="modal"]');
    await demo.getByRole('button', { name: 'New project' }).click();
    const dialog = page.getByRole('dialog', { name: 'New project' });
    await expect(dialog.locator('.ui-dialog__footer')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await demo.getByRole('button', { name: 'New project' }).click();
    await dialog.getByRole('textbox', { name: 'Project name' }).fill('Hermes');
    await dialog.getByRole('button', { name: 'Next' }).click();
    await page.clock.runFor(700);
    await expect(dialog.getByRole('heading', { name: 'Members' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(
      dialog.getByRole('button', { name: 'Details Completed Name the project' }),
    ).toBeFocused();
    await dialog.getByRole('button', { name: 'Skip' }).click();
    await dialog.getByRole('button', { name: 'Create project' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(demo.locator('[data-lab-result]')).toHaveText('Created Hermes');
  });

  test('passes axe with a modal open', async ({ page, lab }) => {
    await lab.open('wizard');
    await page
      .locator('[data-lab-demo="modal"]')
      .getByRole('button', { name: 'New project' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'New project' });
    await expect(dialog).toBeVisible();
    await expect(page.locator('.ui-dialog[data-entering]')).toHaveCount(0);
    await lab.expectAccessible('.ui-dialog');
    await page.keyboard.press('Escape');
  });

  test('UIC-WIZARD-2.3 UIC-WIZARD-2.7 recovers from a rejected check and a rejected finish', async ({
    page,
    lab,
  }) => {
    await lab.open('wizard');
    const demo = page.locator('[data-lab-demo="failing-wizard"]');
    const wizard = demo.locator('.ui-wizard');
    const attempts = demo.locator('[data-lab-output="attempts"]');
    const street = demo.getByRole('textbox', { name: 'Street' });
    await street.fill('12 Harbour Road');
    const clockStart = Date.now();
    await page.clock.install({ time: clockStart });
    await page.clock.pauseAt(clockStart + 10_000);
    await demo.getByRole('button', { name: 'Next' }).click();
    await expect(wizard).toHaveAttribute('data-pending', 'true');
    await page.clock.runFor(400);
    await expect(demo.locator('.ui-wizard__error')).toHaveText(
      'The address service is unreachable.',
    );
    await expect(wizard).not.toHaveAttribute('data-pending');
    await expect(street).toHaveValue('12 Harbour Road');
    await expect(attempts).toHaveText('check failed');

    await demo.getByRole('switch', { name: 'Fail the address check' }).press('Space');
    await demo.getByRole('button', { name: 'Next' }).click();
    await page.clock.runFor(400);
    await expect(demo.getByText('Deliver to 12 Harbour Road.')).toBeVisible();
    await expect(demo.locator('.ui-wizard__error')).toHaveCount(0);

    await demo.getByRole('button', { name: 'Place order' }).click();
    await page.clock.runFor(400);
    await expect(demo.locator('.ui-wizard__error')).toHaveText('The order could not be placed.');
    await expect(wizard).not.toHaveAttribute('data-finished');
    await demo.getByRole('switch', { name: 'Fail the finish' }).press('Space');
    await demo.getByRole('button', { name: 'Place order' }).click();
    await page.clock.runFor(400);
    await expect(wizard).toHaveAttribute('data-finished', 'true');
    await expect(attempts).toHaveText('check failed, check passed, finish failed, finished');
    await page.clock.resume();
    await lab.expectAccessible(familySelector('wizard-failure-cases'));
  });
});

test('UIC-WIZARD-2.2 UIC-FILE-UPLOAD-1.8 keeps the upload of a checked step in place', async ({
  page,
  lab,
}) => {
  await page.clock.install();
  await lab.open('wizard');
  await page.clock.pauseAt(Date.now() + 1000);
  const demo = page.locator('[data-lab-demo="files-wizard"]');
  const panel = demo.locator('.ui-wizard__panel');
  const { height } = await boxOf(panel);
  await demo
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('notes'),
    });
  await demo.getByRole('button', { name: 'Next' }).click();
  await expect(demo.locator('.ui-wizard')).toHaveAttribute('data-pending', 'true');
  await expect(demo.getByRole('button', { name: 'Remove plan.txt' })).toBeDisabled();
  await expect(demo.locator('.ui-file-upload__dropzone')).toBeVisible();
  expect((await boxOf(panel)).height).toBe(height);
  await page.clock.runFor(1000);
  await expect(demo.getByText('notes.txt')).toHaveCount(0);
  await page.clock.runFor(1000);
  await expect(demo.getByText('The files are not ready yet.')).toBeVisible();
  await expect(demo.getByRole('button', { name: 'Remove notes.txt' })).toBeEnabled();
});
