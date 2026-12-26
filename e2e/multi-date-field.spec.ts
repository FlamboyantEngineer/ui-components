import { expect, labField, labTest, matrixCell } from './fixtures.js';
import { boxOf } from './rects.js';

const test = labTest('multi-date-field');

test.describe('Multi Date Field lab', () => {
  test('UIC-MULTI-DATE-FIELD-1.3 toggles days by pointer and keyboard across months', async ({
    page,
  }) => {
    const picking = labField(page, 'picking');
    const calendar = picking.locator('.ui-multi-date-field__calendar');
    const output = page.locator('[data-lab-output="Picked"]');
    const tags = picking.getByRole('grid', { name: 'Team days selected values' });
    await expect(tags.getByRole('row')).toHaveCount(2);
    await calendar.getByRole('button', { name: /April 9, 2026/ }).click();
    await expect(output).toHaveText('["2026-04-08","2026-04-09","2026-04-20"]');
    await expect(calendar.getByRole('button', { name: /April 9, 2026/ })).toHaveAttribute(
      'data-selected',
      'true',
    );
    // From 30 April the keyboard crosses into May and picks it.
    await calendar.getByRole('button', { name: /April 30, 2026/ }).click();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(output).toHaveText(
      '["2026-04-08","2026-04-09","2026-04-20","2026-04-30","2026-05-01"]',
    );
    await calendar.getByRole('button', { name: /May 1, 2026/ }).press('Space');
    await expect(output).toHaveText('["2026-04-08","2026-04-09","2026-04-20","2026-04-30"]');
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`UIC-MULTI-DATE-FIELD-1.3 fills the chosen days of a disabled field, ${theme}`, async ({
      page,
      lab,
    }) => {
      await lab.open('multi-date-field', { theme, section: 'States' });
      const chosen = page
        .locator('[role="application"][data-disabled]')
        .getByRole('gridcell', { selected: true })
        .getByRole('button');
      await expect(chosen).toHaveCount(2);
      for (const day of await chosen.all())
        await expect(day).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    });
  }

  test('UIC-MULTI-DATE-FIELD-1.3 removes dates from their tags and keeps focus in the field', async ({
    page,
  }) => {
    const picking = labField(page, 'picking');
    const tags = picking.getByRole('grid', { name: 'Team days selected values' });
    await tags.getByRole('row').first().focus();
    await page.keyboard.press('Delete');
    await expect(tags.getByRole('row')).toHaveCount(1);
    await expect(tags.getByRole('row').first()).toBeFocused();
    await page.keyboard.press('Backspace');
    await expect(tags).toHaveCount(0);
    await expect(picking.locator('.ui-date-time-field__calendar-cell[tabindex="0"]')).toBeFocused();
    await expect(page.locator('[data-lab-output="Picked"]')).toHaveText('[]');
  });

  test('UIC-MULTI-DATE-FIELD-1.4 refuses unavailable days and days past the limit', async ({
    page,
  }) => {
    const rules = labField(page, 'rules');
    const output = page.locator('[data-lab-output="Office"]');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on an unavailable day selects nothing
    await rules.getByRole('button', { name: /Saturday, April 18, 2026/ }).click({ force: true });
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on a taken day selects nothing
    await rules.getByRole('button', { name: /Wednesday, April 15, 2026/ }).click({ force: true });
    await expect(output).toHaveText('[]');
    await rules.getByRole('button', { name: /Thursday, April 16, 2026/ }).click();
    await expect(output).toHaveText('["2026-04-13","2026-04-14","2026-04-16"]');
    const friday = rules.getByRole('button', { name: /Friday, April 17, 2026/ });
    await expect(friday).toHaveAttribute('data-unavailable', 'true');
    // oxlint-disable-next-line playwright/no-force-option -- proves a press on an unavailable day selects nothing
    await friday.click({ force: true });
    await expect(output).toHaveText('["2026-04-13","2026-04-14","2026-04-16"]');
  });

  test('UIC-MULTI-DATE-FIELD-1.1 mirrors right to left with week numbers at the inline start', async ({
    page,
  }) => {
    await page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
    const planning = labField(page, 'planning');
    await expect(planning.getByRole('grid')).toHaveCount(2);
    const week = await boxOf(planning.getByRole('rowheader').first());
    const day = await boxOf(planning.locator('.ui-date-time-field__calendar-cell').first());
    expect(week.x).toBeGreaterThan(day.x);
  });
});

test('UIC-MULTI-DATE-FIELD-1.4 marks a changed, warned and read-only calendar on its frame', async ({
  page,
}) => {
  const frame = (state: string) =>
    matrixCell(page, `state=${state}`)
      .locator('.ui-multi-date-field__calendar')
      .evaluate((element) => {
        const { borderTopColor, borderTopStyle, backgroundColor } = getComputedStyle(element);
        return { borderTopColor, borderTopStyle, backgroundColor };
      });
  const resting = await frame('resting');
  const [dirty, warning, readOnly] = [
    await frame('dirty'),
    await frame('warning'),
    await frame('read-only'),
  ];
  const colors = [resting, dirty, warning].map((style) => style.borderTopColor);
  expect(new Set(colors).size).toBe(3);
  expect(readOnly.borderTopStyle).toBe('dashed');
  expect(readOnly.backgroundColor).not.toBe(resting.backgroundColor);
});
