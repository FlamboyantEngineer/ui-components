import type { Locator, Page } from '@playwright/test';
import { requireDefined } from '../src/utils/require-defined.js';
import { expect, matrixCell, test } from './fixtures.js';
import { labelOf } from './label-of.js';

function output(page: Page, name: string): Locator {
  return page.locator(`[data-lab-output="${name}"]`);
}

function mode(page: Page, name: string): Locator {
  return matrixCell(page, `mode=${name}`);
}

test.describe('Form lab', () => {
  test('UIC-FORM-1.1 UIC-FORM-1.2 blocks a submit with errors and focuses the first invalid field', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const booking = page.locator('[data-lab-form="booking"]');
    const name = booking.getByRole('textbox', { name: 'Name' });
    await expect(booking).toHaveClass(/ui-form/);
    await expect(name).not.toHaveAttribute('aria-invalid');
    await booking.getByRole('button', { name: 'Book' }).click();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(booking.getByRole('group', { name: 'Courses' })).toHaveAccessibleDescription(
      'A value is required.',
    );
    await expect(output(page, 'Booking')).toHaveText('none');
    await name.fill('Ada');
    await booking.getByRole('button', { name: 'Book' }).click();
    const guests = booking.getByRole('textbox', { name: 'Guests' });
    await expect(guests).toBeFocused();
    await guests.fill('3');
    await booking.getByText('Main', { exact: true }).click();
    // The house rules start unchecked, not mixed, and block booking until ticked.
    const rules = booking.getByRole('checkbox', { name: 'Accept the house rules' });
    await expect(rules).not.toBeChecked();
    await expect(rules).not.toBeChecked({ indeterminate: true });
    await booking.getByRole('button', { name: 'Book' }).click();
    await expect(output(page, 'Booking')).toHaveText('none');
    await expect(rules).toBeFocused();
    await booking.getByText('Accept the house rules', { exact: true }).click();
    await booking.getByRole('button', { name: 'Book' }).click();
    await expect(output(page, 'Booking')).toHaveText(
      'name=Ada, guests=3, courses=main, rules=true',
    );
    await lab.expectAccessible();
  });

  test('UIC-FIELD-2.6 UIC-FORM-1.2 resets a submitted form and saves past a read-only error', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const stock = page.locator('[data-lab-form="stock"]');
    const shelf = stock.getByRole('textbox', { name: 'Shelf' });
    await stock.getByRole('button', { name: 'Save' }).click();
    await expect(shelf).toHaveAttribute('aria-invalid', 'true');
    await expect(shelf).toBeFocused();
    await shelf.fill('Top');
    await shelf.press('Tab');
    await expect(output(page, 'Shelf commit')).toHaveText('Top');
    await stock.getByRole('button', { name: 'Reset' }).click();
    await expect(shelf).toHaveValue('');
    await expect(shelf).not.toHaveAttribute('aria-invalid');
    await expect(stock.locator('.ui-field').first()).not.toHaveAttribute('data-touched');
    await expect(output(page, 'Shelf commit')).toHaveText('empty');
    await shelf.fill('Top');
    await stock.getByRole('button', { name: 'Save' }).click();
    await expect(output(page, 'Stock check')).toHaveText('shelf=Top, code=');
    await expect(stock.getByRole('textbox', { name: 'Code' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  test('UIC-FORM-1.4 shows a required field message in each validation mode', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    await expect(mode(page, 'immediate').getByRole('textbox')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    for (const name of ['change', 'blur', 'submit']) {
      await expect(mode(page, name).getByRole('textbox')).not.toHaveAttribute('aria-invalid');
    }
    const change = mode(page, 'change').getByRole('textbox');
    await change.fill('a');
    await change.fill('');
    await expect(change).toHaveAttribute('aria-invalid', 'true');

    const blur = mode(page, 'blur').getByRole('textbox');
    await blur.focus();
    await expect(blur).not.toHaveAttribute('aria-invalid');
    await blur.press('Tab');
    await expect(blur).toHaveAttribute('aria-invalid', 'true');

    const submit = mode(page, 'submit').getByRole('textbox');
    await submit.focus();
    await submit.press('Tab');
    await expect(submit).not.toHaveAttribute('aria-invalid');
    await mode(page, 'submit').getByRole('button', { name: 'Check' }).click();
    await expect(submit).toHaveAttribute('aria-invalid', 'true');
    await expect(submit).toBeFocused();
  });

  test('UIC-FORM-1.3 shows a server error until the value changes', async ({ page, lab }) => {
    await lab.open('form');
    const field = page.locator('[data-lab-field="username"]');
    const username = field.getByRole('textbox', { name: 'Username' });
    await username.fill('ada');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(output(page, 'Sign up')).toHaveText('rejected');
    await expect(username).toHaveAttribute('aria-invalid', 'true');
    await expect(field.locator('.ui-field__message')).toHaveText('This username is taken.');
    await username.press('End');
    await username.pressSequentially('x');
    await expect(username).not.toHaveAttribute('aria-invalid');
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(output(page, 'Sign up')).toHaveText('created adax');
  });

  test('UIC-FORM-1.5 blocks a native submit through the field custom validity', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const field = page.locator('[data-lab-field="email"]');
    const email = field.getByRole('textbox', { name: 'Email' });
    expect(await email.evaluate((input: HTMLInputElement) => input.validationMessage)).toBe(
      'A value is required.',
    );
    await page.getByRole('button', { name: 'Subscribe' }).click();
    await expect(email).toBeFocused();
    await expect(field).toHaveAttribute('data-validation', 'invalid');
    await expect(output(page, 'Newsletter')).toHaveText('none');
    await email.fill('ada');
    expect(await email.evaluate((input: HTMLInputElement) => input.validity.typeMismatch)).toBe(
      true,
    );
    await page.getByRole('button', { name: 'Subscribe' }).click();
    await expect(output(page, 'Newsletter')).toHaveText('none');
    await email.fill('ada@example.com');
    await page.getByRole('button', { name: 'Subscribe' }).click();
    await expect(output(page, 'Newsletter')).toHaveText('email=ada@example.com');
  });

  test('UIC-FORM-1.5 retains focus on the first invalid field in a mixed native form', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const form = page.getByRole('form', { name: 'Schedule a visit' });
    const firstDateSegment = form.getByRole('spinbutton').first();
    const submit = form.getByRole('button', { name: 'Schedule' });
    await submit.click();
    await expect(firstDateSegment).toBeFocused();
    await expect(output(page, 'Visit')).toHaveText('none');
    await page.keyboard.type('04122026');
    await submit.click();
    await expect(form.getByRole('textbox', { name: 'Contact name' })).toBeFocused();
  });

  test('UIC-FIELD-10.1 UIC-FIELD-10.2 disables a fieldset whose fields then never block', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const address = page.getByRole('group', { name: 'Delivery address' });
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(address.getByRole('textbox', { name: 'Street' })).toBeFocused();
    await expect(output(page, 'Delivery')).toHaveText('none');
    await page.getByText('Pick up in store').click();
    await expect(address).toHaveAttribute('data-disabled', 'true');
    await expect(address.getByRole('textbox', { name: 'Street' })).toBeDisabled();
    await expect(address.locator('.ui-switch')).toHaveAttribute('data-disabled', 'true');
    await expect(address.locator('.ui-segmented-choice')).toHaveAttribute('data-disabled', 'true');
    // Pressed by position: a browser still sends pointerdown to a button its fieldset disables.
    const menu = address.getByRole('button', { name: 'Address actions' });
    await expect(menu).toBeDisabled();
    await menu.scrollIntoViewIfNeeded();
    const box = requireDefined(await menu.boundingBox());
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole('menu')).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(output(page, 'Delivery')).toHaveText('nothing');
    await lab.expectAccessible();
  });

  test('UIC-FORM-2.1 UIC-FORM-2.2 UIC-FORM-2.3 UIC-DATE-TIME-FIELD-4.5 UIC-COLOR-FIELD-4.4 refuses an outside save while a draft does not read', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const record = page.locator('[data-lab-form="external-save"]');
    const save = record.getByRole('button', { name: 'Save' });
    const saved = output(page, 'Saved');
    const blocking = output(page, 'Blocking');
    const day = record.locator('.ui-date-time-field').nth(0);
    const stay = record.locator('.ui-date-time-field').nth(1);
    await expect(blocking).toHaveText('nothing');

    await day.getByRole('spinbutton', { name: /^day/ }).click();
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect(blocking).toHaveText('Day (invalid)');
    await save.click();
    await expect(saved).toHaveText('refused');
    await expect(day).toHaveAttribute('data-validation', 'valid');
    await day.getByRole('spinbutton', { name: /^day/ }).click();
    await page.keyboard.type('20');
    await expect(blocking).toHaveText('nothing');
    await save.click();
    await expect(saved).toHaveText('{"title":"Spring fair","day":"2026-04-20","color":"#336699"}');

    await stay
      .getByRole('spinbutton', { name: /^month/ })
      .first()
      .click();
    await page.keyboard.type('05012026');
    await expect(blocking).toHaveText('Stay (invalid)');
    await stay
      .getByRole('spinbutton', { name: /^month/ })
      .last()
      .click();
    await page.keyboard.type('05042026');
    await expect(blocking).toHaveText('nothing');

    const color = record.getByRole('textbox', { name: 'Badge color' });
    await color.fill('not a color');
    await expect(blocking).toHaveText('Badge color (invalid)');
    await expect(record.locator('.ui-color-field')).toHaveAttribute('data-validation', 'valid');
    // Leaving the input puts back text that does not read, so the save takes the color shown.
    await save.click();
    await expect(color).toHaveValue('#336699');
    await expect(blocking).toHaveText('nothing');
    await expect(saved).toContainText('"color":"#336699"');

    await day.getByRole('spinbutton', { name: /^year/ }).click();
    for (let count = 0; count < 4; count += 1) await page.keyboard.press('Backspace');
    await expect(blocking).toHaveText('Day (invalid)');
    await record.getByRole('button', { name: 'Check' }).click();
    await expect(day).toHaveAttribute('data-validation', 'invalid');
    await expect
      .poll(() => day.evaluate((element) => element.contains(document.activeElement)))
      .toBe(true);
    await expect(saved).toContainText('"color":"#336699"');
    await lab.expectAccessible();
  });

  test('UIC-FIELD-2.6 keeps edits through a cancelled native reset and restores them otherwise', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const form = page.getByRole('form', { name: 'Pantry' });
    const shelf = form.getByRole('textbox', { name: 'Shelf' });
    const jars = form.getByRole('textbox', { name: 'Jars' });
    await shelf.fill('Baking');
    await jars.fill('7');
    await jars.press('Tab');
    await form.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('[data-lab-output="Reset"]')).toHaveText('cancelled');
    await expect(shelf).toHaveValue('Baking');
    await expect(jars).toHaveValue('7');
    // A date typed in part and a color's typed text are drafts the building blocks clear on the
    // form's own reset listener; a cancelled reset keeps them.
    const bestBefore = page.locator('[data-lab-field="best-before"]');
    const month = bestBefore.getByRole('spinbutton', { name: /month/i });
    await month.click();
    await page.keyboard.type('4');
    await form.getByRole('button', { name: 'Reset' }).click();
    await expect(month).toHaveText('4');
    const lid = form.getByRole('textbox', { name: 'Lid color' });
    await lid.fill('#12');
    await form.evaluate((node: HTMLFormElement) => node.reset());
    await expect(page.locator('[data-lab-output="Reset"]')).toHaveText('cancelled');
    await expect(lid).toHaveValue('#12');
    await lid.press('Escape');
    const keepsEdits = page.getByRole('switch', { name: 'Keep edits' });
    await keepsEdits.focus();
    await page.keyboard.press('Space');
    await expect(keepsEdits).not.toBeChecked();
    await form.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('[data-lab-output="Reset"]')).toHaveText('done');
    await expect(shelf).toHaveValue('Spices');
    await expect(jars).toHaveValue('12');
    await expect(month).toHaveText('mm');
    await expect(lid).toHaveValue('#336699');
  });

  test('UIC-FORM-1.8 keeps the forms and fields of overlays out of the page form', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const form = page.getByRole('form', { name: 'Page' });
    await form.getByRole('button', { name: 'Rename' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename' });
    await dialog.getByRole('textbox', { name: 'New name' }).fill('Plan');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-lab-output="Renamed"]')).toHaveText('name=Plan');
    await expect(page.locator('[data-lab-output="Page saved"]')).toHaveText('none');
    await expect(dialog.getByRole('textbox', { name: 'New name' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(form.getByRole('textbox', { name: 'Heading' })).not.toHaveAttribute(
      'aria-invalid',
    );
    await form.getByRole('textbox', { name: 'Heading' }).fill('Spring');
    await form.getByRole('button', { name: 'Add a note' }).click();
    await expect(page.getByRole('textbox', { name: 'Note text' })).toBeVisible();
    await page.keyboard.press('Escape');
    await form.getByRole('button', { name: 'Save page' }).click();
    await expect(page.locator('[data-lab-output="Page saved"]')).toHaveText('heading=Spring');
  });

  test('UIC-FIELD-2.6 UIC-CHECKBOX-1.6 leaves controls whose form names no form out of the form around them', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const section = page.locator('[data-lab-section="Owned by another form"]');
    const note = section.getByRole('textbox', { name: 'Note' });
    const sealed = section.getByRole('checkbox', { name: 'Sealed' });
    await note.fill('Pear');
    await labelOf(section, 'checkbox', { name: 'Sealed' }).click();
    await section.getByRole('button', { name: 'Reset nearby' }).click();
    await expect(note).toHaveValue('Pear');
    await expect(sealed).toBeChecked();
    await labelOf(section, 'switch', { name: 'Add the named form' }).click();
    await section.getByRole('button', { name: 'Reset named' }).click();
    await expect(note).toHaveValue('Fig');
    await expect(sealed).not.toBeChecked();
    await lab.expectAccessible('[data-lab-section="Owned by another form"]');
  });

  test('UIC-FIELD-2.6 UIC-SEGMENTED-CHOICE-2.7 UIC-FILE-UPLOAD-4.2 resets a form inside a shadow root and keeps its files', async ({
    page,
    lab,
  }) => {
    await lab.open('form');
    const host = page.locator('[data-lab-demo="shadow-form"]');
    const fruit = host.getByRole('textbox', { name: 'Fruit' });
    const output = host.locator('[data-lab-output="Shadow form"]');
    const reset = host.getByRole('button', { name: 'Reset' });
    await fruit.fill('Pear');
    await host.getByText('Week', { exact: true }).click();
    const keepEdits = host.getByRole('switch', { name: 'Keep shadow edits' });
    await host.getByText('Keep shadow edits').click();
    await expect(keepEdits).toBeChecked();
    await reset.click();
    await host.getByRole('button', { name: 'Read form data' }).click();
    await expect(output).toHaveText('view=week; attachment=sample.txt');
    await expect(fruit).toHaveValue('Pear');
    await host.getByText('Keep shadow edits').click();
    await expect(keepEdits).not.toBeChecked();
    await reset.click();
    await expect(fruit).toHaveValue('Fig');
    await expect(host.getByRole('radio', { name: 'Day' })).toBeChecked();
    await host.getByRole('button', { name: 'Read form data' }).click();
    await expect(output).toHaveText('view=day; attachment=sample.txt');
    await expect(host.getByText('sample.txt').first()).toBeVisible();
    await lab.expectAccessible('[data-lab-section="Inside a shadow root"]');
  });
});

