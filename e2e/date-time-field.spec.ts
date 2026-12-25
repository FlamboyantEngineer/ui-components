import type { Locator, Page } from '@playwright/test';
import { requireDefined } from '../src/utils/require-defined.js';
import { expectPopoverFits } from './date-popover-fit.js';
import { controlHeight, expect, labField, matrix, matrixCell, test } from './fixtures.js';
import { boxOf } from './rects.js';

function cell(page: Page, state: string, mode: string): Locator {
  return matrixCell(page, `state=${state} mode=${mode}`, { family: 'modes' });
}

const committed = (page: Page) => page.locator('[data-lab-output="Committed"]');

test.describe('Date Time Field lab', () => {
  test('UIC-DATE-TIME-FIELD-1.1 UIC-DATE-TIME-FIELD-1.6 keeps saved values and empty segments within narrow frames', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', {
      section: 'Saved values and placeholders in narrow columns',
    });
    const narrow = matrix(page, 'narrow');
    await expect(narrow.locator('.ui-date-time-field__previous')).toHaveCount(3);
    const cut = matrixCell(page, 'content=saved value mode=date-time-range').locator(
      '.ui-field-previous-value__value',
    );
    expect(await cut.evaluate((node) => node.scrollWidth > node.clientWidth)).toBe(true);
    // Only a block of text ends in the ellipsis: a flex or grid box cuts a letter in half.
    await expect(cut).toHaveCSS('text-overflow', 'ellipsis');
    await expect(cut).toHaveCSS('display', /^(inline-)?block$/);
    await expect(narrow.locator('[data-placeholder]').first()).toBeVisible();
    const contained = await narrow.locator('.ui-date-time-field__group').evaluateAll((frames) =>
      frames.every((frame) => {
        const box = frame.getBoundingClientRect();
        return [
          ...frame.querySelectorAll(
            '.ui-date-time-field__segment, .ui-date-time-field__previous, .ui-date-time-field__button',
          ),
        ].every((part) => {
          const rect = part.getBoundingClientRect();
          return (
            rect.left >= box.left - 0.5 &&
            rect.right <= box.right + 0.5 &&
            rect.top >= box.top - 0.5 &&
            rect.bottom <= box.bottom + 0.5
          );
        });
      }),
    );
    expect(contained).toBe(true);
    const last = narrow.locator('[data-type="minute"]').last();
    await last.click();
    await expect(last).toBeFocused();
  });

  test('UIC-DATE-TIME-FIELD-1.6 keeps a reversed previous range readable', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Corrected range' });
    const previous = labField(page, 'reversed-previous').locator('.ui-date-time-field__previous');
    await expect(previous).toHaveText('Apr 3, 2026 – Apr 1, 2026');
  });
  test('UIC-DATE-TIME-FIELD-1.1 draws each mode in every state', async ({ page, lab }) => {
    await lab.open('date-time-field', { section: 'Modes and states' });
    const cells = matrix(page, 'modes').locator('td[data-lab-cell]');
    expect(await cells.count()).toBe(8 * 5);
    const date = cell(page, 'resting', 'date');
    await expect(date.getByRole('group', { name: 'Due' })).toHaveCSS(
      'height',
      `${await controlHeight(page, 'md')}px`,
    );
    await expect(date.getByRole('spinbutton', { name: /^month/ })).toHaveText('4');
    await expect(date.getByRole('button', { name: /Calendar/ })).toBeVisible();
    await expect(
      cell(page, 'resting', 'time').getByRole('button', { name: /Calendar/ }),
    ).toHaveCount(0);
    await expect(
      cell(page, 'resting', 'date-range').locator('.ui-date-time-field__input'),
    ).toHaveCount(2);
    await expect(
      cell(page, 'dirty', 'date').locator('.ui-date-time-field__previous del'),
    ).toHaveText('Apr 10, 2026');
    await expect(cell(page, 'read-only', 'date').locator('.ui-date-time-field__group')).toHaveCSS(
      'border-top-style',
      'dashed',
    );
    await expect(
      cell(page, 'disabled', 'date').getByRole('button', { name: /Calendar/ }),
    ).toBeDisabled();
  });

  test('UIC-DATE-TIME-FIELD-1.3 UIC-DATE-TIME-FIELD-2.1 UIC-DATE-TIME-FIELD-2.2 picks from the calendar and clears', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Bounds and calendar' });
    const bounded = labField(page, 'bounded');
    const group = bounded.getByRole('group', { name: 'Delivery' });
    await bounded.getByRole('button', { name: /Calendar/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const groupBox = await group.boundingBox();
    const dialogBox = await dialog.boundingBox();
    expect(requireDefined(dialogBox).y).toBeGreaterThan(requireDefined(groupBox).y);
    await expect(dialog.getByRole('grid', { name: /April 2026/ })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /April 13, 2026/ })).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(committed(page)).toHaveText('"2026-04-14"');
    await bounded.getByRole('button', { name: /Calendar/ }).click();
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(committed(page)).toHaveText('null');
    await expect(group.getByRole('spinbutton', { name: /^month/ })).toHaveAttribute(
      'data-placeholder',
      'true',
    );
  });

  test('UIC-DATE-TIME-FIELD-2.1 leaves the page scrollable with the calendar open and closes on an outside press', async ({
    page,
    lab,
  }) => {
    // The whole lab, for a page that scrolls.
    await lab.open('date-time-field');
    const arrival = labField(page, 'scroll-page');
    await arrival.scrollIntoViewIfNeeded();
    const group = arrival.getByRole('group', { name: 'Arrival' });
    await arrival.getByRole('button', { name: /Calendar/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const gap = async () => Math.round((await boxOf(dialog)).y - (await boxOf(group)).y);
    const offset = await gap();
    const top = await page.evaluate(() => window.scrollY);
    const box = await boxOf(dialog);
    await page.mouse.move(box.x + box.width + 40, box.y + 10);
    await page.mouse.wheel(0, 120);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top);
    await expect(dialog).toBeVisible();
    await expect.poll(gap).toBe(offset);
    // The calendar still picks after the scroll.
    await dialog.getByRole('button', { name: /April 15, 2026/ }).click();
    await expect(dialog).toBeHidden();
    await expect(group.getByRole('spinbutton', { name: /^day/ })).toHaveText('15');

    await arrival.getByRole('button', { name: /Calendar/ }).click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();

    // A scroll of a box holding the field scrolls the box and closes the calendar.
    const scrollBox = page.locator('[data-lab-scroll-box]');
    await labField(page, 'scroll-box')
      .getByRole('button', { name: /Calendar/ })
      .click();
    await expect(dialog).toBeVisible();
    const boxRect = await boxOf(scrollBox);
    await page.mouse.move(boxRect.x + boxRect.width - 20, boxRect.y + boxRect.height - 10);
    await page.mouse.wheel(0, 60);
    await expect.poll(() => scrollBox.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(dialog).toBeHidden();
  });

  test('UIC-DATE-TIME-FIELD-1.4 keeps a typed value outside the bounds uncommitted and refuses outside days', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Bounds and calendar' });
    const bounded = labField(page, 'bounded');
    await bounded.getByRole('spinbutton', { name: /^month/ }).focus();
    await page.keyboard.type('05');
    await expect(bounded.locator('.ui-field__message')).toHaveText(
      /Choose a value on or before Apr 30, 2026\./,
    );
    await expect(committed(page)).toHaveText('"2026-04-13"');
    await expect(bounded.locator('.ui-date-time-field__group')).toHaveCSS(
      'border-top-color',
      'rgb(207, 34, 46)',
    );
    await bounded.getByRole('button', { name: 'Restore Delivery' }).click();
    await bounded.getByRole('button', { name: /Calendar/ }).click();
    await expect(page.getByRole('button', { name: /March 31, 2026/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('UIC-DATE-TIME-FIELD-1.3 commits a typed date once, on Enter or when focus leaves the field', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Bounds and calendar' });
    const bounded = labField(page, 'bounded');
    const commits = page.locator('[data-lab-output="Commits"]');
    const day = bounded.getByRole('spinbutton', { name: /^day/ });
    await day.focus();
    await page.keyboard.type('20');
    await expect(day).toHaveText('20');
    await expect(bounded).toHaveAttribute('data-dirty', 'true');
    await expect(committed(page)).toHaveText('"2026-04-13"');
    await page.keyboard.press('Enter');
    await expect(committed(page)).toHaveText('"2026-04-20"');
    await expect(commits).toHaveText('1');
    await day.focus();
    await page.keyboard.type('2');
    await page.keyboard.type('1');
    await expect(day).toHaveText('21');
    await expect(commits).toHaveText('1');
    await page.mouse.click(5, 5);
    await expect(committed(page)).toHaveText('"2026-04-21"');
    await expect(commits).toHaveText('2');
  });

  test('UIC-FIELD-4.1 UIC-DATE-TIME-FIELD-1.4 reaches the restore button of an uncommitted value by Tab', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Bounds and calendar' });
    const bounded = labField(page, 'bounded');
    await bounded.getByRole('spinbutton', { name: /^month/ }).focus();
    await page.keyboard.type('05');
    await expect(bounded).toHaveAttribute('data-dirty', 'true');
    await bounded.getByRole('spinbutton', { name: /^year/ }).focus();
    // The restore button sits before the calendar button inside the frame, in reading order.
    await page.keyboard.press('Tab');
    await expect(bounded.getByRole('button', { name: 'Restore Delivery' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(bounded.getByRole('button', { name: /Calendar/ })).toBeFocused();
    await expect(bounded).toHaveAttribute('data-dirty', 'true');
    await expect(committed(page)).toHaveText('"2026-04-13"');
  });

  test('UIC-DATE-TIME-FIELD-2.1 passes axe in the dark theme, with the calendar open', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Range', theme: 'dark' });
    await labField(page, 'range')
      .getByRole('button', { name: /Calendar/ })
      .click();
    await expect(page.getByRole('grid')).toHaveCount(2);
    await lab.expectAccessible('.ui-date-time-field__popover');
  });

  test('UIC-DATE-TIME-FIELD-3.1 UIC-DATE-TIME-FIELD-3.2 refuses unavailable days and offers presets', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Unavailable dates and presets' });
    const picked = page.locator('[data-lab-output="Picked"]');
    const availability = labField(page, 'availability');
    await availability.getByRole('button', { name: /Calendar/ }).click();
    const dialog = page.getByRole('dialog');
    const saturday = dialog.getByRole('button', { name: /Saturday, April 18, 2026/ });
    await expect(saturday).toHaveCSS('text-decoration-line', 'none');
    await expect(saturday).toHaveAttribute('aria-disabled', 'true');
    const presets = dialog.locator('.ui-date-time-field__presets');
    const calendar = dialog.locator('.ui-date-time-field__calendar');
    expect((await boxOf(presets)).x).toBeLessThan((await boxOf(calendar)).x);
    await expect(dialog.getByRole('button', { name: 'A Saturday' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Last year' })).toBeDisabled();
    await lab.expectAccessible('.ui-date-time-field__popover');
    await dialog.getByRole('button', { name: 'Start of April' }).click();
    await expect(dialog).toBeHidden();
    await expect(picked).toHaveText('"2026-04-01"');
    const day = availability.getByRole('spinbutton', { name: /^day/ });
    await day.focus();
    await page.keyboard.type('04');
    await expect(availability.locator('.ui-field__message')).toHaveText(
      'Choose an available date.',
    );
    await expect(picked).toHaveText('"2026-04-01"');

    await labField(page, 'range-presets')
      .getByRole('button', { name: /Calendar/ })
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Easter week' }).click();
    await expect(picked).toHaveText('{"start":"2026-04-06","end":"2026-04-12"}');
  });

  test('UIC-DATE-TIME-FIELD-3.3 jumps to a month and a year from the heading selects', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Month and year selects' });
    await labField(page, 'heading')
      .getByRole('button', { name: /Calendar/ })
      .click();
    const dialog = page.getByRole('dialog');
    const month = dialog.locator('.ui-date-time-field__calendar-select[data-unit="month"] button');
    await month.click();
    await page.getByRole('option', { name: 'Dec' }).click();
    await expect(dialog.getByRole('grid', { name: /December 2026/ })).toBeVisible();
    const year = dialog.locator('.ui-date-time-field__calendar-select[data-unit="year"] button');
    await year.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('option', { name: '2028' }).click();
    await expect(dialog.getByRole('grid', { name: /December 2028/ })).toBeVisible();
    await expect(dialog).toBeVisible();
    await lab.expectAccessible('.ui-date-time-field__popover');
    await dialog.getByRole('button', { name: /December 1, 2028/ }).click();
    await expect(labField(page, 'heading').getByRole('spinbutton', { name: /^year/ })).toHaveText(
      '2028',
    );
  });

  test('UIC-DATE-TIME-FIELD-4.1 edits seconds', async ({ page, lab }) => {
    await lab.open('date-time-field', {
      section: 'Seconds, hour cycle, time zones and date-time ranges',
    });
    const zonedOutput = page.locator('[data-lab-output="Zoned"]');
    const seconds = labField(page, 'seconds');
    await expect(seconds.getByRole('spinbutton', { name: /^hour/ })).toHaveText('06');
    await expect(seconds.getByRole('spinbutton', { name: /^second/ })).toHaveText('15');
    await seconds.getByRole('spinbutton', { name: /^second/ }).focus();
    await page.keyboard.press('ArrowUp');
    // A typed step commits on Enter (UIC-DATE-TIME-FIELD-1.3).
    await page.keyboard.press('Enter');
    await expect(zonedOutput).toHaveText('"06:30:16"');
    await lab.expectAccessible();
  });

  test('UIC-DATE-TIME-FIELD-4.2 edits a zoned hour', async ({ page, lab }) => {
    await lab.open('date-time-field', {
      section: 'Seconds, hour cycle, time zones and date-time ranges',
    });
    const zonedOutput = page.locator('[data-lab-output="Zoned"]');
    const zoned = labField(page, 'zoned');
    await expect(zoned.getByRole('spinbutton', { name: /^hour/ })).toHaveText('12');
    await expect(zoned.locator('[data-type="timeZoneName"]')).toHaveText(/GMT\+9/);
    await zoned.getByRole('spinbutton', { name: /^hour/ }).focus();
    await page.keyboard.press('ArrowUp');
    // A typed step commits on Enter (UIC-DATE-TIME-FIELD-1.3).
    await page.keyboard.press('Enter');
    await expect(zonedOutput).toHaveText('"2026-04-13T13:00:00+09:00[Asia/Tokyo]"');
    await lab.expectAccessible();
  });

  test('UIC-DATE-TIME-FIELD-4.3 edits a time-range endpoint', async ({ page, lab }) => {
    await lab.open('date-time-field', {
      section: 'Seconds, hour cycle, time zones and date-time ranges',
    });
    const zonedOutput = page.locator('[data-lab-output="Zoned"]');
    const range = labField(page, 'time-range');
    await expect(range.locator('[data-type="timeZoneName"]')).toHaveCount(0);
    await range.getByRole('spinbutton', { name: /^hour/ }).nth(1).focus();
    await page.keyboard.press('ArrowDown');
    // A typed step commits on Enter (UIC-DATE-TIME-FIELD-1.3).
    await page.keyboard.press('Enter');
    await expect(zonedOutput).toHaveText(
      '{"start":"2026-04-13T09:00:00+00:00[UTC]","end":"2026-04-13T16:00:00+00:00[UTC]"}',
    );
    await lab.expectAccessible();
  });

  test('UIC-DATE-TIME-FIELD-4.4 shows a range end error from its form until that end changes', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: "Errors for a range's ends" });
    const stay = labField(page, 'server-error');
    const booking = page.locator('[data-lab-output="Booking"]');
    await expect(stay.getByText('This end date is fully booked.')).toBeVisible();
    await page.getByRole('button', { name: 'Book' }).click();
    await expect(booking).toHaveText('none');
    await stay.getByRole('spinbutton', { name: /^day/ }).nth(1).focus();
    await page.keyboard.press('ArrowUp');
    await expect(stay.getByText('This end date is fully booked.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Book' }).click();
    await expect(booking).toHaveText('sent');
  });

  for (const dir of ['ltr', 'rtl'] as const) {
    test(`UIC-DATE-TIME-FIELD-2.1 UIC-DATE-TIME-FIELD-3.5 fits its calendars in a 320 pixel viewport (${dir})`, async ({
      page,
      lab,
    }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await lab.open('date-time-field', {
        section: [
          'Range',
          'Unavailable dates and presets',
          'Month and year selects',
          'Visible months',
        ],
      });
      await page.evaluate((value) => document.documentElement.setAttribute('dir', value), dir);
      for (const name of ['range', 'availability', 'range-presets', 'heading', 'visible-months']) {
        const trigger = labField(page, name).getByRole('button', { name: /Calendar/ });
        await trigger.scrollIntoViewIfNeeded();
        await trigger.click();
        await expectPopoverFits(page.locator('.ui-date-time-field__popover'));
        await page.keyboard.press('Escape');
        await expect(page.locator('.ui-date-time-field__popover')).toHaveCount(0);
      }
    });
  }
});

test.describe('Date Time Field lab in another time zone', () => {
  test.use({ timezoneId: 'America/New_York' });

  test('UIC-DATE-TIME-FIELD-1.2 shows an offset value as wall time in the browser zone', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', {
      section: 'Seconds, hour cycle, time zones and date-time ranges',
    });
    const launch = labField(page, 'offset');
    await expect(launch.getByRole('spinbutton', { name: /^hour/ })).toHaveText('11');
    await expect(launch.getByRole('spinbutton', { name: /^day/ })).toHaveText('13');
  });
});

