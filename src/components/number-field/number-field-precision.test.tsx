import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from './number-field.js';
import { toShownFormatOptions } from './shown-digits.js';

function setup(element: React.ReactElement) {
  const user = userEvent.setup();
  render(element);
  return { user, input: screen.getByRole('textbox', { name: 'Amount' }) };
}

describe('NumberField precision', () => {
  it('UIC-NUMBER-FIELD-1.3 steps by a step written with an exponent', async () => {
    const onChange = vi.fn();
    const { user, input } = setup(
      <NumberField
        label="Amount"
        defaultValue={0.0000003}
        step={0.0000001}
        onChange={onChange}
        showStepper
      />,
    );
    await user.click(input);
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('0.0000004');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(input).toHaveValue('0.0000002');
    await user.click(screen.getByRole('button', { name: 'Increase Amount' }));
    expect(input).toHaveValue('0.0000003');
    expect(input).toHaveFocus();
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event has no wheel
    fireEvent.wheel(input, { deltaY: -100 });
    expect(input).toHaveValue('0.0000004');
    expect(onChange.mock.calls).toEqual([[4e-7], [3e-7], [2e-7], [3e-7], [4e-7]]);
  });

  it('UIC-NUMBER-FIELD-1.3 moves a larger value by a very small step', async () => {
    const { user, input } = setup(
      <NumberField
        label="Amount"
        defaultValue={0.5}
        step={0.0000001}
        maxValue={0.5000001}
        showStepper
      />,
    );
    await user.click(input);
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('0.5000001');
    expect(screen.getByRole('button', { name: 'Increase Amount' })).toBeDisabled();
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('0.5000001');
  });

  it.each([
    ['plain', 1.23456, undefined, '1.23456'],
    ['tiny', 0.0000001, undefined, '0.0000001'],
    ['percent', 0.12345, { style: 'percent' } as const, '12.345%'],
    ['currency', 19.999, { style: 'currency', currency: 'USD' } as const, '$19.999'],
  ])(
    'UIC-NUMBER-FIELD-1.2 shows every digit of a %s value unless the caller limits them',
    (_kind, value, formatOptions, shown) => {
      const { input } = setup(
        <NumberField label="Amount" defaultValue={value} formatOptions={formatOptions} />,
      );
      expect(input).toHaveValue(shown);
    },
  );

  it('UIC-NUMBER-FIELD-1.2 keeps the digits the caller caps with maximumFractionDigits', () => {
    const { input } = setup(
      <NumberField
        label="Amount"
        defaultValue={1.23456}
        formatOptions={{ maximumFractionDigits: 3 }}
      />,
    );
    expect(input).toHaveValue('1.235');
  });

  it('UIC-NUMBER-FIELD-1.2 leaves caller options that limit digits as they are', () => {
    const significant = { maximumSignificantDigits: 3 };
    const compact = { notation: 'compact' } as const;
    expect(toShownFormatOptions(significant)).toBe(significant);
    expect(toShownFormatOptions(compact)).toBe(compact);
    expect(toShownFormatOptions(undefined)).toEqual({ maximumFractionDigits: 20 });
    expect(toShownFormatOptions({ style: 'percent' })).toEqual({
      style: 'percent',
      maximumFractionDigits: 18,
    });
  });

  it.each([
    ['plain', undefined],
    ['capped', { maximumFractionDigits: 3 }],
    ['capped percent', { style: 'percent', maximumFractionDigits: 0 } as const],
    ['capped currency', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 } as const],
  ])(
    'UIC-NUMBER-FIELD-2.1 keeps a %s value a reader only tabs through',
    async (_kind, formatOptions) => {
      const onChange = vi.fn();
      const onCommit = vi.fn();
      const { user, input } = setup(
        <NumberField
          label="Amount"
          defaultValue={0.123456}
          formatOptions={formatOptions}
          onChange={onChange}
          onCommit={onCommit}
        />,
      );
      await user.click(input);
      await user.keyboard('{Enter}');
      await user.tab();
      expect(onChange).not.toHaveBeenCalled();
      expect(onCommit).not.toHaveBeenCalled();
    },
  );

  it('UIC-NUMBER-FIELD-2.1 keeps a controlled value finer than its format through blur', async () => {
    const onChange = vi.fn();
    function Controlled() {
      const [value, setValue] = useState<number | null>(0.1 + 0.2);
      return (
        <NumberField
          label="Amount"
          value={value}
          formatOptions={{ maximumFractionDigits: 2 }}
          commitBehavior="validate"
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    }
    const { user, input } = setup(<Controlled />);
    await user.click(input);
    await user.tab();
    expect(input).toHaveValue('0.3');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('UIC-NUMBER-FIELD-2.1 still takes typed text and steps of a capped field', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField
        label="Amount"
        defaultValue={1.23456}
        formatOptions={{ maximumFractionDigits: 3 }}
        onCommit={onCommit}
      />,
    );
    await user.click(input);
    await user.keyboard('{ArrowUp}');
    expect(onCommit).toHaveBeenLastCalledWith(2);
    await user.clear(input);
    await user.type(input, '1.235{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(1.235);
  });

  it('UIC-NUMBER-FIELD-2.1 keeps the value when the text is typed back to what the field wrote', async () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField
        label="Amount"
        defaultValue={1.23456}
        formatOptions={{ maximumFractionDigits: 2 }}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    expect(input).toHaveValue('1.23');
    await user.click(input);
    await user.keyboard('4{Backspace}');
    await user.tab();
    await user.click(input);
    await user.keyboard('{Control>}a{/Control}1.23{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
    await user.keyboard('{ArrowUp}');
    expect(onCommit).toHaveBeenLastCalledWith(2);
    await user.keyboard('5{Backspace}{Enter}');
    expect(onCommit).toHaveBeenCalledOnce();
  });

  it('UIC-NUMBER-FIELD-2.2 still snaps an unedited off-step value on blur', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField label="Amount" defaultValue={1.23456} step={0.5} onCommit={onCommit} />,
    );
    await user.click(input);
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith(1);
    expect(input).toHaveValue('1');
  });
});
