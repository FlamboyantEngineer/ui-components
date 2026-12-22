import { within } from '@testing-library/dom';
import { findPopup } from './popups.js';
import type { NameMatch, TestUser } from './test-user.js';

export interface ComboboxChoice {
  /** The text typed into the input, after clearing it. */
  text: string;
  /** The option to press; defaults to `text`. */
  option?: NameMatch | undefined;
}

const listboxTrigger = '[aria-haspopup="listbox"]:is(button, [role="button"])';
const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

async function pressOption(user: TestUser, trigger: Element, option: NameMatch) {
  const listbox = await findPopup(trigger, 'listbox');
  await user.click(await within(listbox).findByRole('option', { name: option }));
}

/**
 * Opens the list of a `SelectField` or `Combobox` from its button, unless it is already open, and
 * presses the option named `option`. `field` is the field's root or the button itself. A multiple
 * selection stays open, so the next call picks another option from the same list. A combobox of more
 * than 100 options draws only those in view: type there first, with `chooseComboboxOption`.
 */
export async function chooseOption(user: TestUser, field: Element, option: NameMatch) {
  const trigger = field.matches(listboxTrigger) ? field : field.querySelector(listboxTrigger);
  if (!trigger) throw new Error('No button that opens a list box is rendered in the field.');
  const control = field.querySelector('[role="combobox"]') ?? trigger;
  if (control.getAttribute('aria-expanded') !== 'true') await user.click(trigger);
  try {
    await pressOption(user, control, option);
  } catch (error) {
    if (control.getAttribute('role') !== 'combobox') throw error;
    throw new Error(
      `The combobox's list draws no option named ${String(option)}. A long list draws only the options in view: use chooseComboboxOption, which types the text first.`,
      { cause: error },
    );
  }
}

/** Clears a combobox input, types `pick.text` and presses the suggested option. */
export async function chooseComboboxOption(user: TestUser, input: Element, pick: ComboboxChoice) {
  await user.clear(input);
  // user-event reads an opening bracket or brace as a key descriptor unless it is doubled.
  if (pick.text) await user.type(input, pick.text.replaceAll('[', '[[').replaceAll('{', '{{'));
  await pressOption(user, input, pick.option ?? pick.text);
}

/**
 * Types an ISO 8601 date (`2026-05-14`) into the year, month and day segments of a date field, in
 * the order the locale draws them, then presses Enter, which commits it. `field` holds one run of
 * segments: the field's root, or one input (`ui-date-time-field__input`) of a range. Throws in a
 * locale that counts in another calendar, whose segments take other numbers.
 */
export async function typeDate(user: TestUser, field: Element, isoDate: string) {
  const match = isoDatePattern.exec(isoDate);
  // Date normalizes dates such as February 31. A UTC round trip rejects those before typing.
  const midnight = `${isoDate}T00:00:00.000Z`;
  if (!match || match[1] === '0000' || new Date(midnight).toJSON() !== midnight)
    throw new Error(`${isoDate} is not an ISO 8601 date (YYYY-MM-DD).`);
  const [, year = '', month = '', day = ''] = match;
  const parts = new Map([
    ['year', year],
    ['month', String(+month)],
    ['day', String(+day)],
  ]);
  const segments = [
    ...field.querySelectorAll<HTMLElement>('[role="spinbutton"][data-type]'),
  ].filter((segment) => parts.has(segment.dataset.type ?? ''));
  if (segments.length === 0) throw new Error('No year, month or day segment is rendered.');
  const calendar = field.closest<HTMLElement>('[data-calendar]')?.dataset.calendar;
  if (calendar)
    throw new Error(
      `The field counts in the ${calendar} calendar, and typeDate types Gregorian numbers. Render it in a locale with the Gregorian calendar, such as th-TH-u-ca-gregory.`,
    );
  for (const segment of segments) {
    await user.click(segment);
    await user.keyboard(parts.get(segment.dataset.type ?? '') ?? '');
  }
  // A typed date commits when the reader finishes it (UIC-DATE-TIME-FIELD-1.3).
  await user.keyboard('{Enter}');
}
