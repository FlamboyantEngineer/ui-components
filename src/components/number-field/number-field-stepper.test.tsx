import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from './number-field.js';

function stepButtons(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>('.ui-number-field__group > button')];
}

describe('NumberField stepper', () => {
  it('UIC-NUMBER-FIELD-3.7 turns counterclockwise from the start and clockwise from the end', async () => {
    const user = userEvent.setup();
    const onCommit = vi.fn();
    const { container } = render(
      <NumberField
        label="Angle"
        showStepper
        stepper="turn"
        step={15}
        defaultValue={90}
        onCommit={onCommit}
      />,
    );
    const counterclockwise = screen.getByRole('button', { name: 'Turn counterclockwise Angle' });
    const clockwise = screen.getByRole('button', { name: 'Turn clockwise Angle' });
    expect(stepButtons(container)).toEqual([counterclockwise, clockwise]);
    expect(counterclockwise).toHaveClass('ui-number-field__increment');
    expect(clockwise).toHaveClass('ui-number-field__decrement');
    expect(container.querySelector('.ui-number-field')).toHaveAttribute('data-stepper', 'turn');
    expect(counterclockwise.querySelector('[data-glyph]')).toHaveAttribute(
      'data-glyph',
      'turn-counterclockwise',
    );
    expect(clockwise.querySelector('[data-glyph]')).toHaveAttribute('data-glyph', 'turn-clockwise');
    await user.click(counterclockwise);
    expect(onCommit).toHaveBeenLastCalledWith(105);
    await user.click(clockwise);
    await user.click(clockwise);
    expect(onCommit).toHaveBeenLastCalledWith(75);
  });

  it('UIC-NUMBER-FIELD-3.7 keeps minus first by default and turns in a nondecimal base and with units', () => {
    const view = render(<NumberField label="Count" showStepper />);
    expect(stepButtons(view.container).map((button) => button.getAttribute('aria-label'))).toEqual([
      'Decrease',
      'Increase',
    ]);
    expect(view.container.querySelector('.ui-number-field')).not.toHaveAttribute('data-stepper');
    view.unmount();
    render(
      <>
        <NumberField label="Hex angle" showStepper stepper="turn" radix={16} />
        <NumberField
          label="Tilt"
          showStepper
          stepper="turn"
          units={{ unit: '°', conversions: { rad: 180 / Math.PI } }}
        />
      </>,
    );
    for (const label of ['Hex angle', 'Tilt']) {
      const names = screen
        .getAllByRole('button', { name: new RegExp(`${label}$`, 'u') })
        .map((button) => button.getAttribute('aria-label'));
      expect(names).toEqual(['Turn counterclockwise', 'Turn clockwise']);
    }
  });
});