test('UIC-DATE-TIME-FIELD-1.1 keeps the space before the day period', async ({ page, lab }) => {
  await lab.open('date-time-field', { section: 'Modes and states' });
  const period = cell(page, 'resting', 'date-time').locator('[data-type="dayPeriod"]').first();
  const space = period.locator('xpath=preceding-sibling::*[1]');
  await expect(space).toHaveAttribute('data-type', 'literal');
  expect(await space.evaluate((element) => element.textContent)).toBe(' ');
  expect((await space.boundingBox())?.width).toBeGreaterThan(1);
});

test('UIC-DATE-TIME-FIELD-1.1 keeps the label beside the control and a range inside its frame', async ({
  page,
  lab,
}) => {
  await lab.open('date-time-field', {
    section: ['Layouts', 'Seconds, hour cycle, time zones and date-time ranges'],
  });
  const after = matrixCell(page, 'layout=control-label').locator('.ui-date-time-field');
  const group = await boxOf(after.locator('.ui-date-time-field__group'));
  const label = await boxOf(after.locator('.ui-field__label'));
  const gap = label.x - (group.x + group.width);
  expect(gap).toBeGreaterThanOrEqual(4);
  expect(gap).toBeLessThanOrEqual(8);

  const shift = page.locator('[data-lab-field="time-range"]');
  const contained = () =>
    shift.locator('.ui-date-time-field__group').evaluate((frame) => {
      const box = frame.getBoundingClientRect();
      const parts = [
        ...frame.querySelectorAll(
          '.ui-date-time-field__segment, .ui-date-time-field__separator, .ui-date-time-field__button',
        ),
      ];
      return parts.every((part) => {
        const rect = part.getBoundingClientRect();
        return (
          rect.left >= box.left - 0.5 &&
          rect.right <= box.right + 0.5 &&
          rect.top >= box.top - 0.5 &&
          rect.bottom <= box.bottom + 0.5
        );
      });
    });
  expect(await contained()).toBe(true);
  expect(
    await shift.locator('.ui-date-time-field__group').evaluate((frame) => frame.clientHeight),
  ).toBeLessThan(40);
  await page.setViewportSize({ width: 330, height: 800 });
  await expect.poll(contained).toBe(true);
  const end = shift.getByRole('spinbutton', { name: /minute/i }).last();
  await end.click();
  await expect(end).toBeFocused();
  await shift.getByRole('button', { name: /Calendar/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

const time = (page: Page) => page.locator('[data-lab-output="Time"]');
test.describe('Date Time Field time picker', () => {
  test('UIC-DATE-TIME-FIELD-4.6 steps time segments with the wheel and the step buttons, without scrolling the page', async ({
    page,
    lab,
  }) => {
    // The whole lab, for a page the wheel could scroll.
    await lab.open('date-time-field');
    const opening = labField(page, 'time-picker');
    await opening.scrollIntoViewIfNeeded();
    await expect(opening.getByRole('dialog')).toHaveCount(0);
    const minute = opening.getByRole('spinbutton', { name: /minute/i });
    const scrollY = await page.evaluate(() => window.scrollY);
    const box = await boxOf(minute);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -100);
    await expect(time(page)).toHaveText('"09:31"');
    await expect(minute).toBeFocused();
    await page.mouse.wheel(0, 100);
    await page.mouse.wheel(0, 100);
    await expect(time(page)).toHaveText('"09:29"');
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await opening.getByRole('button', { name: 'Later' }).click();
    await expect(time(page)).toHaveText('"09:30"');
    await expect(minute).toBeFocused();
    const steps = await boxOf(opening.locator('.ui-date-time-field__steps'));
    const frame = await boxOf(opening.locator('.ui-date-time-field__group'));
    expect(steps.y).toBeGreaterThanOrEqual(frame.y);
    expect(steps.y + steps.height).toBeLessThanOrEqual(frame.y + frame.height);
    await lab.expectAccessible('[data-lab-field="time-picker"]');
  });

  test('UIC-DATE-TIME-FIELD-4.6 shows time columns under the calendar of a range, within the bounds', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Time picker' });
    await labField(page, 'range-picker')
      .getByRole('button', { name: /Calendar/ })
      .click();
    const end = page.getByRole('group', { name: 'End time' });
    await end.getByRole('listbox', { name: 'Hours' }).getByRole('option', { name: '18' }).click();
    await expect(time(page)).toHaveText(
      JSON.stringify({ start: '2026-04-13T10:00', end: '2026-04-14T18:00' }),
    );
    await expect(
      page
        .getByRole('group', { name: 'Start time' })
        .getByRole('listbox', { name: 'Hours' })
        .getByRole('option', { name: '08' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
});

test.describe('Date Time Field lab, Buddhist calendar', () => {
  test('UIC-DATE-TIME-FIELD-1.3 keeps the date while a Buddhist year is typed and commits it', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Buddhist calendar years' });
    const buddhist = labField(page, 'buddhist');
    await buddhist.locator('[data-type="year"]').click();
    await page.keyboard.type('2570');
    await expect(buddhist.locator('[data-type="day"]')).toHaveText('13');
    await expect(buddhist.locator('[data-type="month"]')).toHaveText('4');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-lab-output="Buddhist"]')).toHaveText('"2027-04-13"');
  });
});

test('UIC-DATE-TIME-FIELD-4.4 submits canonical wall time even before the first edit', async ({
  page,
  lab,
}) => {
  await lab.open('date-time-field', { section: 'Forms' });
  const appointment = labField(page, 'canonical-time');
  const form = page.locator('form').filter({ has: appointment });
  const submit = form.getByRole('button', { name: 'Submit' });
  const result = form.locator('[data-lab-output="Form"]');
  await submit.click();
  await expect(result).toContainText('at=2026-04-13T12:00 ');
  const minute = appointment.locator('[data-type="minute"]');
  await minute.press('ArrowUp');
  await submit.click();
  await expect(result).toContainText('at=2026-04-13T12:01 ');
  await minute.press('ArrowDown');
  await submit.click();
  await expect(result).toContainText('at=2026-04-13T12:00 ');
});

test('UIC-FIELD-1.1 focuses the first segment by a press on the label', async ({ page, lab }) => {
  await lab.open('date-time-field', { section: 'Modes and states' });
  const date = cell(page, 'resting', 'date');
  await date.locator('.ui-field__label').first().click();
  await expect(date.getByRole('spinbutton').first()).toBeFocused();
});

/** Where a segment starts, from the page's left. */
async function left(scope: Locator, type: string) {
  return (await boxOf(scope.locator(`[data-type="${type}"]`))).x;
}

test.describe('Date Time Field in Hebrew', () => {
  test.use({ locale: 'he-IL' });

  test('UIC-DATE-TIME-FIELD-1.1 UIC-LABS-3.1 keeps the order of a time and a date right to left', async ({
    page,
    lab,
  }) => {
    await lab.open('date-time-field', { section: 'Modes and states' });
    await page.locator('html').evaluate((root) => root.setAttribute('dir', 'rtl'));
    const time = cell(page, 'resting', 'time');
    expect(await left(time, 'hour')).toBeLessThan(await left(time, 'minute'));
    const date = cell(page, 'resting', 'date');
    expect(await left(date, 'day')).toBeLessThan(await left(date, 'month'));
    expect(await left(date, 'month')).toBeLessThan(await left(date, 'year'));
  });
});
