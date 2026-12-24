import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { UiProvider } from '../../core/provider.js';
import { Form } from '../form/form.js';
import { NumberField } from './number-field.js';

function root(container: HTMLElement) {
  return container.querySelector<HTMLElement>('.ui-field');
}

describe('NumberField range inputs', () => {
  it('UIC-NUMBER-FIELD-2.1 UIC-NUMBER-FIELD-8.5 keeps ends finer than their display when a reader tabs through', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <NumberField
        range
        label="Amount"
        minValue={0}
        maxValue={1}
        step={0.00001}
        formatOptions={{ maximumFractionDigits: 2 }}
        defaultValue={[0.12345, 0.56789]}
        onChange={onChange}
      />,
    );
    const start = screen.getByRole('textbox', { name: 'Minimum Amount' });
    const end = screen.getByRole('textbox', { name: 'Maximum Amount' });
    expect(start).toHaveValue('0.12');
    await user.click(start);
    await user.keyboard('{Enter}');
    await user.tab();
    await user.tab();
    expect(onChange).not.toHaveBeenCalled();
    await user.clear(end);
    await user.type(end, '0.6{Enter}');
    expect(onChange).toHaveBeenLastCalledWith([0.12345, 0.6]);
  });

  it('UIC-NUMBER-FIELD-8.5 UIC-NUMBER-FIELD-5.2 preserves fractional endpoints and stops at the last step', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const { container } = render(
      <NumberField
        range
        label="Amount"
        minValue={0.05}
        maxValue={1}
        step={0.1}
        defaultValue={[0.05, 0.85]}
        committedValue={[0.05, 0.85]}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    const start = screen.getByRole('textbox', { name: 'Minimum Amount' });
    const end = screen.getByRole('textbox', { name: 'Maximum Amount' });
    expect(start).toHaveValue('0.05');
    expect(end).toHaveValue('0.85');
    expect(root(container)).not.toHaveAttribute('data-dirty');
    expect(onChange).not.toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
    await user.clear(end);
    await user.type(end, '1{Enter}');
    expect(start).toHaveValue('0.05');
    expect(end).toHaveValue('0.95');
    expect(onChange).toHaveBeenLastCalledWith([0.05, 0.95]);
    expect(onCommit).toHaveBeenLastCalledWith([0.05, 0.95]);
  });

  it('UIC-NUMBER-FIELD-8.5 types a range into a start and an end input, kept in order and apart', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const { container } = render(
      <NumberField
        range
        label="Price"
        description="In euros."
        maxValue={200}
        step={10}
        minStepsBetweenThumbs={1}
        defaultValue={[20, 60]}
        onChange={onChange}
        onCommit={onCommit}
      />,
    );
    expect(root(container)).toHaveClass('ui-field', 'ui-number-field');
    expect(root(container)).toHaveAttribute('data-range');
    expect(root(container)).not.toHaveAttribute('data-display');
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    const start = screen.getByRole('textbox', { name: 'Minimum Price' });
    const end = screen.getByRole('textbox', { name: 'Maximum Price' });
    expect(start).toHaveValue('20');
    expect(end).toHaveValue('60');
    expect(start).toHaveAccessibleDescription('In euros.');
    expect(screen.getByText('Price')).toHaveAttribute('for', start.id);
    await user.clear(start);
    await user.type(start, '90{Enter}');
    expect(onChange).toHaveBeenLastCalledWith([50, 60]);
    expect(onCommit).toHaveBeenLastCalledWith([50, 60]);
    expect(start).toHaveValue('50');
    end.focus();
    await user.keyboard('{ArrowUp}');
    expect(onCommit).toHaveBeenLastCalledWith([50, 70]);
    expectHooksMatchSpec(container, 'NUMBER-FIELD', {
      slots: ['endpoints', 'endpoint', 'separator', 'input'],
    });
  });

  it('UIC-NUMBER-FIELD-8.5 submits each end under its name and refuses edits while read-only', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      return [...new FormData(event.currentTarget).entries()];
    });
    const onChange = vi.fn();
    const { rerender } = render(
      <Form aria-label="Hours" onSubmit={onSubmit}>
        <NumberField
          range
          label="Hours"
          startName="from"
          endName="to"
          maxValue={24}
          defaultValue={[9, 17]}
        />
        <button type="submit">Send</button>
      </Form>,
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit.mock.results[0]?.value).toEqual([
      ['from', '9'],
      ['to', '17'],
    ]);
    rerender(
      <NumberField
        range
        label="Hours"
        isReadOnly
        maxValue={24}
        defaultValue={[9, 17]}
        onChange={onChange}
      />,
    );
    const start = screen.getByRole('textbox', { name: 'Minimum Hours' });
    start.focus();
    await user.keyboard('{ArrowUp}');
    expect(onChange).not.toHaveBeenCalled();
    expect(start).toHaveValue('9');
  });

  it('UIC-NUMBER-FIELD-5.4 edits a slider value in an input before the track', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container } = render(
      <NumberField
        display="slider"
        label="Volume"
        name="volume"
        valueLabel="input"
        defaultValue={40}
        onCommit={onCommit}
      />,
    );
    expect(root(container)).toHaveAttribute('data-value-label', 'input');
    const typed = screen.getByRole('textbox', { name: 'Volume' });
    expect(typed).not.toHaveAttribute('name');
    expect(container.querySelector('output')).toBeNull();
    await user.clear(typed);
    await user.type(typed, '75{Enter}');
    expect(onCommit).toHaveBeenLastCalledWith(75);
    const thumb = screen.getByRole('slider', { name: 'Volume' });
    expect(thumb).toHaveValue('75');
    expect(thumb).toHaveAttribute('name', 'volume');
    expect(typed.compareDocumentPosition(thumb) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expectHooksMatchSpec(container, 'NUMBER-FIELD', { slots: ['endpoints', 'endpoint'] });
  });

  it.each([
    ['fr-FR', '0.25', 0.25],
    ['nb-NO', '0.25', 0.25],
    ['de-DE', '1,5', 1.5],
    ['de-DE', '1.5', null],
    ['en-US', '1,5', null],
  ])(
    'UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-8.5 reads in %s the end typed as %s as the plain field does',
    async (locale, typed, value) => {
      const user = userEvent.setup();
      const onRange = vi.fn();
      const onSlider = vi.fn();
      render(
        <UiProvider locale={locale}>
          <NumberField range label="Range" step={0.01} maxValue={90} onChange={onRange} />
          <NumberField
            display="slider"
            valueLabel="input"
            label="Slider"
            step={0.01}
            maxValue={90}
            onChange={onSlider}
          />
        </UiProvider>,
      );
      const [, end, slider] = screen.getAllByRole('textbox');
      for (const input of [end, slider]) {
        if (!input) throw new Error('An input is missing.');
        await user.clear(input);
        await user.type(input, typed);
        await user.tab();
        if (value === null) {
          expect(input).toHaveValue(typed);
          expect(input).toBeInvalid();
        }
      }
      if (value === null) {
        expect(onRange).not.toHaveBeenCalled();
        expect(onSlider).not.toHaveBeenCalled();
      } else {
        expect(onRange).toHaveBeenLastCalledWith([0, value]);
        expect(onSlider).toHaveBeenLastCalledWith(value);
      }
    },
  );

  it('UIC-NUMBER-FIELD-1.2 UIC-NUMBER-FIELD-8.5 reports a refused end until its text is edited or taken back', async () => {
    const user = userEvent.setup();
    render(<NumberField range label="Price" step={0.1} maxValue={20} defaultValue={[2, 6]} />);
    const start = screen.getByRole('textbox', { name: 'Minimum Price' });
    const end = screen.getByRole('textbox', { name: 'Maximum Price' });
    await user.clear(end);
    await user.type(end, '1,5{Enter}');
    expect(await screen.findByText('Enter a number.')).toBeInTheDocument();
    await user.click(start);
    expect(end).toHaveValue('1,5');
    expect(screen.getByText('Enter a number.')).toBeInTheDocument();
    await user.clear(start);
    await user.type(start, '1{Enter}');
    expect(start).toHaveValue('1');
    expect(screen.getByText('Enter a number.')).toBeInTheDocument();
    await user.click(end);
    await user.type(end, '{Backspace}{Backspace}2{Enter}');
    expect(screen.queryByText('Enter a number.')).not.toBeInTheDocument();
    expect(end).toHaveValue('12');
  });
});
