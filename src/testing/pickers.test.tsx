import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { stubElementSize } from '../../test/element-size.js';
import { Combobox } from '../components/combobox/combobox.js';
import { DateTimeField } from '../components/date-time-field/date-time-field.js';
import { SelectField } from '../components/select-field/select-field.js';
import { UiProvider } from '../core/provider.js';
import { chooseComboboxOption, chooseOption, getHookElement, typeDate } from './index.js';

const fruit = [
  { id: 'apple', label: 'Apple' },
  { id: 'pear', label: 'Pear' },
  { id: 'plum', label: 'Plum' },
];

describe('testing pickers', () => {
  it('UIC-TESTING-2.1 picks a select field option from the field or its button', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(<SelectField label="Fruit" options={fruit} onChange={onChange} />);
    await chooseOption(user, getHookElement(container, 'select-field'), 'Pear');
    expect(onChange).toHaveBeenLastCalledWith('pear');
    await chooseOption(user, screen.getByRole('button', { name: 'Pear Fruit' }), /^Plum/);
    expect(onChange).toHaveBeenLastCalledWith('plum');
  });

  it('UIC-TESTING-2.1 keeps surrogate halves, replacement characters and escape text distinct when picking options', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const options = [
      { id: '\ud800', label: 'High half' },
      { id: '\udc00', label: 'Low half' },
      { id: '\ufffd', label: 'Replacement' },
      { id: String.raw`\ud800`, label: 'Literal escape' },
    ];
    const { container } = render(
      <SelectField label="Symbols" options={options} onChange={onChange} />,
    );
    for (const option of options) {
      await chooseOption(user, getHookElement(container, 'select-field'), option.label);
      expect(onChange).toHaveBeenLastCalledWith(option.id);
    }
  });

  it('UIC-TESTING-2.1 picks several options of a multiple selection from the open list', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <SelectField label="Fruit" selectionMode="multiple" options={fruit} onChange={onChange} />,
    );
    const field = getHookElement(container, 'select-field');
    await chooseOption(user, field, 'Pear');
    await chooseOption(user, field, 'Plum');
    expect(onChange).toHaveBeenLastCalledWith(['pear', 'plum']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('UIC-TESTING-2.1 picks a combobox option from its button', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = render(
      <Combobox aria-label="Fruit" defaultItems={fruit} onChange={onChange} />,
    );
    await chooseOption(user, getHookElement(container, 'combobox'), 'Plum');
    expect(onChange).toHaveBeenLastCalledWith('plum', { reason: 'select' });
    expect(screen.getByRole('combobox', { name: 'Fruit' })).toHaveValue('Plum');
  });

  it('UIC-TESTING-2.1 points to typing for an option a long combobox does not draw', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const many = Array.from({ length: 150 }, (_, index) => ({
      id: `option-${index + 1}`,
      label: `Option ${index + 1}`,
    }));
    const { container } = render(
      <Combobox aria-label="Choice" defaultItems={many} onChange={onChange} />,
    );
    // jsdom lays nothing out: a list of 160 pixels with rows of 32, which holds a few options.
    stubElementSize(200, 160);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(32);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(200);
    const input = screen.getByRole('combobox', { name: 'Choice' });
    await expect(
      chooseOption(user, getHookElement(container, 'combobox'), 'Option 120'),
    ).rejects.toThrow('use chooseComboboxOption');
    await chooseComboboxOption(user, input, { text: 'Option 120' });
    expect(onChange).toHaveBeenLastCalledWith('option-120', { reason: 'select' });
  });

  it('UIC-TESTING-2.2 types into a combobox and presses the suggestion', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Combobox aria-label="Fruit" defaultItems={fruit} defaultValue="apple" onChange={onChange} />,
    );
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    await chooseComboboxOption(user, input, { text: 'Pl', option: 'Plum' });
    expect(onChange).toHaveBeenLastCalledWith('plum', { reason: 'select' });
    await chooseComboboxOption(user, input, { text: 'Pear' });
    expect(onChange).toHaveBeenLastCalledWith('pear', { reason: 'select' });
    expect(input).toHaveValue('Pear');
  });

  it('UIC-TESTING-2.2 types literal brackets and braces in a combobox query', async () => {
    const user = userEvent.setup();
    const name = 'Fruit [ripe] {red}';
    const onChange = vi.fn();
    render(
      <Combobox
        aria-label="Fruit"
        defaultItems={[{ id: 'apple', label: name }]}
        onChange={onChange}
      />,
    );
    await chooseComboboxOption(user, screen.getByRole('combobox', { name: 'Fruit' }), {
      text: name,
    });
    expect(onChange).toHaveBeenLastCalledWith('apple', { reason: 'select' });
    await chooseComboboxOption(user, screen.getByRole('combobox', { name: 'Fruit' }), {
      text: '',
      option: name,
    });
    expect(onChange).toHaveBeenLastCalledWith('apple', { reason: 'select' });
  });

  it('UIC-TESTING-2.4 UIC-DATE-TIME-FIELD-1.1 refuses a field that counts in another calendar', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const field = (locale: string) => (
      <UiProvider locale={locale}>
        <DateTimeField label="Due" onChange={onChange} />
      </UiProvider>
    );
    const { container, rerender } = render(field('th-TH'));
    const root = getHookElement(container, 'date-time-field');
    expect(root).toHaveAttribute('data-calendar', 'buddhist');
    await expect(typeDate(user, root, '2026-05-14')).rejects.toThrow('buddhist calendar');
    expect(onChange).not.toHaveBeenCalled();
    rerender(field('th-TH-u-ca-gregory'));
    expect(root).not.toHaveAttribute('data-calendar');
    await typeDate(user, root, '2026-05-14');
    expect(onChange).toHaveBeenLastCalledWith('2026-05-14');
  });

  it('UIC-TESTING-2.4 types an ISO date into the segments in locale order', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container, rerender } = render(
      <UiProvider locale="en-GB">
        <DateTimeField label="Due" onCommit={onCommit} />
      </UiProvider>,
    );
    await typeDate(user, getHookElement(container, 'date-time-field'), '2026-05-14');
    expect(onCommit).toHaveBeenLastCalledWith('2026-05-14');
    rerender(
      <UiProvider locale="en-US">
        <DateTimeField label="Due" onCommit={onCommit} />
      </UiProvider>,
    );
    await typeDate(user, getHookElement(container, 'date-time-field'), '2027-11-03');
    expect(onCommit).toHaveBeenLastCalledWith('2027-11-03');
    const field = getHookElement(container, 'date-time-field');
    await typeDate(user, field, '2028-02-29');
    expect(onCommit).toHaveBeenLastCalledWith('2028-02-29');
    onCommit.mockClear();
    for (const invalid of [
      '14/05/2026',
      '2026-02-31',
      '1900-02-29',
      '2026-00-15',
      '0000-01-01',
      '10000-01-01',
    ]) {
      await expect(typeDate(user, field, invalid)).rejects.toThrow(
        `${invalid} is not an ISO 8601 date (YYYY-MM-DD).`,
      );
    }
    expect(onCommit).not.toHaveBeenCalled();
  });
});
