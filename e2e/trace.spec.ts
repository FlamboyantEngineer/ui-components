import { expect, labTest, matrixCell, test as bareTest } from './fixtures.js';
import { viewportBox } from './rects.js';

const test = labTest('trace');

test('UIC-TRACE-1.1 draws each line status in its own treatment', async ({ page }) => {
  const colorOf = (status: string) =>
    page
      .getByRole('group', { name: `${status} trace` })
      .locator('.ui-trace__line')
      .evaluate((line) => getComputedStyle(line).color);
  const done = await colorOf('done');
  expect(await colorOf('error')).not.toBe(done);
  const pending = page.getByRole('group', { name: 'pending trace' }).locator('.ui-trace__line');
  await expect(pending).toHaveAttribute('data-status', 'pending');
  const icon = pending.locator('.ui-trace__icon');
  expect(Number(await icon.evaluate((glyph) => getComputedStyle(glyph).opacity))).toBeLessThan(1);
  const titleColor = (status: string) =>
    page
      .getByRole('group', { name: `${status} trace` })
      .locator('.ui-trace__title')
      .evaluate((title) => getComputedStyle(title).color);
  expect(await titleColor('running')).not.toBe(await titleColor('done'));
});

test('UIC-TRACE-2.1 opens a step’s details under a start rule', async ({ page, lab }) => {
  const steps = page.getByRole('group', { name: 'collapsed steps' });
  const trigger = steps.getByRole('button', { name: 'Thought for 4s' });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const details = steps.getByRole('group', { name: 'Thought for 4s' });
  await expect(details).toBeVisible();
  const rule = await details.evaluate((panel) => getComputedStyle(panel).borderInlineStartWidth);
  expect(rule).toBe('1px');
  const opened = page.getByRole('group', { name: 'expanded steps' });
  await expect(opened.getByRole('group', { name: 'Thought for 4s' })).toBeVisible();
  await lab.expectAccessible('[data-lab-section="Collapsible steps"]');
});

for (const theme of ['light', 'dark']) {
  bareTest(
    `UIC-TRACE-2.1 UIC-LABS-3.11 keeps nested steps whole beside the rule in the shadcn/ui sheet (${theme})`,
    async ({ page, lab }) => {
      await lab.open('chat-parts', { stylesheet: 'shadcn', theme, section: 'Steps' });
      const steps = matrixCell(page, 'state=running parts=rendered');
      const thought = steps.getByRole('button', { name: 'Thought for' });
      const text = thought.locator('.ui-disclosure__title');
      const panel = steps.locator('.ui-trace__collapsible-content').first();
      await expect(thought).toHaveCSS('padding', '2px 4px');
      const [textBox, panelBox] = [await viewportBox(text), await viewportBox(panel)];
      expect(textBox.left).toBeGreaterThan(panelBox.left + 1);
      // The line of a tool call starts where the line of a thought does, at the same text size.
      const call = steps.locator('.ui-chat-tool-call__heading').getByRole('button').first();
      await expect(call).toHaveCSS('padding', '2px 4px');
      expect((await viewportBox(call)).left).toBeCloseTo((await viewportBox(thought)).left, 0);
    },
  );
}