test('UIC-FORM-2.2 reports each validity change and focuses a chosen blocker', async ({
  page,
  lab,
}) => {
  await lab.open('form');
  const demo = page.locator('[data-lab-demo="blocker-log"]');
  const log = demo.locator('[data-lab-output="validity-log"] li');
  await expect(log).toHaveText(['Name invalid, Handle pending']);
  // Reading validity reveals nothing: no field shows an error.
  await expect(demo.locator('[data-invalid]')).toHaveCount(0);

  await demo.getByRole('button', { name: 'Finish the handle check' }).click();
  await expect(log).toHaveText(['Name invalid, Handle pending', 'Name invalid']);
  await demo.getByRole('checkbox', { name: 'Ask for a phone number' }).press('Space');
  await expect(log.last()).toHaveText('Name invalid, Phone invalid');
  await demo.getByRole('button', { name: 'Go to Phone' }).click();
  await expect(demo.getByRole('textbox', { name: 'Phone' })).toBeFocused();
  await demo.getByRole('button', { name: 'Go to Name' }).click();
  await expect(demo.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type('Ada');
  await expect(log.last()).toHaveText('Phone invalid');
  await demo.getByRole('checkbox', { name: 'Ask for a phone number' }).press('Space');
  await expect(log.last()).toHaveText('clear');
  await expect(demo.locator('[data-lab-blocker-buttons] button')).toHaveCount(0);
  await lab.expectAccessible('[data-lab-demo="blocker-log"]');
});

test('UIC-FORM-2.2 UIC-FIELD-3.8 retries the prefilled value before Save is available', async ({
  page,
  lab,
}) => {
  await lab.open('form');
  const form = page.getByRole('form', { name: 'Retry before saving' });
  const save = form.getByRole('button', { name: 'Save' });
  const retry = form.getByRole('button', { name: 'Retry validation for Handle' });
  await expect(retry).toBeVisible();
  await expect(save).toBeDisabled();
  await retry.click();
  await expect(form.getByRole('textbox', { name: 'Handle' })).toBeFocused();
  await expect(save).toBeEnabled();
  await save.click();
  await expect(output(page, 'Saved handle')).toHaveText('Ada');
});
