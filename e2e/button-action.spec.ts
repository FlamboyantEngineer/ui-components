import { cellSelector, expect, matrix, test } from './fixtures.js';

test.describe('Button asynchronous actions', () => {
  test('UIC-BUTTON-21.1 UIC-BUTTON-21.2 runs once per press until it settles', async ({
    page,
    lab,
  }) => {
    await lab.open('button', { section: 'Asynchronous: Lifecycle' });
    const save = matrix(page, 'button-action-cases').locator('[data-lab-action="save"]');
    await save.click();
    await expect(save).toHaveAttribute('data-pending', 'true');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the pending button runs no second action
    await save.click({ force: true });
    await save.press('Enter');
    await matrix(page, 'button-action-cases').locator('[data-lab-action="finish"]').click();
    await expect(save).not.toHaveAttribute('data-pending', 'true');
    await expect(
      matrix(page, 'button-action-cases').locator('[data-lab-output="runs"]'),
    ).toHaveText('1');
    await lab.expectAccessible();
  });

  test('UIC-BUTTON-21.2 submits its form once per action', async ({ page, lab }) => {
    await lab.open('button', { section: 'Asynchronous: Form submission' });
    const send = matrix(page, 'button-action-cases').locator('[data-lab-action="submit"]');
    const submits = matrix(page, 'button-action-cases').locator('[data-lab-output="submits"]');
    await send.click();
    await expect(send).toHaveAttribute('data-pending', 'true');
    await expect(submits).toHaveText('1');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on the pending button sends no second submit
    await send.click({ force: true });
    await send.press('Enter');
    await matrix(page, 'button-action-cases').locator('[data-lab-action="finish-send"]').click();
    await expect(send).not.toHaveAttribute('data-pending', 'true');
    await expect(submits).toHaveText('1');
    await send.click();
    await expect(submits).toHaveText('2');
  });

  test('UIC-BUTTON-21.2 submits once for two clicks in the same task', async ({ page, lab }) => {
    await lab.open('button', { section: 'Asynchronous: Form submission' });
    const cases = matrix(page, 'button-action-cases');
    await cases.getByRole('button', { name: 'Send twice' }).click();
    await expect(cases.locator('[data-lab-output="submits"]')).toHaveText('1');
    await expect(cases.locator('[data-lab-action="submit"]')).toHaveAttribute(
      'data-pending',
      'true',
    );
  });

  for (const key of ['Space', 'Enter']) {
    test(`UIC-BUTTON-21.2 submits its form with the ${key} press that starts the action`, async ({
      page,
      lab,
    }) => {
      await lab.open('button', { section: 'Asynchronous: Form submission' });
      const cases = matrix(page, 'button-action-cases');
      const send = cases.locator('[data-lab-action="submit"]');
      const submits = cases.locator('[data-lab-output="submits"]');
      await send.focus();
      await page.keyboard.press(key);
      await expect(send).toHaveAttribute('data-pending', 'true');
      await expect(submits).toHaveText('1');
      await page.keyboard.press('Space');
      await page.keyboard.press('Enter');
      await send.evaluate((node: HTMLButtonElement) => node.click());
      await expect(submits).toHaveText('1');
      await cases.locator('[data-lab-action="finish-send"]').click();
      await expect(send).not.toHaveAttribute('data-pending', 'true');
    });
  }

  test('UIC-BUTTON-21.3 returns to idle after a rejection and reports it', async ({
    page,
    lab,
  }) => {
    await lab.open('button', { section: 'Asynchronous: Lifecycle' });
    const upload = matrix(page, 'button-action-cases').locator('[data-lab-action="fail"]');
    await upload.click();
    await expect(upload).toHaveAttribute('data-pending', 'true');
    await matrix(page, 'button-action-cases').locator('[data-lab-action="reject"]').click();
    await expect(upload).not.toHaveAttribute('data-pending', 'true');
    await expect(
      matrix(page, 'button-action-cases').locator('[data-lab-output="error"]'),
    ).toHaveText('Error: The request failed');
  });

  test('UIC-BUTTON-21.6 keeps its hint and shortcut while pending', async ({ page, lab }) => {
    await lab.open('button', { section: 'Asynchronous: Hint and shortcut' });
    const pending = matrix(page, 'button-action-cases').locator(
      `${cellSelector('state=pending size=md')} .ui-button`,
      {
        hasText: 'Publish',
      },
    );
    await expect(pending).toHaveAttribute('data-pending', 'true');
    await expect(pending).toHaveAttribute('aria-keyshortcuts', 'Control+Enter');
    // React Aria opens a tooltip on keyboard focus, so arrive with Tab. The whole sequence retries,
    // because a late focus change on a busy machine closes the tooltip between the checks.
    await expect(async () => {
      await matrix(page, 'button-action-cases')
        .locator(`${cellSelector('state=pending size=sm')} .ui-button`, { hasText: 'Publish' })
        .focus();
      await page.keyboard.press('Tab');
      await expect(pending).toBeFocused({ timeout: 2000 });
      await expect(
        page.getByRole('tooltip', { name: 'Publish the draft Control Enter' }),
      ).toBeVisible({ timeout: 2000 });
      await expect(pending).toHaveAccessibleDescription('Publish the draft Control Enter', {
        timeout: 2000,
      });
    }).toPass({ timeout: 20_000 });
    await lab.expectAccessible();
  });

  test('UIC-BUTTON-21.7 shows the pending state only once the delay has passed', async ({
    page,
    lab,
  }) => {
    await page.clock.install();
    await lab.open('button', { section: 'Asynchronous: Pending delay' });
    await page.clock.pauseAt(Date.now() + 1000);
    const publish = matrix(page, 'button-action-cases').locator('[data-lab-action="delayed"]');
    await publish.focus();
    await page.keyboard.press('Enter');
    await expect(publish).not.toHaveAttribute('data-pending');
    await page.clock.runFor(999);
    await expect(publish).not.toHaveAttribute('data-pending');
    await page.clock.runFor(1);
    await expect(publish).toHaveAttribute('data-pending', 'true');
    await matrix(page, 'button-action-cases').locator('[data-lab-action="release"]').click();
    await expect(publish).not.toHaveAttribute('data-pending');
    await page.clock.resume();
  });
});
