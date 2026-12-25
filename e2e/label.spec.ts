import { cellSelector, expect, labTest, matrixCell } from './fixtures.js';

const test = labTest('label');

test.describe('Label lab', () => {
  test('UIC-LABEL-1.2 sizes the icon and gap', async ({ page }) => {
    for (const [size, icon, gap] of [
      ['sm', 12, 4],
      ['md', 16, 8],
      ['lg', 20, 12],
    ] as const) {
      const cell = matrixCell(page, `icon=glyph size=${size}`);
      const iconBox = await cell.locator('.ui-label__icon').boundingBox();
      const labelBox = await cell.locator('.ui-label__label').boundingBox();
      expect(iconBox?.width).toBe(icon);
      expect(Math.round((labelBox?.x ?? 0) - ((iconBox?.x ?? 0) + (iconBox?.width ?? 0)))).toBe(
        gap,
      );
    }
  });

  test('UIC-LABEL-1.1 UIC-LABEL-1.3 truncates on one line and keeps the full text', async ({
    page,
    lab,
  }) => {
    const truncated = page.locator(`${cellSelector('option=truncate size=md')} .ui-label__label`);
    const wrapped = matrixCell(page, 'option=default size=md').locator('.ui-label__label');
    const truncatedBox = await truncated.boundingBox();
    const wrappedBox = await wrapped.boundingBox();
    expect(truncatedBox?.height).toBeLessThan(wrappedBox?.height ?? 0);
    await expect(truncated).toHaveText(/narrow column$/);
    expect(await truncated.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    await lab.expectAccessible();
  });

  test('UIC-LABEL-1.6 shows a cut label whole in a tooltip', async ({ page }) => {
    const truncated = page.locator(`${cellSelector('option=truncate size=md')} .ui-label__label`);
    await expect(truncated).toHaveClass(/ui-truncation-tooltip/);
    await truncated.hover();
    await expect(page.getByRole('tooltip')).toHaveText(/narrow column$/);
    await page.mouse.move(0, 0);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(
      matrixCell(page, 'option=default size=md').locator('.ui-label__label'),
    ).not.toHaveClass(/ui-truncation-tooltip/);
  });
  test('UIC-LABEL-1.3 hides a collapsible label when its own room is narrow', async ({ page }) => {
    for (const placement of ['alone', 'in a row']) {
      for (const [room, isShown] of [
        ['96px', false],
        ['160px', true],
        ['320px', true],
      ] as const) {
        const cell = matrixCell(page, `placement=${placement} room=${room}`);
        const label = cell.locator('.ui-label__label');
        await expect(label).toHaveText('Collapsible settings');
        const width = (await label.boundingBox())?.width ?? 0;
        expect(width > 1, `${placement} in ${room} shows its text`).toBe(isShown);
      }
    }
  });
});

test('UIC-LABEL-1.4 announces a changed label politely, assertively or not at all', async ({
  page,
  lab,
}) => {
  for (const mode of ['off', 'polite', 'assertive']) {
    const demo = page.locator(`[data-lab-live="${mode}"]`);
    const label = demo.locator('.ui-label');
    if (mode === 'off') await expect(label).not.toHaveAttribute('aria-live');
    else await expect(label).toHaveAttribute('aria-live', mode);
    await expect(label).toHaveText('Synced 2 minutes ago');
    await demo.getByRole('button', { name: `Change the ${mode} status` }).press('Enter');
    await expect(label).toHaveText('Syncing…');
  }
  await lab.expectAccessible();
});

test('UIC-LABEL-1.4 hides the whole label with hidden', async ({ page }) => {
  for (const size of ['sm', 'md', 'lg']) {
    const label = matrixCell(page, `option=hidden size=${size}`).locator('.ui-label');
    await expect(label).toBeAttached();
    await expect(label).toBeHidden();
  }
});
