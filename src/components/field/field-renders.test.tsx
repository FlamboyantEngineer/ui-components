import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { BooleanField } from '../boolean-field/boolean-field.js';
import { DateTimeField } from '../date-time-field/date-time-field.js';
import { MaskedTextField } from '../masked-text-field/masked-text-field.js';
import { NumberField } from '../number-field/number-field.js';
import { SelectField } from '../select-field/select-field.js';
import { TextField } from '../text-field/text-field.js';

/** A field asks for its message each time it renders. */
type RenderCount = () => null;

const options = [{ id: 'a', label: 'First' }];
const onChange = () => {};

const neighbours: readonly { name: string; draw: (onRender: RenderCount) => ReactElement }[] = [
  {
    name: 'TextField',
    draw: (onRender) => (
      <TextField label="Other" value="a" onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'MaskedTextField',
    draw: (onRender) => (
      <MaskedTextField
        label="Other"
        mask="99"
        value="1"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'NumberField',
    draw: (onRender) => (
      <NumberField label="Other" value={1} onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'BooleanField',
    draw: (onRender) => (
      <BooleanField label="Other" value onChange={onChange} renderMessage={onRender} />
    ),
  },
  {
    name: 'SelectField',
    draw: (onRender) => (
      <SelectField
        label="Other"
        options={options}
        value="a"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
  {
    name: 'DateTimeField',
    draw: (onRender) => (
      <DateTimeField
        label="Other"
        value="2026-03-02"
        onChange={onChange}
        renderMessage={onRender}
      />
    ),
  },
];

/** A form that holds its values in one state, as a host does. */
function ControlledForm({ draw }: { draw: () => ReactElement }) {
  const [text, setText] = useState('');
  return (
    <>
      <TextField label="Edited" value={text} onChange={setText} />
      {draw()}
      <output>{text}</output>
    </>
  );
}

describe('Fields in a controlled form', () => {
  it.each(neighbours)(
    'UIC-FIELD-1.14 does not render $name for a change of another field',
    async ({ draw }) => {
      const user = userEvent.setup();
      const onRender = vi.fn(() => null);
      render(<ControlledForm draw={() => draw(onRender)} />);
      const before = onRender.mock.calls.length;
      expect(before).toBeGreaterThan(0);
      await user.type(screen.getByRole('textbox', { name: 'Edited' }), 'note');
      expect(screen.getByRole('status')).toHaveTextContent('note');
      expect(onRender).toHaveBeenCalledTimes(before);
    },
  );
});
