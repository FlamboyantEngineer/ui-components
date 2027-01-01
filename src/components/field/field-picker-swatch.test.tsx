import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { Combobox } from '../combobox/combobox.js';
import { SelectField, type SelectFieldOption } from '../select-field/select-field.js';

const inks: SelectFieldOption[] = [
  { id: 'red', label: 'Red', swatch: '#d02020' },
  { id: 'teal', label: 'Teal', swatch: 'rgb(0, 128, 128)' },
  { id: 'none', label: 'No ink', swatch: 'not a color' },
];

const swatchOf = (element: Element, slot: string) =>
  element.querySelector(`.ui-select-field__${slot}`);

describe('picker option swatches', () => {
  it('UIC-FIELD-11.4 draws each option color before its label and beside the chosen value', async () => {
    const user = userEvent.setup();
    const { container } = render(<SelectField label="Ink" options={inks} defaultValue="teal" />);
    const trigger = screen.getByRole('button', { name: 'Teal Ink' });
    const chosen = swatchOf(trigger, 'value-swatch');
    expect(chosen).toHaveAttribute('aria-hidden', 'true');
    expect(htmlElement(chosen).style.getPropertyValue('--ui-option-swatch-color')).toBe(
      'rgba(0, 128, 128, 1)',
    );
    await user.click(trigger);
    const red = screen.getByRole('option', { name: 'Red' });
    const swatch = swatchOf(red, 'option-swatch');
    expect(htmlElement(swatch).style.getPropertyValue('--ui-option-swatch-color')).not.toBe('');
    expect(swatch?.nextElementSibling).toHaveClass('ui-select-field__option-label');
    const plain = screen.getByRole('option', { name: 'No ink' });
    expect(plain.querySelectorAll('.ui-select-field__option-swatch')).toHaveLength(0);
    expectHooksMatchSpec(container.ownerDocument.body, 'SELECT-FIELD');
  });

  it('UIC-FIELD-11.4 draws the swatch in a combobox suggestion, named by its label', async () => {
    const user = userEvent.setup();
    render(<Combobox aria-label="Ink" defaultItems={inks} />);
    await user.click(screen.getByRole('button', { name: 'Show suggestions' }));
    const red = await screen.findByRole('option', { name: 'Red' });
    const swatch = red.querySelector('.ui-combobox__option-swatch');
    expect(swatch).toHaveAttribute('aria-hidden', 'true');
  });
});
