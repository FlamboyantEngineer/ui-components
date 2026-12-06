import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Form } from '../form/form.js';
import { TextField } from '../text-field/text-field.js';
import { ComboboxField, type ComboboxItem } from './combobox.js';

const cities: ComboboxItem[] = [
  { id: 'oslo', label: 'Oslo' },
  { id: 'rome', label: 'Rome' },
  { id: 'lima', label: 'Lima' },
];

function chipTexts() {
  return within(screen.getByRole('grid', { name: 'Cities selected values' }))
    .getAllByRole('row')
    .map((row) => row.textContent);
}

function prevent(event: { preventDefault: () => void }) {
  event.preventDefault();
}

describe('ComboboxField', () => {
  it('UIC-COMBOBOX-8.1 is named and described by the field, and commits each pick', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    render(
      <ComboboxField
        label="City"
        description="Where the trip starts"
        defaultItems={cities}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    const input = screen.getByRole('combobox', { name: 'City' });
    expect(input).toHaveAccessibleDescription('Where the trip starts');
    await user.click(screen.getByText('City'));
    expect(input).toHaveFocus();
    await user.type(input, 'ro');
    await user.click(await screen.findByRole('option', { name: 'Rome' }));
    expect(onChange).toHaveBeenCalledWith('rome');
    expect(onCommit).toHaveBeenCalledWith('rome');
    expect(input).toHaveValue('Rome');
  });

  it("UIC-COMBOBOX-8.2 shows its form's error for its name beside a text field's", () => {
    render(
      <Form validationErrors={{ city: 'Bad city', name: 'Bad name' }}>
        <TextField label="Name" name="name" />
        <ComboboxField label="City" name="city" defaultItems={cities} />
      </Form>,
    );
    expect(screen.getByText('Bad name')).toBeInTheDocument();
    expect(screen.getByText('Bad city')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'City' })).toHaveAttribute('aria-invalid', 'true');
  });

  it('UIC-COMBOBOX-8.2 blocks an aria form while required and empty, and submits its pick', async () => {
    const user = userEvent.setup();
    const submitted = vi.fn();
    render(
      <Form
        aria-label="Trip"
        validationBehavior="aria"
        onSubmit={(event) => {
          prevent(event);
          submitted(new FormData(event.currentTarget).get('city'));
        }}
      >
        <ComboboxField label="City" name="city" isRequired defaultItems={cities} />
        <button type="submit">Save</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(submitted).not.toHaveBeenCalled();
    const input = screen.getByRole('combobox', { name: /City/ });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await user.type(input, 'li');
    await user.click(await screen.findByRole('option', { name: 'Lima' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(submitted).toHaveBeenCalledWith('lima');
  });

  it('UIC-COMBOBOX-8.1 names a multiple field’s chips by its label and restores the committed value', async () => {
    const user = userEvent.setup();
    render(
      <ComboboxField
        label="Cities"
        selectionMode="multiple"
        defaultItems={cities}
        committedValue={['oslo']}
        showRestoreButton
      />,
    );
    expect(chipTexts()).toEqual(['Oslo']);
    await user.type(screen.getByRole('combobox', { name: 'Cities' }), 'ro');
    await user.click(await screen.findByRole('option', { name: 'Rome' }));
    await user.keyboard('{Escape}');
    expect(chipTexts()).toEqual(['Oslo', 'Rome']);
    await user.click(screen.getByRole('button', { name: 'Restore Cities' }));
    expect(chipTexts()).toEqual(['Oslo']);
  });
});
