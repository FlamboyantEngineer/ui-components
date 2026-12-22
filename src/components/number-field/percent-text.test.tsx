import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { NumberField } from './number-field.js';

function setup(element: ReactElement) {
  const user = userEvent.setup();
  render(element);
  return { user, input: screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' }) };
}

describe('NumberField percent text', () => {
  it.each([
    ['.5', 0.005],
    ['-.75', -0.0075],
    ['0.5', 0.005],
  ])('UIC-NUMBER-FIELD-1.2 reads the percent %s with its digits', async (typed, value) => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField label="Amount" formatOptions={{ style: 'percent' }} onCommit={onCommit} />,
    );
    await user.type(input, typed);
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[value]]);
  });

  it('UIC-NUMBER-FIELD-1.2 reads a percent that starts with the comma of its locale', async () => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <UiProvider locale="de-DE">
        <NumberField label="Amount" formatOptions={{ style: 'percent' }} onCommit={onCommit} />
      </UiProvider>,
    );
    await user.type(input, ',5');
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[0.005]]);
  });

  it.each([
    ['1e3', 10],
    ['5e-1', 0.005],
    ['-2.5E1', -0.25],
    ['.5', 0.005],
  ])('UIC-NUMBER-FIELD-1.2 reads the pasted percent %s', async (pasted, value) => {
    const onCommit = vi.fn();
    const { user, input } = setup(
      <NumberField
        label="Amount"
        defaultValue={0.5}
        formatOptions={{ style: 'percent' }}
        onCommit={onCommit}
      />,
    );
    await user.tripleClick(input);
    await user.paste(pasted);
    await user.tab();
    expect(onCommit.mock.calls).toEqual([[value]]);
  });

  it('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-8.5 reads a percent typed into an end of a range', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    render(
      <NumberField
        range
        label="Share"
        defaultValue={[0, 1]}
        minValue={0}
        maxValue={1}
        step={0.001}
        formatOptions={{ style: 'percent' }}
        onCommit={onCommit}
      />,
    );
    const start = screen.getAllByRole('textbox')[0];
    if (!start) throw new Error('no start input');
    await user.clear(start);
    await user.type(start, '.5');
    await user.tab();
    expect(onCommit).toHaveBeenLastCalledWith([0.005, 1]);
  });

  it('UIC-NUMBER-FIELD-1.2 keeps the caret as it completes a percent, and steps from it', async () => {
    const { user, input } = setup(
      <NumberField label="Amount" step={0.001} formatOptions={{ style: 'percent' }} />,
    );
    await user.type(input, '.25');
    expect(input).toHaveValue('0.25');
    expect(input.selectionStart).toBe(4);
    await user.keyboard('{ArrowUp}');
    expect(input).toHaveValue('0.3%');
  });

  it('UIC-NUMBER-FIELD-1.2 leaves the text of other formats as typed', async () => {
    const { user, input } = setup(<NumberField label="Amount" />);
    await user.type(input, '.25');
    expect(input).toHaveValue('.25');
  });
});
