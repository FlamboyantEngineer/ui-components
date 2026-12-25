import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from './index.js';

function isInput(element: HTMLElement): element is HTMLInputElement {
  return element.matches('input:not([type="hidden"])');
}

type OnChange = (value: number | string | readonly number[] | null) => void;

/** Every variant that edits a number in an input, holding 9 of 0 to 50 in steps of 3. */
const variants = [
  {
    name: 'a plain number',
    draw: (onChange: OnChange) => (
      <NumberField
        label="Width"
        defaultValue={9}
        minValue={0}
        maxValue={50}
        step={3}
        onChange={onChange}
      />
    ),
  },
  {
    name: 'preset steps',
    draw: (onChange: OnChange) => (
      <NumberField
        label="Width"
        defaultValue={9}
        minValue={0}
        maxValue={50}
        stepValues={[6, 9, 12]}
        onChange={onChange}
      />
    ),
  },
  {
    name: 'a quantity with units',
    draw: (onChange: OnChange) => (
      <NumberField
        label="Width"
        units={{ unit: 'mm', conversions: { cm: 10 } }}
        defaultValue={9}
        minValue={0}
        maxValue={50}
        step={3}
        onChange={onChange}
      />
    ),
  },
  {
    name: 'a nondecimal base',
    draw: (onChange: OnChange) => (
      <NumberField
        label="Width"
        radix={16}
        defaultValue={9}
        minValue={0}
        maxValue={50}
        step={3}
        onChange={onChange}
      />
    ),
  },
  {
    name: 'an exact decimal',
    draw: (onChange: OnChange) => (
      <NumberField
        valueType="decimal"
        label="Width"
        defaultValue="9"
        minValue="0"
        maxValue="50"
        step="3"
        onChange={onChange}
      />
    ),
  },
  {
    name: 'the start of a range',
    draw: (onChange: OnChange) => (
      <NumberField
        range
        label="Width"
        defaultValue={[9, 40]}
        minValue={0}
        maxValue={50}
        step={1}
        onChange={onChange}
      />
    ),
  },
];

describe.each(variants)('NumberField keys in $name', ({ draw }) => {
  async function setup() {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(draw(onChange));
    // The start of a range is the first of its two inputs.
    const input = screen.getAllByLabelText(/Width/u).find(isInput);
    if (!input) throw new Error('The field drew no input.');
    await user.click(input);
    return { user, input, onChange };
  }

  it('UIC-NUMBER-FIELD-1.3 moves the caret with Home and End and keeps the value', async () => {
    const { user, input, onChange } = await setup();
    await user.keyboard('{Home}');
    expect(input.selectionStart).toBe(0);
    await user.keyboard('{End}');
    expect(input.selectionStart).toBe(input.value.length);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-NUMBER-FIELD-1.3 steps nothing with Page Up and Page Down', async () => {
    const { user, onChange } = await setup();
    await user.keyboard('{PageUp}{PageDown}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-NUMBER-FIELD-1.3 UIC-NUMBER-FIELD-3.2 UIC-NUMBER-FIELD-10.5 steps with a plain arrow only', async () => {
    const { user, onChange } = await setup();
    for (const modifier of ['Control', 'Meta', 'Shift', 'Alt']) {
      await user.keyboard(`{${modifier}>}{ArrowDown}{ArrowUp}{/${modifier}}`);
    }
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe('NumberField keys with modifier steps', () => {
  it('UIC-NUMBER-FIELD-3.2 leaves an arrow with Ctrl alone beside Shift', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const field = { label: 'Width', defaultValue: 9, largeStep: 10, onChange };
    const { rerender } = render(<NumberField key="plain" {...field} />);
    await user.click(screen.getByLabelText('Width'));
    await user.keyboard('{Control>}{Shift>}{ArrowUp}{/Shift}{/Control}');
    rerender(<NumberField key="radix" {...field} radix={16} />);
    await user.click(screen.getByLabelText('Width'));
    await user.keyboard('{Control>}{Shift>}{ArrowUp}{/Shift}{/Control}');
    expect(onChange).not.toHaveBeenCalled();
    await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
    expect(onChange).toHaveBeenCalledWith(19);
  });
});

describe('NumberField modifier steps from what the input shows', () => {
  it.each([
    ['a plain number', {}],
    ['a quantity with units', { units: { unit: 'mm', conversions: { cm: 10 } } }],
    ['a nondecimal base', { radix: 16 }],
  ] as const)(
    'UIC-NUMBER-FIELD-3.2 steps a half-typed minus as empty in %s',
    async (_, variant) => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(
        <NumberField
          label="Width"
          defaultValue={5}
          minValue={-4}
          largeStep={10}
          onChange={onChange}
          {...variant}
        />,
      );
      const input = screen.getByLabelText('Width');
      await user.clear(input);
      onChange.mockClear();
      await user.type(input, '-{Shift>}{ArrowUp}{/Shift}');
      expect(onChange.mock.lastCall).toEqual([-4]);
    },
  );

  it('UIC-NUMBER-FIELD-3.2 UIC-NUMBER-FIELD-10.5 steps an exact decimal by an unmodified press only', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <NumberField
        valueType="decimal"
        label="Width"
        defaultValue="1.5"
        showStepper
        onChange={onChange}
      />,
    );
    const decrease = screen.getByRole('button', { name: /Decrease/ });
    for (const modifier of ['Shift', 'Alt']) {
      await user.keyboard(`{${modifier}>}`);
      await user.click(decrease);
      await user.keyboard(`{/${modifier}}`);
    }
    expect(onChange).not.toHaveBeenCalled();
    await user.click(decrease);
    expect(onChange.mock.calls).toEqual([['0.5']]);
  });
});
