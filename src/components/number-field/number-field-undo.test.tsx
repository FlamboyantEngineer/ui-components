import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { UiProvider } from '../../core/provider.js';
import { NumberField } from './number-field.js';

function setup(element: ReactElement) {
  const user = userEvent.setup();
  render(element);
  return { user, input: screen.getByLabelText<HTMLInputElement>('Weight') };
}

const undo = '{Control>}z{/Control}';
const redo = '{Control>}{Shift>}z{/Shift}{/Control}';

describe('NumberField undo while typing', () => {
  it.each<[string, string, ReactElement]>([
    ['plain', '', <NumberField key="plain" label="Weight" defaultValue={4} />],
    ['hexadecimal', '0x', <NumberField key="hex" label="Weight" defaultValue={4} radix={16} />],
    ['exact', '', <NumberField key="exact" label="Weight" valueType="decimal" defaultValue="4" />],
  ])(
    'UIC-NUMBER-FIELD-2.4 takes back the typing of a %s number before a finished change',
    async (_kind, prefix, element) => {
      const { user, input } = setup(element);
      await user.clear(input);
      await user.type(input, '12{Enter}34');
      expect(input).toHaveValue(`${prefix}1234`);
      await user.keyboard(undo);
      expect(input).toHaveValue(`${prefix}12`);
      await user.keyboard(undo);
      expect(input).toHaveValue(`${prefix}4`);
      // A redo takes no finished change over unfinished typing.
      await user.keyboard(`5${redo}`);
      expect(input).toHaveValue(`${prefix}45`);
      await user.keyboard(undo);
      expect(input).toHaveValue(`${prefix}4`);
      await user.keyboard(redo);
      expect(input).toHaveValue(`${prefix}12`);
    },
  );

  it('UIC-NUMBER-FIELD-2.4 UIC-NUMBER-FIELD-8.5 takes back the typing in an end of a range', async () => {
    const user = userEvent.setup();
    render(<NumberField range label="Weight" defaultValue={[1, 9]} minValue={0} maxValue={20} />);
    const end = screen.getByRole('textbox', { name: 'Maximum Weight' });
    await user.clear(end);
    await user.type(end, '12{Enter}');
    await user.clear(end);
    await user.type(end, '15');
    await user.keyboard(undo);
    expect(end).toHaveValue('12');
    await user.keyboard(undo);
    expect(end).toHaveValue('9');
  });

  it('UIC-NUMBER-FIELD-2.4 takes back text the field refused, and its error', async () => {
    const { user, input } = setup(
      <UiProvider locale="de-DE">
        <NumberField label="Weight" defaultValue={4} />
      </UiProvider>,
    );
    await user.clear(input);
    await user.type(input, '1.5{Enter}');
    expect(input).toHaveValue('1.5');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await user.keyboard(undo);
    expect(input).toHaveValue('4');
    expect(input).not.toHaveAttribute('aria-invalid');
  });
});
