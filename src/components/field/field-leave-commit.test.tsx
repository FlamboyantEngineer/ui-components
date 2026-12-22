import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { NumberField } from '../number-field/number-field.js';
import { TextField } from '../text-field/text-field.js';

/** What a controlled field takes from a caller whose save has started and not finished. */
interface SavingProps<T> {
  value: T;
  committedValue: T;
  onChange: (value: T) => void;
  onCommit: (value: T) => void;
}

/** Renders a field whose caller shows "Saving" on commit, with a way to end the save. */
function renderSaving<T>(
  initial: T,
  {
    field,
    onCommit,
  }: { field: (props: SavingProps<T>) => ReactNode; onCommit: (value: T) => void },
) {
  function Saving() {
    const [value, setValue] = useState(initial);
    const [saved, setSaved] = useState(initial);
    const [isSaving, setIsSaving] = useState(false);
    return (
      <>
        {field({
          value,
          committedValue: saved,
          onChange: setValue,
          onCommit: (next) => {
            onCommit(next);
            setIsSaving(true);
          },
        })}
        <button type="button">Elsewhere</button>
        <button
          type="button"
          onClick={() => {
            setSaved(value);
            setIsSaving(false);
          }}
        >
          Finish
        </button>
        <p>{isSaving ? 'Saving' : 'Idle'}</p>
      </>
    );
  }
  render(<Saving />);
}

describe('leaving a field whose commit is still being saved', () => {
  it('UIC-FIELD-2.2 commits a text once', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    renderSaving<string>('a', {
      field: (props) => <TextField label="Name" {...props} />,
      onCommit,
    });
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'b{Enter}');
    expect(screen.getByText('Saving')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onCommit.mock.calls).toEqual([['ab']]);

    // Enter asks for the save again, and any edit is a new one, even back to the same text.
    await user.type(input, '{Enter}');
    expect(onCommit.mock.calls).toEqual([['ab'], ['ab']]);
    await user.type(input, 'c{Backspace}');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onCommit.mock.calls).toEqual([['ab'], ['ab'], ['ab']]);

    await user.click(screen.getByRole('button', { name: 'Finish' }));
    await user.click(input);
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onCommit).toHaveBeenCalledTimes(3);
  });

  it('UIC-FIELD-2.2 commits a number once', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    renderSaving<number | null>(1, {
      field: (props) => <NumberField label="Amount" {...props} />,
      onCommit,
    });
    await user.type(screen.getByRole('textbox', { name: 'Amount' }), '2{Enter}');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onCommit.mock.calls).toEqual([[12]]);
  });

  it('UIC-FIELD-2.2 commits a date once', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    renderSaving<string | null>('2026-03-05', {
      field: (props) => <DateTimeField label="Start" {...props} />,
      onCommit,
    });
    await user.click(screen.getByRole('spinbutton', { name: /^day/ }));
    await user.keyboard('{ArrowUp}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onCommit.mock.calls).toEqual([['2026-03-06']]);
  });
});
