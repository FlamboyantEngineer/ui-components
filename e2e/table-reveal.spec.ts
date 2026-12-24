import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures.js';

/** Whether the element lies inside the visible box of the scroller around it. */
async function isInView(element: Locator, scroller: Locator): Promise<boolean> {
  const [box, view] = await Promise.all([element.boundingBox(), scroller.boundingBox()]);
  if (!box || !view) return false;
  return (
    box.y >= view.y - 1 &&
    box.y + box.height <= view.y + view.height + 1 &&
    box.x >= view.x - 1 &&
    box.x + box.width <= view.x + view.width + 1
  );
}

test.describe('Table handle', () => {
  test('UIC-TABLE-19.1 UIC-TABLE-19.3 reveals an undrawn row of a virtualized table and focuses a cell', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Revealing rows by id' });
    const section = page.locator('[data-lab-section="Revealing rows by id"]');
    const table = section.getByRole('treegrid', { name: 'Stops' });
    const scroller = section.locator('[data-lab="reveal-virtualized"] .ui-table__scroll');
    const result = section.locator('[data-lab-output="Reveal result"]');
    await expect(table.getByRole('row', { name: /Stop 250\b/ })).toHaveCount(0);
    const reveal = section.getByRole('button', { name: 'Reveal stop 250' });
    await reveal.click();
    await expect(result).toHaveText('found');
    const row = table.getByRole('row', { name: /Stop 250\b/ });
    await expect(row).toBeVisible();
    expect(await isInView(row, scroller)).toBe(true);
    // Revealing leaves focus on the button that asked.
    await expect(reveal).toBeFocused();

    await section.getByRole('button', { name: 'Focus the note of stop 280' }).click();
    await expect(result).toHaveText('found');
    const cell = table.getByRole('row', { name: /Stop 280\b/ }).locator('[data-column="note"]');
    await expect(cell).toBeFocused();
    expect(await isInView(cell, scroller)).toBe(true);
    await page.keyboard.press('ArrowDown');
    await expect(
      table.getByRole('row', { name: /Stop 281\b/ }).locator('[data-column="note"]'),
    ).toBeFocused();

    await section.getByRole('button', { name: 'Reveal stop 1A' }).click();
    await expect(result).toHaveText('not found (collapsed)');
    await section.getByRole('button', { name: 'Reveal stop 999' }).click();
    await expect(result).toHaveText('not found (missing)');

    const pinned = table.getByRole('row', { name: /Stop 300\b/ });
    await expect(pinned).toHaveCount(0);
    const revealPinned = section.getByRole('button', { name: 'Reveal pinned stop 300' });
    await revealPinned.press('Enter');
    await expect(result).toHaveText('found');
    await expect(pinned).toHaveAttribute('data-pinned', 'bottom');
    await expect(revealPinned).toBeFocused();
    // The whole lab is checked in e2e/accessibility.spec.ts; this checks the section it drove.
    await lab.expectAccessible('[data-lab-section="Revealing rows by id"]');
  });

  test('UIC-TABLE-19.1 scrolls a right-to-left table across to a focused cell', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Revealing rows by id' });
    const section = page.locator('[data-lab-section="Revealing rows by id"]');
    const scroller = section.locator('[data-lab="reveal-rtl"]');
    await section.getByRole('button', { name: 'Focus the note of stop 40' }).click();
    await expect(section.locator('[data-lab-output="Right-to-left reveal result"]')).toHaveText(
      'found',
    );
    const row = section
      .getByRole('grid', { name: 'Stops, right to left' })
      .getByRole('row', { name: /Stop 40\b/ });
    await expect(row).toHaveAttribute('data-pinned', 'top');
    const cell = row.locator('[data-column="note"]');
    await expect(cell).toBeFocused();
    expect(await isInView(cell, scroller)).toBe(true);
  });

  test('UIC-TABLE-19.1 focuses the row in the table whose handle was called', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Revealing rows by id' });
    const demo = page.locator('[data-lab="reveal-nested-table"]');
    const related = demo.getByRole('grid', { name: 'Related stops' });
    await expect(related.getByRole('row', { name: /Related stop 2\b/ })).toBeVisible();
    await demo.getByRole('button', { name: 'Focus the main stop 2' }).click();
    await expect(demo.getByRole('row', { name: /^Stop 2\b/ })).toBeFocused();
  });

  test('UIC-TABLE-7.3 UIC-TABLE-19.1 reveals a row after the table stops virtualizing while scrolled to the end', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Revealing rows by id' });
    const section = page.locator('[data-lab-section="Revealing rows by id"]');
    const scroller = section.locator('[data-lab="reveal-threshold"] .ui-table__scroll');
    await expect(section.locator('[data-lab="reveal-threshold"] .ui-table')).toHaveAttribute(
      'data-virtualized',
      'true',
    );
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await section.getByRole('button', { name: 'Remove stop 101' }).click();
    await expect(section.locator('[data-lab="reveal-threshold"] .ui-table')).not.toHaveAttribute(
      'data-virtualized',
    );
    await section.getByRole('button', { name: 'Reveal the first stop' }).click();
    await expect(section.locator('[data-lab-output="Threshold reveal result"]')).toHaveText(
      'found',
    );
    const row = section
      .locator('[data-lab="reveal-threshold"]')
      .getByRole('row', { name: /^Stop 1\b/ });
    expect(await isInView(row, scroller)).toBe(true);
    // A scroll made by code stays put: a later change inside the table, here a hover state the
    // host's row content draws, does not send the view back to the offset it had while virtualized.
    await scroller.evaluate((element) => {
      element.scrollTop = 0;
    });
    await scroller.evaluate((element) => {
      element.querySelector('[role="row"]')?.setAttribute('data-hovered', 'true');
      element.querySelector('[role="rowheader"]')?.append(document.createElement('span'));
    });
    // oxlint-disable-next-line playwright/no-wait-for-timeout -- proves the hover and the new content do not scroll the table
    await page.waitForTimeout(100);
    expect(await scroller.evaluate((element) => element.scrollTop)).toBe(0);
  });

  test('UIC-TABLE-19.3 focuses an undrawn row of a table that follows the page’s scroll', async ({
    page,
    lab,
  }) => {
    await lab.open('table', { section: 'Virtualizing by itself' });
    const section = page.locator('[data-lab="auto-virtualized"]');
    const row = section.locator('[role="row"][data-key*="reading-250"]');
    await section.scrollIntoViewIfNeeded();
    await expect(row).toHaveCount(0);
    await section.getByRole('button', { name: 'Focus reading 250' }).click();
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
  });
});
